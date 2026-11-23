import { WebSocket } from "ws";
import { mutedUsers, loginAttempts, accountCreationAttempts, rooms, activeNpcLocks } from "./state.js";
import { setWeather } from "./utils.js";

const weatherCycle = ["clear", "rain", "sun", "fog"];
let weatherCycleIdx = 0;
let weatherTick = 0;
let cleanupInterval = null;

export function startMaintenance() {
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
      let expiredWild = false;
      for (const [wildId, wild] of r.wilds) {
        if (now - wild.updatedAt > 600000) {
          r.wilds.delete(wildId);
          expiredWild = true;
        }
      }
      if (expiredWild) {
        const packet = JSON.stringify({ t: "wilds", list: [...r.wilds.values()].map((wild) => wild.wire) });
        for (const [, player] of r) {
          if (player.ws.readyState === WebSocket.OPEN) player.ws.send(packet);
        }
      }
    }
    for (const [npcKey, lock] of activeNpcLocks) {
      if (now - lock.at > 600000) activeNpcLocks.delete(npcKey);
    }

    // Dynamic Weather Engine rotation every 10 ticks (5 minutes)
    weatherTick++;
    if (weatherTick % 10 === 0) {
      weatherCycleIdx = (weatherCycleIdx + 1) % weatherCycle.length;
      const newSky = weatherCycle[weatherCycleIdx];
      const activeRegions = new Set([...rooms.values()].filter((room) => room.size > 0).map((room) => room.region));
      for (const region of activeRegions) setWeather(region, newSky);
    }
  }, 30000);
}

export function setupGracefulShutdown(server) {
  function gracefulShutdown() {
    console.log("Shutting down pokem server cleanly...");
    if (cleanupInterval) clearInterval(cleanupInterval);
    for (const [, r] of rooms) {
      for (const [, p] of r) {
        try {
          p.ws.send(JSON.stringify({ t: "sys", text: "Server is restarting or shutting down." }));
          p.ws.close();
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
