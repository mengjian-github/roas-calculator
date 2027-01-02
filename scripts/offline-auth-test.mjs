// Offline test of the site's own session routes against the shipsite_sessions
// table written by the platform auth module (lib/shipsite-auth.mjs):
// GET  /api/auth/me    -> {signedIn, user:{email,name,picture}, plan, subscription} or 401 {signedIn:false}
// POST /api/auth/logout -> deletes the row, clears both cookies, 303 to / for
//                          browser navigation, JSON for fetch.
// Runs worker.fetch with an in-memory D1 mock; no network, no credentials.
import nodeCrypto from "node:crypto";
import worker from "../worker.mjs";

const sha256hex = (s) => nodeCrypto.createHash("sha256").update(s, "utf8").digest("hex");
const TOKEN = "session-token-for-offline-test";
const TOKEN_HASH = sha256hex(TOKEN);

const SESSIONS = [
  {
    id: "ses_live1",
    token_hash: TOKEN_HASH,
    user_sub: "sub_user_1",
    user_email: "owner@example.com",
    expires_at: new Date(Date.now() + 3600_000).toISOString(),
  },
  {
    // Expired row: must never authenticate.
    id: "ses_expired",
    token_hash: sha256hex("expired-token"),
    user_sub: "sub_user_2",
    user_email: "old@example.com",
    expires_at: new Date(Date.now() - 1000).toISOString(),
  },
];
const IDENTITIES = [
  {
    sub: "google-oauth2|111",
    user_sub: "sub_user_1",
    email: "owner@example.com",
    name: "Site Owner",
    picture: "https://example.com/a.png",
  },
];
const ENTITLEMENTS = [
  {
    id: "ent_1",
    project_id: "prj_c30a80e9-25e",
    user_sub: "sub_user_1",
    user_email: "owner@example.com",
    tier: "pro",
    status: "active",
    updated_at: 1,
  },
  {
    id: "ent_2",
    project_id: "prj_c30a80e9-25e",
    user_sub: "sub_user_2",
    user_email: "old@example.com",
    tier: "starter",
    status: "cancelled",
    updated_at: 1,
  },
];

function store(tbl) {
  return tbl === "sessions" ? SESSIONS : tbl === "identities" ? IDENTITIES : ENTITLEMENTS;
}

// Minimal D1 mock covering exactly the SQL worker.mjs runs for these routes.
const db = {
  prepare(sql) {
    const q = sql.replace(/\s+/g, " ").trim();
    return {
      bind(...vals) {
        const exec = () => {
          if (/^SELECT (.+) FROM shipsite_sessions/i.test(q)) {
            const cols = q.match(/^SELECT (.+?) FROM/i)[1].split(",").map((c) => c.trim());
            const tokenHash = vals[cols.indexOf("token_hash") >= 0 ? vals.findIndex((_, i) => q.split(", ").map((c) => c.trim())[i] === "token_hash") || 0 : 0];
            // simpler: token_hash is bound by position of ? in SELECT list order
            void tokenHash;
            const row = SESSIONS.find((s) => s.token_hash === vals[0]);
            if (!row) return { results: [] };
            return { results: [Object.fromEntries(cols.map((c, i) => [c, row[c] ?? vals[i]]))] };
          }
          if (/FROM shipsite_auth_identities/i.test(q)) {
            const cols = q.match(/^SELECT (.+?) FROM/i)[1].split(",").map((c) => c.trim());
            const row = IDENTITIES.find((i) => i.user_sub === vals[0]);
            if (!row) return { results: [] };
            return { results: [Object.fromEntries(cols.map((c) => [c, row[c]]))] };
          }
          if (/FROM shipsite_entitlements/i.test(q)) {
            const [projectId, userSub, userEmail] = vals;
            const candidates = ENTITLEMENTS.filter(
              (e) => e.project_id === projectId && e.status === "active" && (e.user_sub === userSub || e.user_email === userEmail)
            );
            return { results: candidates.length ? [candidates[0]] : [] };
          }
          if (/^DELETE FROM shipsite_sessions/i.test(q)) {
            const before = SESSIONS.length;
            for (let i = SESSIONS.length - 1; i >= 0; i -= 1) if (SESSIONS[i].id === vals[0]) SESSIONS.splice(i, 1);
            return { results: [], meta: { changes: before - SESSIONS.length } };
          }
          throw new Error("unexpected sql in offline auth test: " + q);
        };
        return {
          async first(_col) {
            const r = exec();
            void _col;
            return r.results[0] ?? null;
          },
          async run() {
            return exec();
          },
          async all() {
            return exec();
          },
        };
      },
    };
  },
};

const env = {
  SHIPSITE_PROJECT_ID: "prj_c30a80e9-25e",
  SHIPSITE_ENVIRONMENT: "production",
  // No Google/Stripe secrets: sign-in start and checkout stay closed offline;
  // these routes need none of them.
  DB: db,
};

let failures = 0;
function expect(name, cond, detail = "") {
  if (cond) console.log(`ok   ${name}`);
  else {
    failures += 1;
    console.log(`FAIL ${name}${detail ? `: ${detail}` : ""}`);
  }
}

const cookie = `shipsite_session=${TOKEN}`;

