import assert from "node:assert/strict";
import WebSocket from "ws";

const origin = process.env.TEST_ORIGIN ?? "http://127.0.0.1:8090";
const wsOrigin = origin.replace(/^http/, "ws");
const region = `wild-ws-${process.pid}`;
const suffix = Date.now().toString(36);
const clients = [];

async function register(label) {
  const response = await fetch(`${origin}/api/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: `wildws_${suffix}_${label}`, password: "WildSync123!" }),
  });
  assert.equal(response.status, 200, "account registration should succeed");
  const session = await response.json();
  const characterResponse = await fetch(`${origin}/api/characters`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${session.token}` },
    body: JSON.stringify({ name: `Wild${label}${suffix.slice(-5)}` }),
  });
  assert.equal(characterResponse.status, 200, "character creation should succeed");
  return { session, character: await characterResponse.json() };
}

function waitFor(client, predicate, label) {
  const existing = client.messages.find(predicate);
  if (existing) return Promise.resolve(existing);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      client.ws.off("message", onMessage);
      reject(new Error(`expected ${label} timed out`));
    }, 5000);
    const onMessage = (raw) => {
      const message = JSON.parse(raw.toString());
      if (!predicate(message)) return;
      clearTimeout(timer);
      client.ws.off("message", onMessage);
      resolve(message);
    };
    client.ws.on("message", onMessage);
  });
}

async function connect(label, place, channel) {
  const account = await register(label);
  const params = new URLSearchParams({ region: place, n: String(channel), c: account.character.id });
  const ws = new WebSocket(`${wsOrigin}/ws?${params}`, ["pmp", `key.${account.session.token}`]);
  const client = { ws, messages: [] };
  clients.push(client);
  ws.on("message", (raw) => client.messages.push(JSON.parse(raw.toString())));
  const welcome = await waitFor(client, (message) => message.t === "welcome", "welcome");
  return { ...client, welcome };
}

try {
  const leader = await connect("leader", region, 0);
  const helper = await connect("helper", region, 1);
  const outside = await connect("outside", `${region}-elsewhere`, 0);
  assert.equal(leader.welcome.wilds, 1, "wild encounter synchronization should be enabled");
  assert.equal(leader.welcome.fights, 0, "wild sharing must not set the movement-freezing fights flag");

  const helperSpawn = waitFor(helper, (message) => message.t === "wd" && message.add?.length, "shared wild spawn");
  const outsideSpawn = waitFor(outside, (message) => message.t === "wd" && message.add?.length, "wild spawn outside region").then(() => assert.fail("wild spawn crossed a region boundary"), () => null);
  leader.ws.send(JSON.stringify({ t: "wild", op: "call", national: 25, level: 12, x: 10, z: 20 }));
  const spawned = await helperSpawn;
  const wild = spawned.add[0];
  assert.equal(wild.coop, true, "shared wild should be joinable");
  await outsideSpawn;

  const leaderClaimed = waitFor(leader, (message) => message.t === "wild" && message.op === "claimed" && message.id === wild.id, "leader wild claim");
  leader.ws.send(JSON.stringify({ t: "wild", op: "claim", id: wild.id }));
  await leaderClaimed;
  const helperClaimed = waitFor(helper, (message) => message.t === "wild" && message.op === "claimed" && message.id === wild.id, "helper wild claim");
  helper.ws.send(JSON.stringify({ t: "wild", op: "claim", id: wild.id }));
  await helperClaimed;

  const moved = waitFor(leader, (message) => message.t === "wd" && message.s?.some((entry) => entry[0] === wild.id), "synchronized wild state");
  helper.ws.send(JSON.stringify({ t: "wild", op: "pos", id: wild.id, x: 11, z: 21, hp: 0.4, sh: 1, lk: 2 }));
  const state = await moved;
  assert.deepEqual(state.s[0].slice(1, 3), [11, 21]);
  assert.equal(state.s[0][8], 0.4);
  assert.equal(state.s[0][9], 2);

  console.log("Wild encounters synchronize over WebSocket across region channels and allow helpers to join.");
} finally {
  for (const client of clients) client.ws.close();
}
