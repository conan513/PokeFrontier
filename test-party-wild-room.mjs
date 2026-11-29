import assert from "node:assert/strict";
import WebSocket from "ws";

const origin = process.env.TEST_ORIGIN ?? "http://127.0.0.1:8090";
const wsOrigin = origin.replace(/^http/, "ws");
const suffix = Date.now().toString(36);

async function register(name) {
  const response = await fetch(`${origin}/api/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: `partyoff_${suffix}_${name}`, password: "PartyOff123!" }),
  });
  assert.equal(response.status, 200, "account registration should succeed");
  const session = await response.json();
  const characterResponse = await fetch(`${origin}/api/characters`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${session.token}` },
    body: JSON.stringify({ name: `Party${name}${suffix.slice(-6)}` }),
  });
  assert.equal(characterResponse.status, 200, "character creation should succeed");
  return { session, character: await characterResponse.json() };
}

async function connect(account, region, channel) {
  const params = new URLSearchParams({ region, n: String(channel), c: account.character.id });
  const ws = new WebSocket(`${wsOrigin}/ws?${params}`, ["pmp", `key.${account.session.token}`]);
  const messages = [];
  ws.on("message", (raw) => {
    try { messages.push(JSON.parse(raw.toString())); } catch {}
  });
  const welcome = await waitFor(ws, messages, (message) => message.t === "welcome", "welcome");
  return { ws, messages, welcome };
}

function waitFor(ws, messages, predicate, label) {
  const found = messages.find(predicate);
  if (found) return Promise.resolve(found);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off("message", onMessage);
      reject(new Error(`expected ${label} timed out`));
    }, 5000);
    const onMessage = (raw) => {
      try {
        const message = JSON.parse(raw.toString());
        if (predicate(message)) {
          clearTimeout(timer);
          ws.off("message", onMessage);
          resolve(message);
        }
      } catch {}
    };
    ws.on("message", onMessage);
  });
}

const clients = [];
try {
  const leader = await connect(await register("A"), "world-kanto", 0);
  clients.push(leader);
  leader.ws.send(JSON.stringify({ t: "party", op: "sign" }));
  await waitFor(leader.ws, leader.messages, (message) => message.t === "party" && message.op === "state", "party creation state");

  const member = await connect(await register("B"), "world-johto", 7);
  clients.push(member);
  const joinedState = waitFor(member.ws, member.messages, (message) => message.t === "party" && message.op === "state" && message.members.length === 2, "cross-region party state");
  member.ws.send(JSON.stringify({ t: "party", op: "join", to: String(leader.welcome.you) }));
  const state = await joinedState;
  assert.equal(state.members.find((entry) => entry.id === member.welcome.you)?.place, "world-johto");
  assert(!member.messages.some((message) => message.t === "party" && message.op === "tele" && message.auto), "joining should not auto-teleport a member to the leader");
  assert(!member.messages.some((message) => message.t === "partySync"), "joining should not send party Pokémon metadata sync packets");

  leader.ws.send(JSON.stringify({ t: "wild", op: "sync", list: [{ id: "local-wild", national: 25, x: 10, z: 20 }] }));
  leader.ws.send(JSON.stringify({ t: "wild", op: "call", national: 133, x: 11, z: 21 }));
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert(!member.messages.some((message) => message.t === "wd" || message.t === "wilds"), "party wild entities should not be sent between members");

  console.log("Party membership works across regions without world, channel, or wild synchronization.");
} finally {
  for (const client of clients) client.ws.close();
}