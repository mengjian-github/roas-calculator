// GET /api/pay/portal — the buyer's billing portal (manage or cancel the
// subscription). Opens a Stripe Billing Portal session for the Stripe
// customer recorded on this site's entitlement row for the signed-in
// session, and 303-redirects the browser to it. Signed-out or free visitors
// come back to the pricing page's manage block; without a secret key the
// route answers 503 honestly, never a fake portal.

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

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function redirect(location) {
  return new Response(null, { status: 303, headers: { location } });
}

export async function handlePayPortal(request, env) {
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405);

  const db = env.DB;
  const token = readCookie(request, "shipsite_session");
  let session = null;
  if (db && token) {
    try {
      session = await db
        .prepare(
          `SELECT id, user_sub, user_email, expires_at
           FROM shipsite_sessions WHERE token_hash = ?`
        )
        .bind(await sha256Hex(token))
        .first();
    } catch {
      session = null;
    }
  }
  if (!session || !session.expires_at || Number.isNaN(Date.parse(session.expires_at)) ||
      Date.parse(session.expires_at) <= Date.now()) {
    // No session: back to the pricing page's manage block, where the page
    // explains signing in.
    return redirect("/pricing/#manage");
  }

  // The Stripe customer the buyer paid with (written by fulfillment).
  let entitlement = null;
  if (db) {
    try {
      entitlement = await db
        .prepare(
          `SELECT customer_id FROM shipsite_entitlements
           WHERE project_id = ? AND status = 'active' AND customer_id IS NOT NULL
             AND (user_sub = ? OR user_email = ?)
           ORDER BY updated_at DESC LIMIT 1`
        )
        .bind(
          env.SHIPSITE_PROJECT_ID || "",
          session.user_sub || "",
          session.user_email || ""
        )
        .first();
    } catch {
      entitlement = null;
    }
  }
  const customerId = entitlement && typeof entitlement.customer_id === "string" ? entitlement.customer_id : "";
  if (!customerId) {
    // Signed in but no paid plan to manage.
    return redirect("/pricing/#manage");
  }

  const secretKey = env.PAYMENT_SECRET_KEY ?? "";
  if (!secretKey) return json({ error: "payment_not_configured" }, 503);

  const origin = env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin;
  const returnUrl = `${origin.replace(/\/$/, "")}/pricing/#manage`;

  const form = new URLSearchParams();
  form.set("customer", customerId);
  form.set("return_url", returnUrl);
  const response = await fetch("https://api.stripe.com/v1/billing_portal/sessions", {
    method: "POST",
    headers: {
      authorization: `Bearer ${secretKey}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: form.toString(),
  });
  if (!response.ok) {
    console.error("billing portal create failed", response.status, await response.text());
    return json({ error: "portal_failed" }, 502);
  }
  const created = await response.json();
  if (!created || typeof created.url !== "string" || !created.url) {
    return json({ error: "portal_failed" }, 502);
  }
  return redirect(created.url);
}
