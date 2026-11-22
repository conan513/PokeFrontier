import assert from "node:assert";
import WebSocket from "ws";

const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:8082";
const WS_URL = BASE_URL.replace(/^http/, "ws");

async function run() {
  console.log("=== Testing Marks / Obstacle Clearing Protocol ===");

  const userA = `p_mark_a_${Date.now()}`;
  const userB = `p_mark_b_${Date.now()}`;
  const pass = "password123";

  const regA = await (await fetch(`${BASE_URL}/api/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: userA, password: pass }),
  })).json();

  const charA = await (await fetch(`${BASE_URL}/api/characters`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${regA.token}` },
    body: JSON.stringify({ name: "WoodcutterA", starter: "Bulbasaur" }),
  })).json();

  const regB = await (await fetch(`${BASE_URL}/api/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: userB, password: pass }),
  })).json();

  const charB = await (await fetch(`${BASE_URL}/api/characters`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${regB.token}` },
    body: JSON.stringify({ name: "WoodcutterB", starter: "Charmander" }),
  })).json();

  const region = "world-kanto";
  const channel = 1;

  const wsA = new WebSocket(`${WS_URL}/ws?region=${region}&n=${channel}&c=${charA.id}`, ["pmp", `key.${regA.token}`]);
  const wsB = new WebSocket(`${WS_URL}/ws?region=${region}&n=${channel}&c=${charB.id}`, ["pmp", `key.${regB.token}`]);

  const receivedA = [];
  const receivedB = [];
  wsA.on("message", (data) => {
    try { receivedA.push(JSON.parse(data.toString())); } catch {}
  });
  wsB.on("message", (data) => {
    try { receivedB.push(JSON.parse(data.toString())); } catch {}
  });

  await Promise.all([
    new Promise(res => wsA.once("open", res)),
    new Promise(res => wsB.once("open", res)),
  ]);

  // Wait for initial in packet
  await new Promise(r => setTimeout(r, 500));
  const inA = receivedA.find(m => m.in === 1);
  assert.ok(inA, "wsA should receive in packet");
  assert.ok(Array.isArray(inA.marks), "in.marks should be an array");
  console.log("✓ Initial in.marks received:", inA.marks);

  // Send mark from wsA
  wsA.send(JSON.stringify({ t: "mark", f: "open.kanto.tree_test", ms: 300000 }));

  // Wait for marks broadcast on wsB
  await new Promise(r => setTimeout(r, 500));
  const markB = receivedB.find(m => m.t === "marks");
  assert.ok(markB, "wsB should receive marks broadcast");
  assert.ok(Array.isArray(markB.add), "mark.add should be an array");
  assert.ok(Array.isArray(markB.add[0]), "mark.add[0] should be a tuple [flag, ms]");
  assert.strictEqual(markB.add[0][0], "open.kanto.tree_test");
  assert.strictEqual(markB.add[0][1], 300000);
  console.log("✓ wsB received marks broadcast with valid tuple format:", markB.add);

  // Connect wsC to verify it gets active region marks upon connecting
  const userC = `p_mark_c_${Date.now()}`;
  const regC = await (await fetch(`${BASE_URL}/api/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: userC, password: pass }),
  })).json();
  const charC = await (await fetch(`${BASE_URL}/api/characters`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${regC.token}` },
    body: JSON.stringify({ name: "WoodcutterC", starter: "Squirtle" }),
  })).json();

  const receivedC = [];
  const wsC = new WebSocket(`${WS_URL}/ws?region=${region}&n=${channel}&c=${charC.id}`, ["pmp", `key.${regC.token}`]);
  wsC.on("message", (data) => {
    try { receivedC.push(JSON.parse(data.toString())); } catch {}
  });
  await new Promise(res => wsC.once("open", res));
  await new Promise(r => setTimeout(r, 500));

  const inC = receivedC.find(m => m.in === 1);
  assert.ok(inC, "wsC should receive in packet");
  const foundTreeInC = inC.marks.find(m => Array.isArray(m) && m[0] === "open.kanto.tree_test");
  assert.ok(foundTreeInC, "wsC should have active region mark in initial marks");
  console.log("✓ wsC initial marks contains active region mark:", foundTreeInC);

  wsA.close();
  wsB.close();
  wsC.close();
  console.log("=== ALL MARKS & OBSTACLES PROTOCOL TESTS PASSED! ===");
}

run().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
