// Shared Stripe fulfillment for this site's Worker. Both verified paths call
// it: POST /api/pay/webhook (verified inside lib/shipsite-relay.mjs against
// STRIPE_WEBHOOK_SECRET) and POST /api/pay/relay (HMAC-verified owner relay).
// It receives an ALREADY VERIFIED event — it never reads a Stripe-Signature
// header or OWNER_RELAY_SECRET itself (owner-accounts, "Webhook and relay").
//
// Dedupe: one shipsite_payments row per Stripe event id (retries and the two
// paths share it) and one row per business effect (order / subscription /
// refund id), so a duplicate event or a second path delivering the same
// order changes nothing twice. Returns { received: true } only after the DB
// write commits; throws on failure so the caller can answer 500/502 and the
// provider retries.

const MAX_PAYLOAD_CHARS = 8000;
const REFUNDABLE = new Set(["paid", "partially_refunded"]);

function meta(obj) {
  return (obj && typeof obj === "object" && obj.metadata) || {};
}

function nowIso() {
  return new Date().toISOString();
}

function jsonOr(payload) {
  if (typeof payload !== "string") return null;
  try {
    return JSON.parse(payload);
  } catch {
    return null;
  }
}

function readOrderKey(event) {
  const p = event?.data?.object || {};
  const sub = readSubscription(event);
  return (
    p.metadata?.order_id ||
    p.metadata?.shipsite_order_id ||
    p.metadata?.merchant_reference ||
    sub?.metadata?.order_id ||
    sub?.metadata?.shipsite_order_id ||
    p.id ||
    ""
  );
}

function readSubscription(event) {
  const p = event?.data?.object || {};
  const sub =
    p.type === "customer.subscription.deleted" ||
    p.type === "customer.subscription.updated"
      ? p
      : p.subscription || null;
  return sub && typeof sub === "object" ? sub : null;
}

function readPlan(event) {
  return meta(event?.data?.object).plan || meta(readSubscription(event)).plan || null;
}

function readRefundObject(event) {
  const p = event?.data?.object || {};
  return p.refunds?.data?.[0] && typeof p.refunds.data[0] === "object"
    ? p.refunds.data[0]
    : p.object === "refund"
      ? p
      : null;
}

