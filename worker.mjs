// The site's Worker: static pages first (the built site), then its own API
// routes. Every route the pages call lives here — auth config, pay status,
// the contact form's POST /api/_site/contact (backend contract,
// WORKER_REQUIRED) and the signed POST /api/pay/relay receiver. Nothing
// else serves /api.
//
// Static pages are served from the built dist/ by the ASSETS binding; this
// script only takes over /api/* (and adds no headers of its own for pages).

import { handleShipsiteAuth, unifiedBrokerConfig } from "./lib/shipsite-auth.mjs";
import { handleShipsiteRelay } from "./lib/shipsite-relay.mjs";
import { fulfillStripeEvent } from "./backend/stripe-fulfill.mjs";
import { handlePayCheckout } from "./backend/stripe-checkout.mjs";
import { handlePayPortal } from "./backend/stripe-portal.mjs";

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

// --- Session routes (shipsite_sessions, written by lib/shipsite-auth.mjs) --
// GET /api/auth/me: the signed-in user and plan from an unexpired session
// row (token_hash = SHA-256 hex of the shipsite_session cookie token).
// POST /api/auth/logout: revokes that row and clears both session cookies.
async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function readCookie(request, name) {
  const header = request.headers.get("cookie");
  if (!header) return "";
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    if (part.slice(0, idx).trim() === name) return part.slice(idx + 1).trim();
  }
  return "";
}

