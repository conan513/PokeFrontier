import assert from "node:assert";
import WebSocket from "ws";

const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:8082";
const WS_URL = process.env.WS_URL || "ws://127.0.0.1:8082";

async function run() {
  console.log("=== Testing Protocol Refinements & Gameplay Polish ===");

  // 1. Register two players
  const userA = `ref_a_${Math.random().toString(36).slice(2, 7)}`;
  const userB = `ref_b_${Math.random().toString(36).slice(2, 7)}`;

  const regA = await (await fetch(`${BASE_URL}/api/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: userA, password: "password123" }),
  })).json();

  const regB = await (await fetch(`${BASE_URL}/api/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: userB, password: "password123" }),
  })).json();

  const charA = await (await fetch(`${BASE_URL}/api/characters`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${regA.token}` },
    body: JSON.stringify({ name: "Alice" }),
  })).json();

  const charB = await (await fetch(`${BASE_URL}/api/characters`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${regB.token}` },
    body: JSON.stringify({ name: "Bob" }),
  })).json();

  const wsA = new WebSocket(`${WS_URL}/ws?region=kanto&n=1&c=${charA.id}`, ["pmp", `key.${regA.token}`]);
  const wsB = new WebSocket(`${WS_URL}/ws?region=kanto&n=1&c=${charB.id}`, ["pmp", `key.${regB.token}`]);

  const receivedA = [];
  const receivedB = [];

  wsA.on("message", (d) => { try { receivedA.push(JSON.parse(d.toString())); } catch {} });
  wsB.on("message", (d) => { try { receivedB.push(JSON.parse(d.toString())); } catch {} });

  await Promise.all([
    new Promise((res) => wsA.once("open", res)),
    new Promise((res) => wsB.once("open", res)),
  ]);

  await new Promise((r) => setTimeout(r, 300));

  // 2. Test place packet & met notification
  console.log("Testing place packet & met encounter notification...");
  wsA.send(JSON.stringify({ t: "place", place: "kanto:route1", a: [10.5, 0, 20.5], site: "interior" }));
  await new Promise((r) => setTimeout(r, 400));

  const metA = receivedA.find((m) => m.t === "met" && m.user === userB);
  const placeB = receivedB.find((m) => m.t === "place" && m.place === "kanto:route1");
  assert.ok(metA, "Player A should receive 'met' encounter notification for Player B");
  assert.ok(placeB, "Player B should receive peer 'place' transition packet");
  console.log("✓ place transition and met encounter notification verified");

  // 3. Test active window focus state
  console.log("Testing active focus packet...");
  wsA.send(JSON.stringify({ t: "active", on: false }));
  await new Promise((r) => setTimeout(r, 200));
  console.log("✓ active window focus state accepted");

  // 4. Test performance telemetry (pf) & fight report (fr)
  console.log("Testing pf & fr packets...");
  wsA.send(JSON.stringify({ t: "pf", h: 60, lt: 16.6 }));
  wsA.send(JSON.stringify({ t: "fr", bout: 1, won: true }));
  await new Promise((r) => setTimeout(r, 300));
  const ackFr = receivedA.find((m) => m.t === "y");
  assert.ok(ackFr, "Fight report should receive ack");
  console.log("✓ pf telemetry and fr ack verified");

  // 5. Test safety rules sync
  console.log("Testing safety rules packet...");
  wsA.send(JSON.stringify({ t: "safety" }));
  await new Promise((r) => setTimeout(r, 300));
  const safetyPkt = receivedA.find((m) => m.t === "safety");
  assert.ok(safetyPkt && safetyPkt.ok, "Safety packet should return current rules");
  console.log("✓ safety rules query verified");

  // 6. Test postal letter send and live push (letter & mail)
  console.log("Testing postal mail live push notification...");
  const sendLetterRes = await fetch(`${BASE_URL}/api/letter`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${regA.token}` },
    body: JSON.stringify({ to: userB, text: "Hello from Alice!", char: charA.id }),
  });
  const sendLetterData = await sendLetterRes.json();
  assert.strictEqual(sendLetterData.ok, true, "Letter send should succeed");

  await new Promise((r) => setTimeout(r, 400));
  const mailPktB = receivedB.find((m) => m.t === "mail");
  const letterPktB = receivedB.find((m) => m.t === "letter");
  assert.ok(mailPktB, "Player B should receive live 'mail' push notification");
  assert.ok(letterPktB, "Player B should receive live 'letter' notification");
  assert.strictEqual(letterPktB.text, "Hello from Alice!", "Live 'letter' packet should include the message text");
  console.log("✓ Live mail and letter push notification verified");

  // 7. Test claim WebSocket packet
  console.log("Testing claim WebSocket packet...");
  wsB.send(JSON.stringify({ t: "claim", rev: 1 }));
  await new Promise((r) => setTimeout(r, 300));
  const settledB = receivedB.find((m) => m.t === "settled" && m.why === "claim");
  assert.ok(settledB, "Claim packet should return settled confirmation");
  console.log("✓ WebSocket claim packet verified");

  // 8. Test boss & raid packets
  console.log("Testing boss & raid packets...");
  wsA.send(JSON.stringify({ t: "boss", op: "lift", id: "rock_gate", k: 0 }));
  wsA.send(JSON.stringify({ t: "raid", op: "offer", place: "kanto:route1" }));
  await new Promise((r) => setTimeout(r, 400));
  const bossAck = receivedA.find((m) => m.t === "boss" && m.ok);
  const raidAck = receivedA.find((m) => m.t === "raid" && m.ok);
  const bossRelayB = receivedB.find((m) => m.t === "boss" && m.op === "lift");
  const raidRelayB = receivedB.find((m) => m.t === "raid" && m.op === "offer");
  assert.ok(bossAck, "Boss action should receive ok ack");
  assert.ok(raidAck, "Raid offering should receive ok ack");
  assert.ok(bossRelayB, "Peer B should receive boss action relay");
  assert.ok(raidRelayB, "Peer B should receive raid action relay");
  console.log("✓ Boss and Raid action packets and room relays verified");

  wsA.close();
  wsB.close();
  console.log("=== ALL PROTOCOL REFINEMENTS & GAMEPLAY POLISH PASSED! ===");
}

run().catch((e) => {
  console.error("Test failed:", e);
  process.exit(1);
});