async function insertPayment(db, row) {
  await db
    .prepare(
      `INSERT OR IGNORE INTO shipsite_payments
       (event_id, order_key, kind, project_id, order_id, customer_id, user_email,
        tier, amount_cents, currency, livemode, status, payload, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      row.event_id,
      row.order_key,
      row.kind,
      row.project_id,
      row.order_id,
      row.customer_id,
      row.user_email,
      row.tier,
      row.amount_cents,
      row.currency,
      row.livemode ? 1 : 0,
      row.status,
      row.payload,
      row.created_at
    )
    .run();
}

async function markProcessed(db, eventId) {
  await db
    .prepare("UPDATE shipsite_payments SET status = 'processed' WHERE event_id = ?")
    .bind(eventId)
    .run();
}

async function markRefunded(db, orderKey) {
  await db
    .prepare("UPDATE shipsite_payments SET status = 'refunded' WHERE order_key = ?")
    .bind(orderKey)
    .run();
}

// Entitlement: one active row per buyer + project + tier. Written after the
// payment row commits; a duplicate grant is an idempotent no-op. On cancel
// the row is marked cancelled (never deleted), so a later re-subscribe
// re-activates it.
async function grantEntitlement(db, { projectId, sub, order, email, tier, status }) {
  if (!tier) return;
  const now = nowIso();
  const customerId =
    typeof sub?.customer === "string"
      ? sub.customer
      : typeof sub?.customer === "object" && sub.customer?.id
        ? sub.customer.id
        : typeof order?.customer === "string"
          ? order.customer
          : typeof order?.customer === "object" && order.customer?.id
            ? order.customer.id
            : null;
  const userEmail =
    email ||
    order?.customer_details?.email ||
    order?.metadata?.user_email ||
    sub?.metadata?.user_email ||
    null;
  if (!customerId && !userEmail) return;

  const existing = await db
    .prepare(
      `SELECT id FROM shipsite_entitlements
       WHERE project_id = ? AND tier = ?
         AND ((customer_id IS NOT NULL AND customer_id = ?)
           OR (user_email IS NOT NULL AND user_email = ?))
       LIMIT 1`
    )
    .bind(projectId, tier, customerId, userEmail)
    .first();

  if (existing) {
    await db
      .prepare("UPDATE shipsite_entitlements SET status = ?, updated_at = ? WHERE id = ?")
      .bind(status, now, existing.id)
      .run();
    return;
  }

  const id =
    "ent_" +
    Array.from(crypto.getRandomValues(new Uint8Array(8)))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  await db
    .prepare(
      `INSERT INTO shipsite_entitlements
       (id, project_id, user_sub, customer_id, user_email, tier, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      projectId,
      sub?.metadata?.user_sub || order?.metadata?.user_sub || null,
      customerId,
      userEmail,
      tier,
      status,
      now,
      now
    )
    .run();
}

export async function fulfillStripeEvent(event, env) {
  if (!event || typeof event !== "object" || typeof event.type !== "string") {
    throw new Error("invalid_event");
  }
  const db = env.DB;
  const projectId = String(env.SHIPSITE_PROJECT_ID || "");
  if (!projectId) throw new Error("project_missing");

  const type = event.type;
  const objectId = event?.data?.object?.id || event.id || "";
  const orderKey = readOrderKey(event) || objectId || type;
  const p = event?.data?.object || {};
  const sub = readSubscription(event);
  const plan = readPlan(event);
  const livemode = Boolean(event.livemode);
  const status = "processed";

  // Refund / dispute effect, keyed by refund id (never duplicated).
  if (type === "charge.refunded" || type === "charge.dispute.created") {
    const refund = readRefundObject(event);
    const refundId = refund?.id || objectId;
    if (!refundId) return { received: true };
    if (db) {
      const seen = await db
        .prepare("SELECT 1 FROM shipsite_payments WHERE event_id = ?")
        .bind(event.id)
        .first();
      if (!seen) {
        await insertPayment(db, {
          event_id: event.id,
          order_key: refundId,
          kind: type === "charge.refunded" ? "refund" : "dispute",
          project_id: projectId,
          order_id: p.metadata?.order_id || p.metadata?.shipsite_order_id || null,
          customer_id: typeof p.customer === "string" ? p.customer : p.customer?.id || null,
          user_email: p.receipt_email || p.billing_details?.email || null,
          tier: plan,
          amount_cents: typeof p.amount_refunded === "number" ? p.amount_refunded : null,
          currency: typeof p.currency === "string" ? p.currency : null,
          livemode,
          status,
          payload: JSON.stringify(p).slice(0, MAX_PAYLOAD_CHARS),
          created_at: nowIso(),
        });
        await markRefunded(db, refundId);
        const order_id = p.metadata?.order_id || p.metadata?.shipsite_order_id;
        if (order_id) await markRefunded(db, order_id);
      }
    }
    return { received: true };
  }

  // Entitlement-bearing events: checkout session completed, invoice paid
  // (recurring), subscription lifecycle.
  const entitles =
    type === "checkout.session.completed" ||
    type === "invoice.paid" ||
    type === "customer.subscription.created" ||
    type === "customer.subscription.updated" ||
    type === "customer.subscription.deleted";

  if (!entitles) {
    // Unrelated notification: acknowledged with no side effects.
    return { received: true };
  }

  if (!db) return { received: true };

  // Event-level dedupe (the two verified paths share this table).
  const already = await db
    .prepare("SELECT status FROM shipsite_payments WHERE event_id = ?")
    .bind(event.id)
    .first();
  if (already) return { received: true };

  // Business-effect dedupe: the same order / subscription granted once.
  const prior = await db
    .prepare(
      "SELECT status FROM shipsite_payments WHERE order_key = ? AND kind IN ('checkout_completed','subscription') LIMIT 1"
    )
    .bind(orderKey)
    .first();

  if (type === "customer.subscription.deleted") {
    if (prior) {
      await markProcessed(db, event.id);
      return { received: true };
    }
    await insertPayment(db, {
      event_id: event.id,
      order_key: orderKey,
      kind: "subscription",
      project_id: projectId,
      order_id: p.metadata?.order_id || null,
      customer_id: typeof p.customer === "string" ? p.customer : p.customer?.id || null,
      user_email: p.metadata?.user_email || null,
      tier: plan,
      amount_cents: null,
      currency: null,
      livemode,
      status: "cancelled",
      payload: JSON.stringify({ id: p.id, status: p.status, cancel_at_period_end: p.cancel_at_period_end }).slice(0, MAX_PAYLOAD_CHARS),
      created_at: nowIso(),
    });
    await grantEntitlement(db, {
      projectId,
      sub: p,
      order: null,
      email: p.metadata?.user_email || null,
      tier: plan,
      status: "cancelled",
    });
    return { received: true };
  }

  if (prior) {
    // Same business effect already fulfilled by an earlier event or the
    // other verified path: record this event id as seen, change nothing.
    await markProcessed(db, event.id);
    return { received: true };
  }

  const amount =
    typeof p.amount_total === "number"
      ? p.amount_total
      : typeof p.amount === "number"
        ? p.amount
        : typeof p.amount_paid === "number"
          ? p.amount_paid
          : null;

  await insertPayment(db, {
    event_id: event.id,
    order_key: orderKey,
    kind: type === "checkout.session.completed" ? "checkout_completed" : "subscription",
    project_id: projectId,
    order_id: p.metadata?.order_id || p.metadata?.shipsite_order_id || (sub?.metadata?.order_id ?? null),
    customer_id:
      typeof p.customer === "string"
        ? p.customer
        : p.customer?.id || sub?.customer || null,
    user_email:
      p.customer_details?.email || p.metadata?.user_email || p.receipt_email || null,
    tier: plan,
    amount_cents: amount,
    currency: typeof p.currency === "string" ? p.currency : typeof sub?.items?.data?.[0]?.price?.currency === "string" ? sub.items.data[0].price.currency : null,
    livemode,
    status,
    payload: JSON.stringify(p).slice(0, MAX_PAYLOAD_CHARS),
    created_at: nowIso(),
  });

  // The commit above is the gate: everything this function promises is
  // durable at this point. Grant the paid entitlement the same way, so
  // GET /api/auth/me and /api/pay/plan see the tier the buyer just paid for.
  await grantEntitlement(db, {
    projectId,
    sub,
    order: type === "checkout.session.completed" ? p : null,
    email: p.customer_details?.email || p.metadata?.user_email || p.receipt_email || null,
    tier: plan,
    status: "active",
  });
  return { received: true };
}
