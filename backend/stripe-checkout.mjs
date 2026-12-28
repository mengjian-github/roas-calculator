// This site's Stripe checkout: GET /api/pay/checkout?plan=<tier id> creates a
// Checkout Session with the owner's key for the environment the Worker runs
// in (preview deploys bind the test key as PAYMENT_SECRET_KEY, production the
// live key — never picked by which key "looks like" what), persists an opaque
// order row first, and 303-redirects the browser to the hosted checkout.
//
// The approved pricing contract (plan/pricing.md):
//   pro            $12/mo, intro $5 first month  (first-time coupon)
//   pro_annual     $120/yr
//   pro_max        $29/mo, intro $12 first month (first-time coupon)
//   pro_max_annual $290/yr
// Price ids and the two intro promotion-code ids come from Worker vars so the
// preview always charges with test prices and production with live prices.
//
// Pure helpers are exported for the offline harness (scripts never charge).

export const PLANS = {
  pro: { amount_cents: 1200, currency: "usd", interval: "month", intro: true },
  pro_annual: { amount_cents: 12000, currency: "usd", interval: "year", intro: false },
  pro_max: { amount_cents: 2900, currency: "usd", interval: "month", intro: true },
  pro_max_annual: { amount_cents: 29000, currency: "usd", interval: "year", intro: false },
};

const PRICE_VARS = {
  pro: "STRIPE_PRICE_PRO",
  pro_annual: "STRIPE_PRICE_PRO_ANNUAL",
  pro_max: "STRIPE_PRICE_PRO_MAX",
  pro_max_annual: "STRIPE_PRICE_PRO_MAX_ANNUAL",
};

const PROMO_VARS = {
  pro: "STRIPE_PROMO_PRO",
  pro_max: "STRIPE_PROMO_PRO_MAX",
};

/** Resolves the checkout request, or throws a coded error. Never touches the
 *  network — the caller does. Errors: unknown_plan, wrong_interval,
 *  missing_price, missing_key, checkout_unavailable. */
