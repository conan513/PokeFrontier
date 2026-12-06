import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { WebSocket } from "ws";
import { root } from "../config.js";
import { charQuests, saves, saveMap } from "../state.js";
import { creditContestOutcome, creditRiftOutcome, getEpicDef } from "./battle.js";

// ============================================================================
//  Contest Engine (mirrors client Xa/l2 in assets/names.js)
// ============================================================================

const MOVE_MATCH_MUL = { match: 2, neighbour: 1, opposite: 0.5 };
const METER_DELTA = { match: 1, neighbour: 0, opposite: -1 };
const REPEAT_MUL = 0.5;
const NPC_LEAD_TICKS = 72;
const FLOURISH_WINDOW_TICKS = 210;
const FLOURISH_PEAK_OFFSET = 90;
const FLOURISH_GRACE_TICKS = 90;
const TURN_TIMEOUT_TICKS = 720;
const CONTEST_ROUNDS = 5;
const RANK_COEF = {
  normal: { match: 0.35, appeal: 10 },
  super: { match: 0.5, appeal: 15 },
  hyper: { match: 0.65, appeal: 20 },
  master: { match: 0.8, appeal: 25 },
};
const FALLBACK_COORDINATORS = [
  { name: "Coordinator Aiko", species: 39, moves: [47, 1, 111, 205] },
  { name: "Coordinator Jun", species: 133, moves: [33, 39, 98, 28] },
  { name: "Coordinator Reina", species: 175, moves: [118, 204, 186, 246] },
  { name: "Coordinator Kai", species: 58, moves: [52, 44, 36, 97] },
];

