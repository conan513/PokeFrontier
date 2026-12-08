import { mutedUsers, loginAttempts, accountCreationAttempts, rooms, activeNpcLocks, regionWeather } from "./state.js";
import { GAME_EPOCH } from "./config.js";
import { getScheduledWeather, setWeather, WEATHER_CYCLE_MS } from "./utils.js";
import { broadcastToAllRooms } from "./rooms.js";

let weatherSlot = Math.floor((Date.now() - GAME_EPOCH) / WEATHER_CYCLE_MS);
let cleanupInterval = null;

export function startMaintenance(intervalMs = 30000) {
  cleanupInterval = setInterval(() => {
    const now = Date.now();
    for (const [user, until] of mutedUsers) {
      if (now > until) mutedUsers.delete(user);
    }
    for (const [ip, attempts] of loginAttempts) {
      if (now > attempts.resetAt) loginAttempts.delete(ip);
    }
    for (const [ip, attempts] of accountCreationAttempts) {
      if (now > attempts.resetAt) accountCreationAttempts.delete(ip);
    }
    for (const [roomKey, r] of rooms) {
      if (r.size === 0) {
        rooms.delete(roomKey);
        continue;
      }
    }
    for (const [npcKey, lock] of activeNpcLocks) {
      if (now - lock.at > 600000) activeNpcLocks.delete(npcKey);
    }

    const currentWeatherSlot = Math.floor((now - GAME_EPOCH) / WEATHER_CYCLE_MS);
    if (currentWeatherSlot !== weatherSlot) {
      weatherSlot = currentWeatherSlot;
      const newSky = getScheduledWeather(now);
      const knownRegions = new Set([
        ...regionWeather.keys(),
        ...[...rooms.values()].filter((room) => room.size > 0).map((room) => room.region),
      ]);
      for (const region of knownRegions) setWeather(region, newSky);
    }

    broadcastToAllRooms({ t: "clock", now });
  }, intervalMs);
  return () => {
    if (cleanupInterval) clearInterval(cleanupInterval);
    cleanupInterval = null;
  };
}

export function setupGracefulShutdown(server) {
  function gracefulShutdown() {
    console.log("Shutting down pokem server cleanly...");
    if (cleanupInterval) clearInterval(cleanupInterval);
    for (const [, r] of rooms) {
      for (const [, p] of r) {
        try {
          p.ws.send(JSON.stringify({ t: "sys", text: "Server is restarting or shutting down." }));
          p.ws.close(1012, "Service restart");
        } catch { }
      }
    }
    server.close(() => {
      console.log("Server closed cleanly.");
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 2000).unref();
  }

  process.on("SIGINT", gracefulShutdown);
  process.on("SIGTERM", gracefulShutdown);
}
