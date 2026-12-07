import crypto from "node:crypto";

const JOIN_TICKET_TTL_MS = 30_000;
const joinTickets = new Map();

export function issueJoinTicket(token, pathname) {
  const now = Date.now();
  for (const [ticket, record] of joinTickets) {
    if (record.expiresAt <= now) joinTickets.delete(ticket);
  }

  const ticket = crypto.randomBytes(24).toString("base64url");
  joinTickets.set(ticket, { token, pathname, expiresAt: now + JOIN_TICKET_TTL_MS });
  return ticket;
}

export function consumeJoinTicket(ticket, pathname) {
  if (typeof ticket !== "string" || !ticket) return null;
  const record = joinTickets.get(ticket);
  if (!record) return null;
  joinTickets.delete(ticket);
  if (record.expiresAt <= Date.now() || record.pathname !== pathname) return null;
  return record.token;
}
