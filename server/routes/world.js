import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { root } from "../config.js";
import { rooms, users, saves, worldEdits, safetyRules, letters, worldEvents, stalls, reports, matchmakingQueue, sbases, tales, boards, saveMap, worldWarmStatus, characters, inflightAssets, friends, guilds, economy, activeParties, tourneys, charQuests } from "../state.js";
import { json, auth, calendarEvents, setWeather, isStaff } from "../utils.js";
import { notifyPlayer, broadcastToRoom } from "../rooms.js";
import { canAccessLocalRomSource } from "../local-rom-access.js";
import { upstreamAsset } from "../assets.js";

let cachedBuildInfo = null;

function uniqueProgressCount(value) {
  const entries = Array.isArray(value)
    ? value.map((entry) => entry && typeof entry === "object" ? entry.national ?? entry.id : entry)
    : value && typeof value === "object"
      ? Object.keys(value)
      : [];
  return new Set(entries
    .filter((entry) => (typeof entry === "number" || (typeof entry === "string" && /^\d+$/.test(entry)))
      && Number.isSafeInteger(Number(entry))
      && Number(entry) > 0)
    .map(Number)).size;
}

function leaderboardRows(entries) {
  return entries
    .filter((entry) => entry && typeof entry.name === "string" && entry.name && Number.isFinite(entry.value))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name))
    .slice(0, 25)
    .map(({ name, value, note }) => ({
      name: name.slice(0, 100),
      value,
      ...(typeof note === "string" ? { note: note.slice(0, 120) } : {}),
    }));
}

function localLeaderboards() {
  const trainers = [];
  const dexCaught = [];
  const dexSeen = [];
  const rankedByFormat = new Map();
  const towerById = new Map();
  const factionById = new Map();
  const guildMembers = new Map();
  const titleCounts = [];

  for (const [charId, char] of characters) {
    if (!char || typeof char.name !== "string" || !char.name) continue;
    const save = saves.get(`${charId}:MAIN`) ?? saves.get(charId);
    const data = save?.data && typeof save.data === "object" ? save.data : {};
    const progress = data.progress && typeof data.progress === "object" ? data.progress : {};
    const caught = uniqueProgressCount(progress.caught);
    const seen = uniqueProgressCount(progress.seen);
    if (caught > 0) dexCaught.push({ name: char.name, value: caught });
    if (seen > 0) dexSeen.push({ name: char.name, value: seen });

    const level = data.trainerLevel;
    if (Number.isSafeInteger(level) && level > 0) trainers.push({ name: char.name, value: level });

    const unlocks = charQuests.get(charId)?.unlocks;
    const unlockedTitles = Array.isArray(unlocks)
      ? new Set(unlocks.filter((unlock) => typeof unlock === "string" && unlock.startsWith("title."))).size
      : 0;
    if (unlockedTitles > 0) titleCounts.push({ name: char.name, value: unlockedTitles });

    const ratings = char.ratings && typeof char.ratings === "object" ? char.ratings : {};
    for (const [format, result] of Object.entries(ratings)) {
      if (!result || typeof result !== "object") continue;
      const { elo, wins, losses } = result;
      if (typeof elo !== "number"
        || !Number.isFinite(elo)
        || typeof wins !== "number"
        || !Number.isSafeInteger(wins)
        || typeof losses !== "number"
        || !Number.isSafeInteger(losses)
        || wins < 0
        || losses < 0
        || wins + losses === 0) continue;
      const rows = rankedByFormat.get(format) ?? [];
      rows.push({ name: char.name, value: elo, note: `${wins + losses} games` });
      rankedByFormat.set(format, rows);
    }

    const towerBest = progress.tower?.best;
    if (towerBest && typeof towerBest === "object" && !Array.isArray(towerBest)) {
      for (const [towerId, bestValue] of Object.entries(towerBest)) {
        const value = bestValue;
        if (!Number.isSafeInteger(value) || value <= 0) continue;
        const rows = towerById.get(towerId) ?? [];
        rows.push({ name: char.name, value });
        towerById.set(towerId, rows);
      }
    }

    const factionScores = progress.factions;
    if (factionScores && typeof factionScores === "object" && !Array.isArray(factionScores)) {
      for (const [factionId, score] of Object.entries(factionScores)) {
        if (!/^[a-z]{2,16}$/.test(factionId) || typeof score !== "number" || !Number.isFinite(score)) continue;
        const value = score;
        const rows = factionById.get(factionId) ?? [];
        rows.push({ name: char.name, value: Math.floor(value) });
        factionById.set(factionId, rows);
      }
    }

    const guild = guilds.get(charId)?.guild;
    const guildName = typeof guild === "string" ? guild : guild?.name;
    if (typeof guildName === "string" && guildName.trim()) {
      const members = guildMembers.get(guildName.trim()) ?? [];
      members.push(char.name);
      guildMembers.set(guildName.trim(), members);
    }
  }

  const formatLabel = (format) => ({
    standard: "Open Level 50",
    doubles: "Doubles",
    tower: "Tower",
    frontier: "Frontier",
  }[format] ?? format.replace(/[-_]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()));
  const knownFormats = new Set(["standard", ...rankedByFormat.keys()]);
  const rankedBoards = [...knownFormats].map((format) => ({
    id: format,
    name: formatLabel(format),
    unit: "rating",
    rows: leaderboardRows(rankedByFormat.get(format) ?? []),
  }));
  const towerIds = new Set(["battle-tower", ...towerById.keys()]);
  const towerBoards = [...towerIds].map((towerId) => ({
    id: towerId,
    name: towerId.replace(/[-_]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()),
    unit: "streak",
    rows: leaderboardRows(towerById.get(towerId) ?? []),
  }));
  const factionIds = factionById.size ? [...factionById.keys()] : ["faction"];
  const factionBoards = factionIds.map((factionId) => ({
    id: factionId,
    name: factionId === "faction" ? "Faction standing" : factionId.replace(/[-_]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()),
    unit: "pts",
    rows: leaderboardRows(factionById.get(factionId) ?? []),
  }));
  const guildRows = [...guildMembers.entries()].map(([name, members]) => ({
    name,
    value: members.length,
    note: `${members.length} members`,
  }));

  return {
    at: Date.now(),
    groups: [
      { id: "dex", name: "Pokédex", boards: [
        { id: "caught", name: "Species caught", unit: "species", rows: leaderboardRows(dexCaught) },
        { id: "seen", name: "Species seen", unit: "species", rows: leaderboardRows(dexSeen) },
      ] },
      { id: "ranked", name: "Ranked", boards: rankedBoards },
      { id: "tower", name: "Tower", boards: towerBoards },
      { id: "factions", name: "Factions", boards: factionBoards },
      { id: "trainers", name: "Trainers", boards: [
        { id: "level", name: "Trainer level", unit: "Lv", rows: leaderboardRows(trainers) },
        { id: "titles", name: "Titles owned", unit: "titles", rows: leaderboardRows(titleCounts) },
      ] },
      { id: "guilds", name: "Guilds", boards: [
        { id: "members", name: "Members", unit: "members", rows: leaderboardRows(guildRows) },
      ] },
    ],
  };
}

