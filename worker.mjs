// The site's Worker: static pages first (the built site), then its own API
// routes. Every route the pages call lives here — auth config, pay status,
// and the contact form's POST /api/_site/contact (backend contract,
// WORKER_REQUIRED). Nothing else serves /api.
//
// Static pages are served from the built dist/ by the ASSETS binding; this
// script only takes over /api/* (and adds no headers of its own for pages).

const API_PREFIX = "/api";

// Rate limiter keys live in D1 (owner-accounts: "限流，计数存 D1").
// Fallback: an in-memory map when D1 is unavailable (dev only).
const rateMemory = new Map();

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

async function checkRateLimit(db, key, windowSeconds, max) {
  if (!db) {
    // In-memory fallback for local dev without D1.
    const now = Date.now();
    const bucket = rateMemory.get(key) ?? [];
    const recent = bucket.filter((t) => now - t < windowSeconds * 1000);
    recent.push(now);
    rateMemory.set(key, recent);
    return recent.length <= max;
  }
  const windowStart = Math.floor(Date.now() / 1000) - windowSeconds;
  const row = await db
    .prepare("SELECT COUNT(*) AS n FROM rate_limits WHERE key = ? AND created_at > ?")
    .bind(key, windowStart)
    .first();
  if (row && row.n >= max) return false;
  await db
    .prepare("INSERT INTO rate_limits (key, created_at) VALUES (?, ?)")
    .bind(key, Math.floor(Date.now() / 1000))
    .run();
  return true;
}

async function handleContact(request, env) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host") ?? "";
  if (origin) {
    try {
      if (new URL(origin).host !== host) return json({ error: "bad_origin" }, 403);
    } catch {
      return json({ error: "bad_origin" }, 403);
    }
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "bad_json" }, 400);
  }

  const name = String(body?.name ?? "").trim().slice(0, 200);
  const email = String(body?.email ?? "").trim().slice(0, 200);
  const message = String(body?.message ?? "").trim().slice(0, 4000);
  if (!email || !message) return json({ error: "missing_fields" }, 400);

  const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
  const allowed = await checkRateLimit(env.DB, `contact:${ip}`, 60, 5);
  if (!allowed) return json({ error: "rate_limited" }, 429);

  const id = "msg_" + Array.from(crypto.getRandomValues(new Uint8Array(8)))
    .map((b) => b.toString(16).padStart(2, "0")).join("");
  const path = String(body?.path ?? "").slice(0, 300) || "/";
  const payload = JSON.stringify({ name, email, message });
  const createdAt = new Date().toISOString();

  if (env.DB) {
    try {
      await env.DB
        .prepare(
          "INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)"
        )
        .bind(id, path, payload, createdAt)
        .run();
    } catch {
      // The plan's table (owner-accounts, "Contact messages"); the legacy
      // contact_messages table keeps old rows readable if this one is missing.
      await env.DB
        .prepare(
          "INSERT INTO contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)"
        )
        .bind(id, path, payload, createdAt)
        .run();
    }
  }

  return json({ ok: true, id });
}

// Server-only event names (owner-accounts, "Events"): only the Worker's own
// checkout and webhook code writes these, with an "evs_" id. A browser POST
// naming one is refused with a 400 and stores nothing — a payment the page
// reported is no payment.
const SERVER_ONLY_EVENTS = new Set([
  "purchase",
  "refund",
  "paid_task",
  "checkout_started",
  "checkout_completed",
  "checkout_expired",
  "payment_failed",
]);

// The name shape the plan allows: a lowercase letter, then lowercase letters,
// digits and underscores, 2–40 characters (owner-accounts, "Events").
const EVENT_NAME_RE = /^[a-z][a-z0-9_]{1,39}$/;

