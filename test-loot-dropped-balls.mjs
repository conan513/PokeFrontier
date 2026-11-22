import WebSocket from "ws";
import assert from "assert";

const baseUrl = process.env.BASE_URL || "http://127.0.0.1:8082";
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

async function runTest() {
  console.log("=== Testing Dropped Balls & Ground Loot Mechanism ===");

  const p1Name = "dropper_" + Date.now();
  const p2Name = "collector_" + Date.now();

  const reg1 = await post("/api/register", { username: p1Name, password: "password123" });
  const reg2 = await post("/api/register", { username: p2Name, password: "password123" });

  const char1Res = await post("/api/characters", { name: "DropperHero" }, reg1.body.token);
  const char2Res = await post("/api/characters", { name: "CollectorHero" }, reg2.body.token);

  const char1 = char1Res.body;
  const char2 = char2Res.body;

  const ws1 = new WebSocket(`${wsUrl}&c=${char1.id}`, ["v6", `key.${reg1.body.token}`]);
  const ws2 = new WebSocket(`${wsUrl}&c=${char2.id}`, ["v6", `key.${reg2.body.token}`]);

  await Promise.all([
    new Promise(resolve => ws1.on("open", resolve)),
    new Promise(resolve => ws2.on("open", resolve)),
  ]);

  let ws1Settled = null;
  let ws1Piles = null;
  let ws2Piles = null;
  let ws2Settled = null;
  let ws2BallActionHeard = false;

  ws1.on("message", (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      if (msg.t === "settled") ws1Settled = msg;
      if (msg.t === "piles") ws1Piles = msg;
    } catch {}
  });

  ws2.on("message", (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      if (msg.t === "settled") ws2Settled = msg;
      if (msg.t === "piles") ws2Piles = msg;
      if (msg.t === "s" && msg.p?.[0]?.b) {
        ws2BallActionHeard = true;
      }
    } catch {}
  });

  // 1. Test Ball Action in movement frame (message.b)
  ws1.send(JSON.stringify({
    t: "s",
    a: [10, 20, 0, 0, 0],
    m: null,
    ts: 1000,
    v: [0, 0],
    b: [[10, 1, 10, 20, "pokeBall"]],
  }));
  await new Promise(r => setTimeout(r, 200));
  assert.strictEqual(ws2BallActionHeard, true, "Player 2 should receive thrown ball action frames in s packet");
  console.log("✓ Live ball throw action frame relay (message.b) verified");

  // 2. Player 1 drops a Pokéball and coins on the ground
  ws1.send(JSON.stringify({
    t: "loot",
    op: "drop",
    rev: 1,
    by: char1.id,
    x: 15.5,
    z: 22.5,
    money: 100,
    items: { pokeBall: 2, greatBall: 1 },
  }));
  await new Promise(r => setTimeout(r, 200));

  assert.ok(ws1Settled, "Dropper should receive settled deduction confirmation");
  assert.strictEqual(ws1Settled.delta.money, -100);
  assert.strictEqual(ws1Settled.delta.items.pokeBall, -2);
  console.log("✓ Dropper settlement and inventory deduction verified");

  assert.ok(ws2Piles, "Player 2 should receive piles packet");
  assert.strictEqual(ws2Piles.list.length, 1, "Piles should contain the dropped item");
  const pile = ws2Piles.list[0];
  assert.strictEqual(pile.items.pokeBall, 2);
  assert.strictEqual(pile.x, 15.5);
  assert.strictEqual(pile.z, 22.5);
  console.log("✓ Ground loot visible in room (piles list with coordinates and items)");

  // 3. Player 2 claims the dropped Pokéballs from the ground
  ws2.send(JSON.stringify({
    t: "loot",
    op: "claim",
    id: pile.id,
    rev: 1,
  }));
  await new Promise(r => setTimeout(r, 200));

  assert.ok(ws2Settled, "Collector should receive settled pickup confirmation");
  assert.strictEqual(ws2Settled.delta.money, 100);
  assert.strictEqual(ws2Settled.delta.items.pokeBall, 2);
  assert.strictEqual(ws2Settled.delta.items.greatBall, 1);
  console.log("✓ Collector successfully picked up balls and money (settled credit)");

  // Verify piles is now empty on both clients
  assert.strictEqual(ws1Piles.list.length, 0, "Ground pile removed from Player 1");
  assert.strictEqual(ws2Piles.list.length, 0, "Ground pile removed from Player 2");
  console.log("✓ Ground pile successfully cleaned up on pickup");

  ws1.close();
  ws2.close();

  console.log("=== ALL DROPPED BALL & GROUND LOOT TESTS PASSED! ===");
  process.exit(0);
}

runTest().catch(err => {
  console.error("Test failed:", err);
  process.exit(1);
});
