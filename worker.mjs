// The site's Worker: static pages first (the built site), then its own API
// routes. Every route the pages call lives here — auth config, pay status,
// the contact form's POST /api/_site/contact (backend contract,
// WORKER_REQUIRED) and the signed POST /api/pay/relay receiver. Nothing
// else serves /api.
//
// Static pages are served from the built dist/ by the ASSETS binding; this
// script only takes over /api/* (and adds no headers of its own for pages).

import { handleShipsiteAuth } from "./lib/shipsite-auth.mjs";
import { handleShipsiteRelay } from "./lib/shipsite-relay.mjs";
import { fulfillStripeEvent } from "./backend/stripe-fulfill.mjs";

const API_PREFIX = "/api";

// --- Post-decision relay --------------------------------------------------
// OWNER_RELAY_SECRET is a Worker secret, set separately. It is never read
// from wrangler.toml vars (no literal, no placeholder). Without the secret
// the receiver fails closed: every relay POST is refused before the body is
// parsed, so nothing outside this route can be reached through it.

const RELAY_TOLERANCE_SECONDS = 300;
// The configured project id for this site (declared in wrangler.toml vars).
const EXPECTED_PROJECT = "prj_c30a80e9-25e";
// The configured hostname for this site (NEXT_PUBLIC_SITE_URL's host, no
// scheme). Compared literally to the probe's `host`; never inferred from a
// request header or from the probe itself.
const EXPECTED_HOST = "roas-calculator.net";

async function verifyRelaySignature(secret, signatureHeader, timestamp, rawBody) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const mac = await crypto.subtle.sign("HMAC", key, encoder.encode(`${timestamp}.${rawBody}`));
  const expected = Array.from(new Uint8Array(mac))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const provided = String(signatureHeader).trim().toLowerCase();
  if (expected.length !== provided.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i += 1) {
    diff |= expected.charCodeAt(i) ^ provided.charCodeAt(i);
  }
  return diff === 0;
}

