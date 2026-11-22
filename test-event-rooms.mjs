import assert from "node:assert/strict";
import WebSocket from "ws";

const origin = process.env.TEST_ORIGIN ?? "http://127.0.0.1:8090";
const wsOrigin = origin.replace(/^http/, "ws");
const suffix = Date.now().toString(36);

async function register(name) {
  const response = await fetch(`${origin}/api/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: `event_${suffix}_${name}`, password: "EventRoom123!" }),
  });
  assert.equal(response.status, 200, "account registration should succeed");
  const session = await response.json();
  const characterResponse = await fetch(`${origin}/api/characters`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${session.token}` },
    body: JSON.stringify({ name: `Event${name}` }),
  });
  assert.equal(characterResponse.status, 200, "character creation should succeed");
  return { session, character: await characterResponse.json() };
}

async function connect(account, eventId) {
  const params = new URLSearchParams({ region: "world-kanto", n: "0", c: account.character.id });
  if (eventId) params.set("ev", eventId);
  const ws = new WebSocket(`${wsOrigin}/ws?${params}`, ["pmp", `key.${account.session.token}`]);
  const messages = [];
  ws.on("message", (raw) => {
    try { messages.push(JSON.parse(raw.toString())); } catch {}
  });
  const welcome = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("websocket welcome timed out")), 5000);
    ws.on("message", (raw) => {
      try {
        const message = JSON.parse(raw.toString());
        if (message.t === "welcome") {
          clearTimeout(timer);
          resolve(message);
        }
      } catch {}
    });
    ws.on("error", reject);
  });
  return { ws, messages, welcome };
}

function waitFor(client, predicate, label = "websocket message") {
  const found = client.messages.find(predicate);
  if (found) return Promise.resolve(found);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      client.ws.off("message", onMessage);
      reject(new Error(`expected ${label} timed out`));
    }, 5000);
    const onMessage = (raw) => {
      try {
        const message = JSON.parse(raw.toString());
        if (predicate(message)) {
          clearTimeout(timer);
          client.ws.off("message", onMessage);
          resolve(message);
        }
      } catch {}
    };
    client.ws.on("message", onMessage);
  });
}

const clients = [];
try {
  const now = Date.now();
  const configuredEvent = await fetch(`${origin}/api/world-events`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      id: "calendar-test",
      title: "Calendar Test",
      text: "Scheduled test event",
      starts: now - 1000,
      ends: now + 60_000,
    }),
  });
  assert.equal(configuredEvent.status, 200, "calendar event should save");
  const calendar = await (await fetch(`${origin}/api/events`)).json();
  assert(calendar.events.some((event) => event.id.startsWith("season_")), "current season should be in the calendar");
  assert(calendar.events.some((event) => event.id === "calendar-test"), "configured world events should appear in the calendar");

  const eventA = await connect(await register("A"), "42");
  clients.push(eventA);
  const normal = await connect(await register("B"), "");
  clients.push(normal);
  const eventB = await connect(await register("C"), "42");
  clients.push(eventB);

  assert(eventB.welcome.roster.some((player) => player.id === eventA.welcome.you), "same-event player should be in the event roster");
  assert(!normal.welcome.roster.some((player) => player.id === eventA.welcome.you), "normal player should not see the event roster");
  assert.equal(eventA.welcome.wilds, 1, "wildlife sync should be enabled for online clients");
  const initialSky = await waitFor(eventA, (message) => message.t === "sky", "initial sky");
  assert.deepEqual(initialSky.sky, [0, 0], "sky packets should use the client family/tier tuple");

  const spawnA = waitFor(eventA, (message) => message.t === "wd" && message.add?.some((wild) => wild.national === 25));
  const spawnB = waitFor(eventB, (message) => message.t === "wd" && message.add?.some((wild) => wild.national === 25));
  eventA.ws.send(JSON.stringify({ t: "wild", op: "call", national: 25, x: 12.5, z: 34.2 }));
  const [spawnedA, spawnedB] = await Promise.all([spawnA, spawnB]);
  const wildId = spawnedA.add.find((wild) => wild.national === 25).id;
  assert.equal(spawnedB.add.find((wild) => wild.national === 25).id, wildId, "same-event players should share the same spawn");

  const lateJoiner = await connect(await register("D"), "42");
  clients.push(lateJoiner);
  const lateWilds = await waitFor(lateJoiner, (message) => message.t === "wilds", "late-join wildlife state");
  assert(lateWilds.list.some((wild) => wild.id === wildId), "late joiners should receive current spawns");
  const lateSky = await waitFor(lateJoiner, (message) => message.t === "sky", "late-join weather state");
  assert.deepEqual(lateSky.sky, [0, 0], "late joiners should receive current regional weather");
  assert(!normal.messages.some((message) => message.t === "wd" && message.add?.some((wild) => wild.id === wildId)), "spawn should not leak into normal rooms");

  const claimA = waitFor(eventA, (message) => message.t === "wild" && message.op === "taken" && message.id === wildId);
  const claimB = waitFor(eventB, (message) => message.t === "wild" && message.op === "claimed" && message.id === wildId);
  eventB.ws.send(JSON.stringify({ t: "wild", op: "claim", id: wildId }));
  await Promise.all([claimA, claimB]);

  const endA = waitFor(eventA, (message) => message.t === "wilds" && !message.list.some((wild) => wild.id === wildId));
  eventB.ws.send(JSON.stringify({ t: "wild", op: "end", id: wildId }));
  await endA;

  eventA.ws.send(JSON.stringify({ t: "wev", op: "probe" }));
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert(eventB.messages.some((message) => message.t === "wev" && message.id === eventA.welcome.you), "event message should reach the same event");
  assert(!normal.messages.some((message) => message.t === "wev"), "event message should not reach normal rooms");
  console.log("Calendar events, weather packets, and online wildlife sync passed.");
} finally {
  for (const client of clients) client.ws.close();
}