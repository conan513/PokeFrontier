import { randomUUID } from "node:crypto";
import { WebSocket } from "ws";
import { rooms } from "../state.js";

const wildsByScope = new Map();
const MAX_WILDS_PER_SCOPE = 160;
const WILD_TTL_MS = 5 * 60_000;

function scopeFor(ctx) {
  return ctx.eventId
    ? `${ctx.currentRegion}:ev:${ctx.eventId}`
    : `${ctx.currentRegion}:region`;
}

function roomsFor(ctx) {
  if (ctx.eventId) {
    const key = `${ctx.currentRegion}:ev:${ctx.eventId}`;
    const room = rooms.get(key);
    return room ? [[key, room]] : [];
  }
  const prefix = `${ctx.currentRegion}:`;
  return [...rooms.entries()].filter(([key]) => key.startsWith(prefix) && !key.startsWith(`${prefix}ev:`));
}

function wildsFor(ctx) {
  const scope = scopeFor(ctx);
  let wilds = wildsByScope.get(scope);
  if (!wilds) {
    wilds = new Map();
    wildsByScope.set(scope, wilds);
  }
  return wilds;
}

function broadcast(ctx, payload, excludeId) {
  const json = JSON.stringify(payload);
  for (const [, room] of roomsFor(ctx)) {
    for (const [playerId, player] of room) {
      if (playerId !== excludeId && player.ws.readyState === WebSocket.OPEN) player.ws.send(json);
    }
  }
}

function snapshot(wilds) {
  return [...wilds.values()].map(({ wire }) => ({ ...wire }));
}

function broadcastSnapshot(ctx, wilds) {
  broadcast(ctx, { t: "wilds", list: snapshot(wilds) });
}

function expireOld(wilds, now = Date.now()) {
  for (const [id, wild] of wilds) {
    if (now - wild.updatedAt > WILD_TTL_MS) wilds.delete(id);
  }
}

function findNearby(wilds, message, now) {
  for (const wild of wilds.values()) {
    if (wild.wire.national !== Number(message.national) || now - wild.createdAt > 1500) continue;
    if (Math.hypot(wild.wire.x - Number(message.x), wild.wire.z - Number(message.z)) <= 1.5) return wild;
  }
  return null;
}

function callWild(ctx, message, wilds) {
  const national = Math.trunc(Number(message.national));
  const x = Number(message.x);
  const z = Number(message.z);
  if (!Number.isInteger(national) || national < 1 || national > 2000 || !Number.isFinite(x) || !Number.isFinite(z)) return;

  const now = Date.now();
  expireOld(wilds, now);
  let wild = findNearby(wilds, { ...message, national, x, z }, now);
  if (!wild) {
    if (wilds.size >= MAX_WILDS_PER_SCOPE) wilds.delete(wilds.keys().next().value);
    const id = `wild-${randomUUID()}`;
    const wire = {
      id,
      national,
      level: Math.max(1, Math.min(100, Math.trunc(Number(message.level) || 1))),
      x: Math.round(x * 100) / 100,
      z: Math.round(z * 100) / 100,
      facing: Number.isFinite(Number(message.facing)) ? Number(message.facing) : 0,
      anim: Number.isFinite(Number(message.anim)) ? Number(message.anim) : 0,
      coop: true,
    };
    wild = { wire, participants: new Set(), createdAt: now, updatedAt: now };
    wilds.set(id, wild);
  } else {
    wild.updatedAt = now;
  }
  broadcast(ctx, { t: "wd", add: [{ ...wild.wire }] });
  broadcastSnapshot(ctx, wilds);
}

function claimWild(ctx, message, wilds, wild) {
  if (!wild) return;
  wild.participants.add(ctx.id);
  wild.updatedAt = Date.now();
  wild.wire = { ...wild.wire, by: wild.wire.by ?? ctx.id, coop: true };
  ctx.ws.send(JSON.stringify({ t: "wild", op: "claimed", id: wild.wire.id, hp: wild.wire.hp }));
  broadcastSnapshot(ctx, wilds);
}

function moveWild(ctx, message, wild) {
  if (!wild || !wild.participants.has(ctx.id)) return;
  const wire = wild.wire;
  const x = Number(message.x);
  const z = Number(message.z);
  if (Number.isFinite(x)) wire.x = Math.round(x * 100) / 100;
  if (Number.isFinite(z)) wire.z = Math.round(z * 100) / 100;
  if (Number.isFinite(Number(message.hp))) wire.hp = Math.max(0, Math.min(1, Number(message.hp)));
  if (message.sh !== undefined) wire.sh = message.sh;
  if (message.lk !== undefined) wire.lk = message.lk;
  wild.updatedAt = Date.now();
  const move = [wire.id, wire.x, wire.z, wire.facing ?? 0, wire.anim ?? 0, wire.by ?? null, wire.air ?? 0, wire.sh ?? 0, wire.hp, wire.lk ?? 0];
  broadcast(ctx, { t: "wd", s: [move] });
}

function endWild(ctx, message, wilds, wild) {
  if (!wild || !wild.participants.has(ctx.id)) return;
  const definitiveEnd = ["fainted", "caught", "captured", "taken"].includes(String(message.why || ""));
  if (definitiveEnd || Number(message.hp) <= 0) {
    wilds.delete(wild.wire.id);
    broadcastSnapshot(ctx, wilds);
    return;
  }
  wild.participants.delete(ctx.id);
  if (wild.wire.by === ctx.id) wild.wire.by = wild.participants.values().next().value ?? null;
  wild.updatedAt = Date.now();
  broadcastSnapshot(ctx, wilds);
}

export function sendWildSnapshot(ctx) {
  const wilds = wildsFor(ctx);
  expireOld(wilds);
  ctx.ws.send(JSON.stringify({ t: "wilds", list: snapshot(wilds) }));
}

export function handleWildlife(ctx, message) {
  if (message.t !== "wild") return false;
  const wilds = wildsFor(ctx);
  expireOld(wilds);
  const id = String(message.id ?? "");
  const wild = wilds.get(id);
  switch (message.op) {
    case "call":
      callWild(ctx, message, wilds);
      break;
    case "sync":
    case "pull":
      sendWildSnapshot(ctx);
      break;
    case "claim":
      claimWild(ctx, message, wilds, wild);
      break;
    case "pos":
      moveWild(ctx, message, wild);
      break;
    case "end":
      endWild(ctx, message, wilds, wild);
      break;
    case "swing":
      if (wild?.participants.has(ctx.id)) {
        broadcast(ctx, { t: "wd", sw: [[id, message.move, message.x, message.z, message.f, message.aim]] }, ctx.id);
      }
      break;
    default:
      if (wild?.participants.has(ctx.id)) broadcast(ctx, { ...message, id: ctx.id }, ctx.id);
      break;
  }
  return true;
}

export function releaseWildParticipant(ctx) {
  const wilds = wildsByScope.get(scopeFor(ctx));
  if (!wilds) return;
  for (const wild of wilds.values()) {
    if (!wild.participants.delete(ctx.id)) continue;
    if (wild.wire.by === ctx.id) wild.wire.by = wild.participants.values().next().value ?? null;
    wild.updatedAt = Date.now();
  }
  broadcastSnapshot(ctx, wilds);
}