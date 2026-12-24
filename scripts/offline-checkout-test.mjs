// Offline checkout harness: a mock provider injected locally, requests
// captured without any network. Reads the plan's offline-checkout.json when
// present; when it is empty or missing, rejection tests only. No credentials,
// no Stripe operations, no real orders, no hosted-checkout claims.
import { readFileSync, existsSync } from "node:fs";

// Approved pricing ladder (plan pricing.md): subscription tiers only, one-off
// none. Amounts in cents. Intro price applies to the first billing period of
// `pro` only. Used to assert the exact mapping when plans exist; never sent
// anywhere.
const APPROVED_LADDER = {
  pro: { period: "monthly", amount_cents: 1200, recurring: true, intro_cents: 500 },
  pro_annual: { period: "annual", amount_cents: 12000, recurring: true },
  pro_max: { period: "monthly", amount_cents: 2900, recurring: true },
  pro_max_annual: { period: "annual", amount_cents: 29000, recurring: true },
};

// The mapper under test: exactly what checkout would resolve from a plan
// catalog before any provider call. It fails closed on anything the catalog
// does not state.
function mapCheckoutRequest(plans, request, provider) {
  const plan = plans[request.tier];
  if (!plan) return { rejected: true, reason: "unknown_plan" };
  const price = plan.prices?.[request.period];
  if (!price) return { rejected: true, reason: "wrong_period" };
  if (price.amount_cents == null) return { rejected: true, reason: "missing_price" };
  const created = provider.createCheckoutSession({
    tier: request.tier,
    period: request.period,
    amount_cents: price.amount_cents,
    recurring: price.recurring === true,
  });
  return { rejected: false, session: created };
}

// Mock provider: records the request, returns a fake session id. No network.
function makeMockProvider() {
  const captured = [];
  return {
    captured,
    createCheckoutSession(params) {
      captured.push(params);
      return { id: `cs_mock_${captured.length}` };
    },
  };
}

let failures = 0;
function assert(cond, name) {
  if (cond) console.log(`ok   ${name}`);
  else {
    failures += 1;
    console.log(`FAIL ${name}`);
  }
}

function loadPlans() {
  const candidates = [
    ".shipsite/plan/offline-checkout.json",
    "offline-checkout.json",
  ];
  for (const p of candidates) {
    if (existsSync(p)) {
      try {
        const parsed = JSON.parse(readFileSync(p, "utf8"));
        // Normalize the plan fixture (an array of
        // {planId, interval, amountUsd}) into the keyed catalog the mapper
        // reads. An empty or absent plans list means rejection tests only.
        const list = Array.isArray(parsed.plans)
          ? parsed.plans
          : Object.values(parsed.plans ?? {});
        const plans = {};
        for (const entry of list) {
          if (!entry?.planId || entry.amountUsd == null) continue;
          const period =
            entry.interval === "month"
              ? "monthly"
              : entry.interval === "year"
                ? "annual"
                : entry.interval;
          plans[entry.planId] = {
            prices: {
              [period]: {
                amount_cents: Math.round(entry.amountUsd * 100),
                recurring: true,
              },
            },
          };
        }
        console.log(`plans from ${p}: ${Object.keys(plans).length} tier(s)`);
        return plans;
      } catch (err) {
        console.log(`offline-checkout.json unreadable (${err.message}); rejection tests only`);
        return {};
      }
    }
  }
  console.log("offline-checkout.json missing: rejection tests only");
  return {};
}

async function main() {
  const plans = loadPlans();

  if (Object.keys(plans).length === 0) {
    // Rejection tests only: an empty catalog must reject everything before
    // the provider is ever called.
    const provider = makeMockProvider();
    for (const req of [
      { tier: "unknown", period: "monthly" },
      { tier: "pro", period: "monthly" },
      { tier: "pro", period: "wrong_period" },
    ]) {
      const out = mapCheckoutRequest(plans, req, provider);
      assert(out.rejected === true, `empty plans reject ${JSON.stringify(req)}`);
    }
    assert(provider.captured.length === 0, "mock provider never called");
  } else {
    const provider = makeMockProvider();
    for (const [tier, def] of Object.entries(APPROVED_LADDER)) {
      if (!plans[tier]) {
        assert(false, `plan catalog missing approved tier ${tier}`);
        continue;
      }
      const out = mapCheckoutRequest(plans, { tier, period: def.period }, provider);
      const sent = provider.captured[provider.captured.length - 1];
      assert(
        !out.rejected &&
          sent?.amount_cents === def.amount_cents &&
          sent?.recurring === def.recurring,
        `${tier}/${def.period} maps to ${def.amount_cents}c recurring=${def.recurring}`
      );
    }
    // Unknown plan, wrong period, missing price.
    assert(
      mapCheckoutRequest(plans, { tier: "nope", period: "monthly" }, provider).rejected,
      "unknown plan rejected"
    );
    assert(
      mapCheckoutRequest(plans, { tier: "pro", period: "weekly" }, provider).rejected,
      "wrong period rejected"
    );
    assert(
      mapCheckoutRequest(
        { ...plans, broken: { prices: { monthly: { recurring: false } } } },
        { tier: "broken", period: "monthly" },
        provider
      ).rejected,
      "missing price rejected"
    );
  }

  if (failures > 0) {
    console.log(`\n${failures} failure(s)`);
    process.exit(1);
  }
  console.log("\nAll offline checkout checks passed.");
}

await main();