function contestRng(seed, draw) {
  let n = (seed * 374761393 + draw * 668265263) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function fitCategory(moveCat, targetCat) {
  const d = Math.abs(moveCat - targetCat) % 5;
  const dist = Math.min(d, 5 - d);
  return dist === 0 ? "match" : dist === 1 ? "neighbour" : "opposite";
}

function sanitizeFacts(raw) {
  if (!raw || typeof raw !== "object") return null;
  const intRange = (v, min, max) => (Number.isInteger(v) && v >= min && v <= max ? v : null);
  const move = intRange(raw.move, 1, 4095);
  const appeal = intRange(raw.appeal, 0, 80);
  const category = intRange(raw.category, 0, 4);
  const jam = intRange(raw.jam, 0, 80);
  const starter = intRange(raw.starter, 0, 255);
  const follows = Array.isArray(raw.follows) ? raw.follows.slice(0, 4).map((v) => intRange(v, 1, 255)) : [];
  if (move === null || appeal === null || category === null || jam === null || starter === null || follows.some((v) => v === null)) {
    return null;
  }
  return { move, appeal, category, jam, starter, follows };
}

function sortPlacings(totals) {
  return totals.map((_, idx) => idx).sort((a, b) => totals[b] - totals[a] || a - b);
}

class ContestSim {
  constructor(spec) {
    this.spec = spec;
    this.tick = 0;
    this.meter = 0;
    this.ended = false;
    this.held = false;
    this.holdDone = spec.hold === undefined;
    this.placings = [];
    this.round = 0;
    this.at = 0;
    this.turnAt = 0;
    this.npcAt = 0;
    this.actedAt = -1;
    this.flourished = false;
    this.npcFlourish = -1;
    this.draws = 0;
    this.state = spec.performers.map((p) => ({ performer: p, total: 0, last: null }));
    this.order = this.state.map((_, idx) => idx);
    if (this.order.length) this.startTurn();
    else this.ended = true;
  }

  draw() {
    return contestRng(this.spec.seed, this.draws++);
  }

  get turn() {
    return this.ended || this.held ? -1 : (this.order[this.at] ?? -1);
  }

  get choosing() {
    return this.turn >= 0 && this.actedAt < 0;
  }

  advance(targetTick) {
    while (this.tick < targetTick && !this.ended && !this.held) {
      this.step();
    }
  }

  mayFlourish(idx) {
    const entry = this.state[idx];
    return Boolean(entry && !entry.performer.npc && this.turn === idx && this.actedAt >= 0 && !this.flourished && this.tick < this.actedAt + FLOURISH_WINDOW_TICKS);
  }

  call(idx, rawFacts) {
    const entry = this.state[idx];
    const facts = sanitizeFacts(rawFacts);
    if (!entry || !facts || entry.performer.npc || this.turn !== idx || !this.choosing) return null;
    this.perform(idx, facts, -1);
    return facts;
  }

  flourish(idx, cueTick) {
    if (!this.mayFlourish(idx) || !Number.isInteger(cueTick) || cueTick < this.actedAt || this.tick - cueTick > FLOURISH_GRACE_TICKS) {
      return false;
    }
    const clamped = Math.min(cueTick, this.tick);
    const diff = Math.abs(clamped - (this.actedAt + FLOURISH_PEAK_OFFSET));
    this.addFlourish(idx, diff <= 4 ? 2 : (diff <= 10 ? 1 : 0));
    return true;
  }

  release() {
    if (!this.held) return false;
    this.held = false;
    this.holdDone = true;
    this.startTurn();
    return true;
  }

  addFlourish(idx, grade) {
    this.flourished = true;
    this.state[idx].total += grade * 10;
  }

  step() {
    this.tick++;
    const idx = this.turn;
    const entry = this.state[idx];
    if (!entry) return;
    if (this.actedAt < 0) {
      const npc = entry.performer.npc;
      if (npc && this.tick >= this.npcAt) {
        const slot = Math.floor(this.draw() * Math.max(1, npc.moves.length));
        this.perform(idx, this.npcFacts(npc), slot);
        const r = this.draw();
        const thres = Math.min(0.9, (RANK_COEF[this.spec.rank] || RANK_COEF.normal).match + (npc.skill ?? 0));
        this.npcFlourish = r < thres * 0.35 ? 2 : (r < thres ? 1 : 0);
      } else if (this.tick >= this.turnAt + TURN_TIMEOUT_TICKS) {
        this.actedAt = this.tick;
      }
    } else if (this.tick >= this.actedAt + FLOURISH_WINDOW_TICKS) {
      this.nextTurn();
    } else if (this.npcFlourish >= 0 && this.tick >= this.actedAt + FLOURISH_PEAK_OFFSET) {
      const grade = this.npcFlourish;
      this.npcFlourish = -1;
      if (grade) this.addFlourish(idx, grade);
      else this.flourished = true;
    }
  }

  nextTurn() {
    if (++this.at >= this.order.length) {
      this.at = 0;
      if (++this.round >= CONTEST_ROUNDS) {
        this.ended = true;
        this.placings = sortPlacings(this.state.map((s) => s.total));
        return;
      }
      this.order = sortPlacings(this.state.map((s) => s.total));
    }
    if (!this.holdDone && this.tick >= (this.spec.hold ?? Infinity)) {
      this.held = true;
      return;
    }
    this.startTurn();
  }

  startTurn() {
    this.turnAt = this.tick;
    this.actedAt = -1;
    this.flourished = false;
    this.npcFlourish = -1;
    this.npcAt = this.tick + NPC_LEAD_TICKS + Math.floor(this.draw() * NPC_LEAD_TICKS);
  }

  npcFacts(npc) {
    const cfg = RANK_COEF[this.spec.rank] || RANK_COEF.normal;
    const skill = npc.skill ?? 0;
    const match = this.draw() < Math.min(0.95, cfg.match + skill);
    const step = this.draw() < 0.5 ? 1 : 2;
    const dir = this.draw() < 0.5 ? 1 : 4;
    const category = match ? this.spec.category : (this.spec.category + step * dir) % 5;
    return {
      move: 0,
      appeal: Math.min(80, cfg.appeal + Math.round(skill * 50) + 10 * Math.floor(this.draw() * 4)),
      category,
      jam: this.draw() < 0.15 ? 20 : 0,
      starter: 0,
      follows: [],
    };
  }

  perform(idx, facts, slot) {
    const entry = this.state[idx];
    const fit = fitCategory(facts.category, this.spec.category);
    const moveKey = slot >= 0 ? -1 - slot : facts.move;
    const repeat = Boolean(entry.last && entry.last.move === moveKey);
    const soloCombo = Boolean(entry.last && entry.last.starter > 0 && facts.follows.includes(entry.last.starter));
    let mul = MOVE_MATCH_MUL[fit];
    if (repeat) mul *= REPEAT_MUL;
    if (soloCombo) mul *= 2;
    let pts = Math.round(facts.appeal * mul * (entry.performer.appeal ?? 1));
    const dMeter = repeat && METER_DELTA[fit] > 0 ? 0 : METER_DELTA[fit];
    if (dMeter) {
      this.meter = Math.max(0, Math.min(5, this.meter + dMeter));
      if (this.meter === 5) {
        pts += 60;
        this.meter = 0;
      }
    }
    if (facts.jam > 0) {
      for (let i = 0; i < this.state.length; i++) {
        if (i === idx || this.state[i].last?.round !== this.round) continue;
        const j = Math.min(this.state[i].total, facts.jam);
        if (j > 0) this.state[i].total -= j;
      }
    }
    entry.total += pts;
    entry.last = { move: moveKey, starter: facts.starter, round: this.round };
    this.actedAt = this.tick;
  }
}

const activeContests = new Map(); // charId -> contest session

function contestTickNow(st) {
  if (!st.start) return 0;
  const ref = st.heldAt ?? Date.now();
  return Math.max(0, Math.floor(((ref - st.start - st.held) * 60) / 1000));
}

function stopContestTimer(session) {
  if (session?.timer) {
    clearInterval(session.timer);
    session.timer = null;
  }
}

function sendContestStage(session) {
  if (session.ws?.readyState !== WebSocket.OPEN) return;
  session.ws.send(JSON.stringify({ t: "ct", op: "stage", st: session.st }));
}

function finishContestSession(session) {
  stopContestTimer(session);
  session.st.placings = session.sim.placings;
  sendContestStage(session);
  if (session.st.spec.quest === "kanto-gardenia-debut" && session.sim.placings[0] === 0) {
    creditContestOutcome(session.ctx, "kanto-gardenia-debut", session.endingPick);
  }
  activeContests.delete(session.charId);
}

function syncContestSession(session) {
  if (session.sim.ended || session.sim.held) return;
  const nowTick = contestTickNow(session.st);
  const wasHeld = session.sim.held;
  session.sim.advance(nowTick);
  if (session.sim.held && !wasHeld) {
    session.st.heldAt = session.st.start + session.st.held + Math.ceil((session.sim.tick * 1000) / 60);
    session.endingPick = "saved";
    sendContestStage(session);
    return;
  }
  if (session.sim.ended) {
    finishContestSession(session);
  }
}

export function releaseHeldContest(ctx) {
  if (!ctx?.charId) return false;
  const session = activeContests.get(ctx.charId);
  if (!session || !session.sim.held) return false;
  const now = Date.now();
  if (session.st.heldAt) {
    session.st.held += Math.max(0, now - session.st.heldAt);
    delete session.st.heldAt;
  }
  const tick = session.sim.tick;
  session.sim.release();
  session.endingPick = "saved";
  const ev = { tick, op: "release" };
  session.st.log.push(ev);
  if (session.ws?.readyState === WebSocket.OPEN) {
    session.ws.send(JSON.stringify({ t: "ct", id: session.st.id, e: ev }));
  }
  sendContestStage(session);
  return true;
}

export function handleContestMessage(ctx, message) {
  const { ws, char, charId } = ctx;
  const op = message?.op;

  if (op === "leave") {
    const existing = activeContests.get(charId);
    if (existing) {
      stopContestTimer(existing);
      activeContests.delete(charId);
    }
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ t: "ct", op: "stage", st: null }));
    }
    return;
  }

  if (op === "enter") {
    const prev = activeContests.get(charId);
    if (prev) {
      stopContestTimer(prev);
      activeContests.delete(charId);
    }
    const mon = message.mon && typeof message.mon === "object" ? message.mon : {};
    const quest = typeof message.quest === "string" && message.quest ? message.quest : undefined;
    const questDef = quest ? getEpicDef(quest) : null;
    const contestStep = questDef?.steps?.find((s) => s.do?.type === "contest");
    const category = contestStep ? Number(contestStep.do.category ?? 1) : Math.max(0, Math.min(4, Math.floor(Number(message.cat ?? 0))));
    const rank = contestStep?.do?.rank || (RANK_COEF[message.rank] ? message.rank : "normal");

    const performers = [
      {
        name: char.name || "Trainer",
        species: Number(mon.species || 25),
        level: Math.max(1, Math.min(100, Number(mon.level || 20))),
        moves: Array.isArray(mon.moves) ? mon.moves.slice(0, 4).map((m) => Number(m) || 0) : [33, 0, 0, 0],
        appeal: Math.max(1, Math.min(2, Number(mon.appeal || 1))),
      },
    ];
    if (Array.isArray(contestStep?.do?.rivals)) {
      for (const r of contestStep.do.rivals) {
        if (performers.length >= 4) break;
        performers.push({
          name: r.name,
          species: Number(r.species || 182),
          level: Number(r.level || 24),
          npc: { moves: Array.isArray(r.moves) ? r.moves : [33], skill: Number(r.skill || 0) },
        });
      }
    }
    for (const c of FALLBACK_COORDINATORS) {
      if (performers.length >= 4) break;
      performers.push({
        name: c.name,
        species: c.species,
        level: rank === "master" ? 70 : rank === "hyper" ? 50 : rank === "super" ? 35 : 20,
        npc: { moves: c.moves },
      });
    }

    const qState = charQuests.get(charId);
    const hasCleanFlag = Boolean(
      qState?.flags?.includes("gardenia-contest-clean")
      || qState?.list?.some((e) => e?.quest === "kanto-gardenia-debut" && e.done?.includes("contest-clean")),
    );
    const holdTick = contestStep?.do?.crash && !hasCleanFlag ? Number(contestStep.do.crash.at || 20) : undefined;
    const seed = Math.floor(Math.random() * 2147483647) || 1;
    const spec = {
      category,
      rank,
      performers,
      seed,
      ...(quest ? { quest } : {}),
      ...(holdTick !== undefined ? { hold: holdTick } : {}),
    };
    const now = Date.now();
    const st = {
      id: `ct_${charId}_${now.toString(36)}`,
      spec,
      log: [],
      who: [ctx.id, 0, 0, 0],
      start: now + 1200,
      opens: now,
      held: 0,
    };
    const sim = new ContestSim(spec);
    const session = {
      charId,
      ctx,
      ws,
      st,
      sim,
      endingPick: hasCleanFlag ? "clean" : "clean",
      timer: null,
    };
    session.timer = setInterval(() => syncContestSession(session), 100);
    session.timer.unref?.();
    activeContests.set(charId, session);
    sendContestStage(session);
    return;
  }

  const session = activeContests.get(charId);
  if (!session) return;

  if (op === "call") {
    syncContestSession(session);
    const tick = contestTickNow(session.st);
    session.sim.advance(tick);
    const facts = session.sim.call(0, message.facts);
    if (!facts) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ t: "ct", op: "no", text: "Wait for your turn before calling a move." }));
      }
      return;
    }
    const ev = { tick: session.sim.tick, performer: 0, facts };
    session.st.log.push(ev);
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ t: "ct", id: session.st.id, e: ev }));
    }
    return;
  }

  if (op === "flourish") {
    syncContestSession(session);
    const targetTick = contestTickNow(session.st);
    session.sim.advance(targetTick);
    const at = Number.isInteger(message.at) ? message.at : session.sim.tick;
    if (!session.sim.flourish(0, at)) return;
    const ev = { tick: session.sim.tick, performer: 0, op: "flourish", at };
    session.st.log.push(ev);
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ t: "ct", id: session.st.id, e: ev }));
    }
  }
}

