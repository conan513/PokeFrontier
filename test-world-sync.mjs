import assert from "node:assert/strict";
import { WebSocket } from "ws";
import { GAME_EPOCH } from "./server/config.js";
import { getScheduledWeather, getWeather, weatherValue, WEATHER_CYCLE_MS } from "./server/utils.js";
import { broadcastToAllRooms, roomFor } from "./server/rooms.js";
import { rooms, regionWeather } from "./server/state.js";
import { startMaintenance } from "./server/maintenance.js";

assert.equal(getScheduledWeather(GAME_EPOCH), "clear", "world weather should start from a stable epoch");
assert.equal(getScheduledWeather(GAME_EPOCH + WEATHER_CYCLE_MS), "rain", "world weather should advance on the shared cycle");

const region = `world-sync-test-${process.pid}`;
assert.deepEqual(getWeather(region), weatherValue(getScheduledWeather()), "unseen regions should use the current shared weather");

const received = [[], []];
const firstRoom = roomFor(region, 0);
const secondRoom = roomFor(region, 1, "sync-test");
firstRoom.set(1, { ws: { readyState: WebSocket.OPEN, send: (raw) => received[0].push(JSON.parse(raw)) } });
secondRoom.set(2, { ws: { readyState: WebSocket.OPEN, send: (raw) => received[1].push(JSON.parse(raw)) } });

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
  regionWeather.delete(region);
}

console.log("Shared clock and deterministic weather synchronization passed.");