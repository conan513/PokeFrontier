import crypto from "node:crypto";
import { mutedUsers, cosmeticsDrafts, cosmetics, editDrafts, workshopDrafts, workshopSubmissions, mapBackups, rewardPoints, users, saves, characters, economy, reports, worldEdits, saveMap, rooms, mailQueue, staffLog } from "../state.js";
import { json, auth, isStaff, getUserRoles, appendStaffLog } from "../utils.js";
import { notifyPlayer, broadcastToRoom } from "../rooms.js";
import { handleStaffExtensionRoutes } from "./staff-extensions.js";

export async function handleStaffRoutes(req, res, url, body) {
  if (url.pathname === "/api/mod/bans" && req.method === "GET") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    if (!isStaff(account)) { json(res, 403, { reason: "staff required" }); return; }
    json(res, 200, { bans: [...users.values()].filter((user) => user.banned || user.bannedUntil > Date.now()).map((user) => ({ user: user.username, until: user.bannedUntil ?? null, reason: user.banReason ?? "" })) });
    return;
  }

  if (url.pathname === "/api/mod/ban" && req.method === "DELETE") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    if (!isStaff(account)) { json(res, 403, { reason: "staff required" }); return; }
    const targetUser = String(url.searchParams.get("user") ?? "").trim().toLowerCase();
    const target = users.get(targetUser);
    if (!target) { json(res, 404, { reason: "user not found" }); return; }
    delete target.banned;
    delete target.bannedUntil;
    delete target.banReason;
    delete target.bannedBy;
    users.set(targetUser, target);
    saveMap("users", users);
    appendStaffLog(account.username, "unban", target.username);
    json(res, 200, { ok: true });
    return;
  }

  if (url.pathname.startsWith("/api/staff/")) {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    if (!isStaff(account)) { json(res, 403, { reason: "staff required" }); return; }
    if (handleStaffExtensionRoutes(req, res, url, body)) return;
  }

  if (url.pathname === "/api/staff/players" && req.method === "GET") {
    const online = new Map();
    for (const [, room] of rooms) for (const player of room.values()) {
      online.set(player.char?.id, {
        place: player.place || player.region,
        region: player.region,
        channel: player.channel ?? 1,
        n: player.channel ?? 1,
      });
    }
    const players = [...characters.values()].map((char) => {
      const live = online.get(char.id);
      const roles = getUserRoles(char.user);
      return {
        id: char.id,
        account: char.user.toLowerCase(),
        name: char.name,
        user: char.user,
        roles,
        online: Boolean(live),
        n: live ? live.n : 0,
        region: live?.region ?? "",
        place: live?.place ?? "",
        state: live ? "online" : "offline",
        ...(live ?? {}),
      };
    });
    json(res, 200, { players });
    return;
  }

  if (url.pathname === "/api/staff/roles" && req.method === "POST") {
    const caller = auth(req);
    const accounts = Array.isArray(body?.accounts) ? body.accounts : [];
    const roles = Array.isArray(body?.add) ? body.add : Array.isArray(body?.remove) ? body.remove : [];
    if (roles.some((role) => !["player", "mod", "admin", "gm", "editor", "cm", "supporter"].includes(role))) {
      json(res, 400, { error: "Unknown role." });
      return;
    }
    const changed = [];
    for (const name of accounts) {
      const key = String(name).trim().toLowerCase();
      const user = users.get(key);
      if (!user) continue;
      const before = new Set(Array.isArray(user.roles) ? user.roles : ["player"]);
      const current = new Set(before);
      for (const role of body?.add ?? []) current.add(role);
      for (const role of body?.remove ?? []) current.delete(role);
      if (current.size === before.size && [...current].every((r) => before.has(r))) continue;
      user.roles = [...current];
      users.set(key, user);
      changed.push({ account: key, user: user.username, roles: user.roles });
    }
    if (changed.length) {
      saveMap("users", users);
      appendStaffLog(caller?.username, "roles", changed.map((c) => c.user).join(", "), roles.join(", "));
    }
    json(res, 200, { ok: true, changed });
    return;
  }

  if (url.pathname === "/api/staff/give" && req.method === "POST") {
    const caller = auth(req);
    const charId = String(body?.char ?? "");
    const char = characters.get(charId);
    const key = `${charId}:MAIN`;
    const save = saves.get(key);
    if (!char || !save?.data) { json(res, 404, { error: "Character save not found." }); return; }
    const money = Number.isFinite(Number(body?.money)) ? Math.round(Number(body.money)) : 0;
    const mons = Array.isArray(body?.mons) ? body.mons : [];
    const items = body?.items && typeof body.items === "object" ? body.items : {};
    const rev = (save.rev ?? 0) + 1;

    let isOnline = false;
    for (const room of rooms.values()) {
      for (const p of room.values()) {
        if (p.char?.id === charId) {
          isOnline = true;
          break;
        }
      }
      if (isOnline) break;
    }

    if (isOnline) {
      const delta = {
        ...(money ? { money } : {}),
        ...(mons.length ? { give: mons } : {}),
        ...(Object.keys(items).length ? { items } : {}),
      };
      const pending = mailQueue.get(charId) ?? [];
      pending.push({
        id: `give_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`,
        why: String(body?.note || "Gift from staff"),
        delta,
      });
      mailQueue.set(charId, pending);
      saveMap("mail-queue", mailQueue);
      notifyPlayer(charId, { t: "mail", char: charId, n: pending.length });
    } else {
      const data = structuredClone(save.data);
      data.party = Array.isArray(data.party) ? data.party : [];
      data.box = Array.isArray(data.box) ? data.box : [];
      data.progress = data.progress && typeof data.progress === "object" ? data.progress : {};
      if (money) data.progress.money = Number(data.progress.money ?? 0) + money;
      for (const mon of mons) (data.party.length < 6 ? data.party : data.box).push(mon);
      const savedItems = data.items && typeof data.items === "object" ? data.items : {};
      for (const [item, quantity] of Object.entries(items)) {
        const next = Number(savedItems[item] ?? 0) + Number(quantity);
        if (Number.isFinite(next) && next > 0) savedItems[item] = next;
      }
      data.items = savedItems;
      saves.set(key, { ...save, data, rev, savedAt: Date.now() });
      saveMap("saves", saves);
    }
    appendStaffLog(caller?.username, "give", `${char.name} (@${char.user})`, String(body?.note || ""));
    json(res, 200, { ok: true, char: charId, name: char.name, user: char.user, rev });
    return;
  }

  if (url.pathname === "/api/staff/reports" && req.method === "GET") {
    json(res, 200, { reports: [...reports.values()].sort((a, b) => b.at - a.at) });
    return;
  }

  if (url.pathname === "/api/staff/log" && req.method === "GET") {
    const entries = Array.isArray(staffLog.get("entries")) ? staffLog.get("entries") : [];
    json(res, 200, { ok: true, log: entries, entries });
    return;
  }

  if (url.pathname === "/api/staff/profile" && req.method === "GET") {
    const rawQuery = String(url.searchParams.get("account") ?? url.searchParams.get("user") ?? "").trim().toLowerCase();
    let targetName = rawQuery;
    let target = users.get(targetName);
    if (!target) {
      const byChar = [...characters.values()].find((c) => c.id.toLowerCase() === rawQuery || c.name.toLowerCase() === rawQuery);
      if (byChar) {
        targetName = byChar.user.toLowerCase();
        target = users.get(targetName);
      }
    }
    if (!target) { json(res, 404, { error: "Account not found." }); return; }
    const chars = [...characters.values()].filter((char) => char.user.toLowerCase() === targetName).map((char) => {
      const saveData = saves.get(`${char.id}:MAIN`)?.data ?? {};
      const party = Array.isArray(saveData.party) ? saveData.party : [];
      const maxLevel = party.reduce((m, mon) => Math.max(m, Number(mon?.level ?? mon?.[1] ?? 0)), 0);
      const badges = Array.isArray(saveData.progress?.badges) ? saveData.progress.badges.length : 0;
      const caught = Array.isArray(saveData.progress?.caught) ? saveData.progress.caught.length : 0;
      const { user: _user, ...rest } = char;
      return { ...rest, level: maxLevel || char.level || 1, badges, caught };
    });
    const rp = rewardPoints.get(targetName) ?? { rp: 100, tiers: [], referred: 0, earned: 0, playS: 0, earnedHere: 0 };
    const isBanned = Boolean(target.banned || (target.bannedUntil && target.bannedUntil > Date.now()));
    let live = null;
    let where = null;
    for (const room of rooms.values()) {
      for (const player of room.values()) {
        if (player.char?.user?.toLowerCase() === targetName) {
          const party = Array.isArray(player.party) ? player.party : [];
          live = {
            name: player.char.name,
            place: player.place || player.region,
            x: player.lastA?.[0] ?? player.lastFrame?.a?.[0] ?? 0,
            z: player.lastA?.[2] ?? player.lastA?.[1] ?? player.lastFrame?.a?.[2] ?? 0,
            since: player.joinedAt ?? Date.now(),
            party: party.map((mon) => Array.isArray(mon) ? mon : [Number(mon?.national ?? 0), Number(mon?.level ?? 1), mon?.nick ?? ""]),
          };
          where = { region: player.region, n: player.channel ?? 1, state: "online" };
          break;
        }
      }
      if (live) break;
    }
    json(res, 200, {
      account: targetName,
      user: target.username,
      roles: getUserRoles(target.username),
      createdAt: target.createdAt ?? chars[0]?.createdAt ?? Date.now(),
      lastSeen: target.lastSeen ?? Date.now(),
      ban: isBanned ? { until: target.bannedUntil ?? null, reason: target.banReason ?? "", by: target.bannedBy ?? "" } : null,
      banned: isBanned,
      bannedUntil: target.bannedUntil ?? null,
      characters: chars,
      rp: {
        rp: Number(rp.rp ?? 100),
        referrer: rp.referrer ?? rp.referredBy ?? null,
        earned: Number(rp.earned ?? 0),
        playS: Number(rp.playS ?? 0),
        referred: Number(rp.referred ?? 0),
        earnedHere: Number(rp.earnedHere ?? 0),
      },
      tiers: rp.tiers ?? [],
      ...(live ? { live, where } : {}),
    });
    return;
  }

  if (url.pathname === "/api/staff/economy" && req.method === "PUT") {
    const caller = auth(req);
    const charId = String(url.searchParams.get("char") ?? body?.char ?? "");
    if (charId) {
      if (!characters.has(charId)) { json(res, 404, { error: "Character not found." }); return; }
      const current = economy.get(charId) ?? {};
      const updated = { ...current, ...body, char: charId, updatedAt: Date.now() };
      delete updated.op;
      economy.set(charId, updated);
      saveMap("economy", economy);
      appendStaffLog(caller?.username, "economy", charId);
      json(res, 200, { ok: true, economy: updated });
      return;
    }
    const currentGlobal = economy.get("__global__") ?? { earn: 1, spend: 1 };
    const earnRaw = url.searchParams.get("earn") ?? body?.earn;
    const spendRaw = url.searchParams.get("spend") ?? body?.spend;
    const clampMul = (val, fallback) => {
      const num = Number(val);
      return Number.isFinite(num) && num > 0 ? Math.max(0.1, Math.min(10, Math.round(num * 100) / 100)) : fallback;
    };
    const updated = {
      earn: earnRaw !== null && earnRaw !== undefined ? clampMul(earnRaw, currentGlobal.earn ?? 1) : (currentGlobal.earn ?? 1),
      spend: spendRaw !== null && spendRaw !== undefined ? clampMul(spendRaw, currentGlobal.spend ?? 1) : (currentGlobal.spend ?? 1),
      updatedAt: Date.now(),
    };
    economy.set("__global__", updated);
    saveMap("economy", economy);
    appendStaffLog(caller?.username, "economy", "global", `earn ×${updated.earn}, spend ×${updated.spend}`);
    json(res, 200, { ok: true, economy: updated });
    return;
  }

  if (url.pathname === "/api/staff/rp" && req.method === "POST") {
    const caller = auth(req);
    const username = String(body?.account ?? body?.user ?? "").trim().toLowerCase();
    const target = users.get(username);
    if (!target) { json(res, 404, { error: "Account not found." }); return; }
    const current = rewardPoints.get(username) ?? { rp: 100, tiers: [] };
    const delta = Number(body?.delta ?? body?.amount ?? 0);
    if (!Number.isSafeInteger(delta)) { json(res, 400, { error: "A whole-number RP adjustment is required." }); return; }
    current.rp = Math.max(0, Number(current.rp ?? 0) + delta);
    rewardPoints.set(username, current);
    saveMap("rp", rewardPoints);
    appendStaffLog(caller?.username, "rp", target.username, `${delta >= 0 ? "+" : ""}${delta} RP ${body?.note ?? ""}`.trim());
    json(res, 200, { ok: true, rp: current.rp });
    return;
  }

  if (url.pathname === "/api/staff/save" && req.method === "GET") {
    const charId = String(url.searchParams.get("char") ?? "");
    const char = characters.get(charId);
    if (!char) { json(res, 404, { error: "Character not found." }); return; }
    const save = saves.get(`${charId}:MAIN`) ?? null;
    const data = save?.data ?? {};
    json(res, 200, {
      char: charId,
      name: char.name,
      user: char.user,
      tid: charId,
      box: Array.isArray(data.box) ? data.box : [],
      party: Array.isArray(data.party) ? data.party : [],
      pcBoxes: Array.isArray(data.pcBoxes) ? data.pcBoxes : [],
      save,
    });
    return;
  }

  if (url.pathname === "/api/staff/map-backups") {
    if (req.method === "GET") {
      const source = url.searchParams.get("source");
      if (source) {
        json(res, 200, { backups: [...mapBackups.values()].filter((backup) => backup.source === source).sort((a, b) => b.at - a.at) });
      } else {
        json(res, 200, { sources: [...worldEdits.keys()].sort() });
      }
      return;
    }
    if (req.method === "POST") {
      if (Number.isInteger(Number(body?.restore))) {
        const backup = mapBackups.get(String(body.restore));
        if (!backup) { json(res, 404, { error: "Backup not found." }); return; }
        worldEdits.set(backup.source, { at: Date.now(), rows: structuredClone(backup.rows) });
        saveMap("world-edits", worldEdits);
        broadcastToRoom(backup.source, { t: "edit", op: "replace", region: backup.source, rows: backup.rows, at: Date.now() });
        json(res, 200, { ok: true, source: backup.source });
        return;
      }
      const source = String(body?.source ?? "");
      const edits = worldEdits.get(source);
      if (!source || !edits) { json(res, 404, { error: "World edit source not found." }); return; }
      const id = String(Date.now());
      mapBackups.set(id, { id: Number(id), source, rows: structuredClone(edits.rows ?? []), at: Date.now(), by: auth(req).username });
      saveMap("map-backups", mapBackups);
      json(res, 200, { ok: true, id: Number(id), source });
      return;
    }
  }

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
    u.bannedBy = account.username;
    users.set(targetUser, u);
    saveMap("users", users);
    appendStaffLog(account.username, "ban", u.username, `${days > 0 ? `${days}d ` : ""}${reason}`.trim());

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
    const targetQuery = String(body?.account ?? body?.user ?? "").trim().toLowerCase();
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

    if (act === "warn") {
      const warnText = String(body?.text ?? "").trim();
      if (!warnText) { json(res, 400, { error: "Warning text is required." }); return; }
      if (targetPlayer) {
        targetPlayer.ws.send(JSON.stringify({ t: "notice", name: `Staff (@${account.username})`, text: warnText }));
      }
      appendStaffLog(account.username, "warn", targetQuery, warnText);
      json(res, 200, { ok: true, text: `Warned @${targetQuery}.` });
      return;
    }

    if (act === "mute") {
      if (!Number.isFinite(min) || min <= 0) {
        mutedUsers.delete(targetQuery);
        if (targetPlayer) {
          targetPlayer.ws.send(JSON.stringify({ t: "sys", text: "You have been unmuted." }));
        }
        appendStaffLog(account.username, "unmute", targetQuery);
        json(res, 200, { ok: true, text: `Unmuted @${targetQuery}.` });
        return;
      }
      mutedUsers.set(targetQuery, Date.now() + min * 60000);
      if (targetPlayer) {
        targetPlayer.ws.send(JSON.stringify({ t: "sys", text: `You have been muted by staff for ${min} minutes.` }));
      }
      appendStaffLog(account.username, "mute", targetQuery, `${min}m`);
      json(res, 200, { ok: true, text: `Muted @${targetQuery} for ${min} minutes.` });
      return;
    }

    if (act === "unmute") {
      mutedUsers.delete(targetQuery);
      if (targetPlayer) {
        targetPlayer.ws.send(JSON.stringify({ t: "sys", text: "You have been unmuted." }));
      }
      appendStaffLog(account.username, "unmute", targetQuery);
      json(res, 200, { ok: true, text: `Unmuted @${targetQuery}.` });
      return;
    }

    if (act === "kick") {
      if (targetPlayer) {
        targetPlayer.ws.send(JSON.stringify({ t: "sys", text: "You have been kicked by staff." }));
        targetPlayer.ws.close();
      }
      appendStaffLog(account.username, "kick", targetQuery);
      json(res, 200, { ok: true, text: `Kicked @${targetQuery}.` });
      return;
    }

    if (act === "heal") {
      if (targetPlayer) {
        targetPlayer.ws.send(JSON.stringify({ t: "staff", op: "heal" }));
      }
      appendStaffLog(account.username, "heal", targetQuery);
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
    const ref = body?.ref ?? {};
    const mon = body?.mon;
    const key = `${charId}:MAIN`;
    const save = saves.get(key);
    if (!save?.data || !mon || typeof mon !== "object") {
      json(res, 404, { error: "Character save or Pokémon not found." });
      return;
    }
    const data = structuredClone(save.data);
    const listKey = ref?.from === "party" ? "party" : "box";
    const list = Array.isArray(data[listKey]) ? data[listKey] : null;
    if (!list) {
      json(res, 404, { error: "Target storage list not found." });
      return;
    }
    let idx = ref?.uid ? list.findIndex((entry) => entry?.uid === ref.uid) : -1;
    if (idx === -1 && Number.isInteger(ref?.i) && ref.i >= 0 && ref.i < list.length) idx = ref.i;
    if (idx === -1) {
      json(res, 404, { error: "Target Pokémon not found." });
      return;
    }
    list[idx] = mon;
    data[listKey] = list;
    const rev = (save.rev ?? 0) + 1;
    saves.set(key, { ...save, data, rev, savedAt: Date.now() });
    saveMap("saves", saves);
    appendStaffLog(account.username, "edit-mon", charId, `${listKey}[${idx}]`);
    json(res, 200, { ok: true, char: charId, ref, mon, rev });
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

  if (url.pathname === "/api/edit/draft" && ["POST", "PUT"].includes(req.method)) {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const kind = String(body?.kind ?? "").slice(0, 40);
    const key = String(body?.key ?? "").slice(0, 200);
    if (!kind || !key || !body?.body || typeof body.body !== "object") {
      json(res, 400, { error: "kind, key and object body are required" });
      return;
    }
    const id = `${kind}:${key}`;
    editDrafts.set(id, { id, kind, key, body: body.body, author: account.username, at: Date.now() });
    saveMap("edit-drafts", editDrafts);
    json(res, 200, { ok: true, id });
    return;
  }

  if (url.pathname === "/api/workshop/draft") {
    const account = auth(req);
    if (!account) { json(res, 401, { error: "Sign in to save a workshop draft." }); return; }
    const kind = url.searchParams.get("kind") ?? body?.kind;
    if (!["map", "cosmetics"].includes(kind)) { json(res, 400, { error: "Unknown draft kind." }); return; }
    const key = `${account.username.toLowerCase()}:${kind}`;
    if (req.method === "GET") {
      const draft = workshopDrafts.get(key);
      json(res, 200, { ok: true, body: draft?.body ?? null, at: draft?.at ?? 0 });
      return;
    }
    if (req.method === "PUT") {
      if (!body?.body || typeof body.body !== "object" || Array.isArray(body.body)) {
        json(res, 400, { error: "A draft object is required." });
        return;
      }
      if (Buffer.byteLength(JSON.stringify(body.body)) > 1_500_000) {
        json(res, 413, { error: "The workshop draft is too large." });
        return;
      }
      const at = Date.now();
      workshopDrafts.set(key, { user: account.username, kind, body: body.body, at });
      saveMap("workshop-drafts", workshopDrafts);
      json(res, 200, { ok: true, at });
      return;
    }
  }

  if (url.pathname === "/api/workshop/submit" && req.method === "POST") {
    const account = auth(req);
    if (!account) { json(res, 401, { error: "Sign in to send a workshop submission." }); return; }
    const kind = String(body?.kind ?? "");
    const title = String(body?.title ?? "").trim();
    if (!["map", "cosmetics"].includes(kind) || !title || !body?.body || typeof body.body !== "object") {
      json(res, 400, { error: "A valid kind, title and submission body are required." });
      return;
    }
    if (title.length > 80 || Buffer.byteLength(JSON.stringify(body.body)) > 1_500_000) {
      json(res, 413, { error: "The title or submission is too large." });
      return;
    }
    const nextId = Math.max(0, ...[...workshopSubmissions.keys()].map(Number).filter(Number.isFinite)) + 1;
    const submission = {
      id: nextId,
      user: account.username,
      kind,
      title,
      note: String(body?.note ?? "").slice(0, 2000),
      discord: String(body?.discord ?? "").slice(0, 32),
      body: body.body,
      status: "pending",
      at: Date.now(),
    };
    workshopSubmissions.set(String(nextId), submission);
    saveMap("workshop-submissions", workshopSubmissions);
    json(res, 201, { ok: true, submission });
    return;
  }

  if (url.pathname === "/api/workshop/mine" && req.method === "GET") {
    const account = auth(req);
    if (!account) { json(res, 401, { error: "Sign in to view your submissions." }); return; }
    const submissions = [...workshopSubmissions.values()]
      .filter((submission) => submission.user.toLowerCase() === account.username.toLowerCase())
      .sort((a, b) => b.at - a.at);
    json(res, 200, { ok: true, submissions });
    return;
  }

  if (url.pathname === "/api/workshop/review" && req.method === "GET") {
    const account = auth(req);
    if (!account) { json(res, 401, { error: "Sign in required." }); return; }
    if (!isStaff(account)) { json(res, 403, { error: "Staff access required." }); return; }
    const decided = url.searchParams.get("decided") === "1";
    const submissions = [...workshopSubmissions.values()]
      .filter((submission) => decided ? submission.status !== "pending" : submission.status === "pending")
      .sort((a, b) => b.at - a.at)
      .map(({ body: _body, ...submission }) => submission);
    json(res, 200, { ok: true, submissions });
    return;
  }

  if (url.pathname === "/api/workshop/review/one" && req.method === "GET") {
    const account = auth(req);
    if (!account) { json(res, 401, { error: "Sign in required." }); return; }
    if (!isStaff(account)) { json(res, 403, { error: "Staff access required." }); return; }
    const submission = workshopSubmissions.get(String(url.searchParams.get("id") ?? ""));
    if (!submission) { json(res, 404, { error: "Submission not found." }); return; }
    json(res, 200, { ok: true, body: submission.body });
    return;
  }

  if (url.pathname === "/api/workshop/decide" && req.method === "POST") {
    const account = auth(req);
    if (!account) { json(res, 401, { error: "Sign in required." }); return; }
    if (!isStaff(account)) { json(res, 403, { error: "Staff access required." }); return; }
    const submission = workshopSubmissions.get(String(body?.id ?? ""));
    const verdict = String(body?.verdict ?? "");
    if (!submission || submission.status !== "pending") { json(res, 404, { error: "Pending submission not found." }); return; }
    if (!["accept", "credit", "reject"].includes(verdict)) { json(res, 400, { error: "Unknown decision." }); return; }
    const status = verdict === "accept" ? "accepted" : verdict === "credit" ? "credited" : "rejected";
    const at = Date.now();
    const decided = { ...submission, status, reason: String(body?.reason ?? "").slice(0, 500), decidedBy: account.username, decidedAt: at };
    workshopSubmissions.set(String(submission.id), decided);
    saveMap("workshop-submissions", workshopSubmissions);
    if (verdict === "accept" && submission.kind === "map") {
      const author = users.get(submission.user.toLowerCase());
      if (author) {
        author.roles = [...new Set([...(Array.isArray(author.roles) ? author.roles : ["player"]), "editor"])];
        users.set(submission.user.toLowerCase(), author);
        saveMap("users", users);
      }
    }
    if (verdict === "accept" && submission.kind === "cosmetics" && Array.isArray(submission.body.rows)) {
      const current = cosmetics.get("rows") ?? [];
      const merged = new Map(current);
      for (const [key, value] of submission.body.rows) if (typeof key === "string" && value) merged.set(key, value);
      cosmetics.set("rows", [...merged]);
      saveMap("cosmetics", cosmetics);
    }
    json(res, 200, { ok: true, status, at });
    return;
  }

  const RP_WARES = [
    { id: "rareCandy5", item: "rareCandy", n: 5, cost: 15 },
    { id: "ultraBall10", item: "ultraBall", n: 10, cost: 10 },
    { id: "ppMax", item: "ppMax", n: 1, cost: 25 },
    { id: "abilityPatch", item: "abilityPatch", n: 1, cost: 40 },
    { id: "masterBall", item: "masterBall", n: 1, cost: 100 },
  ];

  if (url.pathname === "/api/mail" && req.method === "GET") {
    const account = auth(req);
    if (!account) { json(res, 200, { ok: true, n: 0, msgs: [] }); return; }
    const charId = url.searchParams.get("char") ?? "";
    const userKey = account.username.toLowerCase();
    const charMsgs = charId ? (mailQueue.get(charId) ?? []) : [];
    const userMsgs = mailQueue.get(`user:${userKey}`) ?? [];
    const all = [...charMsgs, ...userMsgs];
    json(res, 200, { ok: true, n: all.length, msgs: all });
    return;
  }

  if (url.pathname === "/api/claim" && req.method === "POST") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const charId = String(body?.char ?? "");
    const rev = Number(body?.rev ?? Date.now()) + 1;
    const userKey = account.username.toLowerCase();
    const charMsgs = charId ? (mailQueue.get(charId) ?? []) : [];
    const userMsgs = mailQueue.get(`user:${userKey}`) ?? [];
    const claimed = [...charMsgs, ...userMsgs].map((m, idx) => ({
      t: "settled",
      id: m.id || `mail_${Date.now()}_${idx}`,
      why: m.why || "mail",
      delta: m.delta || {},
      rev: rev + idx,
      mail: true,
    }));
    if (charId && charMsgs.length) { mailQueue.delete(charId); }
    if (userMsgs.length) { mailQueue.delete(`user:${userKey}`); }
    if (claimed.length) saveMap("mail-queue", mailQueue);
    json(res, 200, { ok: true, msgs: claimed });
    return;
  }

  if (url.pathname.startsWith("/api/rp")) {
    const account = auth(req);
    const username = account?.username?.toLowerCase() ?? "anonymous";
    const getRpRecord = (u) => {
      const rec = rewardPoints.get(u) ?? { rp: 100, tiers: [], referred: 0, earned: 0, told: false };
      const referrer = rec.referrer ?? rec.referredBy;
      const referred = rec.referred ?? 0;
      return {
        rp: rec.rp ?? 100,
        tiers: rec.tiers ?? [],
        referred,
        earned: rec.earned ?? referred * 25,
        told: !!rec.told,
        ...(referrer ? { referrer, referredBy: referrer } : {}),
      };
    };
    if (url.pathname === "/api/rp" && req.method === "GET") {
      json(res, 200, { ok: true, ...getRpRecord(username), wares: RP_WARES });
      return;
    }
    if (url.pathname === "/api/rp/buy" && req.method === "POST") {
      if (!account) { json(res, 401, { reason: "login required" }); return; }
      const itemId = String(body?.id ?? "");
      const ware = RP_WARES.find((w) => w.id === itemId);
      const current = getRpRecord(username);
      const cost = ware ? ware.cost : Math.max(0, Number(body?.cost ?? 0));
      if (!ware && cost <= 0) {
        json(res, 400, { reason: "Unknown RP item." });
        return;
      }
      if (current.rp < cost) {
        json(res, 400, { reason: "Not enough RP." });
        return;
      }
      current.rp -= cost;
      rewardPoints.set(username, current);
      saveMap("rp", rewardPoints);
      if (ware?.item) {
        const key = `user:${username}`;
        const pending = mailQueue.get(key) ?? [];
        pending.push({
          id: `rp_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`,
          why: `RP shop: ${ware.item}`,
          delta: { items: { [ware.item]: ware.n ?? 1 } },
        });
        mailQueue.set(key, pending);
        saveMap("mail-queue", mailQueue);
      }
      json(res, 200, { ok: true, ...current, wares: RP_WARES });
      return;
    }
    if (url.pathname === "/api/rp/referrer" && req.method === "POST") {
      if (!account) { json(res, 401, { reason: "login required" }); return; }
      const targetRaw = String(body?.user ?? "").trim();
      const targetKey = targetRaw.toLowerCase();
      if (!targetKey || targetKey === username) {
        json(res, 400, { reason: "Invalid referrer." });
        return;
      }
      const targetUser = users.get(targetKey);
      if (!targetUser) {
        json(res, 404, { reason: "Trainer not found." });
        return;
      }
      const current = getRpRecord(username);
      if (current.referrer || current.referredBy) {
        json(res, 400, { reason: "Referrer already set." });
        return;
      }
      current.referredBy = targetUser.username;
      current.referrer = targetUser.username;
      rewardPoints.set(username, current);
      const refRec = getRpRecord(targetKey);
      refRec.rp += 25;
      refRec.referred = (refRec.referred || 0) + 1;
      refRec.earned = (refRec.earned || 0) + 25;
      rewardPoints.set(targetKey, refRec);
      saveMap("rp", rewardPoints);
      json(res, 200, { ok: true, ...current, named: targetUser.username, wares: RP_WARES });
      return;
    }
    if (url.pathname === "/api/rp/told" && req.method === "GET") {
      const current = getRpRecord(username);
      json(res, 200, { ok: true, count: current.referred || 0 });
      return;
    }
    if (url.pathname === "/api/rp/told" && req.method === "POST") {
      if (!account) { json(res, 401, { reason: "login required" }); return; }
      const current = getRpRecord(username);
      current.told = true;
      rewardPoints.set(username, current);
      saveMap("rp", rewardPoints);
      json(res, 200, { ok: true, ...current, wares: RP_WARES });
      return;
    }
  }


  return res.writableEnded;
}