// ============================================================================
//  Rifts & Raid Bosses (t: "raid", t: "boss", and t: "s" message.boss)
// ============================================================================

let altarCatalogCache = null;

export function getAltarCatalog() {
  if (altarCatalogCache) return altarCatalogCache;
  altarCatalogCache = new Map();
  try {
    const file = path.join(root, "assets", "authoredworld.js");
    if (!fs.existsSync(file)) return altarCatalogCache;
    const src = fs.readFileSync(file, "utf8");
    for (const m of src.matchAll(/cave:`cave-[a-z0-9-]+`/g)) {
      const start = src.lastIndexOf("{id:`", m.index);
      if (start < 0) continue;
      let i = start;
      let depth = 0;
      let inStr = null;
      for (; i < src.length; i++) {
        const c = src[i];
        if (inStr) {
          if (c === "\\") { i++; continue; }
          if (c === inStr) inStr = null;
          continue;
        }
        if (c === "`" || c === "\"" || c === "'") { inStr = c; continue; }
        if (c === "{") depth++;
        else if (c === "}") { depth--; if (depth === 0) break; }
      }
      const block = src.slice(start, i + 1);
      try {
        const def = vm.runInNewContext(`(${block})`, Object.create(null), { timeout: 200 });
        if (def && typeof def.id === "string" && Array.isArray(def.tiers)) {
          altarCatalogCache.set(def.id, def);
        }
      } catch {
        // Ignore non-standalone expression blocks
      }
    }
  } catch {
    // Fallback below handles ilex if unavailable
  }
  if (!altarCatalogCache.has("ilex")) {
    altarCatalogCache.set("ilex", {
      id: "ilex",
      name: "Ilex Forest",
      tiers: [
        { name: "Faint Rift", min: 0, minutes: 40, boss: { bars: 2 } },
        { name: "Rift", min: 1000, minutes: 40, boss: { bars: 3 } },
        { name: "Deep Rift", pass: "riftShard", min: 8000, minutes: 40, boss: { bars: 3 } },
        { name: "Abyssal Rift", pass: "riftCrystal", minutes: 30, boss: { bars: 4 } },
        { name: "Timeless Rift", pass: "forestSigil", minutes: 35, boss: { bars: 5 } },
        { name: "Rift of Yesterday", pass: "sealedGsBall", keep: true, minutes: 30, boss: { bars: 4 } },
      ],
    });
  }
  return altarCatalogCache;
}

