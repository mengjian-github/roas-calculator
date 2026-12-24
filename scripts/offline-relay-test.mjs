// Offline test of the real POST /api/pay/relay handler in worker.mjs.
// Runs the Worker's actual default-export fetch against a temporary signing
// key, with only the declared production vars (plus that key). No network,
// no real credentials, no Stripe calls, no orders read or written.
import nodeCrypto from "node:crypto";
import worker from "../worker.mjs";

const SECRET = "test-relay-secret-local-only";
const BODY = JSON.stringify({
  type: "shipsite.relay.probe",
  project: "prj_c30a80e9-25e",
  host: "roas-calculator.net",
});

function sign(secret, timestamp, rawBody) {
  return nodeCrypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`, "utf8")
    .digest("hex");
}

// Production env: exactly the declared [env.production.vars] plus the
// temporary signing key. No DB, no extra bindings invented.
const baseEnv = {
  NEXT_PUBLIC_SITE_URL:
    "https://prj-c30a80e9-25e-roas-calculator.shipsite-preview.dev",
  SHIPSITE_ENVIRONMENT: "production",
  SHIPSITE_PROJECT_ID: "prj_c30a80e9-25e",
  OWNER_RELAY_SECRET: SECRET,
};

function relayRequest(rawBody, opts = {}) {
  const t = opts.timestamp ?? Math.floor(Date.now() / 1000);
  const v1 = opts.v1 ?? sign(opts.secret ?? SECRET, t, rawBody);
  const header = "header" in opts ? opts.header : `t=${t},v1=${v1}`;
  const headers = {};
  if (header !== null) headers["stripe-signature"] = header;
  return new Request("https://roas-calculator.net/api/pay/relay", {
    method: "POST",
    headers,
    body: rawBody,
  });
}

let failures = 0;
async function check(name, promise, expectStatus, expectHeaders) {
  try {
    const res = await promise;
    const headerOk =
      !expectHeaders ||
      Object.entries(expectHeaders).every(
        ([k, v]) => res.headers.get(k) === v
      );
    const ok = res.status === expectStatus && headerOk;
    if (!ok) {
      failures += 1;
      console.log(
        `FAIL ${name}: status=${res.status} host-header=${res.headers.get(
          "x-shipsite-relay-host"
        )} expected=${expectStatus}`
      );
    } else {
      console.log(`ok   ${name} -> ${res.status}${headerOk ? " +headers" : ""}`);
    }
    return res;
  } catch (err) {
    failures += 1;
    console.log(`FAIL ${name}: threw ${err?.message ?? err}`);
  }
}

async function main() {
  const t = Math.floor(Date.now() / 1000);

  // 1. Missing secret: fail closed.
  await check(
    "no secret fails closed (503)",
    worker.fetch(relayRequest(BODY), { ...baseEnv, OWNER_RELAY_SECRET: "" }),
    503
  );
  await check(
    "undefined secret fails closed (503)",
    worker.fetch(relayRequest(BODY), {
      NEXT_PUBLIC_SITE_URL: baseEnv.NEXT_PUBLIC_SITE_URL,
      SHIPSITE_ENVIRONMENT: "production",
      SHIPSITE_PROJECT_ID: baseEnv.SHIPSITE_PROJECT_ID,
    }),
    503
  );

  // 2. Exact signed probe: 204 with the configured host echoed.
  await check(
    "valid probe -> 204 + relay host header",
    worker.fetch(relayRequest(BODY), baseEnv),
    204,
    { "x-shipsite-relay-host": "roas-calculator.net" }
  );

  // 3. Wrong host (re-signed with everything else identical): 403.
  const wrongHostBody = JSON.stringify({
    type: "shipsite.relay.probe",
    project: "prj_c30a80e9-25e",
    host: "evil.example.com",
  });
  await check(
    "wrong host -> 403",
    worker.fetch(relayRequest(wrongHostBody), baseEnv),
    403
  );

  // 4. Wrong project (re-signed): 403.
  const wrongProjectBody = JSON.stringify({
    type: "shipsite.relay.probe",
    project: "prj_other-site",
    host: "roas-calculator.net",
  });
  await check(
    "wrong project -> 403",
    worker.fetch(relayRequest(wrongProjectBody), baseEnv),
    403
  );

  // 5. Wrong signature -> 401 (fresh timestamp, bad mac).
  await check(
    "wrong signature -> 401",
    worker.fetch(
      relayRequest(BODY, { v1: "0".repeat(64) }),
      baseEnv
    ),
    401
  );
  // Signed with a different key entirely.
  await check(
    "signature from other key -> 401",
    worker.fetch(relayRequest(BODY, { secret: "not-the-secret" }), baseEnv),
    401
  );

  // 6. Stale timestamp (validly signed) -> 400.
  await check(
    "stale timestamp -> 400",
    worker.fetch(relayRequest(BODY, { timestamp: t - 3600 }), baseEnv),
    400
  );

  // 7. Malformed signature header -> 400.
  await check(
    "malformed signature -> 400",
    worker.fetch(relayRequest(BODY, { header: "garbage" }), baseEnv),
    400
  );
  await check(
    "missing signature header -> 400",
    worker.fetch(relayRequest(BODY, { header: null }), baseEnv),
    400
  );

  // 8. Signed real event without an id -> 400 (never fulfilled).
  const noIdBody = JSON.stringify({
    type: "checkout.session.completed",
    project: "prj_c30a80e9-25e",
  });
  await check(
    "signed real event without id -> 400",
    worker.fetch(relayRequest(noIdBody), baseEnv),
    400
  );

  // 9. Signed real event with id: acknowledged with no grant, no writes.
  const withIdBody = JSON.stringify({
    id: "evt_test_1",
    type: "checkout.session.completed",
  });
  const res = await worker.fetch(relayRequest(withIdBody), baseEnv);
  const payload = await res.json();
  if (
    res.status === 200 &&
    payload.ok === true &&
    payload.granted === false &&
    payload.id === "evt_test_1"
  ) {
    console.log("ok   real event with id -> 200, granted=false, no side effects");
  } else {
    failures += 1;
    console.log(`FAIL real event with id: ${res.status} ${JSON.stringify(payload)}`);
  }

  // 10. The probe never touches business data: no DB binding exists in the
  // env above, and the probe path performs no reads or writes (a D1 use
  // would throw on `undefined.prepare`). It already returned 204 above.

  if (failures > 0) {
    console.log(`\n${failures} failure(s)`);
    process.exit(1);
  }
  console.log("\nAll offline relay checks passed.");
}

await main();
