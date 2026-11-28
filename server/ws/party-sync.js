import { WebSocket } from "ws";

export function sendPartySync(ctx) {
  try {
    const { ws, id, char } = ctx;
    const room = ctx.room;
    if (!room) return;

    const partySyncData = [];
    for (const [otherId, other] of room) {
      if (otherId === id || !other.char || other.char.user !== char?.user) continue;
      const otherParty = other.party ?? other.state?.party ?? [];
      for (const member of otherParty) {
        if (!Array.isArray(member) || member.length < 2 || Number(member[0]) <= 0) continue;
        const [national, level] = member;
        partySyncData.push({
          id: otherId,
          national,
          level: Number(level) || 1,
          shiny: other.shiny?.[national] ?? 0,
          tier: other.tier?.[national] ?? 0,
          size: other.size?.[national] ?? 1,
        });
      }
    }

    if (partySyncData.length > 0 && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ t: "partySync", data: partySyncData }));
    }
  } catch { }
}

export function startPartySync(ctx, intervalMs = 30_000) {
  if (ctx.partySyncInterval) return false;
  ctx.partySyncInterval = setInterval(() => sendPartySync(ctx), intervalMs);
  return true;
}

export function stopPartySync(ctx) {
  if (!ctx.partySyncInterval) return;
  clearInterval(ctx.partySyncInterval);
  ctx.partySyncInterval = null;
}