const activeRifts = new Map(); // raidKey -> { key, altarId, tierIdx, tier, ends, barsMax, bars, hpPerBar, wakes, defeated }
const activeBossSessions = new Map(); // charId -> { id, key, altarId, x, z }

function parseRaidPlace(place) {
  const m = String(place || "").match(/^raid:([a-z0-9-]{1,24})\.(\d)\.(\d)\.([a-z0-9]{6,8})/);
  if (!m) return null;
  return { altarId: m[1], tierIdx: Number(m[2]), bonus: Number(m[3]), seed: m[4] };
}

function getOrCreateRiftState(placeKey) {
  const existing = activeRifts.get(placeKey);
  if (existing) return existing;
  const parsed = parseRaidPlace(placeKey);
  if (!parsed) return null;
  const altar = getAltarCatalog().get(parsed.altarId);
  const tier = altar?.tiers?.[parsed.tierIdx];
  const barCount = Math.max(1, Number(tier?.boss?.bars || 3));
  const hpPerBar = 250;
  const state = {
    key: placeKey,
    altarId: parsed.altarId,
    tierIdx: parsed.tierIdx,
    tier: tier || null,
    ends: Date.now() + ((tier?.minutes || 40) * 60_000),
    barsMax: barCount,
    bars: Array.from({ length: barCount }, () => 1000),
    hpPerBar,
    wakes: 0,
    defeated: false,
  };
  activeRifts.set(placeKey, state);
  return state;
}

