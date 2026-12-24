// Offline test of POST /api/pay/relay as mounted in worker.mjs via the
// platform module handleShipsiteRelay (lib/shipsite-relay.mjs). Runs the
// Worker's real default-export fetch against a temporary signing key, with
// only the declared production vars (plus that key). No network, no real
// credentials, no Stripe calls, no orders read or written.
import nodeCrypto from "node:crypto";
import worker from "../worker.mjs";

// The module fails closed below 32 chars, so the local test key is long.
const SECRET = "test-relay-secret-local-only-0123456789abcdef";
const PROJECT = "prj_c30a80e9-25e";
const HOST = "roas-calculator.net";
const PROBE = JSON.stringify({ type: "shipsite.relay.probe", project: PROJECT, host: HOST });

function sign(secret, timestamp, rawBody) {
  return nodeCrypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`, "utf8")
    .digest("hex");
}

// Production env: exactly the declared [env.production.vars] plus the
// temporary signing key. No DB, no extra bindings invented.
const baseEnv = {
  NEXT_PUBLIC_SITE_URL: "https://prj-c30a80e9-25e-roas-calculator.shipsite-preview.dev",
  SHIPSITE_ENVIRONMENT: "production",
  SHIPSITE_PROJECT_ID: PROJECT,
  OWNER_RELAY_SECRET: SECRET,
};

function relayRequest(rawBody, opts = {}) {
  const t = opts.timestamp ?? Math.floor(Date.now() / 1000);
  const v1 = opts.v1 ?? sign(opts.secret ?? SECRET, t, rawBody);
  const header = "header" in opts ? opts.header : `t=${t},v1=${v1}`;
  const headers = {};
  if (header !== null) headers["stripe-signature"] = header;
  return new Request(`https://${HOST}/api/pay/relay`, { method: "POST", headers, body: rawBody });
}

let failures = 0;
async function check(name, promise, expectStatus, expectHeaders, expectBody) {
  try {
    const res = await promise;
    const headerOk =
      !expectHeaders ||
      Object.entries(expectHeaders).every(([k, v]) => res.headers.get(k) === v);
    let bodyOk = true;
    const text = await res.text();
    if (expectBody) {
      try {
        const payload = JSON.parse(text);
        bodyOk = Object.entries(expectBody).every(([k, v]) => payload[k] === v);
      } catch {
        bodyOk = false;
      }
    }
    const ok = res.status === expectStatus && headerOk && bodyOk;
    if (!ok) {
      failures += 1;
      console.log(`FAIL ${name}: status=${res.status} body=${text.slice(0, 120)} expected=${expectStatus}`);
    } else {
      console.log(`ok   ${name} -> ${res.status}${headerOk ? " +headers" : ""}${bodyOk ? " +body" : ""}`);
    }
    return { res, text };
  } catch (err) {
    failures += 1;
    console.log(`FAIL ${name}: threw ${err?.message ?? err}`);
  }
}

