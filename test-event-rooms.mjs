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

async function connect(account, eventId, channel = 0) {
  const params = new URLSearchParams({ region: "world-kanto", n: String(channel), c: account.character.id });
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

  const normal = await connect(await register("A"), "");
  clients.push(normal);
  const normalOther = await connect(await register("B"), "", 1);
  clients.push(normalOther);
  const eventA = await connect(await register("C"), "42");
  clients.push(eventA);

  assert(!normalOther.welcome.roster.some((player) => player.id === normal.welcome.you), "separate channels should keep separate player rosters");
  assert(!eventA.welcome.roster.some((player) => player.id === normal.welcome.you), "event instances should not see normal-region players");
  assert.equal(normal.welcome.wilds, 1, "online join should enable shared wild battle entities");
  assert.equal(normal.welcome.fights, 0, "shared wild entities should not enable the movement-freezing fights flag");
  const gameEpoch = Date.UTC(2026, 0, 1);
  const gameDayMs = 30 * 60_000;
  const sharedGameDay = Math.floor((normal.welcome.now - gameEpoch) / gameDayMs);
  assert.equal(
    sharedGameDay,
    Math.floor((normalOther.welcome.now - gameEpoch) / gameDayMs),
    "players in one region should use the same in-game day for spawn selection",
  );
  const initialSky = await waitFor(normal, (message) => message.t === "sky", "initial sky");
  assert.deepEqual(initialSky.sky, [0, 0], "sky packets should use the client family/tier tuple");

  const spawnA = waitFor(normal, (message) => message.t === "wd" && message.add?.some((wild) => wild.national === 25), "region wildlife spawn on first client");
  const spawnB = waitFor(normalOther, (message) => message.t === "wd" && message.add?.some((wild) => wild.national === 25), "region wildlife spawn on second client");
  normal.ws.send(JSON.stringify({ t: "wild", op: "call", national: 25, x: 12.5, z: 34.2 }));
  const [spawnedA, spawnedB] = await Promise.all([spawnA, spawnB]);
  const wildId = spawnedA.add.find((wild) => wild.national === 25).id;
  assert.equal(spawnedB.add.find((wild) => wild.national === 25).id, wildId, "players on different channels should share the region spawn");
  assert(!eventA.messages.some((message) => message.t === "wd" && message.add?.some((wild) => wild.id === wildId)), "event wildlife should be isolated from the normal region");

  const until = Date.now() + 60_000;
  const retireB = waitFor(normalOther, (message) => message.t === "eco" && message.op === "retire" && message.point === 7);
  normal.ws.send(JSON.stringify({ t: "eco", op: "retire", point: 7, generation: 0, until }));
  await retireB;
  assert(!eventA.messages.some((message) => message.t === "eco" && message.op === "retire" && message.point === 7), "event ecology should be isolated from normal-region ecology");

  const lateJoiner = await connect(await register("D"), "", 2);
  clients.push(lateJoiner);
  assert(!lateJoiner.welcome.roster.some((player) => player.id === normal.welcome.you), "late joiner on another channel should not share the player roster");
  const lateWilds = await waitFor(lateJoiner, (message) => message.t === "wilds", "late-join wildlife state");
  assert(lateWilds.list.some((wild) => wild.id === wildId), "late joiners should receive current spawns");
  const lateEcology = await waitFor(lateJoiner, (message) => message.t === "eco" && message.op === "state", "late-join ecology state");
  assert(lateEcology.slots.some((slot) => slot.point === 7 && slot.generation === 0), "late joiners should receive retired spawn slots, original generation counters, and respawn timers");
  const lateSky = await waitFor(lateJoiner, (message) => message.t === "sky", "late-join weather state");
  assert.deepEqual(lateSky.sky, [0, 0], "late joiners should receive current regional weather");
  assert(!eventA.messages.some((message) => message.t === "wd" && message.add?.some((wild) => wild.id === wildId)), "spawn should not leak into event rooms");

  const ecoWire = {
    point: 33,
    generation: 4,
    national: 133,
    level: 18,
    x: 101.25,
    z: 202.5,
    facing: 1.5,
    anim: 2,
    grades: [4, 3, 3, 2, 3, 4],
    size: 1.1,
    nature: 5,
    shiny: false,
    tier: 1,
    crystal: false,
    gender: 1,
    respawnMs: 45000,
  };
  const ecoSpawnA = waitFor(normal, (message) => message.t === "eco" && message.op === "spawn" && message.wire?.point === 33, "first ecology spawn");
  const ecoSpawnB = waitFor(normalOther, (message) => message.t === "eco" && message.op === "spawn" && message.wire?.point === 33, "second ecology spawn");
  normal.ws.send(JSON.stringify({ t: "eco", op: "spawn", region: "world-kanto", wire: ecoWire }));
  const [firstEcoA, firstEcoB] = await Promise.all([ecoSpawnA, ecoSpawnB]);
  const ecoId = firstEcoA.wire.id;
  assert.equal(firstEcoB.wire.id, ecoId, "both clients must receive the same canonical ecology spawn id");
  assert.equal(firstEcoA.owner, normal.welcome.you, "the first reporting client owns the ecology position updates");

  const duplicateEco = waitFor(normalOther, (message) => message.t === "eco" && message.op === "spawn" && message.wire?.id === ecoId, "duplicate ecology canonical spawn");
  normalOther.ws.send(JSON.stringify({
    t: "eco",
    op: "spawn",
    region: "world-kanto",
    wire: { ...ecoWire, national: 134, level: 99, x: -999, z: -999 },
  }));
  const duplicate = await duplicateEco;
  assert.equal(duplicate.wire.national, 133, "duplicate spawn reports must use the first client spawn data");
  assert.equal(duplicate.wire.level, 18, "duplicate spawn reports must not replace canonical level data");

  const ecoPosB = waitFor(normalOther, (message) => message.t === "eco" && message.op === "pos" && message.id === ecoId, "ecology position update");
  normal.ws.send(JSON.stringify({ t: "eco", op: "pos", region: "world-kanto", id: ecoId, point: 33, x: 105.5, z: 207.25, facing: 2.25, anim: 3, air: 0.5 }));
  const ecoPos = await ecoPosB;
  assert.equal(ecoPos.x, 105.5, "ecology position updates must be forwarded");
  assert.equal(ecoPos.owner, normal.welcome.you, "ecology position updates must keep their owner");

  const ecoLateJoiner = await connect(await register("EcoLate"), "", 3);
  clients.push(ecoLateJoiner);
  const ecoLateState = await waitFor(ecoLateJoiner, (message) => message.t === "eco" && message.op === "state", "late ecology state");
  assert(ecoLateState.spawns.some((spawn) => spawn.id === ecoId && spawn.national === 133), "late joiners must receive the canonical ecology spawn");

  const claimA = waitFor(normal, (message) => message.t === "wild" && message.op === "taken" && message.id === wildId);
  const claimB = waitFor(normalOther, (message) => message.t === "wild" && message.op === "claimed" && message.id === wildId);
  normalOther.ws.send(JSON.stringify({ t: "wild", op: "claim", id: wildId }));
  await Promise.all([claimA, claimB]);

  const endA = waitFor(normal, (message) => message.t === "wilds" && !message.list.some((wild) => wild.id === wildId));
  normalOther.ws.send(JSON.stringify({ t: "wild", op: "end", id: wildId }));
  await endA;

  eventA.ws.send(JSON.stringify({ t: "wev", op: "probe" }));
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert(!normal.messages.some((message) => message.t === "wev"), "event message should not reach normal rooms");
  console.log("Calendar events, region-wide wildlife state, slot retirement, and channel isolation passed.");
} finally {
  for (const client of clients) client.ws.close();
}