function resolveOfferingTier(altar, itemId) {
  const tiers = Array.isArray(altar?.tiers) ? altar.tiers : [];
  const exactIdx = tiers.findIndex((t) => t.pass === itemId);
  if (exactIdx >= 0) return { tierIdx: exactIdx, tier: tiers[exactIdx], bonus: 0 };
  const idx = tiers.findIndex((t) => !t.pass && (t.min ?? 0) === 0);
  const picked = idx >= 0 ? idx : 0;
  return { tierIdx: picked, tier: tiers[picked] || { minutes: 40, boss: { bars: 3 } }, bonus: 0 };
}

export function handleRaidMessage(ctx, message) {
  const { ws, charId } = ctx;
  const op = message?.op;
  if (op !== "offer") return;

  const altarId = String(message.altar || "");
  const itemId = String(message.item || "");
  const altar = getAltarCatalog().get(altarId);
  if (!altar) {
    ws.send(JSON.stringify({ t: "raid", op: "no", text: "The altar did not respond." }));
    return;
  }

  const saveKey = `${charId}:MAIN`;
  const save = saves.get(saveKey);
  if (save?.data?.items) {
    const owned = Number(save.data.items[itemId] ?? 0);
    if (owned <= 0) {
      ws.send(JSON.stringify({ t: "raid", op: "no", text: "You do not have that item to offer." }));
      return;
    }
  }

  const { tierIdx, tier, bonus } = resolveOfferingTier(altar, itemId);
  if (!tier.keep && save?.data?.items && Number(save.data.items[itemId] ?? 0) > 0) {
    save.data.items[itemId] = Math.max(0, Number(save.data.items[itemId]) - 1);
    if (save.data.items[itemId] === 0) delete save.data.items[itemId];
    save.rev = Number(save.rev || 0) + 1;
    save.savedAt = Date.now();
    saves.set(saveKey, save);
    saveMap("saves", saves);
  }

  const seed = Math.random().toString(36).slice(2, 9).padEnd(6, "0").slice(0, 7);
  const key = `raid:${altarId}.${tierIdx}.${bonus}.${seed}`;
  const state = getOrCreateRiftState(key);
  ws.send(JSON.stringify({
    t: "raid",
    op: "go",
    key,
    ends: state.ends,
    n: 1,
  }));
}

