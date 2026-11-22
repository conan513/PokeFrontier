import WebSocket from "ws";
import assert from "assert";

const baseUrl = process.env.BASE_URL || "http://127.0.0.1:8090";
const wsUrl = baseUrl.replace(/^http/, "ws") + "/ws?region=world-kanto&n=1";

async function post(path, body, token) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json() };
}

async function get(path, token) {
  const res = await fetch(`${baseUrl}${path}`, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
  return { status: res.status, body: await res.json() };
}

async function patch(path, body, token) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: "PATCH",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json() };
}

async function runTests() {
  console.log("=== Testing Phase 5: Administration, GM Tools & Security ===");

  const adminName = process.env.ADMIN_TEST_USERNAME;
  const adminPassword = process.env.ADMIN_TEST_PASSWORD;
  assert(adminName && adminPassword, "Set ADMIN_TEST_USERNAME and ADMIN_TEST_PASSWORD to an explicitly provisioned staff account");
  const player1Name = "p1_" + Date.now();

  // 1. Log in as a pre-provisioned admin and register a player
  const regAdmin = await post("/api/login", { username: adminName, password: adminPassword });
  assert.strictEqual(regAdmin.status, 200);
  const adminToken = regAdmin.body.token;

  const regP1 = await post("/api/register", { username: player1Name, password: "password123" });
  assert.strictEqual(regP1.status, 200);
  const p1Token = regP1.body.token;

  // Make admin an admin role
  const adminCharRes = await post("/api/characters", { name: "AdminChar" }, adminToken);
  const adminChar = adminCharRes.body;
  const charP1Res = await post("/api/characters", { name: "Player1Char" }, p1Token);
  const charP1 = charP1Res.body;

  // 2. Test PATCH /api/characters/:id (rename)
  const renameRes = await patch(`/api/characters/${charP1.id}`, { name: "RenamedHero" }, p1Token);
  assert.strictEqual(renameRes.status, 200);
  assert.strictEqual(renameRes.body.name, "RenamedHero");
  console.log("✓ Character rename (PATCH) succeeded");

  // 3. Test /api/mail, /api/claim, /api/rp
  const mailRes = await get(`/api/mail?char=${charP1.id}`, p1Token);
  assert.strictEqual(mailRes.status, 200);
  assert.strictEqual(mailRes.body.ok, true);

  const claimRes = await post("/api/claim", { char: charP1.id, rev: 1 }, p1Token);
  assert.strictEqual(claimRes.status, 200);
  assert.strictEqual(claimRes.body.ok, true);

  const rpRes = await get("/api/rp", p1Token);
  assert.strictEqual(rpRes.status, 200);
  assert.strictEqual(rpRes.body.ok, true);
  console.log("✓ Mail, Claim, and RP endpoints succeeded");

  // 4. Test WebSocket connections with Admin and Player
  const wsAdmin = new WebSocket(`${wsUrl}&c=${adminChar.id}`, ["v6", `key.${adminToken}`]);
  const wsP1 = new WebSocket(`${wsUrl}&c=${charP1.id}`, ["v6", `key.${p1Token}`]);

  await Promise.all([
    new Promise(resolve => wsAdmin.on("open", resolve)),
    new Promise(resolve => wsP1.on("open", resolve)),
  ]);

  let p1GotAnnouncement = false;
  let p1GotSummon = false;
  let p1GotMute = false;

  wsP1.on("message", (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      if (msg.t === "sys" && msg.text?.includes("[ANNOUNCEMENT]")) {
        p1GotAnnouncement = true;
      }
      if (msg.t === "staff" && msg.op === "go") {
        p1GotSummon = true;
      }
      if (msg.t === "sys" && msg.text?.includes("muted")) {
        p1GotMute = true;
      }
    } catch {}
  });

  // Admin gives itself roles via /role command
  wsAdmin.send(JSON.stringify({ t: "chat", text: `/role ${adminName} admin` }));
  await new Promise(r => setTimeout(r, 200));

  // Admin tests /announce
  wsAdmin.send(JSON.stringify({ t: "chat", text: "/announce Server update in 10 minutes!" }));
  await new Promise(r => setTimeout(r, 200));
  assert.strictEqual(p1GotAnnouncement, true, "Player should receive admin announcement");
  console.log("✓ Admin /announce relayed to room");

  // Admin tests /summon
  wsAdmin.send(JSON.stringify({ t: "chat", text: `/summon ${player1Name}` }));
  await new Promise(r => setTimeout(r, 200));
  assert.strictEqual(p1GotSummon, true, "Player should receive staff summon");
  console.log("✓ Admin /summon relayed to target player");

  // 5. Test REST /api/staff/reach
  const reachRes = await post("/api/staff/reach", {
    act: "mute",
    account: player1Name,
    min: 5,
  }, adminToken);
  assert.strictEqual(reachRes.status, 200);
  assert.strictEqual(reachRes.body.ok, true);
  await new Promise(r => setTimeout(r, 200));
  assert.strictEqual(p1GotMute, true, "Player should be notified of mute");
  console.log("✓ REST /api/staff/reach (mute) succeeded");

  // Player tries to chat while muted
  let p1MuteWarning = false;
  const p1MsgHandler = (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      if (msg.t === "sys" && msg.text?.includes("currently muted")) {
        p1MuteWarning = true;
      }
    } catch {}
  };
  wsP1.on("message", p1MsgHandler);
  wsP1.send(JSON.stringify({ t: "chat", text: "Hello everyone!" }));
  await new Promise(r => setTimeout(r, 200));
  assert.strictEqual(p1MuteWarning, true, "Player should be blocked from public chat while muted");
  console.log("✓ Anti-spam mute enforcement verified");

  // 6. Test /api/mod/ban
  const banRes = await post("/api/mod/ban", {
    user: player1Name,
    days: 1,
    reason: "Rule testing",
  }, adminToken);
  assert.strictEqual(banRes.status, 200);
  assert.strictEqual(banRes.body.ok, true);

  // Player login should now be rejected (403)
  const bannedLogin = await post("/api/login", { username: player1Name, password: "password123" });
  assert.strictEqual(bannedLogin.status, 403);
  console.log("✓ /api/mod/ban and suspension rejection verified");

  wsAdmin.close();
  wsP1.close();

  console.log("=== ALL PHASE 5 TESTS PASSED SUCCESSFULLY! ===");
  process.exit(0);
}

runTests().catch(err => {
  console.error("Test failed:", err);
  process.exit(1);
});
