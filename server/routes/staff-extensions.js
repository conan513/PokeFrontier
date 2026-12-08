import crypto from "node:crypto";
import {
  mailQueue, rooms, saveMap, staffBoard, staffEventEntries, staffEventStock, staffFlags,
  staffPrizes, staffServerCaps, tokens, users, worldEvents,
} from "../state.js";
import { auth, getUserRoles, isStaff, json, appendStaffLog } from "../utils.js";
import { broadcastToAllRooms, presenceSockets } from "../rooms.js";
import { advanceLineQueues } from "../ws/index.js";

const STAFF_PATHS = new Set([
  "/api/staff/board",
  "/api/staff/board/snapshot",
  "/api/staff/board/post",
  "/api/staff/cash",
  "/api/staff/events",
  "/api/staff/events/announce",
  "/api/staff/events/entries",
  "/api/staff/events/stock",
  "/api/staff/events/winners",
  "/api/staff/flag",
  "/api/staff/flags",
  "/api/staff/passes/refund-unused",
  "/api/staff/password",
  "/api/staff/prizes",
  "/api/staff/servers",
  "/api/staff/subs/end-renewals",
]);

const PAYMENT_UNAVAILABLE = {
  ok: false,
  error: "payments_unavailable",
  text: "Payment provider integration is not configured on this server.",
  reason: "Payment provider integration is not configured.",
};

function currentServer() {
  return String(process.env.SERVER_ID ?? "local").slice(0, 40);
}

function serverSummary() {
  const id = currentServer();
  let playing = 0;
  for (const room of rooms.values()) {
    for (const player of room.values()) {
      if (player.joined && player.ws?.readyState === 1) playing++;
    }
  }
  return [{
    id,
    playing,
    held: 0,
    supporters: 0,
    free: playing,
    cap: Number(staffServerCaps.get(id) ?? 0),
  }];
}

function makeBoardPost(body, account) {
  const kind = String(body?.kind ?? "");
  const allowed = new Set(["request", "note", "status", "close", "reopen", "approve", "decline"]);
  const text = String(body?.text ?? "").trim().slice(0, 2000);
  if (!allowed.has(kind) || (!text && kind !== "close" && kind !== "reopen")) return null;
  const thread = String(body?.thread ?? "").trim().slice(0, 80)
    || (kind === "request" ? crypto.randomBytes(8).toString("hex") : "");
  if (!thread) return null;
  const savedPosts = staffBoard.get("posts");
  const posts = Array.isArray(savedPosts) ? savedPosts : [];
  const post = {
    id: crypto.randomBytes(8).toString("hex"),
    kind,
    text,
    thread,
    user: account.username,
    role: "staff",
    at: Date.now(),
    extra: body?.extra && typeof body.extra === "object"
      ? body.extra
      : body?.request && typeof body.request === "object" ? body.request : {},
  };
  const updated = [...posts, post].slice(-1000);
  staffBoard.set("posts", updated);
  staffBoard.set("boardAt", post.at);
  saveMap("staff-board", staffBoard);
  return post;
}

function sendUnavailable(res) {
  json(res, 503, PAYMENT_UNAVAILABLE);
}