export function buildCheckoutCall({ plan, period, env, origin, projectId, userSub, userEmail, orderId }) {
  const key = typeof env.PAYMENT_SECRET_KEY === "string" ? env.PAYMENT_SECRET_KEY : "";
  if (!key) throw coded("missing_key", 503);
  const tier = typeof plan === "string" ? plan.trim().toLowerCase() : "";
  const spec = PLANS[tier];
  if (!spec) throw coded("unknown_plan", 400);
  if (period && !["month", "year"].includes(period)) throw coded("wrong_interval", 400);
  if (period && period !== spec.interval) throw coded("wrong_interval", 400);
  const priceId = env[PRICE_VARS[tier]];
  if (typeof priceId !== "string" || !priceId.startsWith("price_")) throw coded("missing_price", 400);
  const promoVar = PROMO_VARS[tier];
  const promoId = promoVar ? env[promoVar] : undefined;

  const body = new URLSearchParams();
  body.set("mode", "subscription");
  body.set("client_reference_id", orderId);
  body.set("success_url", `${origin}/pricing/?checkout=success&order=${encodeURIComponent(orderId)}`);
  body.set("cancel_url", `${origin}/pricing/?checkout=cancelled&order=${encodeURIComponent(orderId)}`);
  body.set("line_items[0][price]", priceId);
  body.set("line_items[0][quantity]", "1");
  if (spec.intro && typeof promoId === "string" && promoId.length > 0) {
    // First-period intro price, first-time customers only: the promotion code
    // carries restrictions.first_time_transaction (set on the platform).
    body.set("discounts[0][promotion_code]", promoId);
  }
  if (userEmail) body.set("customer_email", userEmail);
  for (const [k, v] of Object.entries({
    order_id: orderId,
    plan: tier,
    shipsite_project_id: projectId,
    user_sub: userSub || "",
    user_email: userEmail || "",
  })) {
    body.set(`metadata[${k}]`, String(v));
    body.set(`subscription_data[metadata][${k}]`, String(v));
  }
  return {
    url: "https://api.stripe.com/v1/checkout/sessions",
    init: {
      method: "POST",
      headers: {
        authorization: `Bearer ${key}`,
        "content-type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    },
    expectedAmountCents: spec.amount_cents,
    priceId,
    tier,
  };
}

function coded(error, status) {
  const err = new Error(error);
  err.code = error;
  err.status = status;
  return err;
}

export async function handlePayCheckout(request, env) {
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  const url = new URL(request.url);
  const plan = url.searchParams.get("plan");
  const period = url.searchParams.get("period") || undefined;
  const db = env.DB;
  if (!db) return json({ error: "checkout_unavailable" }, 503);

  // Bind the order to the signed-in buyer when there is one (guests give
  // their email at checkout and the webhook grants on it).
  const { findSession, sha256Hex } = sessionHelpers();
  const token = readCookie(request, "shipsite_session");
  const session = await findSession(db, token, sha256Hex);

  const orderId = "ord_" + crypto.randomUUID().replace(/-/g, "");
  const projectId = env.SHIPSITE_PROJECT_ID || "";
  let call;
  try {
    call = buildCheckoutCall({
      plan,
      period,
      env,
      origin: url.origin,
      projectId,
      userSub: session?.user_sub || "",
      userEmail: session?.user_email || "",
      orderId,
    });
  } catch (err) {
    return json({ error: err.code || "bad_request" }, err.status || 400);
  }

  const now = new Date().toISOString();
  try {
    const write = await db
      .prepare(
        `INSERT INTO shipsite_orders
         (order_id, project_id, tier, price_id, amount_cents, currency,
          user_sub, user_email, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`
      )
      .bind(
        orderId,
        projectId,
        call.tier,
        call.priceId,
        call.expectedAmountCents,
        "usd",
        session?.user_sub || "",
        session?.user_email || "",
        now,
        now
      )
      .run();
    if (write?.success !== true) throw new Error("order_not_stored");
  } catch (err) {
    console.error("checkout order persist failed", err);
    return json({ error: "checkout_unavailable" }, 503);
  }

  const res = await fetch(call.url, call.init);
  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload?.url || typeof payload.url !== "string") {
    console.error("stripe checkout failed", res.status, payload?.error?.code);
    return json({ error: "checkout_failed" }, 502);
  }
  try {
    await db
      .prepare("UPDATE shipsite_orders SET stripe_session_id = ?, updated_at = ? WHERE order_id = ?")
      .bind(payload.id, new Date().toISOString(), orderId)
      .run();
  } catch (err) {
    console.error("checkout session id persist failed", err);
  }
  // The visitor asked to buy: browser navigation goes to the hosted checkout.
  return Response.redirect(payload.url, 303);
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

// worker.mjs owns the session helpers; small local copies keep this module
// self-contained for the offline harness.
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

// Real session lookup: shipsite_sessions (written by lib/shipsite-auth.mjs)
// holds id, token_hash, user_sub, user_email, expires_at. Same semantics as
// worker.mjs's findSession — expired or unknown tokens answer no session.
function sessionHelpers() {
  const sha256Hex = async (text) => {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  };
  const findSession = async (db, token) => {
    if (!db || !token) return null;
    let row;
    try {
      row = await db
        .prepare(
          `SELECT id, token_hash, user_sub, user_email, expires_at
           FROM shipsite_sessions WHERE token_hash = ?`
        )
        .bind(await sha256Hex(token))
        .first();
    } catch {
      return null;
    }
    if (!row) return null;
    if (!row.expires_at || Number.isNaN(Date.parse(row.expires_at))) return null;
    if (Date.parse(row.expires_at) <= Date.now()) return null;
    return row;
  };
  return { sha256Hex, findSession };
}