// One insert helper for every event the site records (owner-accounts,
// "Events"): browser events arrive through POST /api/_site/events with an
// "evt_" id, and the Worker's own checkout and webhook paths call this same
// helper with "evs_". One row per event that actually happened; no cleanup
// runs here — a 90-day cleanup needs the owner's explicit authorization and
// is never a side effect of an insert.
async function recordEvent(env, { name, path, props, sid, idPrefix = "evt_" }) {
  const id = idPrefix + Array.from(crypto.getRandomValues(new Uint8Array(8)))
    .map((b) => b.toString(16).padStart(2, "0")).join("");
  const occurredAt = new Date().toISOString();
  if (!env.DB) return { id, stored: false };
  await env.DB
    .prepare(
      "INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)"
    )
    .bind(id, name, path, props, occurredAt, sid)
    .run();
  return { id, stored: true };
}

async function handleEvents(request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "bad_json" }, 400);
  }

  const name = String(body?.name ?? "");
  if (!EVENT_NAME_RE.test(name)) return json({ error: "bad_name" }, 400);
  if (SERVER_ONLY_EVENTS.has(name)) return json({ error: "server_only_event" }, 400);

  // Rate-limit per visitor (owner-accounts, "Events"): QA's x-shipsite-qa-visit
  // header, when present, names its own visitor; everyone else is the IP.
  const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
  const qaVisit = request.headers.get("x-shipsite-qa-visit");
  const allowed = await checkRateLimit(env.DB, `events:${qaVisit || ip}`, 60, 300);
  if (!allowed) return json({ error: "rate_limited" }, 429);

  const path = String(body?.path ?? "").slice(0, 300) || "/";
  const rawProps = body?.props;
  const props = rawProps && typeof rawProps === "object" && !Array.isArray(rawProps)
    ? JSON.stringify(rawProps).slice(0, 4000)
    : null;
  const sidRaw = String(body?.sid ?? "");
  const sid = /^[0-9a-f]{16}$/.test(sidRaw) ? sidRaw : null;

  const { id, stored } = await recordEvent(env, { name, path, props, sid });
  return json({ ok: true, id, stored });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (!url.pathname.startsWith(API_PREFIX)) {
      // Let the ASSETS binding serve the built static site.
      return env.ASSETS.fetch(request);
    }

    // CORS preflight for same-origin API calls (the pages are same-origin,
    // but be permissive for the contract's sample replay).
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-methods": "GET,POST,OPTIONS",
          "access-control-allow-headers": "content-type",
        },
      });
    }

    try {
      if (url.pathname === "/api/_site/contact" && request.method === "POST") {
        return await handleContact(request, env);
      }

      // Measurement events (owner-accounts, "Events"): 2xx for an event the
      // site's helper reports, 4xx for a body it refuses, never 404.
      if (url.pathname === "/api/_site/events") {
        if (request.method !== "POST") {
          return json({ error: "method_not_allowed" }, 405, { allow: "POST" });
        }
        return await handleEvents(request, env);
      }

      if (url.pathname === "/api/auth/config" && request.method === "GET") {
        return json({ sign_in_ready: false, provider: "google" });
      }

      if (url.pathname === "/api/auth/me" && request.method === "GET") {
        return json({ user: null });
      }

      if (url.pathname === "/api/pay/status" && request.method === "GET") {
        const secretKey = env.PAYMENT_SECRET_KEY ?? "";
        const mode = secretKey.startsWith("sk_live_") || secretKey.startsWith("rk_live_")
          ? "live"
          : secretKey
            ? "test"
            : "setup";
        return json({
          keysBound: Boolean(secretKey),
          mode,
          project: env.SHIPSITE_PROJECT_ID ?? "",
          products: env.SHIPSITE_PROJECT_ID
            ? ["roas-pro", "roas-pro-max"]
            : [],
        });
      }

      if (url.pathname === "/api/pay/plan" && request.method === "GET") {
        return json({ tier: "free", rows_left: 5, scenarios_left: 5 });
      }

      // Unmatched /api route: honest 404, not a page.
      return json({ error: "not_found" }, 404);
    } catch (err) {
      console.error("api error", err);
      return json({ error: "internal" }, 500);
    }
  },
};