async function main() {
  // 1. Signed-out -> 401 {"signedIn":false}
  const me0 = await worker.fetch(new Request("https://roas-calculator.net/api/auth/me"), env);
  const body0 = await me0.json();
  expect("me without cookie -> 401 signedIn:false", me0.status === 401 && body0.signedIn === false);

  // 2. Unknown/expired token -> 401
  const meExp = await worker.fetch(
    new Request("https://roas-calculator.net/api/auth/me", { headers: { cookie: "shipsite_session=expired-token" } }),
    env
  );
  expect("me with expired token -> 401", meExp.status === 401);

  // 3. Valid session row -> signed in, user fields, plan + subscription.
  const me1 = await worker.fetch(
    new Request("https://roas-calculator.net/api/auth/me", { headers: { cookie } }),
    env
  );
  const body1 = await me1.json();
  expect(
    "me with standard session row -> signed in with user+plan+subscription",
    me1.status === 200 &&
      body1.signedIn === true &&
      body1.user?.email === "owner@example.com" &&
      body1.user?.name === "Site Owner" &&
      body1.user?.picture === "https://example.com/a.png" &&
      body1.plan === "pro" &&
      body1.subscription === true,
    JSON.stringify(body1)
  );

  // 4. Free tier (no active entitlement row) -> plan free, subscription false.
  ENTITLEMENTS.splice(0, 1);
  const me2 = await worker.fetch(
    new Request("https://roas-calculator.net/api/auth/me", { headers: { cookie } }),
    env
  );
  const body2 = await me2.json();
  expect(
    "me without entitlement -> plan free, subscription false",
    me2.status === 200 && body2.plan === "free" && body2.subscription === false,
    JSON.stringify(body2)
  );

  // 5. Logout via fetch: JSON, session row deleted, both cookies cleared.
  const out1 = await worker.fetch(
    new Request("https://roas-calculator.net/api/auth/logout", { method: "POST", headers: { cookie } }),
    env
  );
  const setCookie1 = out1.headers.get("set-cookie") || "";
  expect(
    "logout fetch -> JSON signedIn:false, row revoked, cookies cleared",
    out1.status === 200 &&
      (await out1.json()).signedIn === false &&
      SESSIONS.length === 1 &&
      setCookie1.includes("shipsite_session=") &&
      setCookie1.includes("shipsite_session_hint=") &&
      /shipsite_session=;/.test(setCookie1),
    `status=${out1.status} rows=${SESSIONS.length} set-cookie=${setCookie1}`
  );

  // 6. Logout via browser navigation: 303 to /, cookies cleared.
  SESSIONS.push({ id: "ses_live2", token_hash: sha256hex("t2"), user_sub: "sub_user_1", user_email: "owner@example.com", expires_at: new Date(Date.now() + 3600_000).toISOString() });
  const out2 = await worker.fetch(
    new Request("https://roas-calculator.net/api/auth/logout", {
      method: "POST",
      headers: { cookie: "shipsite_session=t2", accept: "text/html", "sec-fetch-dest": "document" },
    }),
    env
  );
  expect(
    "logout navigation -> 303 to / with cleared cookies",
    out2.status === 303 && out2.headers.get("location") === "/" && (out2.headers.get("set-cookie") || "").includes("shipsite_hint=") === false && (out2.headers.get("set-cookie") || "").includes("shipsite_session_hint="),
    `status=${out2.status} location=${out2.headers.get("location")}`
  );

  // 7. Revoked row no longer authenticates.
  const me3 = await worker.fetch(
    new Request("https://roas-calculator.net/api/auth/me", { headers: { cookie: "shipsite_session=t2" } }),
    env
  );
  expect("me after logout -> 401", me3.status === 401);

  // 8. No DB binding: fail closed, not a crash.
  const me4 = await worker.fetch(new Request("https://roas-calculator.net/api/auth/me"), { ...env, DB: undefined });
  expect("me without DB -> 401 signedIn:false (fail closed)", me4.status === 401);

  // 9. Same entitlement on another device: a second session token bound to a
  //    different device sub but the same verified email still resolves the
  //    paid plan server-side (matched by user_email, never by a return URL).
  ENTITLEMENTS.push({
    id: "ent_restore",
    project_id: "prj_c30a80e9-25e",
    user_sub: "sub_device_a",
    user_email: "owner@example.com",
    tier: "pro",
    status: "active",
    updated_at: 2,
  });
  IDENTITIES.push({
    sub: "google-oauth2|222",
    user_sub: "sub_device_b",
    email: "owner@example.com",
    name: "Site Owner",
    picture: "https://example.com/b.png",
  });
  SESSIONS.push({
    id: "ses_device_b",
    token_hash: sha256hex("device-b-token"),
    user_sub: "sub_device_b",
    user_email: "owner@example.com",
    expires_at: new Date(Date.now() + 3600_000).toISOString(),
  });
  const me5 = await worker.fetch(
    new Request("https://roas-calculator.net/api/auth/me", { headers: { cookie: "shipsite_session=device-b-token" } }),
    env
  );
  const body5 = await me5.json();
  expect(
    "second device session with same email -> same paid entitlement",
    me5.status === 200 && body5.signedIn === true && body5.plan === "pro" && body5.subscription === true,
    JSON.stringify(body5)
  );

  if (failures > 0) {
    console.log(`\n${failures} failure(s)`);
    process.exit(1);
  }
  console.log("\nAll offline session checks passed.");
}

await main();