async function main() {
  const t = Math.floor(Date.now() / 1000);

  // 1. Missing / short secret: the module fails closed (503), never 200.
  await check(
    "no secret fails closed (503)",
    worker.fetch(relayRequest(PROBE), { ...baseEnv, OWNER_RELAY_SECRET: "" }),
    503,
    null,
    { error: "relay_secret_not_configured" }
  );
  await check(
    "short secret fails closed (503)",
    worker.fetch(relayRequest(PROBE), { ...baseEnv, OWNER_RELAY_SECRET: "too-short" }),
    503,
    null,
    { error: "relay_secret_not_configured" }
  );
  await check(
    "undefined secret fails closed (503)",
    worker.fetch(relayRequest(PROBE), {
      NEXT_PUBLIC_SITE_URL: baseEnv.NEXT_PUBLIC_SITE_URL,
      SHIPSITE_ENVIRONMENT: "production",
      SHIPSITE_PROJECT_ID: PROJECT,
    }),
    503,
    null,
    { error: "relay_secret_not_configured" }
  );

  // 2. Exact signed probe: 204 with the request host echoed.
  await check("valid probe -> 204 + relay host header", worker.fetch(relayRequest(PROBE), baseEnv), 204, {
    "x-shipsite-relay-host": HOST,
  });

  // 3/4. Probe mismatches: wrong host and wrong project -> 403.
  await check(
    "wrong host -> 403",
    worker.fetch(
      relayRequest(JSON.stringify({ type: "shipsite.relay.probe", project: PROJECT, host: "evil.example.com" })),
      baseEnv
    ),
    403,
    null,
    { error: "probe_mismatch" }
  );
  await check(
    "wrong project -> 403",
    worker.fetch(
      relayRequest(JSON.stringify({ type: "shipsite.relay.probe", project: "prj_other-site", host: HOST })),
      baseEnv
    ),
    403,
    null,
    { error: "probe_mismatch" }
  );

  // 5. Signature negatives: bad mac, other key, stale timestamp, malformed.
  await check("wrong signature -> 401", worker.fetch(relayRequest(PROBE, { v1: "0".repeat(64) }), baseEnv), 401, null, {
    error: "invalid_signature",
  });
  await check("signature from other key -> 401", worker.fetch(relayRequest(PROBE, { secret: "not-the-secret" }), baseEnv), 401);
  await check("stale timestamp -> 401", worker.fetch(relayRequest(PROBE, { timestamp: t - 3600 }), baseEnv), 401);
  await check("malformed signature header -> 401", worker.fetch(relayRequest(PROBE, { header: "garbage" }), baseEnv), 401);
  await check("missing signature header -> 401", worker.fetch(relayRequest(PROBE, { header: null }), baseEnv), 401);

  // 6. GET -> 405 method_not_allowed.
  await check(
    "GET -> 405",
    worker.fetch(new Request(`https://${HOST}/api/pay/relay`, { method: "GET" }), baseEnv),
    405,
    null,
    { error: "method_not_allowed" }
  );

  // 7. Signed non-probe event, test mode: rejected (livemode_required).
  const testEvent = JSON.stringify({
    id: "evt_Aa1",
    livemode: false,
    type: "checkout.session.completed",
    data: { object: { metadata: { shipsite_project_id: PROJECT } } },
  });
  await check("test-mode event -> 400 livemode_required", worker.fetch(relayRequest(testEvent), baseEnv), 400, null, {
    error: "livemode_required",
  });

  // 8. Signed non-probe event without a valid id -> 400, never fulfilled.
  const noId = JSON.stringify({
    livemode: true,
    type: "checkout.session.completed",
    data: { object: { metadata: { shipsite_project_id: PROJECT } } },
  });
  await check("event without id -> 400", worker.fetch(relayRequest(noId), baseEnv), 400, null, {
    error: "event_id_invalid",
  });

  // 9. Foreign project tag on a real event -> 403, no fulfillment.
  const foreign = JSON.stringify({
    id: "evt_Bb2",
    livemode: true,
    type: "checkout.session.completed",
    data: { object: { metadata: { shipsite_project_id: "prj_other-site" } } },
  });
  await check("foreign project tag -> 403", worker.fetch(relayRequest(foreign), baseEnv), 403, null, {
    error: "project_mismatch",
  });

  // 10. Valid livemode event, this project: fulfillment reaches the shared
  // fulfillStripeEvent — with no DB binding the module fails closed 503
  // (relay_db_missing) rather than acknowledging without writes.
  const realEvent = JSON.stringify({
    id: "evt_Cc3",
    livemode: true,
    type: "checkout.session.completed",
    data: { object: { metadata: { shipsite_project_id: PROJECT } } },
  });
  await check("valid event without DB -> 503 (no silent ack)", worker.fetch(relayRequest(realEvent), baseEnv), 503, null, {
    error: "relay_db_missing",
  });

  // 11. Other /api routes are not claimed by the mount: the site's own
  // handlers still answer them (here: webhook without signature -> 503 webhook_unavailable
  // family (503 webhook_unavailable), never the relay module's answers).
  const hook = await worker.fetch(
    new Request(`https://${HOST}/api/pay/webhook`, { method: "POST", body: "{}" }),
    baseEnv
  );
  if (hook.status === 503) {
    console.log(`ok   /api/pay/webhook still the site's own handler -> ${hook.status}`);
  } else {
    failures += 1;
    console.log(`FAIL /api/pay/webhook shadowed by mount: status=${hook.status}`);
  }

  if (failures > 0) {
    console.log(`\n${failures} failure(s)`);
    process.exit(1);
  }
  console.log("\nAll offline relay checks passed.");
}

await main();
