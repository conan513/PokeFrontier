import assert from "node:assert";
import WebSocket from "ws";

const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:8099";
const WS_URL = BASE_URL.replace(/^http/, "ws");

async function register(name) {
  const suffix = Math.random().toString(36).slice(2, 8);
  const reg = await fetch(`${BASE_URL}/api/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: `${name}_${suffix}`, password: "password123" }),
  });
  const session = await reg.json();
  const charRes = await fetch(`${BASE_URL}/api/characters`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${session.token}` },
    body: JSON.stringify({ name, starter: "Pikachu" }),
  });
  const char = await charRes.json();
  return { session, char };
}

function connect(account, region = "world-kanto") {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(
      `${WS_URL}/ws?region=${encodeURIComponent(region)}&n=0&c=${account.char.id}`,
      ["pmp", `key.${account.session.token}`],
    );
    const messages = [];
    ws.on("message", (raw) => {
      try {
        messages.push(JSON.parse(raw.toString()));
      } catch {}
    });
    ws.on("open", () => resolve({ ws, messages }));
    ws.on("error", reject);
  });
}

async function run() {
  console.log("=== Testing Player Overworld Visibility & Motion Frame Sync ===");

  const p1 = await register("Red");
  const p2 = await register("Blue");

  const c1 = await connect(p1);
  await new Promise(r => setTimeout(r, 80));

  // Client 1 joins world at pallet-town
  c1.ws.send(JSON.stringify({
    t: "join",
    v: 6,
    place: "pallet-town",
    look: { body: "red", hair: "dark" },
    party: [[25, 5, "Pikachu", 57, 57]],
    a: [100.5, 200.5, 0, 1.57, 0],
    m: [25, 100.5, 200.5, 1.57, 0],
  }));

  await new Promise(r => setTimeout(r, 80));

  // Client 2 connects
  const c2 = await connect(p2);
  await new Promise(r => setTimeout(r, 80));

  // Client 2 joins in same place
  c2.ws.send(JSON.stringify({
    t: "join",
    v: 6,
    place: "pallet-town",
    look: { body: "blue", hair: "spiky" },
    party: [[7, 5, "Squirtle", 55, 55]],
    a: [105.0, 200.5, 0, 3.14, 0],
    m: [7, 105.0, 200.5, 3.14, 0],
  }));

  await new Promise(r => setTimeout(r, 100));

  // 1. Verify C2 received welcome with C1 in roster with correct place
  const welcome2 = c2.messages.find(m => m.t === "welcome");
  assert.ok(welcome2, "C2 should receive welcome");
  const c1InRoster = welcome2.roster.find(r => r.name === "Red");
  assert.ok(c1InRoster, "C1 should be in C2 welcome roster");
  assert.strictEqual(c1InRoster.place, "pallet-town", "C1 place must match join place (not raw world region)");
  console.log(" -> C2 received C1 in roster with place:", c1InRoster.place);

  // 2. Verify C1 received roster add for C2 with correct place
  const rosterAdds1 = c1.messages.filter(m => m.t === "roster" && m.add);
  const c2InAdd = rosterAdds1.flatMap(m => m.add).find(r => r.name === "Blue");
  assert.ok(c2InAdd, "C1 should receive roster add for C2");
  assert.strictEqual(c2InAdd.place, "pallet-town", "C2 place must match in roster add");
  console.log(" -> C1 received C2 in roster add with place:", c2InAdd.place);

  // 3. Verify Initial Position Frames are immediately sent so players see each other without moving
  const c2FramesOnC1 = c1.messages.filter(m => m.t === "s" && m.id === c2InAdd.id);
  assert.ok(c2FramesOnC1.length > 0, "C1 must receive initial motion frame for C2");
  assert.deepStrictEqual(c2FramesOnC1[0].a, [105.0, 200.5, 0, 3.14, 0], "Frame coordinates match C2 position");
  console.log(" -> Immediate initial spawn frame verified for C2");

  // 4. Verify flat 's' frame structure with id on root (CRITICAL for client stateIn)
  c1.ws.send(JSON.stringify({
    t: "s",
    a: [102.0, 200.5, 0, 1.57, 0],
    m: [25, 102.0, 200.5, 1.57, 0],
    ts: Date.now(),
    v: [1.2, 0],
  }));

  await new Promise(r => setTimeout(r, 80));

  const sFramesOnC2 = c2.messages.filter(m => m.t === "s" && m.id === c1InRoster.id);
  assert.ok(sFramesOnC2.length > 0, "C2 must receive motion frame from C1");
  const latestS = sFramesOnC2[sFramesOnC2.length - 1];
  assert.ok(latestS.id, "Root id must be defined for client stateIn()");
  assert.ok(!latestS.p, "Packet t:'s' must NOT wrap in p[] array - flat structure required!");
  assert.strictEqual(latestS.a[0], 102.0, "X coordinate matches moved position");
  console.log(" -> Flat 's' motion frame with root id verified:", latestS.id, latestS.a);

  // 5. Test clean disconnect relay
  c1.ws.close();
  await new Promise(r => setTimeout(r, 80));

  const delMessages = c2.messages.filter(m => m.t === "roster" && m.del);
  assert.ok(delMessages.length > 0, "C2 should receive roster delete on C1 disconnect");
  assert.ok(delMessages[0].del.includes(c1InRoster.id), "C1 id included in del list");
  console.log(" -> Disconnect clean del signal verified");

  c2.ws.close();
  console.log("All player visibility tests passed cleanly!");
}

run().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