function getClientBuildInfo() {
  const file = path.join(root, "assets", "server-url.js");
  try {
    const stat = fs.statSync(file);
    const key = `${stat.mtimeMs}:${stat.size}`;
    if (cachedBuildInfo?.key === key) return cachedBuildInfo;
    const text = fs.readFileSync(file, "utf8");
    const verMatch = text.match(/\b[A-Za-z_$][\w$]*\s*=\s*[`'"](v\d+[^`'"]*)[`'"]/);
    const clientMatch = text.match(/\b[A-Za-z_$][\w$]*\s*=\s*[`'"]([a-f0-9]{8,})[`'"]/);
    cachedBuildInfo = {
      key,
      version: verMatch?.[1] ?? "v2026.11.25.17",
      client: clientMatch?.[1] ?? "4c62feff8e8c",
    };
    return cachedBuildInfo;
  } catch {
    return { version: "v2026.11.25.17", client: "4c62feff8e8c" };
  }
}

export async function handleWorldRoutes(req, res, url, body) {
  if (url.pathname === "/api/stats" && req.method === "GET") {
    let playing = 0;
    const regionCounts = new Map();
    for (const [key, room] of rooms.entries()) {
      playing += room.size;
      if (room.size > 0) {
        const reg = String(room.region || key.split(":")[0] || "elsewhere").replace(/^world:/, "");
        regionCounts.set(reg, (regionCounts.get(reg) ?? 0) + room.size);
      }
    }
    const formatName = (s) => s.split(/[-_]/).filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ") || "Elsewhere";
    const regions = [...regionCounts.entries()].map(([region, players]) => {
      const label = formatName(region);
      return { region, label, land: label, players };
    });
    const now = Date.now();
    const build = getClientBuildInfo();
    let stallCount = 0;
    for (const list of stalls.values()) {
      if (Array.isArray(list)) stallCount += list.length;
    }
    json(res, 200, {
      status: "on",
      full: false,
      closed: false,
      playing,
      peak: playing,
      trainers: characters.size,
      accounts: users.size,
      pokemon: saves.size,
      stalls: stallCount,
      version: build.version,
      client: build.client,
      protocol: 1,
      at: now,
      regions,
      services: [
        { key: "server", label: "Game server", state: "up", at: now },
        { key: "world", label: "Live world", state: "up", at: now },
        { key: "realtime", label: "Channels and live play", state: "up", at: now },
        { key: "database", label: "Cloud saves", state: "up", at: now },
        { key: "signin", label: "Sign-in and accounts", state: "up", at: now },
      ],
      stream: null,
    });
    return;
  }
  if (url.pathname === "/api/events" && req.method === "GET") {
    const now = Date.now();
    const upstreamFile = path.join(root, "data", "upstream-events.json");
    let upstream = null;
    try {
      if (fs.existsSync(upstreamFile)) {
        upstream = JSON.parse(fs.readFileSync(upstreamFile, "utf8"));
      }
    } catch {}
    const localEvents = calendarEvents(now);
    const upstreamEvents = Array.isArray(upstream?.events)
      ? upstream.events.filter((e) => e && (!Number.isFinite(e.ends) || e.ends > now))
      : [];
    const seenIds = new Set(upstreamEvents.map((e) => e.id));
    const mergedEvents = [
      ...upstreamEvents,
      ...localEvents.filter((e) => !seenIds.has(e.id)),
    ];
    json(res, 200, {
      economy: upstream?.economy && typeof upstream.economy === "object" ? upstream.economy : {},
      wares: Array.isArray(upstream?.wares) ? upstream.wares : [],
      drives: Array.isArray(upstream?.drives) ? upstream.drives : [],
      events: mergedEvents,
    });
    return;
  }

  if (url.pathname === "/api/leaders" && req.method === "GET") {
    json(res, 200, localLeaderboards());
    return;
  }

  if (url.pathname === "/api/parties" && req.method === "GET") {
    const validKinds = new Set(["any", "quest", "raid", "hunt", "battle", "trade", "explore"]);
    const parties = [...activeParties.values()]
      .filter((party) => party.ad && party.members.length)
      .map((party) => {
        const leaderMember = party.members.find((member) => member.id === party.leader) ?? party.members[0];
        const ad = party.ad;
        const kind = validKinds.has(ad?.k) ? ad.k : "any";
        return {
          n: String(ad?.n || `${leaderMember?.name || "Trainer"}'s party`).slice(0, 24),
          g: String(ad?.g || "").slice(0, 60),
          k: kind,
          size: party.members.length,
          lead: String(leaderMember?.name || ""),
          user: String(leaderMember?.user || ""),
          region: String(party.region || "kanto"),
          ch: Number.isFinite(Number(party.ch)) ? Number(party.ch) : 1,
          place: String(leaderMember?.place || `world:${party.region || "kanto"}`),
          ...(ad?.pw ? { lock: 1 } : {}),
        };
      });
    json(res, 200, { ok: true, parties });
    return;
  }

  if (url.pathname === "/api/patreon/link" && (req.method === "POST" || req.method === "DELETE")) {
    if (!auth(req)) { json(res, 401, { reason: "login required" }); return; }
    if (req.method === "DELETE") {
      json(res, 200, { ok: true });
      return;
    }
    json(res, 501, {
      text: "Patreon linking is not configured on this server.",
      error: "Patreon linking is not configured on this server.",
    });
    return;
  }

  if (url.pathname === "/api/plaza" && req.method === "GET") {
    const now = Date.now();
    json(res, 200, {
      ok: true,
      now,
      events: calendarEvents(now),
      cards: [],
      gifts: [
        {
          id: "gift_welcome_pack",
          title: "Adventurer's Wonder Card",
          text: "A special Mystery Gift care package for trainers in the region!",
          ends: Date.now() + 86400_000 * 30,
          claimed: false,
          color: "#3d7dca",
          delta: {
            money: 5000,
            items: { ultraBall: 10, maxPotion: 5, revive: 5, rareCandy: 3 }
          }
        }
      ],
      meets: [],
      today: { rewarded: 0, cap: 10 },
      pieces: {},
      friends: []
    });
    return;
  }

  if (url.pathname === "/api/plaza/card" && req.method === "PUT") {
    json(res, 200, { ok: true });
    return;
  }

  if (url.pathname === "/api/plaza/gift" && req.method === "POST") {
    const giftId = String(body?.id || body?.code || "gift_welcome_pack");
    json(res, 200, {
      ok: true,
      title: "Adventurer's Wonder Card",
      gift: {
        money: 5000,
        items: { ultraBall: 10, maxPotion: 5, revive: 5, rareCandy: 3 }
      }
    });
    return;
  }

  if (url.pathname === "/api/plaza/send" && req.method === "POST") {
    json(res, 200, { ok: true, gift: { items: { oranBerry: 1 } } });
    return;
  }
  if (url.pathname === "/api/status" && req.method === "GET") {
    json(res, 200, { status: "on", full: false, closed: false });
    return;
  }
  if (url.pathname === "/api/channels" && req.method === "GET") {
    const region = url.searchParams.get("region") ?? "";
    const channelMap = new Map();
    for (const [key, r] of rooms.entries()) {
      if (region && r.region !== region && !key.startsWith(`${region}:`)) continue;
      if (key.includes(":ev:")) continue;
      const parts = key.split(":");
      const chNum = Number(parts.at(-1));
      if (!Number.isFinite(chNum) || chNum < 1) continue;
      channelMap.set(chNum, (channelMap.get(chNum) ?? 0) + r.size);
    }
    if (!channelMap.has(1)) channelMap.set(1, 0);
    const channels = [...channelMap.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([n, count]) => ({ n, count, fights: false }));
    json(res, 200, { channels, share: null, budget: 0, full: false });
    return;
  }

  if (url.pathname === "/api/local-roms" && req.method === "GET") {
    if (!canAccessLocalRomSource(req)) {
      json(res, 403, { error: "local ROM source is only available to localhost" });
      return;
    }
    const dir = path.join(root, "roms-source");
    const supported = new Set([".nds", ".gba", ".gbc", ".gb", ".z64", ".n64", ".ciso", ".iso"]);
    const files = fs.existsSync(dir)
      ? fs.readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isFile() && supported.has(path.extname(entry.name).toLowerCase())).map(({ name }) => ({
        name,
        url: `/roms-source/${encodeURIComponent(name)}`,
        size: fs.statSync(path.join(dir, name)).size,
      }))
      : [];
    json(res, 200, { files });
    return;
  }

  if (url.pathname === "/api/local-cache-status" && req.method === "GET") {
    const assetsDir = path.join(root, "assets");
    json(res, 200, {
      ...worldWarmStatus,
      inflight: inflightAssets.size,
      cachedWorldChunks: fs.existsSync(assetsDir)
        ? fs.readdirSync(assetsDir).filter((name) => /^world-.*\.js$/.test(name)).length
        : 0,
    });
    return;
  }

  if (url.pathname === "/api/world/edits") {
    const region = url.searchParams.get("region") ?? "";
    if (req.method === "GET") {
      const rows = region ? (worldEdits.get(region)?.rows ?? []) : [];
      const at = region ? (worldEdits.get(region)?.at ?? 0) : 0;
      res.writeHead(200, { "content-type": "application/x-ndjson", "cache-control": "no-store" });
      res.end(`${JSON.stringify({ at, finished: true, region, rows })}\n`);
      return;
    }
    if (req.method === "PUT") {
      const targetRegion = body?.region ?? region;
      const rows = Array.isArray(body?.rows) ? body.rows : [];
      if (!targetRegion) { json(res, 400, { reason: "region required" }); return; }
      const at = Date.now();
      worldEdits.set(targetRegion, { at, rows });
      saveMap("world-edits", worldEdits);
      json(res, 200, { at, regions: [{ region: targetRegion }] });
      return;
    }
  }

  if (url.pathname === "/api/safety") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    if (req.method === "GET") {
      json(res, 200, { ok: true, rules: safetyRules.get(account.username) ?? {}, locked: false });
      return;
    }
    if (req.method === "PUT") {
      safetyRules.set(account.username, body?.rules ?? body ?? {});
      saveMap("safety", safetyRules);
      json(res, 200, { ok: true, locked: false });
      return;
    }
  }

  if (url.pathname === "/api/letters") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const lower = account.username.toLowerCase();
    const userLetters = lower === account.username
      ? (letters.get(lower) ?? [])
      : [...(letters.get(lower) ?? []), ...(letters.get(account.username) ?? [])];
    json(res, 200, { ok: true, letters: userLetters });
    return;
  }

  if (url.pathname === "/api/letter") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    if (req.method === "POST") {
      const recipient = (body?.to ?? "").replace(/^@/, "").toLowerCase();
      const senderChar = characters.get(body?.char ?? "");
      const newLetter = {
        id: crypto.randomBytes(8).toString("hex"),
        user: account.username,
        name: senderChar?.name ?? account.username,
        text: body?.text ?? "",
        react: body?.react ?? null,
        at: Date.now(),
        grp: null,
      };
      const current = letters.get(recipient) ?? [];
      letters.set(recipient, [...current, newLetter]);
      saveMap("letters", letters);

      notifyPlayer(recipient, { t: "letter" });
      notifyPlayer(recipient, { t: "mail", n: 1, char: recipient });
      json(res, 200, { ok: true });
      return;
    }
  }

  if (url.pathname === "/api/world-events") {
    if (req.method === "GET") { json(res, 200, { events: [...worldEvents.values()] }); return; }
    if (req.method === "PUT") {
      const id = String(body?.id ?? crypto.randomBytes(8).toString("hex"));
      const previous = worldEvents.get(id) ?? {};
      const event = {
        ...previous,
        id,
        type: body?.type ?? previous.type ?? "event",
        region: body?.region ?? previous.region ?? "",
        state: body?.state ?? previous.state ?? "active",
        updatedAt: Date.now(),
      };
      if (typeof body?.title === "string") event.title = body.title.slice(0, 120);
      if (typeof body?.text === "string") event.text = body.text.slice(0, 1000);
      const starts = Number(body?.starts);
      const ends = Number(body?.ends);
      if (Number.isFinite(starts) && Number.isFinite(ends) && ends > starts) {
        event.starts = starts;
        event.ends = ends;
      }
      worldEvents.set(id, event);
      saveMap("world-events", worldEvents);
      json(res, 200, { ok: true, event: worldEvents.get(id) }); return;
    }
  }

  if (url.pathname === "/api/grace") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    json(res, 200, { ok: true, tickets: null });
    return;
  }

  if (url.pathname === "/api/stalls") {
    const place = url.searchParams.get("place") ?? "";
    json(res, 200, { ok: true, place, list: stalls.get(place) ?? [] });
    return;
  }

  if (url.pathname === "/api/stall") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const op = body?.op ?? "open";
    const place = body?.place ?? "world-kanto";
    const current = stalls.get(place) ?? [];
    const rev = (body?.rev ?? 0) + 1;

    if (op === "open") {
      const stall = {
        id: body?.id ?? crypto.randomBytes(6).toString("hex"),
        char: body?.char ?? "",
        title: body?.title ?? "Player Stall",
        place,
        x: body?.x ?? 0,
        z: body?.z ?? 0,
        f: body?.f ?? 0,
        keeper: body?.keeper ?? null,
        lots: body?.lots ?? [],
        till: 0,
        updatedAt: Date.now(),
      };
      const next = [...current.filter((x) => x.char !== stall.char), stall];
      stalls.set(place, next);
      saveMap("stalls", stalls);
      broadcastToRoom(place, { t: "stalls", place, list: next });
      json(res, 200, { ok: true, id: stall.id, why: "stall opened", delta: {}, rev, place, list: next });
      return;
    }

    if (op === "close") {
      const charId = body?.char ?? "";
      const stall = current.find((x) => x.char === charId || x.id === body?.id);
      const next = current.filter((x) => x.char !== charId && x.id !== body?.id);
      stalls.set(place, next);
      saveMap("stalls", stalls);
      broadcastToRoom(place, { t: "stalls", place, list: next });
      json(res, 200, { ok: true, id: stall?.id ?? "closed", why: "stall closed", delta: {}, rev, place, list: next });
      return;
    }

    if (op === "till") {
      const charId = body?.char ?? "";
      const stall = current.find((x) => x.char === charId || x.id === body?.id);
      const tillAmount = stall?.till ?? 0;
      if (stall) stall.till = 0;
      stalls.set(place, current);
      saveMap("stalls", stalls);
      json(res, 200, { ok: true, id: stall?.id ?? "till", why: "till emptied", delta: { money: tillAmount }, rev, place, list: current });
      return;
    }

    if (op === "buy") {
      const stall = current.find((x) => x.id === body?.id);
      if (!stall) {
        json(res, 400, { ok: false, why: "Stall no longer open.", text: "This stall is no longer open." });
        return;
      }
      const lotIndex = Number(body?.lot);
      const lot = stall.lots?.[lotIndex];
      if (!lot) {
        json(res, 400, { ok: false, why: "Sold out", text: "That item has already been sold." });
        return;
      }
      const qty = Math.max(1, Math.min(Number(lot.n ?? 1), Number(body?.n ?? 1)));
      const totalPrice = (lot.price ?? 0) * qty;

      let delta;
      if (lot.mon) {
        delta = { money: -totalPrice, give: [lot.mon] };
        stall.lots.splice(lotIndex, 1);
      } else {
        delta = { money: -totalPrice, items: { [lot.item]: qty } };
        lot.n = (lot.n ?? 1) - qty;
        if (lot.n <= 0) stall.lots.splice(lotIndex, 1);
      }
      stall.till = (stall.till ?? 0) + totalPrice;
      stalls.set(place, current);
      saveMap("stalls", stalls);

      const buyerChar = characters.get(body?.char ?? "");
      const whatName = lot.mon ? (lot.mon.nick || "Pokémon") : (lot.item || "item");
      notifyPlayer(stall.char, {
        t: "sold",
        by: buyerChar?.name ?? "A customer",
        what: whatName,
        n: qty,
        price: totalPrice,
      });

      broadcastToRoom(place, { t: "stalls", place, list: current });
      json(res, 200, { ok: true, id: stall.id, why: "bought", delta, rev, place, list: current });
      return;
    }

    json(res, 200, { ok: true, place, list: current });
    return;
  }

  if (url.pathname === "/api/silph") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const rev = (body?.rev ?? 0) + 1;
    const id = "silph_" + Date.now();
    const ball = body?.ball ?? "pokeBall";
    const ref = body?.ref ?? {};
    const delta = {
      items: { [ball]: -1 },
      edit: [{ ref, mon: { ball } }],
      mons: [{ uid: ref.uid, ball }],
    };
    json(res, 200, { ok: true, id, why: "Silph Co.: a new ball", delta, rev });
    return;
  }

  if (url.pathname === "/api/report") {
    const reportId = crypto.randomBytes(6).toString("hex");
    reports.set(reportId, { body, at: Date.now() });
    saveMap("reports", reports);
    json(res, 200, { ok: true, id: reportId });
    return;
  }

  if (url.pathname === "/api/match" && req.method === "POST") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const charId = String(body?.char ?? "");
    const char = characters.get(charId);
    if (!char) { json(res, 400, { reason: "character not found" }); return; }
    const place = String(body?.place ?? "");
    const format = String(body?.format ?? "open");
    const channel = Number(body?.channel ?? 1);

    let matchedEntry = null;
    for (const [otherCharId, entry] of matchmakingQueue) {
      if (otherCharId !== charId && entry.format === format) {
        matchedEntry = entry;
        break;
      }
    }

    if (matchedEntry) {
      matchmakingQueue.delete(matchedEntry.char.id);
      clearTimeout(matchedEntry.timer);
      const matchId = "m_" + crypto.randomBytes(6).toString("hex");

      json(res, 200, {
        matched: { user: matchedEntry.account.username, name: matchedEntry.char.name, char: matchedEntry.char.id },
        challenger: account.username,
        match: matchId,
        channel: matchedEntry.channel,
      });

      json(matchedEntry.res, 200, {
        matched: { user: account.username, name: char.name, char: char.id },
        challenger: account.username,
        match: matchId,
        channel: matchedEntry.channel,
      });
      return;
    }

    const timer = setTimeout(() => {
      matchmakingQueue.delete(charId);
      if (!res.writableEnded) {
        json(res, 200, { matched: null, text: "Nobody else is looking for a battle right now. Try again in a while!" });
      }
    }, 10_000);

    req.on("close", () => {
      if (matchmakingQueue.has(charId)) {
        clearTimeout(timer);
        matchmakingQueue.delete(charId);
      }
    });

    matchmakingQueue.set(charId, { account, char, place, format, channel, res, timer });
    return true;
  }

  if (url.pathname === "/api/tale" && req.method === "POST") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const charId = String(body?.char ?? "");
    const tid = String(body?.tid ?? "");
    const current = tales.get(charId) ?? [];
    current.push({ tid, mon: body?.mon, level: body?.level, won: body?.won, at: Date.now() });
    tales.set(charId, current);
    saveMap("tales", tales);
    json(res, 200, { ok: true });
    return;
  }

  if (url.pathname === "/api/tales" && req.method === "GET") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const charId = url.searchParams.get("char") ?? "";
    const tids = (url.searchParams.get("tids") ?? "").split(",").filter(Boolean);
    const userTales = tales.get(charId) ?? [];
    const result = {};
    for (const tid of tids) {
      result[tid] = userTales.filter(t => t.tid === tid);
    }
    json(res, 200, { ok: true, tales: result });
    return;
  }

  if (url.pathname === "/api/board") {
    if (req.method === "POST") {
      const account = auth(req);
      if (!account) { json(res, 401, { reason: "login required" }); return; }
      const boardId = String(body?.board ?? body?.id ?? "hall");
      boards.set(boardId, { ...body, at: Date.now() });
      saveMap("boards", boards);
      json(res, 200, { ok: true });
      return;
    }
    if (req.method === "GET") {
      const boardId = url.searchParams.get("id") ?? "hall";
      json(res, 200, { ok: true, ...(boards.get(boardId) ?? {}) });
      return;
    }
  }

  if (url.pathname === "/api/ladder" && req.method === "GET") {
    const charId = url.searchParams.get("char") ?? "";
    const format = url.searchParams.get("format") ?? "";

    if (charId && !format) {
      const ratings = {
        standard: { elo: 1200, wins: 0, losses: 0, streak: 0 },
        tower: { elo: 1000, wins: 0, losses: 0, streak: 0 },
        frontier: { elo: 1000, wins: 0, losses: 0, streak: 0 },
      };
      const char = characters.get(charId);
      if (char?.ratings) {
        Object.assign(ratings, char.ratings);
      }
      json(res, 200, { ok: true, ratings });
      return;
    }

    if (format) {
      const ladder = [];
      let rank = 1;
      for (const [cId, c] of characters.entries()) {
        const rating = c?.ratings?.[format]?.elo ?? 1200;
        ladder.push({
          rank: rank++,
          id: cId,
          user: c.user,
          name: c.name,
          rating,
          streak: c?.ratings?.[format]?.streak ?? 0,
        });
      }
      ladder.sort((a, b) => b.rating - a.rating);
      ladder.forEach((item, idx) => { item.rank = idx + 1; });
      const you = charId ? ladder.find((x) => x.id === charId) || { rank: ladder.length + 1, rating: 1200, streak: 0 } : null;
      json(res, 200, { ok: true, format, ladder: ladder.slice(0, 50), you });
      return;
    }

    json(res, 200, { ok: true, ladder: [] });
    return;
  }

  if (url.pathname === "/api/card" && req.method === "GET") {
    const targetUser = (url.searchParams.get("user") ?? "").trim();
    if (!targetUser) {
      json(res, 400, { reason: "user parameter required" });
      return;
    }
    const charList = [...characters.values()].filter((c) => c.user.toLowerCase() === targetUser.toLowerCase());
    const leadChar = charList[0];
    const saveRecord = leadChar ? (saves.get(`${leadChar.id}:MAIN`) ?? saves.get(leadChar.id)) : null;
    const saveData = saveRecord?.data ?? {};
    const progress = saveData.progress ?? {};
    const rawFlags = Array.isArray(progress.flags) ? progress.flags : [];
    const rawBadges = Array.isArray(progress.badges) ? progress.badges : [];
    const cardFlags = rawFlags.filter((f) => typeof f === "string" && (f.startsWith("ribbon.") || f.startsWith("medal.") || f.startsWith("trophy."))).slice(0, 160);
    const badges = rawBadges.filter((b) => typeof b === "string" && /^[a-z0-9_.-]+$/i.test(b)).slice(0, 160);
    const towerBest = progress.tower?.best && typeof progress.tower.best === "object"
      ? Math.max(0, ...Object.values(progress.tower.best).map((v) => Number(v) || 0))
      : 0;
    const questsCount = Array.isArray(saveData.quests?.done) ? saveData.quests.done.length : 0;
    const placesCount = rawFlags.filter((f) => typeof f === "string" && f.startsWith("discover.")).length;
    const joinedAt = Number(leadChar?.createdAt);

    const card = {
      money: Math.max(0, Math.min(1e9, Math.floor(Number(progress.money) || 0))),
      seen: progress.hasDex ? Math.min(5000, uniqueProgressCount(progress.seen)) : -1,
      caught: Math.min(5000, uniqueProgressCount(progress.caught)),
      badges,
      flags: cardFlags,
      quests: Math.min(100000, questsCount),
      places: Math.min(100000, placesCount),
      tower: Math.min(1000000, towerBest),
      bp: Math.max(0, Math.min(1e9, Math.floor(Number(progress.tower?.points) || 0))),
      ...(Number.isFinite(joinedAt) && joinedAt >= 17e11 && joinedAt <= 4e12 ? { joined: joinedAt } : {}),
    };

    json(res, 200, {
      ok: true,
      name: leadChar?.name || targetUser,
      user: targetUser,
      card,
      ...(saveData.look ? { look: saveData.look } : {}),
    });
    return;
  }

  if (url.pathname === "/api/tourneys" && req.method === "GET") {
    const charId = url.searchParams.get("char") ?? "";
    const list = [...tourneys.values()].map((t) => {
      const entries = Array.isArray(t.entries) ? t.entries : [];
      return {
        id: t.id,
        cup: t.cup || "poke",
        format: t.format || "singles",
        state: t.state || "open",
        start: t.start || Date.now() + 3600000,
        entries: entries.length,
        mine: Boolean(charId && entries.includes(charId)),
      };
    });
    json(res, 200, { list });
    return;
  }

  if (url.pathname === "/api/tourney" && req.method === "GET") {
    const id = url.searchParams.get("id") ?? "";
    const charId = url.searchParams.get("char") ?? "";
    const t = tourneys.get(id);
    if (!t) {
      json(res, 404, { reason: "tourney not found" });
      return;
    }
    const entries = Array.isArray(t.entries) ? t.entries : [];
    json(res, 200, {
      id: t.id,
      cup: t.cup || "poke",
      format: t.format || "singles",
      state: t.state || "open",
      start: t.start || Date.now() + 3600000,
      entries: entries.length,
      mine: Boolean(charId && entries.includes(charId)),
      rounds: Array.isArray(t.rounds) ? t.rounds : [],
      winner: t.winner ?? null,
    });
    return;
  }

  if (url.pathname === "/api/ping" && req.method === "GET") {
    json(res, 200, { ok: true, server: url.searchParams.get("server") ?? "local", now: Date.now() });
    return;
  }

  if (url.pathname === "/api/map/players" && req.method === "GET") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const spots = [];
    for (const [, room] of rooms) {
      for (const [, player] of room) {
        if (player.hidden || player.tg) continue;
        if (player.char?.user === account.username) continue;
        const pos = player.lastA ?? player.state?.a ?? player.join?.a;
        const place = player.place || player.state?.place || player.join?.place || room.region;
        if (typeof place === "string" && place && Array.isArray(pos) && Number.isFinite(Number(pos[0])) && Number.isFinite(Number(pos[1]))) {
          spots.push([place, Number(pos[0]), Number(pos[1])]);
        }
      }
    }
    json(res, 200, { spots });
    return;
  }

  if ((url.pathname === "/api/test-server/ticket" || url.pathname === "/api/test-server/enter") && req.method === "POST") {
    json(res, 501, { error: "not_configured", text: "Test server is not configured on this local server." });
    return;
  }

  const spriteMatch = url.pathname.match(/^\/api\/sprites\/(\d+)(?:\/(shiny))?$/);
  if (spriteMatch && req.method === "GET") {
    const dexId = spriteMatch[1];
    const isShiny = spriteMatch[2] === "shiny";
    const cacheFile = path.join(root, "data", "sprites-cache", isShiny ? `${dexId}-shiny.bin` : `${dexId}.bin`);
    try {
      let buf = fs.existsSync(cacheFile) ? fs.readFileSync(cacheFile) : null;
      if (!buf) {
        buf = await upstreamAsset(url.pathname, cacheFile);
      }
      if (!buf) {
        json(res, 404, { error: "sprite bundle not found" });
        return;
      }
      res.writeHead(200, {
        "Content-Type": "application/octet-stream",
        "Content-Length": buf.length,
        "Cache-Control": "public, max-age=86400",
        "Cross-Origin-Resource-Policy": "same-origin",
      });
      res.end(buf);
      return;
    } catch {
      json(res, 404, { error: "sprite bundle unavailable" });
      return;
    }
  }


  return res.writableEnded;
}
