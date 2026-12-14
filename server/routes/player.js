import crypto from "node:crypto";
import { sqlite, saves, quests, npcState, parties, battles, trades, friends, guilds, guildInvites, mounts, gymState, economy, accountBoxes, accountBoxNames, saveMap, characters, rooms, battleMoves } from "../state.js";
import { json, auth, hasBlockedUser } from "../utils.js";
import { notifyPlayer } from "../rooms.js";

export async function handlePlayerRoutes(req, res, url, body) {
  if (url.pathname === "/api/seat" && req.method === "POST") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    if (typeof body?.server !== "string" || !body.server.trim()) {
      json(res, 400, { reason: "server required" });
      return;
    }
    json(res, 200, { ok: true });
    return;
  }

  if (url.pathname === "/api/save" && ["GET", "PUT", "DELETE"].includes(req.method)) {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const char = url.searchParams.get("char");
    const slot = String(body?.slot || url.searchParams.get("slot") || "MAIN");
    if (!char || characters.get(char)?.user !== account.username) { json(res, 403, { reason: "wrong character" }); return; }
    const key = `${char}:${slot}`;
    if (req.method === "DELETE") {
      saves.delete(key);
      saveMap("saves", saves);
      json(res, 200, { resetAt: Date.now() });
      return;
    }
    if (req.method === "PUT") {
      const current = saves.get(key);
      if (body?.baseRev !== undefined && current?.rev > 0 && Number(body.baseRev) < current.rev) {
        json(res, 409, { error: "changed" });
        return;
      }
      const rev = (current?.rev ?? 0) + 1;
      const savedAt = Number(body?.savedAt) || Date.now();
      saves.set(key, { rev, data: body?.data, savedAt, slot, ...(body?.version !== undefined ? { version: body.version } : {}) });
      saveMap("saves", saves);
      json(res, 200, { rev, own: null, ...(body?.journal ? { journal: { ok: true } } : {}) });
      return;
    }
    const save = saves.get(key);
    if (!save) { json(res, 404, { reason: "no save" }); return; }
    json(res, 200, { ...save, resetAt: 0 });
    return;
  }

  if (url.pathname === "/api/quests") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const char = url.searchParams.get("char") ?? "";
    if (req.method === "GET") { json(res, 200, { quests: quests.get(char) ?? [], npc: npcState.get(char) ?? {} }); return; }
    if (req.method === "PUT") {
      quests.set(char, Array.isArray(body?.quests) ? body.quests : []);
      npcState.set(char, body?.npc ?? {});
      saveMap("quests", quests);
      saveMap("npc-state", npcState);
      json(res, 200, { ok: true });
      return;
    }
  }

  if (url.pathname === "/api/party") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const char = url.searchParams.get("char") ?? "";
    if (req.method === "GET") { json(res, 200, { party: parties.get(char) ?? [] }); return; }
    if (req.method === "PUT") {
      parties.set(char, Array.isArray(body?.members) ? body.members : []);
      saveMap("parties", parties);
      json(res, 200, { ok: true, members: parties.get(char) });
      return;
    }
  }

  if (url.pathname === "/api/battles") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const char = url.searchParams.get("char") ?? "";
    if (!char || characters.get(char)?.user !== account.username) { json(res, 403, { reason: "wrong character" }); return; }
    if (req.method === "GET") { json(res, 200, { battle: battles.get(char) ?? null }); return; }
    if (req.method === "PUT") {
      const existing = battles.get(char);
      if (!existing) {
        const battle = { id: crypto.randomBytes(8).toString("hex"), char, phase: "active", players: [char], state: { enemyHp: 57, playerHp: 57, turn: 0, enemy: body?.enemy ?? { species: "Rattata", level: 5 } }, updatedAt: Date.now() };
        battles.set(char, battle);
        saveMap("battles", battles);
        json(res, 200, battle);
        return;
      }
      if (body?.action) {
        if (existing.phase !== "active") { json(res, 409, { reason: "battle is not active", battle: existing }); return; }
        const move = battleMoves.get(String(body.action.move ?? ""));
        if (!move) { json(res, 400, { reason: "unknown move" }); return; }
        const damage = move.category === "status" ? 0 : Math.max(1, move.power - 5);
        const state = existing.state ?? {};
        const hp = Math.max(0, Number(state.enemyHp ?? 57) - damage);
        const aiDamage = hp <= 0 ? 0 : 3 + (Number(state.turn ?? 0) % 5);
        const playerHp = Math.max(0, Number(state.playerHp ?? 57) - aiDamage);
        const turn = Number(state.turn ?? 0) + 1;
        const updated = { ...existing, phase: hp <= 0 ? "won" : playerHp <= 0 ? "lost" : "active", state: { ...state, enemyHp: hp, playerHp, turn, lastAction: { move: body.action.move, power: move.power }, aiAction: hp <= 0 ? null : { move: "Tackle", power: aiDamage } }, updatedAt: Date.now() };
        battles.set(char, updated);
        saveMap("battles", battles);
        json(res, 200, updated);
        return;
      }
    }
  }

  if (url.pathname === "/api/trades") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const normalizeOffer = (offer = {}) => ({
      pokemonUid: typeof offer.pokemonUid === "string" ? offer.pokemonUid : null,
      money: Number.isSafeInteger(offer.money) && offer.money > 0 ? offer.money : 0,
    });
    if (req.method === "POST") {
      const from = String(body?.char ?? "");
      const to = String(body?.to ?? "");
      if (characters.get(from)?.user !== account.username || !characters.has(to) || from === to) {
        json(res, 403, { reason: "invalid trade participants" });
        return;
      }
      const id = crypto.randomBytes(12).toString("hex");
      const trade = { id, participants: [from, to], offers: { [from]: normalizeOffer(body?.offer) }, accepted: [], state: "open", createdAt: Date.now() };
      trades.set(id, trade);
      saveMap("trades", trades);
      json(res, 201, { trade });
      return;
    }
    const char = url.searchParams.get("char") ?? "";
    if (req.method === "GET") { json(res, 200, { trade: trades.get(char) ?? null }); return; }
    if (req.method === "PUT") {
      trades.set(char, { char, offer: body?.offer ?? null, state: body?.state ?? "pending", updatedAt: Date.now() });
      saveMap("trades", trades);
      json(res, 200, { ok: true, trade: trades.get(char) });
      return;
    }
  }

  if (url.pathname.startsWith("/api/trades/") && url.pathname.endsWith("/accept") && req.method === "POST") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const id = url.pathname.split("/").at(-2);
    const char = String(body?.char ?? "");
    const trade = trades.get(id);
    if (!trade || !trade.participants.includes(char) || characters.get(char)?.user !== account.username) {
      json(res, 404, { reason: "trade not found" });
      return;
    }
    if (trade.state !== "open") { json(res, 409, { reason: "trade is not open", trade }); return; }
    trade.offers[char] = body?.offer ? {
      pokemonUid: typeof body.offer.pokemonUid === "string" ? body.offer.pokemonUid : null,
      money: Number.isSafeInteger(body.offer.money) && body.offer.money > 0 ? body.offer.money : 0,
    } : (trade.offers[char] ?? { pokemonUid: null, money: 0 });
    trade.accepted = [...new Set([...trade.accepted, char])];
    if (trade.accepted.length < 2) {
      trades.set(id, trade);
      saveMap("trades", trades);
      json(res, 200, { ok: true, settled: false, trade });
      return;
    }

    const [first, second] = trade.participants;
    const firstKey = `${first}:MAIN`;
    const secondKey = `${second}:MAIN`;
    const firstSave = saves.get(firstKey);
    const secondSave = saves.get(secondKey);
    if (!firstSave?.data || !secondSave?.data) {
      json(res, 409, { reason: "both trainers need a cloud save before trading" });
      return;
    }
    const firstData = structuredClone(firstSave.data);
    const secondData = structuredClone(secondSave.data);
    const firstOffer = trade.offers[first] ?? { pokemonUid: null, money: 0 };
    const secondOffer = trade.offers[second] ?? { pokemonUid: null, money: 0 };

    const removePokemon = (data, uid) => {
      if (!uid) return null;
      for (const field of ["party", "box"]) {
        const list = Array.isArray(data[field]) ? data[field] : [];
        const index = list.findIndex((mon) => mon?.uid === uid);
        if (index >= 0) return list.splice(index, 1)[0];
      }
      return null;
    };
    const addPokemon = (data, mon) => {
      if (!mon) return;
      data.party = Array.isArray(data.party) ? data.party : [];
      data.box = Array.isArray(data.box) ? data.box : [];
      (data.party.length < 6 ? data.party : data.box).push(mon);
    };
    const firstMon = removePokemon(firstData, firstOffer.pokemonUid);
    const secondMon = removePokemon(secondData, secondOffer.pokemonUid);
    if ((firstOffer.pokemonUid && !firstMon) || (secondOffer.pokemonUid && !secondMon)) {
      json(res, 409, { reason: "offered Pokémon no longer belongs to the offering trainer" });
      return;
    }
    firstData.progress = firstData.progress && typeof firstData.progress === "object" ? firstData.progress : {};
    secondData.progress = secondData.progress && typeof secondData.progress === "object" ? secondData.progress : {};
    const firstMoney = Number(firstData.progress.money ?? 0);
    const secondMoney = Number(secondData.progress.money ?? 0);
    if (firstMoney < firstOffer.money || secondMoney < secondOffer.money) {
      json(res, 409, { reason: "not enough money for the accepted offer" });
      return;
    }
    addPokemon(firstData, secondMon);
    addPokemon(secondData, firstMon);
    firstData.progress.money = firstMoney - firstOffer.money + secondOffer.money;
    secondData.progress.money = secondMoney - secondOffer.money + firstOffer.money;

    const now = Date.now();
    const nextSaves = new Map(saves);
    nextSaves.set(firstKey, { ...firstSave, data: firstData, rev: (firstSave.rev ?? 0) + 1, savedAt: now });
    nextSaves.set(secondKey, { ...secondSave, data: secondData, rev: (secondSave.rev ?? 0) + 1, savedAt: now });
    const completedTrade = { ...trade, state: "settled", settledAt: now };
    const nextTrades = new Map(trades);
    nextTrades.set(id, completedTrade);
    sqlite.db.transaction(() => {
      sqlite.set("saves", Object.fromEntries(nextSaves));
      sqlite.set("trades", Object.fromEntries(nextTrades));
    })();
    saves.clear();
    for (const [key, value] of nextSaves) saves.set(key, value);
    trades.set(id, completedTrade);
    json(res, 200, { ok: true, settled: true, trade: completedTrade });
    return;
  }

  if (url.pathname === "/api/friends") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const userKey = account.username;
    const current = friends.get(userKey) ?? friends.get(userKey.toLowerCase()) ?? [];

    const resolveFriends = (list) => {
      const onlineByUser = new Map();
      for (const [roomKey, r] of rooms) {
        if (roomKey.includes(":ev:")) continue;
        const lastColon = roomKey.lastIndexOf(":");
        const region = r.region || (lastColon > 0 ? roomKey.slice(0, lastColon) : roomKey);
        const ch = lastColon > 0 ? Number(roomKey.slice(lastColon + 1)) : 1;
        const channel = Number.isFinite(ch) && ch > 0 ? ch : 1;
        for (const [, p] of r) {
          const uname = p.char?.user?.toLowerCase();
          if (!uname || p.ws?.readyState !== 1) continue;
          onlineByUser.set(uname, { player: p, region, channel });
        }
      }
      const charByUser = new Map();
      for (const [, c] of characters) {
        const uname = c.user?.toLowerCase();
        if (uname && !charByUser.has(uname)) charByUser.set(uname, c);
      }
      const selfLower = userKey.toLowerCase();
      return list
        .filter((f) => !(f && typeof f.user === "string" && f.user.toLowerCase() === selfLower))
        .map((f) => {
        if (!f || typeof f.user !== "string") return f;
        const uname = f.user.toLowerCase();
        const online = f.state === "friend" ? onlineByUser.get(uname) : null;
        const fallbackChar = charByUser.get(uname);
        if (online) {
          const p = online.player;
          const place = p.place || online.region;
          const name = p.char?.name || f.name || f.user;
          const look = p.look ?? p.state?.look ?? p.char?.look ?? fallbackChar?.look ?? f.look;
          const at = Array.isArray(p.lastA) && p.lastA.length >= 2
            ? [Number(p.lastA[0]), Number(p.lastA[1])]
            : undefined;
          return {
            ...f,
            name,
            ...(look ? { look } : {}),
            where: {
              name,
              region: online.region,
              place,
              n: online.channel,
              state: "online",
              ...(at ? { at } : {}),
            },
          };
        }
        const offLook = f.look ?? fallbackChar?.look;
        const offName = f.name ?? fallbackChar?.name;
        return {
          ...f,
          ...(offName ? { name: offName } : {}),
          ...(offLook ? { look: offLook } : {}),
          where: null,
        };
      });
    };

    if (req.method === "GET") {
      json(res, 200, { ok: true, friends: resolveFriends(current), code: userKey });
      return;
    }
    if (req.method === "POST") {
      const targetUser = (body?.user ?? "").replace(/^@/, "").toLowerCase();
      if (!targetUser || targetUser === userKey.toLowerCase()) {
        json(res, 400, { ok: false, reason: targetUser ? "cannot add yourself" : "invalid user" });
        return;
      }
      if (hasBlockedUser(targetUser, userKey)) {
        json(res, 403, { ok: false, reason: "user does not accept requests from you" });
        return;
      }
      const existing = current.find((f) => f.user?.toLowerCase() === targetUser);
      let next;
      if (existing) {
        next = current;
      } else {
        next = [...current, { user: targetUser, state: "friend", where: null }];
        friends.set(userKey, next);
        saveMap("friends", friends);
      }
      notifyPlayer(targetUser, { t: "friend-request", user: userKey });
      json(res, 200, { ok: true, state: "friend", user: targetUser, friends: resolveFriends(next) });
      return;
    }
    if (req.method === "DELETE") {
      const targetUser = (url.searchParams.get("user") ?? "").replace(/^@/, "").toLowerCase();
      const next = current.filter((f) => f.user?.toLowerCase() !== targetUser);
      friends.set(userKey, next);
      saveMap("friends", friends);
      json(res, 200, { ok: true, friends: resolveFriends(next) });
      return;
    }
    if (req.method === "PUT") {
      friends.set(userKey, Array.isArray(body?.friends) ? body.friends : []);
      saveMap("friends", friends);
      json(res, 200, { ok: true, friends: resolveFriends(friends.get(userKey)) });
      return;
    }
  }

  if (url.pathname === "/api/guild") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const char = url.searchParams.get("char") ?? "";
    if (req.method === "GET") {
      const gEntry = guilds.get(char);
      const currentGuildName = typeof gEntry?.guild === "object" ? gEntry?.guild?.name : gEntry?.guild;
      if (!currentGuildName) {
        json(res, 200, {
          guild: null,
          role: null,
          invites: guildInvites.get(char) ?? []
        });
        return;
      }

      const isLeader = gEntry.role === "Leader" || gEntry.role === "leader" || gEntry.leader === true || gEntry.guild?.leads === true;
      const members = [];
      for (const [cId, entry] of guilds.entries()) {
        const entryGName = typeof entry?.guild === "object" ? entry?.guild?.name : entry?.guild;
        if (entryGName && entryGName.toLowerCase() === currentGuildName.toLowerCase()) {
          const charData = characters.get(cId);
          const entryIsLead = entry.role === "Leader" || entry.role === "leader" || entry.leader === true || entry.guild?.leads === true;
          members.push({
            name: charData?.name || cId,
            user: charData?.user || "",
            leader: entryIsLead
          });
        }
      }

      const selfChar = characters.get(char);
      if (!members.some(m => m.name === (selfChar?.name || char))) {
        members.push({
          name: selfChar?.name || char,
          user: account.username,
          leader: isLeader
        });
      }

      json(res, 200, {
        ok: true,
        guild: {
          name: currentGuildName,
          leads: isLeader,
          ...(gEntry.emblem ? { emblem: gEntry.emblem } : {})
        },
        role: isLeader ? "Leader" : (gEntry.role || "Member"),
        members,
        invites: []
      });
      return;
    }
    if (req.method === "PUT") {
      const gName = typeof body?.guild === "object" ? body?.guild?.name : body?.guild;
      const isLead = body?.role === "Leader" || body?.role === "leader" || body?.leader === true || body?.guild?.leads === true;
      guilds.set(char, {
        guild: gName ?? null,
        role: body?.role ?? (isLead ? "Leader" : "Member"),
        leader: isLead,
        updatedAt: Date.now()
      });
      saveMap("guilds", guilds);
      json(res, 200, { ok: true, guild: guilds.get(char) }); return;
    }
  }

  if (url.pathname === "/api/mounts") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const char = url.searchParams.get("char") ?? "";
    if (req.method === "GET") { json(res, 200, mounts.get(char) ?? { riding: false, flying: false, species: null }); return; }
    if (req.method === "PUT") {
      mounts.set(char, { riding: body?.riding === true, flying: body?.flying === true, species: body?.species ?? null, place: body?.place ?? "", updatedAt: Date.now() });
      saveMap("mounts", mounts);
      json(res, 200, { ok: true, mount: mounts.get(char) }); return;
    }
  }

  if (url.pathname === "/api/gym-state") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const char = url.searchParams.get("char") ?? "";
    if (req.method === "GET") { json(res, 200, gymState.get(char) ?? { badges: [], league: null, tower: null }); return; }
    if (req.method === "PUT") {
      gymState.set(char, { badges: Array.isArray(body?.badges) ? body.badges : [], league: body?.league ?? null, tower: body?.tower ?? null, updatedAt: Date.now() });
      saveMap("gym-state", gymState);
      json(res, 200, { ok: true, state: gymState.get(char) }); return;
    }
  }

  if (url.pathname === "/api/economy") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const char = url.searchParams.get("char") ?? "";
    if (req.method === "GET") { json(res, 200, economy.get(char) ?? { money: 3000, stall: null, inventory: [] }); return; }
    if (req.method === "PUT") {
      economy.set(char, { money: Number(body?.money ?? 3000), stall: body?.stall ?? null, inventory: Array.isArray(body?.inventory) ? body.inventory : [], updatedAt: Date.now() });
      saveMap("economy", economy);
      json(res, 200, { ok: true, economy: economy.get(char) }); return;
    }
  }

  const ACCOUNT_BOX_COUNT = 200;
  const getBoxEntries = (username) => {
    const lowerKey = username.toLowerCase();
    let entries = accountBoxes.get(lowerKey);
    if (!entries && lowerKey !== username && accountBoxes.has(username)) {
      entries = accountBoxes.get(username);
      accountBoxes.set(lowerKey, entries);
      accountBoxes.delete(username);
      saveMap("account-boxes", accountBoxes);
    }
    entries = Array.isArray(entries) ? entries : [];
    const usedSlots = new Set(entries.filter((e) => Number.isInteger(e?.slot) && e.slot >= 0).map((e) => e.slot));
    let nextSlot = 0;
    let changed = false;
    const normalized = entries.map((entry) => {
      if (Number.isInteger(entry?.slot) && entry.slot >= 0) return entry;
      while (usedSlots.has(nextSlot)) nextSlot++;
      usedSlots.add(nextSlot);
      changed = true;
      return { ...entry, slot: nextSlot };
    });
    if (changed) {
      accountBoxes.set(lowerKey, normalized);
      saveMap("account-boxes", accountBoxes);
    }
    return { lowerKey, entries: normalized };
  };

  if (url.pathname === "/api/account-box") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const { lowerKey, entries } = getBoxEntries(account.username);
    if (req.method === "GET") {
      const box = Math.max(0, Number.parseInt(url.searchParams.get("box") ?? "0", 10) || 0);
      const counts = Array(ACCOUNT_BOX_COUNT).fill(0);
      for (const entry of entries) {
        const b = Math.floor(entry.slot / 30);
        if (b >= 0 && b < counts.length) counts[b]++;
      }
      const mons = entries.filter((entry) => Math.floor(entry.slot / 30) === box);
      const names = accountBoxNames.get(lowerKey) ?? {};
      json(res, 200, { ok: true, box, open: ACCOUNT_BOX_COUNT, names, counts, mons, list: entries });
      return;
    }
    if (req.method === "POST") {
      const charId = String(body?.char ?? "");
      const charSaveKey = charId ? `${charId}:MAIN` : "";
      const charSave = charSaveKey ? saves.get(charSaveKey) : null;
      const baseRev = Math.max(Number(body?.rev ?? 0), Number(charSave?.rev ?? 0));
      const rev = baseRev + 1;
      const id = "acctbox_" + Date.now();

      if (body?.put) {
        const usedSlots = new Set(entries.map((entry) => entry.slot));
        let targetSlot = Number.isInteger(body?.to) && body.to >= 0 ? body.to : null;
        if (targetSlot !== null && usedSlots.has(targetSlot)) {
          json(res, 409, { ok: false, text: "That Account Box slot already holds a Pokémon." });
          return;
        }
        if (targetSlot === null) {
          targetSlot = 0;
          while (usedSlots.has(targetSlot)) targetSlot++;
        }
        const uid = body.put.uid || body.put.mon?.uid || body.put.rec?.uid || crypto.randomBytes(6).toString("hex");
        let mon = body.put.mon || body.put.rec || null;
        if (!mon && charSave?.data) {
          const listKey = body.put.from === "party" ? "party" : "box";
          const list = Array.isArray(charSave.data[listKey]) ? charSave.data[listKey] : [];
          const idx = uid ? list.findIndex((m) => m?.uid === uid) : Number(body.put.i ?? -1);
          const found = idx >= 0 ? list[idx] : list[Number(body.put.i ?? -1)];
          if (found) mon = structuredClone(found);
        }
        if (!mon) {
          mon = {
            uid,
            national: Number(body.put.national ?? 0),
            level: Number(body.put.level ?? 1),
          };
        }
        if (!mon.uid) mon = { ...mon, uid };
        if (charSave?.data) {
          const updatedData = structuredClone(charSave.data);
          const listKey = body.put.from === "party" ? "party" : "box";
          if (Array.isArray(updatedData[listKey])) {
            const removeIdx = updatedData[listKey].findIndex((m) => m?.uid === uid);
            if (removeIdx >= 0) updatedData[listKey].splice(removeIdx, 1);
            else if (Number.isInteger(body.put.i) && body.put.i >= 0 && body.put.i < updatedData[listKey].length) {
              updatedData[listKey].splice(body.put.i, 1);
            }
          }
          saves.set(charSaveKey, { ...charSave, data: updatedData, rev, savedAt: Date.now() });
          saveMap("saves", saves);
        }
        const entry = {
          uid,
          slot: targetSlot,
          mon,
          by: account.username,
          byChar: charId,
          at: Date.now(),
        };
        const next = [...entries, entry];
        accountBoxes.set(lowerKey, next);
        saveMap("account-boxes", accountBoxes);
        const delta = {
          take: [{ from: body.put.from ?? "box", uid: entry.uid, i: body.put.i ?? 0 }],
        };
        json(res, 200, { ok: true, id, why: "Account Box: put in", delta, rev });
        return;
      }

      if (body?.take) {
        const uid = typeof body.take === "string" ? body.take : body.take?.uid;
        const index = entries.findIndex((x) => x.uid === uid || x.mon?.uid === uid);
        if (index === -1) {
          json(res, 400, { ok: false, why: "not found", text: "That Pokémon is no longer in the Account Box." });
          return;
        }
        const mon = entries[index].mon;
        const next = entries.filter((_, i) => i !== index);
        accountBoxes.set(lowerKey, next);
        saveMap("account-boxes", accountBoxes);
        if (charSave?.data) {
          const updatedData = structuredClone(charSave.data);
          updatedData.party = Array.isArray(updatedData.party) ? updatedData.party : [];
          updatedData.box = Array.isArray(updatedData.box) ? updatedData.box : [];
          if (updatedData.party.length < 6 && body?.slot === undefined) updatedData.party.push(mon);
          else updatedData.box.push(mon);
          saves.set(charSaveKey, { ...charSave, data: updatedData, rev, savedAt: Date.now() });
          saveMap("saves", saves);
        }
        const delta = {
          give: [mon],
          ...(Number.isInteger(body?.slot) ? { slot: body.slot } : {}),
        };
        json(res, 200, { ok: true, id, why: "Account Box: taken out", delta, rev });
        return;
      }

      if (typeof body?.shift === "string" && Number.isInteger(body?.to) && body.to >= 0) {
        const idx = entries.findIndex((x) => x.uid === body.shift || x.mon?.uid === body.shift);
        if (idx === -1) {
          json(res, 404, { ok: false, text: "That Pokémon is no longer in the Account Box." });
          return;
        }
        const next = entries.map((entry) => ({ ...entry }));
        const otherIdx = next.findIndex((x, i) => i !== idx && x.slot === body.to);
        const oldSlot = next[idx].slot;
        next[idx].slot = body.to;
        if (otherIdx !== -1) next[otherIdx].slot = oldSlot;
        accountBoxes.set(lowerKey, next);
        saveMap("account-boxes", accountBoxes);
        json(res, 200, { ok: true });
        return;
      }

      if (Number.isInteger(body?.box) && body.box >= 0 && body.box < ACCOUNT_BOX_COUNT && typeof body?.name === "string") {
        const names = { ...(accountBoxNames.get(lowerKey) ?? {}) };
        const trimmed = body.name.trim().slice(0, 24);
        if (trimmed) names[String(body.box)] = trimmed;
        else delete names[String(body.box)];
        accountBoxNames.set(lowerKey, names);
        saveMap("account-box-names", accountBoxNames);
        json(res, 200, { ok: true, names });
        return;
      }

      json(res, 200, { ok: true, list: entries, mons: entries });
      return;
    }
  }

  if (url.pathname === "/api/account-box/search" && req.method === "GET") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const { entries } = getBoxEntries(account.username);
    const dex = new Set((url.searchParams.get("dex") ?? "").split(",").filter(Boolean).map(Number).filter(Number.isFinite));
    const nick = (url.searchParams.get("nick") ?? "").trim().toLowerCase();
    const shiny = url.searchParams.get("shiny");
    const minLevel = Number(url.searchParams.get("min") ?? 0);
    const maxLevel = Number(url.searchParams.get("max") ?? 999);
    const page = Math.max(0, Number.parseInt(url.searchParams.get("page") ?? "0", 10) || 0);
    const matches = entries.filter((entry) => {
      const mon = entry.mon ?? entry;
      const national = Number(mon.national ?? mon.species ?? mon.dex);
      const level = Number(mon.level ?? mon.lv ?? 0);
      if (dex.size && !dex.has(national)) return false;
      if (nick && !String(mon.nick ?? "").toLowerCase().includes(nick)) return false;
      if (shiny === "1" && !mon.shiny) return false;
      return level >= minLevel && level <= maxLevel;
    });
    const pageSize = 30;
    const slice = matches.slice(page * pageSize, (page + 1) * pageSize);
    json(res, 200, {
      ok: true,
      mons: slice,
      list: slice,
      page,
      total: matches.length,
      more: (page + 1) * pageSize < matches.length,
    });
    return;
  }


  return res.writableEnded;
}