function activeBarPhase(bars) {
  return bars.reduce((broken, b) => broken + (b <= 0 ? 1 : 0), 0);
}

function sendBossState(ctx, bossId, state, session) {
  if (ctx.ws?.readyState !== WebSocket.OPEN) return;
  ctx.ws.send(JSON.stringify({
    t: "boss",
    op: "state",
    id: bossId,
    x: session.x,
    z: session.z,
    f: 0,
    bars: state.bars,
    phase: activeBarPhase(state.bars),
    n: 1,
  }));
}

export function handleBossMessage(ctx, message) {
  const { ws, charId } = ctx;
  const op = message?.op;
  if (op === "leave") {
    activeBossSessions.delete(charId);
    return;
  }
  if (op !== "join") return;

  const bossId = String(message.id || "");
  const player = ctx.room.get(ctx.id);
  const placeKey = player?.place || ctx.currentRegion;
  const state = getOrCreateRiftState(placeKey);
  if (!state) return;

  const x = Number.isFinite(Number(message.x)) ? Number(message.x) : 32;
  const z = Number.isFinite(Number(message.z)) ? Number(message.z) : 32;
  const session = { id: bossId, key: placeKey, altarId: state.altarId, x, z };
  activeBossSessions.set(charId, session);

  if (state.defeated) {
    ws.send(JSON.stringify({ t: "boss", op: "down", id: bossId, names: [ctx.char.name], wakes: state.wakes || 1 }));
    ws.send(JSON.stringify({ t: "boss", op: "prizes", id: bossId, x, z, f: 0, list: [] }));
    return;
  }

  sendBossState(ctx, bossId, state, session);
  ws.send(JSON.stringify({ t: "boss", op: "adds", list: [] }));
}

export function processBossClaims(ctx, claims) {
  const session = activeBossSessions.get(ctx.charId);
  if (!session || !Array.isArray(claims) || claims.length === 0) return false;
  const state = activeRifts.get(session.key);
  if (!state || state.defeated) return false;

  let changed = false;
  for (const claim of claims) {
    if (!Array.isArray(claim)) continue;
    // Claim shapes: [partyIdx, moveId, x, z] swing OR [partyIdx, moveId, x, z, targetIdx, dmg] hit
    const hasHit = claim.length >= 6 && Number(claim[4]) === 0;
    const rawDmg = hasHit ? Number(claim[5]) : 0;
    const damage = hasHit ? Math.max(40, Math.min(1000, Math.round((Number.isFinite(rawDmg) ? rawDmg : 50) * (1000 / state.hpPerBar)))) : 0;
    if (damage <= 0) continue;

    let rem = damage;
    for (let i = state.bars.length - 1; i >= 0 && rem > 0; i--) {
      if (state.bars[i] <= 0) continue;
      const take = Math.min(state.bars[i], rem);
      state.bars[i] -= take;
      rem -= take;
      changed = true;
    }
  }

  if (!changed) return false;

  const remaining = state.bars.reduce((sum, b) => sum + b, 0);
  if (remaining <= 0) {
    state.defeated = true;
    state.wakes += 1;
    sendBossState(ctx, session.id, state, session);
    if (ctx.ws.readyState === WebSocket.OPEN) {
      ctx.ws.send(JSON.stringify({
        t: "boss",
        op: "down",
        id: session.id,
        names: [ctx.char.name],
        wakes: state.wakes,
      }));
      ctx.ws.send(JSON.stringify({
        t: "boss",
        op: "prizes",
        id: session.id,
        x: session.x,
        z: session.z,
        f: 0,
        list: [],
      }));
    }
    creditRiftOutcome(ctx, state.altarId);
    return true;
  }

  sendBossState(ctx, session.id, state, session);
  return true;
}