function sessionCookie(name, value, maxAgeSeconds) {
  const attrs = [
    `${name}=${value}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (maxAgeSeconds > 0) attrs.push("Secure");
  return attrs.join("; ");
}

async function findSession(db, token) {
  if (!db || !token) return null;
  const hash = await sha256Hex(token);
  // shipsite_sessions (written by lib/shipsite-auth.mjs) holds id,
  // token_hash, user_sub, user_email, expires_at — no profile columns.
  let row;
  try {
    row = await db
      .prepare(
        `SELECT id, token_hash, user_sub, user_email, expires_at
         FROM shipsite_sessions WHERE token_hash = ?`
      )
      .bind(hash)
      .first();
  } catch {
    // Table not created yet behaves like no session, never like an error.
    return null;
  }
  if (!row) return null;
  if (!row.expires_at || Number.isNaN(Date.parse(row.expires_at))) return null;
  if (Date.parse(row.expires_at) <= Date.now()) return null;
  // Profile fields (name, picture) live in shipsite_auth_identities; join
  // softly so a missing identities table still answers the session.
  try {
    const identity = await db
      .prepare(
        `SELECT name, picture FROM shipsite_auth_identities
         WHERE user_sub = ? ORDER BY updated_at_ms DESC LIMIT 1`
      )
      .bind(row.user_sub || "")
      .first();
    row.name = identity?.name || "";
    row.picture = identity?.picture || "";
  } catch {
    row.name = "";
    row.picture = "";
  }
  return row;
}

async function handleAuthMe(request, env) {
  const token = readCookie(request, "shipsite_session");
  const row = await findSession(env.DB, token);
  if (!row) {
    // Unexpired session required; no session (or expired) answers 401 with
    // signedIn:false. D1 unavailable behaves like no session, never like
    // signed in.
    return json({ signedIn: false }, 401);
  }
  const planRow = env.DB
    ? await env.DB
        .prepare(
          `SELECT tier FROM shipsite_entitlements
           WHERE project_id = ? AND status = 'active'
           AND (user_sub = ? OR user_email = ?)
           ORDER BY updated_at DESC LIMIT 1`
        )
        .bind(env.SHIPSITE_PROJECT_ID || "", row.user_sub || "", row.user_email || "")
        .first()
    : null;
  const plan =
    planRow && typeof planRow.tier === "string" && planRow.tier ? planRow.tier : "free";
  const subscription = plan !== "free" && planRow != null;
  return json({
    signedIn: true,
    user: {
      email: row.user_email || "",
      name: row.name || "",
      picture: row.picture || "",
    },
    plan,
    subscription,
  });
}

async function handleAuthLogout(request, env) {
  const token = readCookie(request, "shipsite_session");
  const row = token ? await findSession(env.DB, token) : null;
  if (env.DB && row) {
    try {
      await env.DB
        .prepare("DELETE FROM shipsite_sessions WHERE id = ?")
        .bind(row.id)
        .run();
    } catch (err) {
      console.error("logout revoke failed", err);
    }
  }
  const wantsHtml =
    (request.headers.get("accept") || "").includes("text/html") ||
    request.headers.get("sec-fetch-dest") === "document";
  const cookieHeader = [
    sessionCookie("shipsite_session", "", 0),
    sessionCookie("shipsite_session_hint", "", 0),
  ].join(", ");
  if (wantsHtml) {
    // Browser navigation: 303 back to /, cookies cleared.
    return new Response(null, {
      status: 303,
      headers: { location: "/", "set-cookie": cookieHeader },
    });
  }
  // fetch(): JSON, cookies cleared.
  return json({ signedIn: false }, 200, { "set-cookie": cookieHeader });
}

async function handlePayWebhook(request, env) {
  // The platform relay module (mounted above) verifies STRIPE_WEBHOOK_SECRET
  // and OWNER_RELAY_SECRET; this site's own route verifies the Stripe
  // signature itself and then calls the same shared fulfillment.
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const signature = request.headers.get("stripe-signature");
  if (!signature) return json({ error: "bad_signature" }, 400);
  const rawBody = await request.text();
  const parts = String(signature).split(",").map((s) => s.trim());
  const timestamp = parts.find((s) => s.startsWith("t="))?.slice(2);
  const v1 = parts.filter((s) => s.startsWith("v1=")).map((s) => s.slice(3));
  const t = Number(timestamp);
  if (!timestamp || v1.length === 0 || !Number.isInteger(t)) {
    return json({ error: "bad_signature" }, 400);
  }
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - t) > 300) return json({ error: "bad_signature" }, 400);
  const secret = env.STRIPE_WEBHOOK_SECRET;
  if (typeof secret !== "string" || secret.length === 0) {
    return json({ error: "bad_signature" }, 400);
  }
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${rawBody}`));
  const expected = Array.from(new Uint8Array(mac))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  let valid = false;
  for (const candidate of v1) {
    if (candidate.length !== expected.length) continue;
    let diff = 0;
    for (let i = 0; i < expected.length; i += 1) {
      diff |= expected.charCodeAt(i) ^ candidate.charCodeAt(i);
    }
    if (diff === 0) valid = true;
  }
  if (!valid) return json({ error: "bad_signature" }, 400);
  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return json({ error: "bad_json" }, 400);
  }
  try {
    const result = await fulfillStripeEvent(event, env);
    if (result && result.received) return json({ received: true });
    return json({ error: "fulfill_failed" }, 500);
  } catch (err) {
    console.error("webhook fulfill failed", err);
    return json({ error: "fulfill_failed" }, 500);
  }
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

  const email = String(body?.email ?? "").trim().slice(0, 200);
  const message = String(body?.message ?? "").trim().slice(0, 4000);
  if (!email || !message) return json({ error: "missing_fields" }, 400);

  // Contact messages use the same site-only inbox as the Studio. A
  // successful response means the row was committed, even on a fresh preview.
  const db = env.DB;
  if (!db) return json({ error: "contact_unavailable" }, 503);
  const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
  const id = "msg_" + crypto.randomUUID().replace(/-/g, "").slice(0, 16);
  const path = String(body?.path ?? "").slice(0, 300) || "/contact/";
  const payload = JSON.stringify({ email, message });
  const createdAt = new Date().toISOString();
  try {
    await db.prepare(
      "CREATE TABLE IF NOT EXISTS rate_limits (key TEXT NOT NULL, created_at INTEGER NOT NULL)"
    ).run();
    const allowed = await checkRateLimit(db, `contact:${ip}`, 60, 5);
    if (!allowed) return json({ error: "rate_limited" }, 429);
    await db.prepare(
      "CREATE TABLE IF NOT EXISTS shipsite_contact_messages (id TEXT PRIMARY KEY, path TEXT, payload TEXT, created_at TEXT)"
    ).run();
    const write = await db.prepare(
      "INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)"
    ).bind(id, path, payload, createdAt).run();
    if (write?.success !== true || write.meta?.changes !== 1) {
      return json({ error: "contact_not_stored" }, 503);
    }
  } catch {
    return json({ error: "contact_not_stored" }, 503);
  }

  return json({ ok: true, id });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // Plain HTTP answers 301 to https (transport rule; never for localhost
    // or an IP, never a loop).
    const scheme = url.protocol;
    if (
      scheme === "http:" &&
      url.hostname !== "localhost" &&
      !url.hostname.startsWith("127.") &&
      !url.hostname.startsWith("[")
    ) {
      url.protocol = "https:";
      return Response.redirect(url.toString(), request.method === "GET" || request.method === "HEAD" ? 301 : 308);
    }

    if (!url.pathname.startsWith(API_PREFIX)) {
      // A page without its trailing slash answers 308 to the slash form
      // (transport rule; same origin and query).
      if (!url.pathname.endsWith("/") && !url.pathname.includes(".")) {
        url.pathname = url.pathname + "/";
        return Response.redirect(url.toString(), 308);
      }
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

    // Platform mounts, BEFORE static fallback, the 404 catch-all and this
    // site's own handlers (owner-accounts, "Webhook and relay"): the auth
    // module owns /api/auth/* except me and logout (answered below), the
    // relay module owns /api/pay/relay. Both fail closed without their
    // secrets; neither is skipped. /api/pay/webhook stays this site's own
    // handler below.
    const authResponse = await handleShipsiteAuth(request, env, {
      projectId: "prj_c30a80e9-25e",
    });
    if (authResponse) return authResponse;

    const relayResponse = await handleShipsiteRelay(request, env, {
      projectId: "prj_c30a80e9-25e",
      fulfill: (event, e) => fulfillStripeEvent(event, e),
    });
    if (relayResponse) return relayResponse;

    try {
      if (url.pathname === "/api/_site/contact" && request.method === "POST") {
        return await handleContact(request, env);
      }

      // Site analytics events: track() in lib/shipsite-events.ts POSTs here.
      // Tolerant by design — analytics never throws back at the page.
      if (url.pathname === "/api/_site/events" && request.method === "POST") {
        try {
          const body = await request.json().catch(() => null);
          if (!body || typeof body.name !== "string" || !body.name) {
            return json({ error: "bad_request" }, 400);
          }
          if (env.DB) {
            // The reader (site-event-sync) filters rows by the validated
            // site_version_id and the entrance flag, both of which travel in
            // body.props — so props must reach the table, not be dropped here.
            const { name: eventName, props, ...rest } = body;
            const stored = { ...rest, ...(props && typeof props === "object" ? props : {}) };
            const marked = (v) => v === 1 || v === true || (typeof v === "string" && /^(1|true)$/i.test(v.trim()));
            await env.DB
              .prepare("INSERT INTO site_events (name, props, probe, received_at) VALUES (?, ?, ?, ?)")
              .bind(
                eventName.slice(0, 120),
                JSON.stringify(stored ?? {}).slice(0, 4000),
                marked(body.probe) || marked(props?.probe) ? 1 : 0,
                Date.now(),
              )
              .run();
          }
          return json({ ok: true }, 202);
        } catch (err) {
          console.error("events error", err);
          return json({ ok: true }, 202);
        }
      }

      // /api/pay/relay is owned by the platform relay mount above
      // (handleShipsiteRelay), which verifies OWNER_RELAY_SECRET itself and
      // calls the same fulfillStripeEvent. The legacy own handler is gone;
      // anything else falls through to the honest 404.

      // Session routes: read shipsite_sessions written by the auth module.
      // /api/auth/config is public (tells the header whether sign-in is
      // ready); when the bridge pair is not bound yet the answer is
      // sign_in_ready:false, never a 404, so the signed-out header still
      // renders honestly.
      if (url.pathname === "/api/auth/config" && request.method === "GET") {
        if (!unifiedBrokerConfig(env)) {
          return json({ sign_in_ready: false, unified_broker: true }, 200);
        }
      }
      if (url.pathname === "/api/auth/me" && request.method === "GET") {
        return await handleAuthMe(request, env);
      }

      if (url.pathname === "/api/auth/logout" && request.method === "POST") {
        return await handleAuthLogout(request, env);
      }

      // This site's own Stripe webhook: verifies STRIPE_WEBHOOK_SECRET, then
      // the same shared fulfillStripeEvent the relay mount calls.
      if (url.pathname === "/api/pay/webhook" && request.method === "POST") {
        return await handlePayWebhook(request, env);
      }

      if (url.pathname === "/api/pay/status" && request.method === "GET") {
        const secretKey = env.PAYMENT_SECRET_KEY ?? "";
        const mode = secretKey.startsWith("sk_live_") || secretKey.startsWith("rk_live_")
          ? "live"
          : secretKey
            ? "test"
            : "setup";
        // The price ids checkout actually charges with, from this environment's
        // vars — never a hard-coded catalog.
        const priceVars = [
          "STRIPE_PRICE_PRO",
          "STRIPE_PRICE_PRO_ANNUAL",
          "STRIPE_PRICE_PRO_MAX",
          "STRIPE_PRICE_PRO_MAX_ANNUAL",
        ];
        const products = priceVars
          .map((name) => env[name])
          .filter((id) => typeof id === "string" && id.startsWith("price_"));
        return json({
          keysBound: Boolean(secretKey),
          mode,
          project: env.SHIPSITE_PROJECT_ID ?? "",
          products,
        });
      }

      if (url.pathname === "/api/pay/plan" && request.method === "GET") {
        const token = readCookie(request, "shipsite_session");
        const row = await findSession(env.DB, token);
        if (!row)
          return json({
            signedIn: false,
            tier: "free",
            rows_left: 0,
            scenarios_left: 5,
            sensitivity_reports_left: 0,
            products: 0,
          });
        const planRow = env.DB
          ? await env.DB
              .prepare(
                `SELECT tier FROM shipsite_entitlements
                 WHERE project_id = ? AND status = 'active'
                 AND (user_sub = ? OR user_email = ?)
                 ORDER BY updated_at DESC LIMIT 1`
              )
              .bind(env.SHIPSITE_PROJECT_ID || "", row.user_sub || "", row.user_email || "")
              .first()
          : null;
        const tier =
          planRow && typeof planRow.tier === "string" && planRow.tier ? planRow.tier : "free";
        const max = tier === "pro_max" || tier === "pro_max_annual";
        const pro = max || tier === "pro" || tier === "pro_annual";
        return json({
          signedIn: true,
          tier,
          rows_left: max ? 2000 : pro ? 200 : 0,
          scenarios_left: max ? 2000 : pro ? 500 : 5,
          sensitivity_reports_left: max ? 100 : pro ? 20 : 0,
          products: max ? 20 : 0,
        });
      }

      // Checkout: creates this site's own Stripe Checkout Session and answers
      // its hosted URL. backend/stripe-checkout.mjs resolves the plan, binds
      // the signed-in buyer's session and persists the opaque order first.
      if (url.pathname === "/api/pay/checkout" && request.method === "GET") {
        return await handlePayCheckout(request, env);
      }

      // Billing portal: manage or cancel the subscription (B1). GET, 303 to
      // Stripe's hosted portal for the signed-in buyer's customer.
      if (url.pathname === "/api/pay/portal" && request.method === "GET") {
        return await handlePayPortal(request, env);
      }

      // Unmatched /api route: honest 404, not a page.
      return json({ error: "not_found" }, 404);
    } catch (err) {
      console.error("api error", err);
      return json({ error: "internal" }, 500);
    }
  },
};
