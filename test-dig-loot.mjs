import assert from "node:assert";
import WebSocket from "ws";
import fs from "node:fs";

const validItems = JSON.parse(fs.readFileSync("./data/item-sale.json", "utf-8"));
const PORT = 8089;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const WS_URL = `ws://127.0.0.1:${PORT}`;

process.env.PORT = String(PORT);
import("./server.js");

await new Promise(r => setTimeout(r, 600));

async function testAllLoot() {
  console.log("=== Testing Dig & Quarry Loot Systems ===");

  const user = `loot_user_${Date.now()}`;
  const pass = "secret123";

  const regRes = await fetch(`${BASE_URL}/api/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: user, password: pass }),
  });
  const reg = await regRes.json();

  const charRes = await fetch(`${BASE_URL}/api/characters`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${reg.token}` },
    body: JSON.stringify({ name: "Collector", starter: "Bulbasaur" }),
  });
  const char = await charRes.json();

  const testSites = [
    { id: "w_oak_tree_1", expectedKind: "chop" },
    { id: "q_granite_rock_1", expectedKind: "quarry" },
    { id: "e_ancient_boulder_1", expectedKind: "excavate" },
    { id: "k_cracked_wall_1", expectedKind: "smash" },
    { id: "d_ground_mound_1", expectedKind: "dig" },
  ];

  for (const site of testSites) {
    const ws = new WebSocket(`${WS_URL}/ws?region=world-kanto&n=1&c=${char.id}`, ["pmp", `key.${reg.token}`]);
    const received = [];
    ws.on("message", (data) => {
      try { received.push(JSON.parse(data.toString())); } catch {}
    });

    await new Promise(res => ws.once("open", res));
    await new Promise(r => setTimeout(r, 200));

    // Start
    ws.send(JSON.stringify({ t: "dig", op: "start", id: site.id }));
    await new Promise(r => setTimeout(r, 100));

    // Hit 1, 2, 3
    ws.send(JSON.stringify({ t: "dig", op: "hit", id: site.id }));
    await new Promise(r => setTimeout(r, 100));
    ws.send(JSON.stringify({ t: "dig", op: "hit", id: site.id }));
    await new Promise(r => setTimeout(r, 100));
    ws.send(JSON.stringify({ t: "dig", op: "hit", id: site.id }));
    await new Promise(r => setTimeout(r, 200));

    const found = received.find(m => m.t === "dig" && m.op === "found" && m.id === site.id);
    assert.ok(found, `Site ${site.id} should yield found item`);
    assert.ok(found.item in validItems, `Item ${found.item} must exist in item-sale.json`);
    assert.ok(found.n >= 1, `Item count must be at least 1 (got ${found.n})`);

    const settled = received.find(m => m.t === "settled" && m.delta?.items?.[found.item] === found.n);
    assert.ok(settled, `Settled delta must grant ${found.item} x${found.n}`);
    assert.strictEqual(settled.why, site.expectedKind, `Settled why must match expected kind (${site.expectedKind})`);

    console.log(`✓ [${site.expectedKind.toUpperCase()}] Site ${site.id} dropped ${found.item} ×${found.n} (why: ${settled.why})`);

    ws.close();
  }

  // Test smash op directly
  {
    const ws = new WebSocket(`${WS_URL}/ws?region=world-kanto&n=1&c=${char.id}`, ["pmp", `key.${reg.token}`]);
    const received = [];
    ws.on("message", (data) => {
      try { received.push(JSON.parse(data.toString())); } catch {}
    });
    await new Promise(res => ws.once("open", res));
    await new Promise(r => setTimeout(r, 200));

    const smashSiteId = "k_boulder_special";
    ws.send(JSON.stringify({ t: "dig", op: "smash", id: smashSiteId }));
    await new Promise(r => setTimeout(r, 200));

    const found = received.find(m => m.t === "dig" && m.op === "found" && m.id === smashSiteId);
    assert.ok(found, "Smash must yield found item");
    assert.ok(found.item in validItems, `Smash item ${found.item} must exist in item-sale.json`);

    const settled = received.find(m => m.t === "settled" && m.delta?.items?.[found.item]);
    assert.ok(settled, "Smash settled packet must be present");
    console.log(`✓ [INSTANT SMASH] Site ${smashSiteId} dropped ${found.item} ×${found.n}`);
    ws.close();
  }

  console.log("=== ALL LOOT TESTS PASSED PERFECTLY ===");
  process.exit(0);
}

testAllLoot().catch(err => {
  console.error("Test failed:", err);
  process.exit(1);
});
