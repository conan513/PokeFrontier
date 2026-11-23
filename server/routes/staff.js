import crypto from "node:crypto";
import { mutedUsers, cosmeticsDrafts, cosmetics, editDrafts, rewardPoints, users, saveMap, rooms } from "../state.js";
import { json, auth, isStaff } from "../utils.js";
import { notifyPlayer, broadcastToRoom } from "../rooms.js";

export async function handleStaffRoutes(req, res, url, body) {
  if (url.pathname === "/api/mod/ban" && req.method === "POST") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    if (!isStaff(account)) { json(res, 403, { reason: "staff required" }); return; }
    const targetUser = String(body?.user ?? "").trim().toLowerCase();
    const days = Number(body?.days ?? 0);
    const reason = String(body?.reason ?? "Suspended by moderator");
    const u = users.get(targetUser);
    if (!u) { json(res, 404, { reason: "user not found" }); return; }
    u.banned = true;
    u.bannedUntil = days > 0 ? Date.now() + days * 86400000 : null;
    u.banReason = reason;
    users.set(targetUser, u);
    saveMap("users", users);

    for (const [, r] of rooms) {
      for (const [, p] of r) {
        if (p.char?.user?.toLowerCase() === targetUser) {
          try {
            p.ws.send(JSON.stringify({ t: "sys", text: `Your account has been suspended: ${reason}` }));
            p.ws.close();
          } catch { }
        }
      }
    }
    json(res, 200, { ok: true });
    return;
  }

  if (url.pathname === "/api/staff/reach" && req.method === "POST") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    if (!isStaff(account)) { json(res, 403, { reason: "staff required" }); return; }
    const act = String(body?.act ?? "");
    const targetQuery = String(body?.account ?? "").trim().toLowerCase();
    const min = Number(body?.min ?? 10);
    const at = body?.at;

    let targetPlayer = null;
    for (const [, r] of rooms) {
      for (const [, p] of r) {
        if (p.char?.user?.toLowerCase() === targetQuery || p.char?.name?.toLowerCase() === targetQuery) {
          targetPlayer = p;
          break;
        }
      }
      if (targetPlayer) break;
    }

    if (act === "tp") {
      if (!targetPlayer) { json(res, 404, { error: "Player is not online." }); return; }
      json(res, 200, {
        ok: true,
        name: targetPlayer.char.name,
        place: targetPlayer.region,
        x: targetPlayer.lastFrame?.a?.[0] ?? 0,
        z: targetPlayer.lastFrame?.a?.[1] ?? 0,
        n: targetPlayer.channel ?? 1,
      });
      return;
    }

    if (act === "summon") {
      if (!targetPlayer) { json(res, 404, { error: "Player is not online." }); return; }
      const summonPlace = at?.place ?? targetPlayer.region;
      const summonX = at?.x ?? 0;
      const summonZ = at?.z ?? 0;
      const summonN = at?.n ?? 1;
      const summonEv = at?.ev;
      targetPlayer.ws.send(JSON.stringify({
        t: "staff",
        op: "go",
        place: summonPlace,
        x: summonX,
        z: summonZ,
        n: summonN,
        ...(summonEv ? { ev: summonEv } : {}),
        by: account.username,
      }));
      json(res, 200, {
        ok: true,
        name: targetPlayer.char.name,
        place: summonPlace,
        x: summonX,
        z: summonZ,
        n: summonN,
        ...(summonEv ? { ev: summonEv } : {}),
        text: `Summoned ${targetPlayer.char.name}.`,
      });
      return;
    }

    if (act === "mute") {
      mutedUsers.set(targetQuery, Date.now() + min * 60000);
      if (targetPlayer) {
        targetPlayer.ws.send(JSON.stringify({ t: "sys", text: `You have been muted by staff for ${min} minutes.` }));
      }
      json(res, 200, { ok: true, text: `Muted @${targetQuery} for ${min} minutes.` });
      return;
    }

    if (act === "unmute") {
      mutedUsers.delete(targetQuery);
      if (targetPlayer) {
        targetPlayer.ws.send(JSON.stringify({ t: "sys", text: "You have been unmuted." }));
      }
      json(res, 200, { ok: true, text: `Unmuted @${targetQuery}.` });
      return;
    }

    if (act === "kick") {
      if (targetPlayer) {
        targetPlayer.ws.send(JSON.stringify({ t: "sys", text: "You have been kicked by staff." }));
        targetPlayer.ws.close();
      }
      json(res, 200, { ok: true, text: `Kicked @${targetQuery}.` });
      return;
    }

    if (act === "heal") {
      if (targetPlayer) {
        targetPlayer.ws.send(JSON.stringify({ t: "staff", op: "heal" }));
      }
      json(res, 200, { ok: true, text: `Healed ${targetPlayer ? targetPlayer.char.name : targetQuery}.` });
      return;
    }

    json(res, 200, { ok: true, text: "Done." });
    return;
  }

  if (url.pathname === "/api/staff/mon" && req.method === "POST") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    if (!isStaff(account)) { json(res, 403, { reason: "staff required" }); return; }
    const charId = String(body?.char ?? "");
    const ref = body?.ref;
    const mon = body?.mon;
    json(res, 200, { ok: true, char: charId, ref, mon });
    return;
  }

  if (url.pathname === "/api/staff/cosmetics/drafts" && req.method === "GET") {
    const rows = cosmeticsDrafts.get("drafts") ?? [];
    json(res, 200, { ok: true, rows });
    return;
  }

  if (url.pathname === "/api/staff/cosmetics" && req.method === "PUT") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    if (!isStaff(account)) { json(res, 403, { reason: "staff required" }); return; }
    const rows = Array.isArray(body?.rows) ? body.rows : [];
    cosmetics.set("rows", rows);
    saveMap("cosmetics", cosmetics);
    json(res, 200, { ok: true });
    return;
  }

  if (url.pathname === "/api/cosmetics" && req.method === "GET") {
    const rows = cosmetics.get("rows") ?? [];
    json(res, 200, { ok: true, rows });
    return;
  }

  if (url.pathname === "/api/edit/drafts" && req.method === "GET") {
    json(res, 200, { ok: true, drafts: [...editDrafts.values()] });
    return;
  }

  if (url.pathname === "/api/edit/draft" && req.method === "POST") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const id = body?.id || crypto.randomBytes(6).toString("hex");
    editDrafts.set(id, { id, ...body, at: Date.now() });
    saveMap("edit-drafts", editDrafts);
    json(res, 200, { ok: true, id });
    return;
  }

  if (url.pathname === "/api/mail" && req.method === "GET") {
    json(res, 200, { ok: true, n: 0, msgs: [] });
    return;
  }

  if (url.pathname === "/api/claim" && req.method === "POST") {
    json(res, 200, { ok: true, msgs: [] });
    return;
  }

  if (url.pathname.startsWith("/api/rp")) {
    const account = auth(req);
    const username = account?.username?.toLowerCase() ?? "anonymous";
    if (url.pathname === "/api/rp" && req.method === "GET") {
      const rpData = rewardPoints.get(username) ?? { rp: 100, tiers: [] };
      json(res, 200, { ok: true, ...rpData });
      return;
    }
    if (url.pathname === "/api/rp/buy" && req.method === "POST") {
      const current = rewardPoints.get(username) ?? { rp: 100, tiers: [] };
      const cost = Number(body?.cost ?? 0);
      current.rp = Math.max(0, (current.rp ?? 100) - cost);
      rewardPoints.set(username, current);
      saveMap("rp", rewardPoints);
      json(res, 200, { ok: true, rp: current.rp });
      return;
    }
    if (url.pathname === "/api/rp/referrer" && req.method === "POST") {
      json(res, 200, { ok: true });
      return;
    }
    if (url.pathname === "/api/rp/told" && req.method === "GET") {
      json(res, 200, { ok: true, count: 0 });
      return;
    }
  }


  return res.writableEnded;
}
