import assert from "node:assert/strict";
import { WebSocket } from "ws";
import { GAME_EPOCH } from "./server/config.js";
import { getScheduledWeather, getWeather, weatherValue, WEATHER_CYCLE_MS } from "./server/utils.js";
import { broadcastToAllRooms, roomFor } from "./server/rooms.js";
import { rooms, regionWeather } from "./server/state.js";
import { startMaintenance } from "./server/maintenance.js";
import { handleBatchedFrames, handleMovement } from "./server/ws/movement.js";

assert.equal(getScheduledWeather(GAME_EPOCH), "clear", "world weather should start from a stable epoch");
assert.equal(getScheduledWeather(GAME_EPOCH + WEATHER_CYCLE_MS), "rain", "world weather should advance on the shared cycle");

const region = `world-sync-test-${process.pid}`;
assert.deepEqual(getWeather(region), weatherValue(getScheduledWeather()), "unseen regions should use the current shared weather");

const received = [[], []];
const firstRoom = roomFor(region, 0);
const secondRoom = roomFor(region, 1, "sync-test");
const lateRoom = roomFor(region, 2);
firstRoom.set(1, { ws: { readyState: WebSocket.OPEN, send: (raw) => received[0].push(JSON.parse(raw)) } });
secondRoom.set(2, { ws: { readyState: WebSocket.OPEN, send: (raw) => received[1].push(JSON.parse(raw)) } });

const otherRegion = `${region}-elsewhere`;
const otherRegionRoom = roomFor(otherRegion, 0);
const outsideMessages = [];
otherRegionRoom.set(3, { ws: { readyState: WebSocket.OPEN, send: (raw) => outsideMessages.push(JSON.parse(raw)) } });
const sourceChar = { id: "sync-char", name: "Sync", user: "sync-user" };
const sourceWs = firstRoom.get(1).ws;
firstRoom.set(1, { id: 1, ws: sourceWs, char: sourceChar });
secondRoom.set(2, { id: 2, ws: secondRoom.get(2).ws, char: { id: "remote-char", name: "Remote", user: "remote-user" }, joined: true, place: region, lastA: [4, 0, 5] });
const movementCtx = {
  ws: sourceWs,
  char: sourceChar,
  account: { username: "sync-user" },
  id: 1,
  charId: sourceChar.id,
  channel: 0,
  eventId: "",
  currentRegion: region,
  room: firstRoom,
};

handleMovement(movementCtx, { t: "join", place: region, party: [], a: [1, 0, 2] });
assert(received[1].some((message) => message.t === "roster" && message.add?.some((player) => player.id === 1)), "join roster should reach other channels in the same region");
assert(received[0].some((message) => message.t === "roster" && message.add?.some((player) => player.id === 2)), "joining clients should receive the region-wide roster");

const combatFrame = { t: "s", a: [2, 0, 3], b: { active: true }, outs: [{ id: "mon-1", hp: 18, status: "burn" }], fx: [1, 2, 3] };
handleMovement(movementCtx, combatFrame);
const relayedFrame = received[1].findLast((message) => message.t === "f" && message.p?.[0]?.id === 1);
assert.deepEqual(relayedFrame?.p?.[0], {
  id: 1,
  a: [2, 0, 3],
  m: null,
  ts: relayedFrame?.p?.[0]?.ts,
  b: combatFrame.b,
  outs: combatFrame.outs,
  fx: combatFrame.fx,
}, "combat state and position should reach other channels in the same region");

const lateMessages = [];
const lateWs = { readyState: WebSocket.OPEN, send: (raw) => lateMessages.push(JSON.parse(raw)) };
lateRoom.set(4, { id: 4, ws: lateWs, char: { id: "late-char", name: "Late", user: "late-user" } });
handleMovement({
  ...movementCtx,
  ws: lateWs,
  char: { id: "late-char", name: "Late", user: "late-user" },
  account: { username: "late-user" },
  id: 4,
  charId: "late-char",
  channel: 2,
  room: lateRoom,
}, { t: "join", place: region, party: [], a: [8, 0, 9] });
const lateCombatFrame = lateMessages.findLast((message) => message.t === "f" && message.p?.[0]?.id === 1);
assert.deepEqual(lateCombatFrame?.p?.[0]?.outs, combatFrame.outs, "late joiners should receive the current combat state snapshot");
assert.deepEqual(lateCombatFrame?.p?.[0]?.b, combatFrame.b, "late joiners should receive the current combat mode");

const combatEnd = { t: "s", a: [2, 0, 3], b: false, outs: [], fx: null };
handleMovement(movementCtx, combatEnd);
const endedFrame = received[1].findLast((message) => message.t === "f" && message.p?.[0]?.id === 1);
assert.equal(endedFrame?.p?.[0]?.b, false, "explicit false combat state should be relayed");
assert.deepEqual(endedFrame?.p?.[0]?.outs, [], "empty active Pokemon lists should be relayed");
assert.equal(endedFrame?.p?.[0]?.fx, null, "null effects should clear on remote clients");

handleMovement(movementCtx, { t: "active", on: true });
assert(received[1].some((message) => message.t === "active" && message.id === 1 && message.on === true), "active state should reach other channels in the same region");

handleBatchedFrames(movementCtx, [[17, "world-frame"]]);
assert(received[1].some((message) => Array.isArray(message) && message[0]?.[0] === 17), "batched frames should reach other channels in the same region");
assert.equal(outsideMessages.length, 0, "movement and combat sync should not cross region boundaries");

const directNow = 123456789;
broadcastToAllRooms({ t: "clock", now: directNow });
assert.deepEqual(received.map((messages) => messages.at(-1)), [
  { t: "clock", now: directNow },
  { t: "clock", now: directNow },
], "clock broadcasts should reach every channel and event room");

let stopMaintenance;
try {
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("maintenance clock broadcast timed out")), 1000);
    const onClock = (raw) => {
      const message = JSON.parse(raw);
      if (message.t === "clock" && message.now > directNow) {
        clearTimeout(timeout);
        resolve();
      }
    };
    firstRoom.get(1).ws.send = (raw) => {
      received[0].push(JSON.parse(raw));
      onClock(raw);
    };
    stopMaintenance = startMaintenance(10);
  });
  const latestClock = received.map((messages) => messages.findLast((message) => message.t === "clock"));
  assert(Number.isFinite(latestClock[0]?.now), "maintenance should publish the current server clock");
  assert.equal(latestClock[0]?.now, latestClock[1]?.now, "all rooms should receive the same server timestamp");
} finally {
  stopMaintenance?.();
  rooms.delete(`${region}:0`);
  rooms.delete(`${region}:ev:sync-test`);
  rooms.delete(`${region}:2`);
  rooms.delete(`${otherRegion}:0`);
  regionWeather.delete(region);
}

console.log("Shared clock and deterministic weather synchronization passed.");