export function handleStaffExtensionRoutes(req, res, url, body) {
  if (!STAFF_PATHS.has(url.pathname)) return false;
  const account = auth(req);
  if (!account) {
    json(res, 401, { reason: "login required" });
    return true;
  }
  if (!isStaff(account)) {
    json(res, 403, { reason: "staff required" });
    return true;
  }

  if (url.pathname === "/api/staff/board" && req.method === "GET") {
    const posts = staffBoard.get("posts") ?? [];
    json(res, 200, {
      posts,
      boardAt: staffBoard.get("boardAt") ?? 0,
      beat: staffBoard.get("beat") ?? null,
    });
    return true;
  }
  if (url.pathname === "/api/staff/board/snapshot" && req.method === "GET") {
    json(res, 200, { rowData: staffBoard.get("rowData") ?? {} });
    return true;
  }
  if (url.pathname === "/api/staff/board/post" && req.method === "POST") {
    const post = makeBoardPost(body, account);
    if (!post) {
      json(res, 400, { error: "A valid board post is required." });
      return true;
    }
    json(res, 200, { ok: true, post });
    return true;
  }

  if (url.pathname === "/api/staff/cash" && req.method === "GET") {
    sendUnavailable(res);
    return true;
  }
  if (url.pathname === "/api/staff/cash" && req.method === "PUT") {
    sendUnavailable(res);
    return true;
  }

  if (url.pathname === "/api/staff/events" && req.method === "GET") {
    const events = [...worldEvents.values()].map((event) => ({
      ...event,
      entries: (staffEventEntries.get(event.id) ?? []).length,
      stock: (staffEventStock.get(event.id) ?? []).map((entry) => ({
        ...entry,
        left: entry.n,
        total: entry.n,
      })),
    })).sort((a, b) => b.starts - a.starts);
    json(res, 200, { events });
    return true;
  }
  if (url.pathname === "/api/staff/events" && req.method === "POST") {
    const name = String(body?.name ?? "").trim().slice(0, 120);
    const starts = Number(body?.starts);
    const ends = Number(body?.ends);
    if (!name || !Number.isFinite(starts) || !Number.isFinite(ends) || ends <= starts) {
      json(res, 400, { error: "An event name, start time and later end time are required." });
      return true;
    }
    const id = crypto.randomBytes(8).toString("hex");
    const event = {
      id,
      name,
      title: name,
      rules: String(body?.rules ?? "").slice(0, 300),
      text: String(body?.rules ?? "").slice(0, 1000),
      kind: String(body?.kind ?? "tag").slice(0, 40),
      place: String(body?.place ?? "").slice(0, 120),
      region: String(body?.place ?? "").slice(0, 120),
      entries: 0,
      announced: false,
      stock: [],
      starts,
      ends,
      state: starts > Date.now() ? "scheduled" : "active",
      by: account.username,
      updatedAt: Date.now(),
    };
    worldEvents.set(id, event);
    saveMap("world-events", worldEvents);
    json(res, 201, { ok: true, event });
    return true;
  }
  if (url.pathname === "/api/staff/events/announce" && req.method === "POST") {
    const event = worldEvents.get(String(body?.id ?? ""));
    if (!event) {
      json(res, 404, { error: "Event not found." });
      return true;
    }
    broadcastToAllRooms({
      t: "notice",
      name: "Event",
      text: `${event.title}${event.text ? `: ${event.text}` : ""}`,
    });
    event.announced = true;
    event.updatedAt = Date.now();
    worldEvents.set(event.id, event);
    saveMap("world-events", worldEvents);
    json(res, 200, { ok: true });
    return true;
  }
  if (url.pathname === "/api/staff/events/entries" && req.method === "GET") {
    const id = String(url.searchParams.get("id") ?? "");
    if (!worldEvents.has(id)) {
      json(res, 404, { error: "Event not found." });
      return true;
    }
    json(res, 200, { entries: staffEventEntries.get(id) ?? [] });
    return true;
  }
  if (url.pathname === "/api/staff/events/entries" && req.method === "POST") {
    const id = String(body?.id ?? "");
    const user = String(body?.user ?? "").trim();
    if (!worldEvents.has(id) || !user) {
      json(res, 400, { error: "An event and entrant are required." });
      return true;
    }
    const target = users.get(user.toLowerCase());
    if (!target) {
      json(res, 404, { error: "Trainer not found." });
      return true;
    }
    const entries = staffEventEntries.get(id) ?? [];
    if (!entries.some((entry) => String(entry?.user ?? "").toLowerCase() === target.username.toLowerCase())) {
      entries.push({ name: target.username, user: target.username, how: "added", by: account.username, at: Date.now() });
      staffEventEntries.set(id, entries);
      saveMap("staff-event-entries", staffEventEntries);
    }
    json(res, 200, { ok: true, entries });
    return true;
  }
  if (url.pathname === "/api/staff/events/stock" && req.method === "POST") {
    const id = String(body?.id ?? "");
    const cm = String(body?.cm ?? "").trim();
    const item = String(body?.item ?? "").trim();
    const count = Number(body?.n);
    if (!worldEvents.has(id) || !cm || !item || !Number.isSafeInteger(count) || count < 0 || count > 999) {
      json(res, 400, { error: "A valid event, CM, item and stock count are required." });
      return true;
    }
    const savedStock = staffEventStock.get(id);
    const stock = Array.isArray(savedStock) ? savedStock : [];
    const existing = stock.find((entry) => String(entry?.cm ?? "").toLowerCase() === cm.toLowerCase() && entry.item === item);
    if (existing) existing.n = count;
    else stock.push({ cm, item, n: count, by: account.username, at: Date.now() });
    staffEventStock.set(id, stock);
    saveMap("staff-event-stock", staffEventStock);
    json(res, 200, { ok: true });
    return true;
  }
  if (url.pathname === "/api/staff/events/winners" && req.method === "POST") {
    const id = String(body?.id ?? "");
    const event = worldEvents.get(id);
    const winners = Array.isArray(body?.winners) ? body.winners : [];
    if (!event || !winners.length || winners.length > 100) {
      json(res, 400, { error: "A valid event and winner list are required." });
      return true;
    }
    const resolvedWinners = winners.map((winner) => {
      const target = users.get(String(winner?.user ?? "").trim().toLowerCase());
      const note = String(winner?.note ?? "").trim().slice(0, 500);
      const item = winner?.item ? String(winner.item).trim().slice(0, 80) : "";
      const count = Number(winner?.n ?? 1);
      if (!target || !note || (item && (!Number.isSafeInteger(count) || count < 1 || count > 99))) return null;
      return { winner, target, note, item, count };
    });
    if (resolvedWinners.some((entry) => !entry)) {
      json(res, 400, { error: "Every prize must have a known trainer and a note; item quantities must be 1–99." });
      return true;
    }
    for (const { target, note, item, count } of resolvedWinners) {
      const prizeId = String(crypto.randomInt(1, 2_000_000_000));
      staffPrizes.set(prizeId, {
        id: prizeId,
        event: id,
        eventName: event.title,
        user: target.username,
        by: account.username,
        at: Date.now(),
        note,
        ...(item ? { item, n: count } : {}),
        state: "pending",
      });
    }
    saveMap("staff-prizes", staffPrizes);
    json(res, 200, { ok: true });
    return true;
  }

  if (url.pathname === "/api/staff/flags" && req.method === "GET") {
    const flags = [...staffFlags.values()]
      .map((flag) => ({
        ...flag,
        target: flag.target ?? flag.user ?? "",
        user: flag.user ?? flag.target ?? "",
        detail: flag.detail ?? flag.note ?? "",
        note: flag.note ?? flag.detail ?? "",
      }))
      .sort((a, b) => b.at - a.at);
    json(res, 200, { flags });
    return true;
  }
  if (url.pathname === "/api/staff/flag" && req.method === "POST") {
    const user = String(body?.user ?? body?.target ?? "").trim();
    const target = users.get(user.toLowerCase());
    const note = String(body?.note ?? body?.detail ?? "").trim().slice(0, 1000);
    if (!target || !note) {
      json(res, 400, { error: "A known trainer and a reason are required." });
      return true;
    }
    const id = crypto.randomBytes(8).toString("hex");
    const flag = {
      id,
      target: target.username,
      user: target.username,
      detail: note,
      note,
      by: account.username,
      at: Date.now(),
      state: "open",
    };
    staffFlags.set(id, flag);
    saveMap("staff-flags", staffFlags);
    appendStaffLog(account.username, "flag", target.username, note);
    json(res, 200, { ok: true, flag });
    return true;
  }

  if (url.pathname === "/api/staff/prizes" && req.method === "GET") {
    const prizes = [...staffPrizes.values()];
    json(res, 200, {
      pending: prizes.filter((prize) => prize.state === "pending").sort((a, b) => a.at - b.at),
      decided: prizes.filter((prize) => prize.state !== "pending").sort((a, b) => b.at - a.at),
    });
    return true;
  }
  if (url.pathname === "/api/staff/prizes" && req.method === "POST") {
    const prize = staffPrizes.get(String(body?.id ?? ""));
    if (!prize || prize.state !== "pending") {
      json(res, 404, { error: "Pending prize not found." });
      return true;
    }
    prize.state = body?.ok === true ? "approved" : "declined";
    prize.decidedBy = account.username;
    prize.decidedAt = Date.now();
    staffPrizes.set(String(prize.id), prize);
    if (prize.state === "approved") {
      const key = `user:${prize.user.toLowerCase()}`;
      const pending = mailQueue.get(key) ?? [];
      pending.push({
        id: `prize_${prize.id}`,
        why: prize.note || `Event prize: ${prize.eventName}`,
        ...(prize.item ? { delta: { items: { [prize.item]: prize.n ?? 1 } } } : { delta: {} }),
      });
      mailQueue.set(key, pending);
      saveMap("mail-queue", mailQueue);
    }
    saveMap("staff-prizes", staffPrizes);
    json(res, 200, { ok: true, text: `Prize ${prize.state}.` });
    return true;
  }

  if (url.pathname === "/api/staff/servers" && req.method === "GET") {
    json(res, 200, { servers: serverSummary() });
    return true;
  }
  if (url.pathname === "/api/staff/servers" && req.method === "PUT") {
    const id = String(body?.server ?? "");
    const cap = Number(body?.cap);
    if (id !== currentServer() || !Number.isSafeInteger(cap) || cap < 0 || cap > 999_999) {
      json(res, 400, { error: "A valid server and non-negative whole-number cap are required." });
      return true;
    }
    staffServerCaps.set(id, cap);
    saveMap("staff-server-caps", staffServerCaps);
    advanceLineQueues(id);
    json(res, 200, { ok: true, servers: serverSummary() });
    return true;
  }

  if (url.pathname === "/api/staff/password" && req.method === "POST") {
    if (!getUserRoles(account.username).includes("admin")) {
      json(res, 403, { error: "Admin role required." });
      return true;
    }
    const username = String(body?.account ?? "").trim().toLowerCase();
    const user = users.get(username);
    if (!user) {
      json(res, 404, { error: "Account not found." });
      return true;
    }
    const password = crypto.randomBytes(12).toString("base64url");
    const salt = crypto.randomBytes(16).toString("hex");
    user.passwordHash = crypto.scryptSync(password, salt, 64).toString("hex") + `:${salt}`;
    users.set(username, user);
    saveMap("users", users);
    let revokedTokens = false;
    for (const [token, session] of tokens) {
      if (session.username.toLowerCase() === username) {
        tokens.delete(token);
        revokedTokens = true;
      }
    }
    if (revokedTokens) saveMap("tokens", tokens);
    for (const room of rooms.values()) {
      for (const player of room.values()) {
        if (player.char?.user?.toLowerCase() === username) player.ws.close(4005, "SignedOut");
      }
    }
    for (const presence of presenceSockets) {
      if (presence.user?.toLowerCase() === username) presence.ws.close(4005, "SignedOut");
    }
    json(res, 200, { ok: true, user: user.username, password });
    return true;
  }

  if (url.pathname === "/api/staff/passes/refund-unused" && req.method === "POST") {
    sendUnavailable(res);
    return true;
  }
  if (url.pathname === "/api/staff/subs/end-renewals" && req.method === "POST") {
    sendUnavailable(res);
    return true;
  }
  return false;
}
