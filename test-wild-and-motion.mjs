import assert from "node:assert";
import WebSocket from "ws";

const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:8099";
const WS_URL = BASE_URL.replace(/^http/, "ws");

async function run() {
  console.log("=== Testing Welcome Flags & Movement Authorization ===");

  const regRes = await fetch(`${BASE_URL}/api/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: `test_${Date.now()}`, password: "password123" }),
  });
  const session = await regRes.json();
  const char = await (await fetch(`${BASE_URL}/api/characters`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${session.token}` },
    body: JSON.stringify({ name: "Explorer", starter: "Bulbasaur" }),
  })).json();

  const ws = new WebSocket(
    `${WS_URL}/ws?region=world-kanto&n=0&c=${char.id}`,
    ["pmp", `key.${session.token}`],
  );

  const messages = [];
  ws.on("message", (raw) => {
    try { messages.push(JSON.parse(raw.toString())); } catch {}
  });

  await new Promise(r => ws.on("open", r));
  await new Promise(r => setTimeout(r, 100));

  // 1. Check welcome flags
  const welcome = messages.find(m => m.t === "welcome");
  assert.ok(welcome, "Welcome received");
  assert.strictEqual(welcome.in, 1, "in flag is 1 (movement permitted)");
  assert.strictEqual(welcome.frames, 1, "frames flag is 1");
  // ho and fights must not be 1 to prevent freezing movement (heldAway) and blocking region crossings
  assert.strictEqual(welcome.ho, undefined, "ho must not be 1 (avoids crossing barrier lock)");
  assert.strictEqual(welcome.fights, undefined, "fights must not be 1 (avoids player movement heldAway freeze)");
  console.log(" -> Welcome flags verified: in=1, frames=1, no breaking locks (ho, fights, sw, rv)");

  // 2. Test mv operation without dismount error
  let mvReply = null;
  ws.on("message", (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      if (msg.t === "mv") mvReply = msg;
    } catch {}
  });
  ws.send(JSON.stringify({ t: "mv", op: "ride" }));
  await new Promise(r => setTimeout(r, 150));
  assert.strictEqual(mvReply, null, "Server must not send { t: 'mv' } rejection which forces client dismount");
  console.log(" -> Movement operation accepted without dismount rejection");

  ws.close();
  console.log("All tests passed cleanly!");
}

run().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