async function handlePayRelay(request, env) {
  // Fail closed without the secret: refuse before reading the body.
  const secret = env.OWNER_RELAY_SECRET;
  if (typeof secret !== "string" || secret.length === 0) {
    return json({ error: "relay_unavailable" }, 503);
  }

  const rawBody = await request.text();
  const signatureHeader = request.headers.get("stripe-signature");
  if (!signatureHeader) return json({ error: "missing_signature" }, 400);

  const parts = String(signatureHeader).split(",").map((p) => p.trim());
  const timestamp = parts.find((p) => p.startsWith("t="))?.slice(2);
  const v1 = parts.filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
  if (!timestamp || v1.length === 0) return json({ error: "malformed_signature" }, 400);
  const t = Number(timestamp);
  if (!Number.isInteger(t)) return json({ error: "malformed_signature" }, 400);
  // Freshness first: a stale timestamp is refused even when the mac is valid.
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - t) > RELAY_TOLERANCE_SECONDS) {
    return json({ error: "stale_timestamp" }, 400);
  }

  // Signature verification (constant-time) before anything in the body is
  // read or acted on.
  let valid = false;
  for (const candidate of v1) {
    if (await verifyRelaySignature(secret, candidate, timestamp, rawBody)) {
      valid = true;
      break;
    }
  }
  if (!valid) return json({ error: "bad_signature" }, 401);

  // Only a fresh, correctly signed probe reaches here. Probes never touch
  // business data: they read nothing and write nothing.
  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return json({ error: "bad_json" }, 400);
  }

  if (payload?.type === "shipsite.relay.probe") {
    // Compare against the configured project and hostname, never against
    // values the probe supplies as truth.
    if (payload.project !== EXPECTED_PROJECT) {
      return json({ error: "project_mismatch" }, 403);
    }
    if (payload.host !== EXPECTED_HOST) {
      return json({ error: "host_mismatch" }, 403);
    }
    // 204: the probe is acknowledged, with the configured hostname echoed.
    return new Response(null, {
      status: 204,
      headers: { "x-shipsite-relay-host": EXPECTED_HOST },
    });
  }

  // Signed non-probe events need a real event id; without one nothing can be
  // fulfilled, acknowledged or stored.
  if (typeof payload?.id !== "string" || payload.id.length === 0) {
    return json({ error: "missing_event_id" }, 400);
  }

  // Signed real events are not part of this launch: the sales gate stays
  // closed (free-first, publicSalesAllowed=false), so nothing is granted,
  // stored or changed here. The event id is checked, then acknowledged with
  // no side effects — never from a redirect, never without a durable order,
  // purchaser, plan, currency and amount match.
  return json({ ok: true, id: payload.id, granted: false }, 200);
}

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
  const row = await db
    .prepare(
      `SELECT id, token_hash, user_sub, user_email, name, picture, expires_at
       FROM shipsite_sessions WHERE token_hash = ?`
    )
    .bind(hash)
    .first();
  if (!row) return null;
  if (!row.expires_at || Number.isNaN(Date.parse(row.expires_at))) return null;
  if (Date.parse(row.expires_at) <= Date.now()) return null;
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
           WHERE project_id = ? AND (user_sub = ? OR user_email = ?)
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
  const secret = env.STRIPE_WEBHOOK_SECRET;
  if (typeof secret !== "string" || secret.length === 0) {
    return json({ error: "webhook_unavailable" }, 503);
  }
  const signature = request.headers.get("stripe-signature");
  if (!signature) return json({ error: "missing_signature" }, 400);
  const rawBody = await request.text();
  const parts = String(signature).split(",").map((s) => s.trim());
  const timestamp = parts.find((s) => s.startsWith("t="))?.slice(2);
  const v1 = parts.filter((s) => s.startsWith("v1=")).map((s) => s.slice(3));
  const t = Number(timestamp);
  if (!timestamp || v1.length === 0 || !Number.isInteger(t)) {
    return json({ error: "malformed_signature" }, 400);
  }
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - t) > 300) return json({ error: "stale_timestamp" }, 400);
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
  if (!valid) return json({ error: "bad_signature" }, 401);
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

  const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
  const allowed = await checkRateLimit(env.DB, `contact:${ip}`, 60, 5);
  if (!allowed) return json({ error: "rate_limited" }, 429);

  const id = "msg_" + Array.from(crypto.getRandomValues(new Uint8Array(8)))
    .map((b) => b.toString(16).padStart(2, "0")).join("");
  const path = String(body?.path ?? "").slice(0, 300) || "/";
  const payload = JSON.stringify({ email, message });
  const createdAt = new Date().toISOString();

  if (env.DB) {
    await env.DB
      .prepare(
        "INSERT INTO contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)"
      )
      .bind(id, path, payload, createdAt)
      .run();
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
    // module owns /api/auth/* (except me/logout, answered below), the relay
    // module owns /api/pay/webhook and /api/pay/relay. Both fail closed
    // without their secrets; neither is skipped.
    const authResponse = await handleShipsiteAuth(request, env, {
      projectId: env.SHIPSITE_PROJECT_ID,
    });
    if (authResponse) return authResponse;

    const relayResponse = await handleShipsiteRelay(request, env, {
      projectId: env.SHIPSITE_PROJECT_ID,
      fulfill: (event, e) => fulfillStripeEvent(event, e),
    });
    if (relayResponse) return relayResponse;

    try {
      if (url.pathname === "/api/_site/contact" && request.method === "POST") {
        return await handleContact(request, env);
      }

      // /api/pay/relay is owned by the platform relay mount above
      // (handleShipsiteRelay), which verifies OWNER_RELAY_SECRET itself and
      // calls the same fulfillStripeEvent. The legacy own handler is gone;
      // anything else falls through to the honest 404.

      // Session routes: read shipsite_sessions written by the auth module.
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
