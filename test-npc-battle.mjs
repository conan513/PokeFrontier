import WebSocket from "ws";
import assert from "node:assert";

const HOST = "127.0.0.1";
const PORT = 8082;
const BASE_URL = `http://${HOST}:${PORT}`;
const WS_URL = `ws://${HOST}:${PORT}`;

async function run() {
  console.log("=== Testing Scripted NPC & Trainer Battle Locking Protocol ===");

  async function authUser(name) {
    const regRes = await fetch(`${BASE_URL}/api/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: name, password: "password123" }),
    });
    const regData = await regRes.json();
    assert.strictEqual(regRes.status, 200);

    const charRes = await fetch(`${BASE_URL}/api/characters`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${regData.token}`,
      },
      body: JSON.stringify({ name: `${name}Char`, starter: "Pikachu" }),
    });
    const charData = await charRes.json();
    assert.strictEqual(charRes.status, 200);

    return { token: regData.token, char: charData };
  }

  const u1Name = `npcu1_${Date.now()}`;
  const u2Name = `npcu2_${Date.now()}`;
  const user1 = await authUser(u1Name);
  const user2 = await authUser(u2Name);

  function connectWs(user) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(
        `${WS_URL}/ws?region=world-kanto&n=0&c=${user.char.id}`,
        ["pmp", `key.${user.token}`]
      );
      ws.on("open", () => resolve(ws));
      ws.on("error", reject);
    });
  }

  const ws1 = await connectWs(user1);
  const ws2 = await connectWs(user2);

  const messages1 = [];
  const messages2 = [];
  ws1.on("message", (raw) => {
    try { messages1.push(JSON.parse(raw.toString())); } catch { }
  });
  ws2.on("message", (raw) => {
    try { messages2.push(JSON.parse(raw.toString())); } catch { }
  });

  await new Promise(r => setTimeout(r, 400));

  console.log("1. Testing trainer battle lock request (Youngster Kenta)...");
  ws1.send(JSON.stringify({ t: "npc", op: "lock", k: "youngster-kenta@12:34" }));

  await new Promise(r => setTimeout(r, 300));
  const reply1 = messages1.find(m => m.t === "npc" && m.op === "ok" && m.k === "youngster-kenta@12:34");
  if (!reply1) {
    throw new Error(`Client 1 did not receive op: "ok" for lock! Messages: ${JSON.stringify(messages1)}`);
  }
  console.log("   -> Client 1 received:", reply1);

  const broadcastOn = messages2.find(m => m.t === "npc" && m.op === "on" && m.k === "youngster-kenta@12:34");
  if (!broadcastOn) {
    throw new Error(`Client 2 did not receive op: "on" broadcast! Messages: ${JSON.stringify(messages2)}`);
  }
  console.log("   -> Client 2 received 'on' broadcast:", broadcastOn);

  console.log("2. Testing busy lock collision when Client 2 requests the same trainer...");
  ws2.send(JSON.stringify({ t: "npc", op: "lock", k: "youngster-kenta@12:34" }));
  await new Promise(r => setTimeout(r, 300));

  const reply2Busy = messages2.find(m => m.t === "npc" && m.op === "busy" && m.k === "youngster-kenta@12:34");
  if (!reply2Busy) {
    throw new Error(`Client 2 did not receive op: "busy"! Messages: ${JSON.stringify(messages2)}`);
  }
  console.log("   -> Client 2 received busy notification:", reply2Busy);

  console.log("3. Testing trainer battle conclusion and lock release (free with 'won')...");
  ws1.send(JSON.stringify({ t: "npc", op: "free", k: "youngster-kenta@12:34", r: "won" }));
  await new Promise(r => setTimeout(r, 300));

  const broadcastOff = messages2.find(m => m.t === "npc" && m.op === "off" && m.k === "youngster-kenta@12:34" && m.r === "won");
  if (!broadcastOff) {
    throw new Error(`Client 2 did not receive op: "off" broadcast with r: "won"! Messages: ${JSON.stringify(messages2)}`);
  }
  console.log("   -> Client 2 received 'off' broadcast:", broadcastOff);

  console.log("4. Testing Client 2 locking trainer now that it is free...");
  ws2.send(JSON.stringify({ t: "npc", op: "lock", k: "youngster-kenta@12:34" }));
  await new Promise(r => setTimeout(r, 300));

  const reply2Ok = messages2.find(m => m.t === "npc" && m.op === "ok" && m.k === "youngster-kenta@12:34");
  if (!reply2Ok) {
    throw new Error(`Client 2 did not receive op: "ok" after release! Messages: ${JSON.stringify(messages2)}`);
  }
  console.log("   -> Client 2 successfully locked trainer:", reply2Ok);

  ws1.close();
  ws2.close();
  console.log("All Scripted NPC & Trainer Battle Locking tests passed successfully!");
}

run().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
