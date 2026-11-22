import assert from "node:assert";
import WebSocket from "ws";

const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:8082";
const WS_URL = BASE_URL.replace(/^http/, "ws");

async function run() {
  console.log("=== Testing Dig / Quarry / Rock Breaking Full Protocol ===");

  const user = `p_dig_${Date.now()}`;
  const pass = "password123";

  const reg = await (await fetch(`${BASE_URL}/api/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: user, password: pass }),
  })).json();

  const char = await (await fetch(`${BASE_URL}/api/characters`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${reg.token}` },
    body: JSON.stringify({ name: "MinerHero", starter: "Geodude" }),
  })).json();

  const region = "world-kanto";
  const channel = 1;
  const ws = new WebSocket(`${WS_URL}/ws?region=${region}&n=${channel}&c=${char.id}`, ["pmp", `key.${reg.token}`]);

  const received = [];
  ws.on("message", (data) => {
    try { received.push(JSON.parse(data.toString())); } catch {}
  });

  await new Promise(res => ws.once("open", res));
  await new Promise(r => setTimeout(r, 500));

  // 1. Send start mining
  const siteId = "kanto_quarry_rock_42";
  ws.send(JSON.stringify({ t: "dig", op: "start", id: siteId }));

  await new Promise(r => setTimeout(r, 300));
  const siteStarted = received.find(m => m.t === "dig" && m.op === "site" && Array.isArray(m.s) && m.s[0] === siteId && m.s[1] === 0);
  assert.ok(siteStarted, "Server should reply with dig op: site claiming ownership");
  assert.strictEqual(siteStarted.s[0], siteId);
  console.log("✓ Quarry start acknowledged with site claim:", siteStarted);

  // 2. Hit 1
  ws.send(JSON.stringify({ t: "dig", op: "hit", id: siteId }));
  await new Promise(r => setTimeout(r, 300));
  const hit1 = received.find(m => m.t === "dig" && m.op === "hit" && m.id === siteId && m.n === 1);
  assert.ok(hit1, "Server should send hit 1/3");
  console.log("✓ Hit 1/3 verified:", hit1);

  // 3. Hit 2
  ws.send(JSON.stringify({ t: "dig", op: "hit", id: siteId }));
  await new Promise(r => setTimeout(r, 300));
  const hit2 = received.find(m => m.t === "dig" && m.op === "hit" && m.id === siteId && m.n === 2);
  assert.ok(hit2, "Server should send hit 2/3");
  console.log("✓ Hit 2/3 verified:", hit2);

  // 4. Hit 3 (Break and loot)
  ws.send(JSON.stringify({ t: "dig", op: "hit", id: siteId }));
  await new Promise(r => setTimeout(r, 400));
  const hit3 = received.find(m => m.t === "dig" && m.op === "hit" && m.id === siteId && m.n === 3);
  assert.ok(hit3, "Server should send hit 3/3");

  const found = received.find(m => m.t === "dig" && m.op === "found" && m.id === siteId);
  assert.ok(found, "Server should award found item");
  assert.ok(found.item, "Found item must have a valid key");
  console.log("✓ Rock broke! Item found:", found);

  const settled = received.find(m => m.t === "settled" && m.delta && m.delta.items && m.delta.items[found.item]);
  assert.ok(settled, "Settled message should grant item to inventory bag");
  console.log("✓ Inventory bag settled item granted:", settled);

  const crumbled = received.find(m => m.t === "dig" && m.op === "site" && Array.isArray(m.s) && m.s[0] === siteId && m.s[1] > 0);
  assert.ok(crumbled, "Site should crumble with respawn timer");
  console.log("✓ Site crumbled with respawn timer:", crumbled);

  ws.close();
  console.log("=== ALL DIG & QUARRY TESTS PASSED! ===");
}

run().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
