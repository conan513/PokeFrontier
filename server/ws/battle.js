import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { root } from "../config.js";
import { roomKeyFor } from "../rooms.js";
import { WebSocket } from "ws";
import { saves, daycareState, battles, activeNpcLocks, charQuests, charFactions, battleMoves, saveMap, characters, quests, sqlite, npcState } from "../state.js";
import { formatQuestList, formatQuestUnlocks } from "../state.js";
import { grantQuestReward } from "./quest-rewards.js";

let epicCatalogCache = null;
let missionCatalogCache = null;

function loadAuthoredCatalog() {
  if (epicCatalogCache && missionCatalogCache) return;
  epicCatalogCache = new Map();
  missionCatalogCache = new Map();
  try {
    const file = path.join(root, "assets", "authoredworld.js");
    if (!fs.existsSync(file)) return;
    const src = fs.readFileSync(file, "utf8");
    const parseBlocks = (regex, onDef) => {
      for (const m of src.matchAll(regex)) {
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
          if (def && typeof def.id === "string") onDef(def);
        } catch {
          // Skip malformed block
        }
      }
    };
    parseBlocks(/tier:`epic`/g, (def) => {
      if (Array.isArray(def.steps)) epicCatalogCache.set(def.id, def);
    });
    parseBlocks(/kind:`mission`/g, (def) => {
      missionCatalogCache.set(def.id, def);
    });
  } catch {
    // Keep empty cache if client bundle is unavailable
  }
}

/** Load and cache all `tier: "epic"` quest definitions from `assets/authoredworld.js`. */
export function getEpicCatalog() {
  loadAuthoredCatalog();
  return epicCatalogCache;
}

export function getMissionCatalog() {
  loadAuthoredCatalog();
  return missionCatalogCache;
}

export function getEpicDef(questId) {
  return getEpicCatalog().get(String(questId || "")) || null;
}

export function getMissionDef(missionId) {
  return getMissionCatalog().get(String(missionId || "")) || null;
}

let trainerDefeatHook = null;
export function setTrainerDefeatHook(fn) {
  trainerDefeatHook = typeof fn === "function" ? fn : null;
}

function resolveEpicTransition(questDef, stageId, pick = null, chose = {}) {
  if (!questDef?.steps?.length) return undefined;
  const idx = questDef.steps.findIndex((s) => s.id === stageId);
  if (idx < 0) return undefined;
  const step = questDef.steps[idx];
  if (step.do?.type === "choose" && Array.isArray(step.do.options)) {
    const chosenId = pick ?? chose?.[stageId];
    const opt = step.do.options.find((o) => o.id === chosenId);
    if (opt?.next !== undefined) return opt.next;
  }
  if (step.next !== undefined) return step.next;
  return questDef.steps[idx + 1]?.id ?? null;
}

function activeCompanionsForList(list) {
  const active = [];
  for (const entry of Array.isArray(list) ? list : []) {
    if (!entry || entry.stage === null) continue;
    const def = getEpicDef(entry.quest);
    if (!def?.companions?.length) continue;
    const curIdx = def.steps.findIndex((s) => s.id === entry.stage);
    if (curIdx < 0) continue;
    for (const comp of def.companions) {
      const joinIdx = def.steps.findIndex((s) => s.id === comp.join);
      const leaveIdx = comp.leave == null ? def.steps.length : def.steps.findIndex((s) => s.id === comp.leave);
      if (joinIdx >= 0 && curIdx >= joinIdx && (leaveIdx < 0 || curIdx < leaveIdx)) {
        active.push(`${entry.quest}:${comp.id}`);
      }
    }
  }
  return active;
}

function sendCompanionsUpdate(ws, charQuestState) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  const list = activeCompanionsForList(charQuestState?.list);
  ws.send(JSON.stringify({ t: "quest", op: "with", list }));
}

function collectRewardBundles(questDef, step, pick, nextStage) {
  const bundles = [];
  if (step?.reward) bundles.push(step.reward);
  if (step?.do?.type === "choose" && pick && Array.isArray(step.do.options)) {
    const opt = step.do.options.find((o) => o.id === pick);
    if (opt?.reward) bundles.push(opt.reward);
  }
  if (step?.do?.type === "contest" && pick && Array.isArray(step.do.endings)) {
    const end = step.do.endings.find((o) => o.id === pick);
    if (end?.reward) bundles.push(end.reward);
  }
  if (nextStage === null && questDef?.reward) {
    bundles.push(questDef.reward);
  }
  return bundles;
}

function applyEpicRewardBundles(charId, ws, questId, stageId, bundles, questTitle) {
  const flags = [];
  const unlocks = [];
  let moneyGain = 0;
  const itemGains = {};
  const pokemonGains = [];
  const standingGains = {};

  for (const r of bundles) {
    if (!r || typeof r !== "object") continue;
    if (Number.isFinite(Number(r.money)) && Number(r.money) > 0) {
      moneyGain += Math.floor(Number(r.money));
    }
    if (r.items && typeof r.items === "object") {
      for (const [k, v] of Object.entries(r.items)) {
        const qty = Math.floor(Number(v) || 0);
        if (qty > 0) itemGains[k] = (itemGains[k] || 0) + qty;
      }
    }
    if (Array.isArray(r.pokemon)) {
      for (const mon of r.pokemon) {
        if (mon && Number(mon.national) > 0) pokemonGains.push(mon);
      }
    }
    if (Array.isArray(r.flags)) {
      for (const fl of r.flags) {
        if (typeof fl === "string" && fl && !flags.includes(fl)) flags.push(fl);
      }
    }
    if (Array.isArray(r.unlocks)) {
      for (const u of r.unlocks) {
        if (u?.kind && u?.id) {
          unlocks.push([String(u.kind), String(u.id)]);
        }
      }
    }
    if (r.standing && typeof r.standing === "object") {
      for (const [team, pts] of Object.entries(r.standing)) {
        const n = Math.floor(Number(pts) || 0);
        if (n !== 0) standingGains[team] = (standingGains[team] || 0) + n;
      }
    }
  }

  for (const [team, pts] of Object.entries(standingGains)) {
    const rec = charFactions.get(charId) || { factions: {}, codes: [], left: [] };
    rec.factions = rec.factions && typeof rec.factions === "object" ? rec.factions : {};
    const total = (Number(rec.factions[team]) || 0) + pts;
    rec.factions[team] = total;
    charFactions.set(charId, rec);
    saveMap("char-factions", charFactions);
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({
        t: "faction",
        op: "credit",
        faction: team,
        total,
        points: pts,
        why: questTitle || questId,
      }));
    }
  }

  const hasSaveDelta = moneyGain > 0 || Object.keys(itemGains).length > 0 || pokemonGains.length > 0;
  if (hasSaveDelta) {
    const saveKey = `${charId}:MAIN`;
    const save = saves.get(saveKey);
    let rev = Date.now();
    const settledDelta = {};
    if (save?.data && typeof save.data === "object") {
      const data = structuredClone(save.data);
      data.progress = data.progress && typeof data.progress === "object" ? data.progress : {};
      if (moneyGain > 0) {
        data.progress.money = Math.max(0, Number(data.progress.money ?? 0)) + moneyGain;
        settledDelta.money = moneyGain;
      }
      if (Object.keys(itemGains).length > 0) {
        const inv = data.items && typeof data.items === "object" && !Array.isArray(data.items) ? data.items : {};
        for (const [k, qty] of Object.entries(itemGains)) {
          inv[k] = Math.max(0, Number(inv[k] ?? 0)) + qty;
        }
        data.items = inv;
        settledDelta.items = itemGains;
      }
      if (pokemonGains.length > 0) {
        data.box = Array.isArray(data.box) ? data.box : [];
        const added = [];
        for (const mon of pokemonGains) {
          const rec = {
            uid: `ep_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
            national: Number(mon.national),
            level: Math.max(1, Math.min(100, Number(mon.level) || 5)),
            how: "gift",
            metAt: questTitle || questId,
            metOn: Date.now(),
          };
          data.box.push(rec);
          added.push(rec);
        }
        settledDelta.pokemon = added;
      }
      rev = (save.rev ?? 0) + 1;
      saves.set(saveKey, { ...save, data, rev, savedAt: Date.now() });
      saveMap("saves", saves);
    } else {
      if (moneyGain > 0) settledDelta.money = moneyGain;
      if (Object.keys(itemGains).length > 0) settledDelta.items = itemGains;
    }

    if (ws?.readyState === WebSocket.OPEN && Object.keys(settledDelta).length > 0) {
      ws.send(JSON.stringify({
        t: "settled",
        id: `epic_${charId}_${questId}_${stageId}`,
        why: questTitle || questId,
        delta: settledDelta,
        rev,
        quiet: false,
      }));
    }
  }

  return { flags, unlocks };
}

const epicGatherings = new Map();
const epicClasses = new Map();

const FALLBACK_CLASS_DEFS = new Map([
  ["kanto-first-day:class", {
    quest: "kanto-first-day",
    stage: "class",
    teacher: "hana",
    classmates: ["pupil-kenta", "pupil-mei"],
    names: { hana: "Teacher Hana", "pupil-kenta": "Pupil Kenta", "pupil-mei": "Pupil Mei" },
    nextStage: "graduation",
    lv: 5,
  }],
  ["kanto-founders-cup:bracket", {
    quest: "kanto-founders-cup",
    stage: "bracket",
    teacher: "ingram",
    classmates: ["reginald", "pip"],
    names: { ingram: "Deputy Head Ingram", reginald: "Prefect Reginald", pip: "Scholar Pip" },
    nextStage: "theft",
    lv: 22,
  }],
]);

let authoredClassDefCache = null;

function epicTrainerTid(questId, trainerId) {
  return `qt:${questId}:${trainerId}`.slice(0, 48);
}

function loadAuthoredClassDefs() {
  if (authoredClassDefCache) return authoredClassDefCache;
  authoredClassDefCache = new Map(FALLBACK_CLASS_DEFS);
  try {
    const file = path.join(root, "assets", "authoredworld.js");
    if (!fs.existsSync(file)) return authoredClassDefCache;
    const src = fs.readFileSync(file, "utf8");
    const classMatches = [...src.matchAll(/do:\{type:`class`,teacher:`([^`]+)`,classmates:\[([^\]]*)\]\}/g)];
    for (const match of classMatches) {
      const idx = match.index;
      const before = src.slice(Math.max(0, idx - 6000), idx);
      const idMatches = [...before.matchAll(/\{id:`([^`]+)`,title:`/g)];
      const questMatch = idMatches.at(-1);
      if (!questMatch) continue;
      const questId = questMatch[1];
      const questBlock = src.slice(Math.max(0, idx - 6000) + questMatch.index, Math.min(src.length, idx + 800));
      const stageMatch = [...before.matchAll(/\{id:`([^`]+)`,kind:`[^`]+`(?:,party:`[^`]+`)?,goal:`/g)].at(-1);
      const stageId = stageMatch?.[1] || "class";
      const teacher = match[1];
      const classmates = [...match[2].matchAll(/`([^`]+)`/g)].map((m) => m[1]);
      const lvMatch = questBlock.match(/band:\{floor:(\d+)/);
      const lv = lvMatch ? Number(lvMatch[1]) : 5;
      const names = {};
      for (const tm of questBlock.matchAll(/\{id:`([^`]+)`,name:`([^`]+)`/g)) {
        names[tm[1]] = tm[2];
      }
      const after = src.slice(idx + match[0].length, Math.min(src.length, idx + match[0].length + 600));
      const nextStepMatch = after.match(/\},\{id:`([^`]+)`,/);
      const nextStage = nextStepMatch ? nextStepMatch[1] : null;
      authoredClassDefCache.set(`${questId}:${stageId}`, {
        quest: questId,
        stage: stageId,
        teacher,
        classmates,
        names,
        nextStage,
        lv,
      });
    }
  } catch {
    // Keep fallbacks
  }
  return authoredClassDefCache;
}

function getEpicClassDef(questId, stageId) {
  const catalog = loadAuthoredClassDefs();
  return catalog.get(`${questId}:${stageId}`) || {
    quest: questId,
    stage: stageId,
    teacher: "teacher",
    classmates: [],
    names: { teacher: "Teacher" },
    nextStage: null,
    lv: 5,
  };
}

function classPairKey(a, b) {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function buildClassRounds(playerKeys, classmates) {
  const participants = [...playerKeys, ...classmates];
  if (participants.length === 0) return [{ pairs: [], teacher: [], done: new Set() }];
  const list = participants.length % 2 === 1 ? [...participants, "__TEACHER__"] : [...participants];
  const totalRounds = Math.max(1, list.length - 1);
  const fixed = list[0];
  let rotated = list.slice(1);
  const rounds = [];
  for (let r = 0; r < totalRounds; r++) {
    const ring = [fixed, ...rotated];
    const pairs = [];
    const teacher = [];
    for (let i = 0; i < ring.length / 2; i++) {
      const a = ring[i];
      const b = ring[ring.length - 1 - i];
      if (a === "__TEACHER__") teacher.push(b);
      else if (b === "__TEACHER__") teacher.push(a);
      else pairs.push([a, b]);
    }
    rounds.push({ pairs, teacher, done: new Set() });
    rotated = [rotated[rotated.length - 1], ...rotated.slice(0, -1)];
  }
  if (playerKeys.length === 1 && list.includes("__TEACHER__")) {
    rounds.reverse();
  }
  return rounds;
}

function epicClassKey(ctx, place, quest, stage) {
  return `${ctx.channel || ""}:${place}:${quest}:${stage}`;
}

function buildClassPacket(session, over = false) {
  const currentRound = session.roundsData[Math.min(session.round, session.roundsData.length - 1)] || { pairs: [], teacher: [], done: new Set() };
  return {
    t: "quest",
    op: "class",
    c: session.c,
    quest: session.quest,
    stage: session.stage,
    round: Math.min(session.round, Math.max(0, session.roundsData.length - 1)),
    rounds: session.roundsData.length,
    pairs: over ? [] : currentRound.pairs,
    teacher: over ? [] : currentRound.teacher,
    done: over ? [] : [...currentRound.done],
    names: [...session.names.entries()],
    lv: session.lv,
    ...(over ? { over: true } : {}),
  };
}

function sendClassPacketToSession(session, ctx, payloadObj) {
  const packet = JSON.stringify(payloadObj);
  let sentCtx = false;
  for (const member of session.players.values()) {
    const live = ctx.room?.get?.(member.playerId);
    const socket = live?.ws || member.ws;
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(packet);
      if (socket === ctx.ws) sentCtx = true;
    }
  }
  if (!sentCtx && ctx.ws?.readyState === WebSocket.OPEN && session.players.has(ctx.charId)) {
    ctx.ws.send(packet);
  }
}

function creditEpicStageCompletion(charId, ws, quest, stage, requestedNext = undefined, pick = null, charQuestStateOverride = null) {
  const charQuestState = charQuestStateOverride || charQuests.get(charId) || { list: [], qp: 0, unlocks: [], wornTitle: null };
  charQuestState.list = Array.isArray(charQuestState.list) ? charQuestState.list : [];
  const questDef = getEpicDef(quest);
  const stepDef = questDef?.steps?.find((s) => s.id === stage) || null;

  let entry = charQuestState.list.find((x) => x.quest === quest);
  if (!entry) {
    entry = { quest, stage, done: [], credited: [], epic: true, chose: {}, parts: [], level: 0 };
    charQuestState.list.push(entry);
  }
  entry.epic = true;
  entry.done = Array.isArray(entry.done) ? entry.done : [];
  entry.credited = Array.isArray(entry.credited) ? entry.credited : [];
  entry.chose = entry.chose && typeof entry.chose === "object" ? entry.chose : {};
  if (pick) entry.chose[stage] = pick;

  const catalogNext = resolveEpicTransition(questDef, stage, pick, entry.chose);
  const nextStage = catalogNext !== undefined ? catalogNext : (requestedNext !== undefined ? requestedNext : stage);

  const creditKey = stage;
  const newlyCredited = !entry.credited.some((k) => k === creditKey || k.startsWith(`${creditKey}:`));
  if (entry.stage === stage || !entry.stage) {
    if (nextStage !== stage) entry.parts = [];
    entry.stage = nextStage;
  }

  let flags = [];
  let unlocks = [];
  if (newlyCredited) {
    entry.credited.push(creditKey);
    const qpGain = nextStage === null && questDef?.qp ? Number(questDef.qp) : 10;
    charQuestState.qp = (charQuestState.qp || 0) + (Number.isFinite(qpGain) ? qpGain : 10);
    const bundles = collectRewardBundles(questDef, stepDef, pick, nextStage);
    const applied = applyEpicRewardBundles(charId, ws, quest, stage, bundles, questDef?.title);
    flags = applied.flags;
    unlocks = applied.unlocks;
    if (unlocks.length) {
      charQuestState.unlocks = Array.isArray(charQuestState.unlocks) ? charQuestState.unlocks : [];
      for (const u of unlocks) {
        if (!charQuestState.unlocks.some((existing) => Array.isArray(existing) ? existing[0] === u[0] && existing[1] === u[1] : existing === `${u[0]}.${u[1]}`)) {
          charQuestState.unlocks.push(u);
        }
      }
    }
  }

  charQuests.set(charId, charQuestState);
  saveMap("char-quests", charQuests);
  if (ws?.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({
      t: "quest",
      op: "credit",
      quest,
      stage,
      ...(nextStage !== undefined ? { next: nextStage } : {}),
      ...(entry.chose[stage] ? { pick: entry.chose[stage] } : {}),
      ...(flags.length ? { flags } : {}),
      qp: charQuestState.qp || 0,
      unlocks,
    }));
    sendCompanionsUpdate(ws, charQuestState);
  }
  return { entry, nextStage, charQuestState };
}

export function creditContestOutcome(ctx, quest, endingPick = "clean") {
  if (!ctx?.charId || !quest) return false;
  const charQuestState = charQuests.get(ctx.charId);
  const entry = charQuestState?.list?.find((e) => e?.quest === quest && e.stage !== null);
  if (!entry) return false;
  const def = getEpicDef(quest);
  const step = def?.steps?.find((s) => s.id === entry.stage);
  if (!step || step.do?.type !== "contest") return false;
  creditEpicStageCompletion(ctx.charId, ctx.ws, quest, entry.stage, undefined, endingPick, charQuestState);
  return true;
}

export function creditRiftOutcome(ctx, altarId) {
  if (!ctx?.charId || !altarId) return false;
  const charQuestState = charQuests.get(ctx.charId);
  if (!charQuestState?.list) return false;
  let credited = false;
  for (const entry of charQuestState.list) {
    if (!entry || entry.stage === null) continue;
    const def = getEpicDef(entry.quest);
    const step = def?.steps?.find((s) => s.id === entry.stage);
    if (step?.do?.type === "rift" && step.do.altar === altarId) {
      creditEpicStageCompletion(ctx.charId, ctx.ws, entry.quest, entry.stage, undefined, null, charQuestState);
      credited = true;
    }
  }
  return credited;
}

export function creditRankedOutcome(charId, ws) {
  if (!charId) return false;
  const charQuestState = charQuests.get(charId);
  if (!charQuestState?.list) return false;
  let credited = false;
  for (const entry of charQuestState.list) {
    if (!entry || entry.stage === null) continue;
    const def = getEpicDef(entry.quest);
    const step = def?.steps?.find((s) => s.id === entry.stage);
    if (step?.do?.type === "ranked") {
      creditEpicStageCompletion(charId, ws, entry.quest, entry.stage, undefined, null, charQuestState);
      credited = true;
    }
  }
  return credited;
}

function isRoundHumanComplete(roundData) {
  for (const id of roundData.teacher) {
    if (id.startsWith("@") && !roundData.done.has(`|${id}`)) return false;
  }
  for (const [a, b] of roundData.pairs) {
    if ((a.startsWith("@") || b.startsWith("@")) && !roundData.done.has(classPairKey(a, b))) return false;
  }
  return true;
}

function advanceClassSessionIfReady(session, ctx) {
  while (session.round < session.roundsData.length) {
    const roundData = session.roundsData[session.round];
    if (!isRoundHumanComplete(roundData)) break;
    // Complete remaining NPC-only bouts in this round automatically
    for (const id of roundData.teacher) roundData.done.add(`|${id}`);
    for (const [a, b] of roundData.pairs) roundData.done.add(classPairKey(a, b));
    session.round++;
  }

  if (session.round < session.roundsData.length) {
    sendClassPacketToSession(session, ctx, buildClassPacket(session, false));
    return;
  }

  // Tournament finished
  epicClasses.delete(session.key);
  sendClassPacketToSession(session, ctx, buildClassPacket(session, true));
  for (const member of session.players.values()) {
    const live = ctx.room?.get?.(member.playerId);
    const socket = live?.ws || member.ws;
    creditEpicStageCompletion(member.charId, socket, session.quest, session.stage, session.nextStage);
  }
}

function matchesClassTrainerKey(npcKey, questId, trainerId) {
  if (!npcKey || !trainerId) return false;
  const full = epicTrainerTid(questId, trainerId);
  return npcKey === full || npcKey.startsWith(full) || npcKey.endsWith(`:${trainerId}`);
}

export function recordClassNpcOutcome(ctx, npcKey, result) {
  if (!ctx?.charId || (result !== "won" && result !== "lost")) return false;
  const meKey = `@${ctx.charId}`;
  let matched = false;
  for (const session of [...epicClasses.values()]) {
    if (session.channel !== (ctx.channel || "") || !session.players.has(ctx.charId)) continue;
    const roundData = session.roundsData[session.round];
    if (!roundData) continue;
    let roundUpdated = false;
    if (roundData.teacher.includes(meKey) && matchesClassTrainerKey(npcKey, session.quest, session.teacherId)) {
      roundData.done.add(`|${meKey}`);
      roundUpdated = true;
    } else {
      const pair = roundData.pairs.find(([a, b]) => a === meKey || b === meKey);
      if (pair) {
        const foe = pair[0] === meKey ? pair[1] : pair[0];
        if (!foe.startsWith("@") && matchesClassTrainerKey(npcKey, session.quest, foe)) {
          roundData.done.add(classPairKey(pair[0], pair[1]));
          roundUpdated = true;
        }
      }
    }
    if (roundUpdated) {
      matched = true;
      advanceClassSessionIfReady(session, ctx);
    }
  }
  return matched;
}

export function recordClassDuelOutcome(ctx, charIdA, charIdB) {
  if (!charIdA || !charIdB) return false;
  const keyA = `@${charIdA}`;
  const keyB = `@${charIdB}`;
  let matched = false;
  for (const session of [...epicClasses.values()]) {
    if (session.channel !== (ctx?.channel || "")) continue;
    const roundData = session.roundsData[session.round];
    if (!roundData) continue;
    const pair = roundData.pairs.find(([a, b]) => (a === keyA && b === keyB) || (a === keyB && b === keyA));
    if (pair) {
      roundData.done.add(classPairKey(keyA, keyB));
      matched = true;
      advanceClassSessionIfReady(session, ctx);
    }
  }
  return matched;
}

function processEpicClass(ctx, message) {
  const quest = String(message.quest || "");
  const stage = String(message.stage || "");
  if (!quest || quest.length > 120 || !stage || stage.length > 120) return true;

  const senderPlace = ctx.room?.get?.(ctx.id)?.place ?? ctx.currentRegion;
  const def = getEpicClassDef(quest, stage);
  const key = epicClassKey(ctx, senderPlace, quest, stage);
  let session = epicClasses.get(key);
  const meKey = `@${ctx.charId}`;
  const myName = ctx.char?.name || "Trainer";

  if (!session) {
    const names = new Map();
    for (const [id, name] of Object.entries(def.names || {})) {
      names.set(id, name);
    }
    for (const cm of def.classmates) {
      if (!names.has(cm)) names.set(cm, cm);
    }
    if (!names.has(def.teacher)) names.set(def.teacher, def.teacher);

    const players = new Map();
    players.set(ctx.charId, { charId: ctx.charId, playerId: ctx.id, name: myName, ws: ctx.ws });
    names.set(meKey, myName);

    // Include other active players in the same place who are on the same quest+stage
    if (ctx.room) {
      for (const [otherId, player] of ctx.room) {
        const otherCharId = player.char?.id;
        if (!otherCharId || players.has(otherCharId)) continue;
        if ((player.place ?? ctx.currentRegion) !== senderPlace) continue;
        const otherState = charQuests.get(otherCharId);
        const onSameStage = otherState?.list?.some((e) => e?.quest === quest && e?.stage === stage);
        if (onSameStage) {
          const otherName = player.char?.name || "Trainer";
          players.set(otherCharId, { charId: otherCharId, playerId: otherId, name: otherName, ws: player.ws });
          names.set(`@${otherCharId}`, otherName);
        }
      }
    }

    const roundsData = buildClassRounds([...players.keys()].map((id) => `@${id}`), def.classmates);
    const charEntry = charQuests.get(ctx.charId)?.list?.find((e) => e?.quest === quest);
    const lv = (charEntry?.level > 0 ? charEntry.level : 0) || def.lv || 5;

    session = {
      key,
      c: `cls_${quest}_${stage}_${Date.now().toString(36)}`,
      channel: ctx.channel || "",
      place: senderPlace,
      quest,
      stage,
      nextStage: def.nextStage ?? null,
      teacherId: def.teacher,
      classmates: [...def.classmates],
      lv,
      players,
      names,
      roundsData,
      round: 0,
    };
    epicClasses.set(key, session);
    sendClassPacketToSession(session, ctx, buildClassPacket(session, false));
    return true;
  }

  // Update player's latest socket / name if returning or joining late
  if (!session.players.has(ctx.charId)) {
    session.players.set(ctx.charId, { charId: ctx.charId, playerId: ctx.id, name: myName, ws: ctx.ws });
    session.names.set(meKey, myName);
    if (session.round === 0 && session.roundsData[0]?.done.size === 0) {
      session.roundsData = buildClassRounds([...session.players.keys()].map((id) => `@${id}`), session.classmates);
    } else {
      const cur = session.roundsData[session.round];
      if (cur && !cur.teacher.includes(meKey) && !cur.pairs.some(([a, b]) => a === meKey || b === meKey)) {
        cur.teacher.push(meKey);
      }
    }
    sendClassPacketToSession(session, ctx, buildClassPacket(session, false));
  } else {
    const member = session.players.get(ctx.charId);
    member.playerId = ctx.id;
    member.ws = ctx.ws;
    if (ctx.ws?.readyState === WebSocket.OPEN) {
      ctx.ws.send(JSON.stringify(buildClassPacket(session, false)));
    }
  }
  return true;
}

function removePlayerFromEpicClasses(charId, quest = null) {
  for (const [key, session] of [...epicClasses.entries()]) {
    if (quest && session.quest !== quest) continue;
    if (session.players.delete(charId) && session.players.size === 0) {
      epicClasses.delete(key);
    }
  }
}

function sendQuestState(ws, state) {
  ws.send(JSON.stringify({
    t: "quest",
    op: "state",
    list: formatQuestList(state.list),
    qp: state.qp || 0,
    unlocks: formatQuestUnlocks(state.unlocks || []),
  }));
}

function epicGroupKey(ctx, groupId) {
  return `${ctx.channel || ""}:${groupId}`;
}

function epicGroupMeta(questId, stageId) {
  const def = getEpicDef(questId);
  const step = def?.steps?.find((s) => s.id === stageId);
  const grp = step?.group;
  const whereKey = grp?.where || step?.where || "";
  const zone = whereKey ? def?.zones?.[whereKey] : null;
  const units = Array.isArray(grp?.units) ? grp.units : [];
  const goal = Math.max(1, units.length || Number(grp?.base) || 1);
  return {
    def,
    step,
    call: grp?.call || step?.goal || "Help needed!",
    goal,
    units,
    r: Number(zone?.r) > 0 ? Number(zone.r) : 0,
    at: Array.isArray(zone?.at) && zone.at.length >= 2 ? zone.at : [0, 0],
    windowMs: Math.max(10, Number(grp?.window) || 30) * 1000,
    timeMs: Math.max(30, Number(grp?.time) || 240) * 1000,
    lv: Number(def?.band?.floor) || 5,
  };
}

function sendEpicGroup(ctx, group, op = "gather", extra = {}) {
  const packet = JSON.stringify({
    t: "quest",
    op,
    g: group.id,
    quest: group.quest,
    stage: group.stage,
    call: group.call,
    goal: group.goal,
    ends: group.ends,
    r: group.r,
    at: group.at,
    lv: group.lv,
    who: [...group.members.values()].map(member => member.name),
    by: group.hostName,
    on: group.on,
    done: group.done,
    ...extra,
  });
  let sentSelf = false;
  for (const [playerId, player] of ctx.room) {
    if (player.ws.readyState === WebSocket.OPEN && ((player.place ?? ctx.currentRegion) === group.place || group.members.has(playerId) || playerId === ctx.id)) {
      player.ws.send(packet);
      if (player.ws === ctx.ws) sentSelf = true;
    }
  }
  if (!sentSelf && ctx.ws?.readyState === WebSocket.OPEN) {
    ctx.ws.send(packet);
  }
}

function sendEpicAvailability(ctx, place) {
  const list = [];
  for (const group of epicGatherings.values()) {
    if (group.channel === ctx.channel && group.place === place) {
      list.push([`qs:${group.quest}:${group.stage}`, group.lv || 5]);
    }
  }
  const packet = JSON.stringify({ t: "quest", op: "up", place, list });
  for (const [, player] of ctx.room) {
    if (player.ws.readyState === WebSocket.OPEN && (player.place ?? ctx.currentRegion) === place) {
      player.ws.send(packet);
    }
  }
}

function completeEpicGroup(ctx, group, key) {
  epicGatherings.delete(key);
  sendEpicGroup(ctx, group, "close", { ok: true, done: group.done });
  sendEpicAvailability(ctx, group.place);
  const meta = epicGroupMeta(group.quest, group.stage);
  const isContestSideGroup = meta.step?.do?.type === "contest";
  for (const member of group.members.values()) {
    const memberCharId = member.charId;
    if (!memberCharId) continue;
    const livePlayer = ctx.room?.get?.(member.id);
    const socket = livePlayer?.ws || member.ws;
    if (isContestSideGroup) {
      const st = charQuests.get(memberCharId);
      const entry = st?.list?.find((e) => e?.quest === group.quest);
      if (entry) {
        entry.done = Array.isArray(entry.done) ? entry.done : [];
        if (!entry.done.includes("contest-clean")) entry.done.push("contest-clean");
        charQuests.set(memberCharId, st);
        saveMap("char-quests", charQuests);
      }
      continue;
    }
    const charQuestState = charQuests.get(memberCharId) || { list: [], qp: 0, unlocks: [], wornTitle: null };
    const entry = charQuestState.list?.find((e) => e?.quest === group.quest && e.stage === group.stage);
    if (entry || !meta.def) {
      creditEpicStageCompletion(memberCharId, socket, group.quest, group.stage, undefined, null, charQuestState);
    }
  }
}

export function recordGroupNpcOutcome(ctx, npcKey, result) {
  if (!ctx?.id || result !== "won" || !npcKey) return false;
  let updated = false;
  for (const [key, group] of [...epicGatherings.entries()]) {
    if (group.channel !== ctx.channel || !group.on || !group.members.has(ctx.id)) continue;
    const meta = epicGroupMeta(group.quest, group.stage);
    const matchingUnit = meta.units.find((u) => u?.kind === "trainer" && matchesClassTrainerKey(npcKey, group.quest, u.trainer) && !group.done.includes(u.id));
    if (!matchingUnit) continue;
    group.done.push(matchingUnit.id);
    updated = true;
    const allUnitsDone = meta.units.length > 0
      ? meta.units.every((u) => group.done.includes(u.id))
      : group.done.length >= group.goal;
    if (allUnitsDone) {
      completeEpicGroup(ctx, group, key);
    } else {
      sendEpicGroup(ctx, group, "gather", { done: group.done });
    }
  }
  return updated;
}

function processEpicGroup(ctx, message) {
  const op = message.op;
  const senderPlace = ctx.room?.get?.(ctx.id)?.place ?? ctx.currentRegion;
  if (op === "gather") {
    const quest = String(message.quest || "");
    const stage = String(message.stage || "");
    if (!quest || quest.length > 120 || !stage || stage.length > 120) return true;
    const id = `${quest}_${stage}`;
    const key = epicGroupKey(ctx, id);
    const meta = epicGroupMeta(quest, stage);
    let group = epicGatherings.get(key);
    if (!group || group.hostId === ctx.id || group.on) {
      group = {
        id,
        quest,
        stage,
        channel: ctx.channel,
        place: senderPlace,
        hostId: ctx.id,
        hostName: ctx.char?.name || "Trainer",
        members: new Map([[ctx.id, { id: ctx.id, charId: ctx.charId, name: ctx.char?.name || "Trainer", ws: ctx.ws }]]),
        done: [],
        on: false,
        call: meta.call,
        goal: meta.goal,
        ends: Date.now() + meta.windowMs,
        r: meta.r,
        at: meta.at,
        lv: meta.lv,
        timeMs: meta.timeMs,
      };
      epicGatherings.set(key, group);
    }
    sendEpicGroup(ctx, group);
    sendEpicAvailability(ctx, group.place);
    return true;
  }

  const id = typeof message.g === "string" ? message.g.slice(0, 242) : "";
  if (!id) return false;
  const key = epicGroupKey(ctx, id);
  const group = epicGatherings.get(key);
  if (!group || (group.place !== senderPlace && group.place !== ctx.currentRegion && !group.members.has(ctx.id))) return true;

  if (op === "join") {
    group.members.set(ctx.id, { id: ctx.id, charId: ctx.charId, name: ctx.char?.name || "Trainer", ws: ctx.ws });
    sendEpicGroup(ctx, group);
    return true;
  }
  if (op === "leave") {
    group.members.delete(ctx.id);
    if (ctx.id === group.hostId || group.members.size === 0) {
      epicGatherings.delete(key);
      sendEpicGroup(ctx, group, "close", { ok: false });
      sendEpicAvailability(ctx, group.place);
    } else {
      sendEpicGroup(ctx, group);
    }
    return true;
  }
  if (op === "start") {
    if (ctx.id === group.hostId && group.members.size > 0) {
      group.on = true;
      group.ends = Date.now() + (group.timeMs || 240_000);
      sendEpicGroup(ctx, group);
    }
    return true;
  }
  if (op === "act") {
    const unit = typeof message.unit === "string" ? message.unit : "";
    if (!group.on || !group.members.has(ctx.id) || !unit || unit.length > 120) return true;
    if (!group.done.includes(unit)) {
      group.done.push(unit);
    }
    const meta = epicGroupMeta(group.quest, group.stage);
    const allUnitsDone = meta.units.length > 0
      ? meta.units.every((u) => group.done.includes(u.id))
      : group.done.length >= group.goal;
    if (allUnitsDone) {
      completeEpicGroup(ctx, group, key);
    } else {
      sendEpicGroup(ctx, group, "gather", { done: group.done });
    }
    return true;
  }
  if (op === "close") {
    if (ctx.id === group.hostId) {
      if (message.ok === true) {
        completeEpicGroup(ctx, group, key);
      } else {
        epicGatherings.delete(key);
        sendEpicGroup(ctx, group, "close", { ok: false });
        sendEpicAvailability(ctx, group.place);
      }
    }
    return true;
  }
  return false;
}

function refusePc(ws, message, why, text) {
  ws.send(JSON.stringify({
    t: "refused",
    of: "pc",
    id: message.id,
    why,
    text,
  }));
}

function processBank(ctx, message) {
  const { ws, charId } = ctx;
  const op = message.op;
  const requestId = typeof message.id === "string" && message.id.length <= 120 ? message.id : "";
  const amount = message.n;
  if (!requestId || !["bank", "unbank"].includes(op) || !Number.isSafeInteger(amount) || amount <= 0) {
    refusePc(ws, message, "bank", "That bank transfer is invalid.");
    return;
  }

  const key = `${charId}:MAIN`;
  const save = saves.get(key);
  if (!save?.data) {
    refusePc(ws, message, "bank", "Your saved game could not be found.");
    return;
  }
  const previous = save.lastPcBank;
  if (previous?.id === requestId && previous.op === op && previous.amount === amount) {
    ws.send(JSON.stringify({ t: "settled", ...previous.settlement }));
    ws.send(JSON.stringify({ t: "pc", ok: true, op, id: requestId, rev: previous.rev }));
    return;
  }
  if (!Number.isSafeInteger(message.rev) || message.rev !== save.rev) {
    refusePc(ws, message, "stale", "Your saved game changed. Please reconnect and try again.");
    return;
  }

  const data = structuredClone(save.data);
  data.progress = data.progress && typeof data.progress === "object" ? data.progress : {};
  const money = Number(data.progress.money ?? 0);
  const bank = Number(data.progress.bank ?? 0);
  if (!Number.isSafeInteger(money) || money < 0 || !Number.isSafeInteger(bank) || bank < 0) {
    refusePc(ws, message, "bank", "Your saved balance is invalid.");
    return;
  }
  if (op === "bank" && money < amount || op === "unbank" && bank < amount) {
    refusePc(ws, message, "bank", "There is not enough money for that transfer.");
    return;
  }

  const delta = op === "bank"
    ? { money: -amount, bank: amount }
    : { money: amount, bank: -amount };
  const nextMoney = money + delta.money;
  const nextBank = bank + delta.bank;
  if (!Number.isSafeInteger(nextMoney) || !Number.isSafeInteger(nextBank) || !Number.isSafeInteger(save.rev + 1)) {
    refusePc(ws, message, "bank", "That transfer would exceed the supported balance.");
    return;
  }
  data.progress.money = nextMoney;
  data.progress.bank = nextBank;
  const rev = save.rev + 1;
  const settlement = {
    id: `pc-bank:${requestId}`,
    why: `pc ${op}`,
    delta,
    rev,
    quiet: true,
  };
  const nextSave = {
    ...save,
    data,
    rev,
    savedAt: Date.now(),
    lastPcBank: { id: requestId, op, amount, settlement, rev },
  };
  const nextSaves = new Map(saves);
  nextSaves.set(key, nextSave);
  sqlite.db.transaction(() => sqlite.set("saves", Object.fromEntries(nextSaves)))();
  saves.set(key, nextSave);
  ws.send(JSON.stringify({ t: "settled", ...settlement }));
  ws.send(JSON.stringify({ t: "pc", ok: true, op, id: requestId, rev }));
}

function processBattle(ctx, message) {

  const type = message.t;
  if (!["pc", "errand", "quest", "npc"].includes(type)) return false;

  const { ws, char, account, id, charId, channel, eventId } = ctx;
  const room = ctx.room;
  const currentRegion = ctx.currentRegion;

  if (type === "pc") {
    if (message.op === "bank" || message.op === "unbank") {
      processBank(ctx, message);
      return;
    }
    const key = `${charId}:MAIN`;
    const save = saves.get(key);
    const sendPcOk = (rev, extra = {}) => {
      ws.send(JSON.stringify({
        t: "pc",
        ok: true,
        op: message.op,
        ...(message.id !== undefined ? { id: message.id } : {}),
        rev,
        ...(message.box !== undefined ? { box: message.box } : {}),
        ...(message.slot !== undefined ? { slot: message.slot } : {}),
        ...extra,
      }));
    };
    if (!save?.data) {
      sendPcOk(Date.now());
      return;
    }

    const data = structuredClone(save.data);
    const bag = data.bag && typeof data.bag === "object" && !Array.isArray(data.bag)
      ? data.bag
      : (data.items && typeof data.items === "object" && !Array.isArray(data.items) ? data.items : (data.bag = {}));
    data.pcItems = data.pcItems && typeof data.pcItems === "object" && !Array.isArray(data.pcItems) ? data.pcItems : {};
    let mutated = false;
    const delta = {};
    const findMon = (uid) => {
      for (const listKey of ["party", "box"]) {
        const arr = Array.isArray(data[listKey]) ? data[listKey] : [];
        const idx = arr.findIndex((m) => m?.uid === uid);
        if (idx >= 0) return { listKey, arr, idx };
      }
      return null;
    };

    if (message.op === "hold" && message.uid) {
      const found = findMon(message.uid);
      if (!found) { refusePc(ws, message, "missing", "That Pokémon could not be found."); return; }
      const mon = found.arr[found.idx];
      const prevItem = typeof mon.item === "string" ? mon.item : "";
      const nextItem = typeof message.item === "string" ? message.item : "";
      if (prevItem !== nextItem) {
        if (nextItem && Number(bag[nextItem] ?? 0) < 1) {
          refusePc(ws, message, "item", "You do not have that item.");
          return;
        }
        const itemsDelta = {};
        if (prevItem) {
          bag[prevItem] = Number(bag[prevItem] ?? 0) + 1;
          itemsDelta[prevItem] = (itemsDelta[prevItem] ?? 0) + 1;
        }
        if (nextItem) {
          bag[nextItem] = Number(bag[nextItem] ?? 0) - 1;
          if (bag[nextItem] <= 0) delete bag[nextItem];
          itemsDelta[nextItem] = (itemsDelta[nextItem] ?? 0) - 1;
          mon.item = nextItem;
        } else {
          delete mon.item;
        }
        delta.mons = [{ uid: String(message.uid), item: nextItem }];
        if (Object.keys(itemsDelta).length) delta.items = itemsDelta;
        mutated = true;
      }
    } else if (message.op === "nick" && message.uid) {
      const found = findMon(message.uid);
      if (!found) { refusePc(ws, message, "missing", "That Pokémon could not be found."); return; }
      const nick = typeof message.nick === "string" ? message.nick.trim().slice(0, 24) : "";
      if (nick) found.arr[found.idx].nick = nick;
      else delete found.arr[found.idx].nick;
      delta.mons = [{ uid: String(message.uid), nick }];
      mutated = true;
    } else if (message.op === "mark" && message.uid) {
      const found = findMon(message.uid);
      if (!found) { refusePc(ws, message, "missing", "That Pokémon could not be found."); return; }
      const marks = message.marks ? message.marks : 0;
      if (marks) found.arr[found.idx].marks = marks;
      else delete found.arr[found.idx].marks;
      delta.mons = [{ uid: String(message.uid), marks }];
      mutated = true;
    } else if (message.op === "lock" && message.uid) {
      const found = findMon(message.uid);
      if (!found) { refusePc(ws, message, "missing", "That Pokémon could not be found."); return; }
      const locked = !!message.on;
      if (locked) found.arr[found.idx].locked = true;
      else delete found.arr[found.idx].locked;
      delta.mons = [{ uid: String(message.uid), locked }];
      mutated = true;
    } else if (message.op === "stow" && message.item && Number(message.n) > 0) {
      const item = String(message.item);
      const n = Math.floor(Number(message.n));
      const have = Number(bag[item] ?? 0);
      if (!Number.isSafeInteger(n) || n <= 0 || have < n) {
        refusePc(ws, message, "stow", "You do not have enough of that item.");
        return;
      }
      bag[item] = have - n;
      if (bag[item] <= 0) delete bag[item];
      data.pcItems[item] = Number(data.pcItems[item] ?? 0) + n;
      delta.items = { [item]: -n };
      delta.pc = { [item]: n };
      mutated = true;
    } else if (message.op === "unstow" && message.item && Number(message.n) > 0) {
      const item = String(message.item);
      const n = Math.floor(Number(message.n));
      const have = Number(data.pcItems[item] ?? 0);
      if (!Number.isSafeInteger(n) || n <= 0 || have < n) {
        refusePc(ws, message, "unstow", "Not enough stored in the PC.");
        return;
      }
      data.pcItems[item] = have - n;
      if (data.pcItems[item] <= 0) delete data.pcItems[item];
      bag[item] = Number(bag[item] ?? 0) + n;
      delta.items = { [item]: n };
      delta.pc = { [item]: -n };
      mutated = true;
    } else if (message.op === "move" && Array.isArray(message.moves)) {
      data.party = Array.isArray(data.party) ? data.party : [];
      data.box = Array.isArray(data.box) ? data.box : [];
      const orderedMoves = [
        ...message.moves.filter((mv) => mv?.to === "gone"),
        ...message.moves.filter((mv) => mv?.to === "box"),
        ...message.moves.filter((mv) => mv?.to !== "gone" && mv?.to !== "box"),
      ];
      const appliedMoves = [];
      const returnedItems = {};
      for (const mv of orderedMoves) {
        if (!mv?.uid) continue;
        const found = findMon(mv.uid);
        if (!found) continue;
        if (mv.to === "gone") {
          if (found.arr[found.idx]?.locked) {
            refusePc(ws, message, "locked", "A locked Pokémon cannot be released.");
            return;
          }
          const [mon] = found.arr.splice(found.idx, 1);
          if (mon && mon.egg === undefined && typeof mon.item === "string" && mon.item) {
            bag[mon.item] = Number(bag[mon.item] ?? 0) + 1;
            returnedItems[mon.item] = (returnedItems[mon.item] ?? 0) + 1;
          }
          appliedMoves.push(mv);
        } else if (mv.to === "party") {
          if (found.listKey === "party") {
            const [mon] = found.arr.splice(found.idx, 1);
            const at = Number.isInteger(mv.at) ? Math.max(0, Math.min(data.party.length, mv.at)) : data.party.length;
            data.party.splice(at, 0, mon);
            appliedMoves.push(mv);
          } else if (data.party.length < 6) {
            const [mon] = found.arr.splice(found.idx, 1);
            delete mon.pc;
            const at = Number.isInteger(mv.at) ? Math.max(0, Math.min(data.party.length, mv.at)) : data.party.length;
            data.party.splice(at, 0, mon);
            appliedMoves.push(mv);
          }
        } else if (mv.to === "box") {
          const [mon] = found.arr.splice(found.idx, 1);
          if (Number.isInteger(mv.pc) && mv.pc >= 0) mon.pc = mv.pc;
          data.box.push(mon);
          appliedMoves.push(mv);
        }
      }
      if (data.party.length === 0) {
        refusePc(ws, message, "last", "Your party needs at least one Pokémon.");
        return;
      }
      if (appliedMoves.length > 0) {
        delta.moves = message.moves;
        if (Object.keys(returnedItems).length) delta.items = returnedItems;
        mutated = true;
      }
    }

    if (mutated) {
      const rev = (save.rev ?? 0) + 1;
      saves.set(key, { ...save, data, rev, savedAt: Date.now() });
      saveMap("saves", saves);
      const settlement = {
        id: `pc:${message.op}:${message.id || crypto.randomBytes(6).toString("hex")}`,
        why: `pc ${message.op}`,
        delta,
        rev,
        quiet: true,
      };
      ws.send(JSON.stringify({ t: "settled", ...settlement }));
      sendPcOk(rev);
      return;
    }
    sendPcOk(save.rev ?? Date.now());
    return;
  }

  if (type === "errand") {
    const now = Date.now();
    const existing = npcState.get(charId) ?? {};
    const errands = existing.errands && typeof existing.errands === "object" ? existing.errands : {};
    if (message.quest) {
      errands[String(message.quest)] = { op: message.op || "step", step: message.step ?? null, since: now };
      npcState.set(charId, { ...existing, errands });
      saveMap("npc-state", npcState);
    }
    ws.send(JSON.stringify({
      t: "errand",
      ok: true,
      op: "done",
      of: message.op || "step",
      ...(message.quest !== undefined ? { quest: message.quest, since: now } : {}),
      ...(message.step !== undefined ? { step: message.step } : {}),
      rev: now,
    }));
    return;
  }

  if (message.kind === "line" || ["hooked", "bite", "bob"].includes(type)) {
    const linePkt = JSON.stringify({ ...message, id, from: id, t: message.t || "line" });
    for (const [otherId, other] of room) {
      if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
        other.ws.send(linePkt);
      }
    }
    return;
  }


  if (type === "quest") {
    const charQuestState = charQuests.get(charId) || { list: [], qp: 0, unlocks: [], wornTitle: null };
    const op = message.op;
    if (op === "wear") {
      charQuestState.wornTitle = message.title || null;
      charQuests.set(charId, charQuestState);
      saveMap("char-quests", charQuests);
      ws.send(JSON.stringify({ t: "quest", op: "worn", title: charQuestState.wornTitle }));
      const player = room.get(id);
      const rosterUpdate = JSON.stringify({
        t: "roster",
        add: [{
          id,
          char: charId,
          name: char?.name,
          user: account.username,
          place: player?.place ?? currentRegion,
          look: player?.look ?? player?.state?.look ?? char?.look ?? null,
          party: Array.isArray(player?.party) ? player.party : (Array.isArray(player?.state?.party) ? player.state.party : []),
          ...(player?.lg ? { lg: player.lg } : {}),
          ti: charQuestState.wornTitle,
        }],
      });
      for (const [otherId, other] of room) {
        if (otherId !== id && other.ws.readyState === WebSocket.OPEN) other.ws.send(rosterUpdate);
      }
      return;
    }
    if (op === "step") {
      const q = String(message.quest || "");
      const stage = String(message.stage || "step_1");
      const next = message.next;
      if (!q || q.length > 120 || stage.length > 120 || next !== undefined && next !== null && (typeof next !== "string" || next.length > 120)) return;
      charQuestState.list = Array.isArray(charQuestState.list) ? charQuestState.list : [];
      let entry = charQuestState.list.find(x => x.quest === q);
      if (!entry) {
        entry = { quest: q, stage, done: [], credited: [], epic: true, chose: {}, parts: [], level: 0 };
        charQuestState.list.push(entry);
      }
      const part = typeof message.part === "string" && message.part.length <= 120 ? message.part : "";
      if (part && !entry.done.includes(part)) entry.done.push(part);
      creditEpicStageCompletion(charId, ws, q, stage, next, null, charQuestState);
      return;
    }
    if (op === "service") {
      const service = String(message.service || "");
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ t: "quest", op: "served", service }));
      }
      return;
    }
    if (op === "class") {
      processEpicClass(ctx, message);
      return;
    }
    if (["gather", "join", "start", "leave", "close", "act"].includes(op) && processEpicGroup(ctx, message)) {
      return;
    }
    if (op === "drop") {
      const q = String(message.quest || "");
      if (!q || q.length > 120) return;
      removePlayerFromEpicClasses(charId, q);
      charQuestState.list = Array.isArray(charQuestState.list) ? charQuestState.list : [];
      const remaining = charQuestState.list.filter(entry => entry?.quest !== q);
      if (remaining.length !== charQuestState.list.length) {
        charQuestState.list = remaining;
        charQuests.set(charId, charQuestState);
        saveMap("char-quests", charQuests);
      }
      sendQuestState(ws, charQuestState);
      sendCompanionsUpdate(ws, charQuestState);
      return;
    }
    if (op === "state") {
      charQuestState.list = Array.isArray(charQuestState.list) ? charQuestState.list : [];
      sendQuestState(ws, charQuestState);
      sendCompanionsUpdate(ws, charQuestState);
      return;
    }
    if (op === "take") {
      const q = String(message.quest || "");
      const stage = String(message.stage || "step_1");
      if (!q || q.length > 120 || stage.length > 120) return;
      charQuestState.list = Array.isArray(charQuestState.list) ? charQuestState.list : [];
      let entry = charQuestState.list.find(x => x.quest === q);
      if (!entry) {
        entry = {
          quest: q,
          stage,
          chose: {},
          parts: [],
          done: [],
          credited: [],
          level: 0,
          epic: true,
        };
        charQuestState.list.push(entry);
      }
      entry.epic = true;
      entry.chose = entry.chose && typeof entry.chose === "object" ? entry.chose : {};
      entry.parts = Array.isArray(entry.parts) ? entry.parts : [];
      entry.done = Array.isArray(entry.done) ? entry.done : [];
      entry.credited = Array.isArray(entry.credited) ? entry.credited : [];
      if (!entry.stage || entry.stage === "step_1" && stage !== "step_1") entry.stage = stage;
      charQuestState.qp = charQuestState.qp || 0;
      charQuests.set(charId, charQuestState);
      saveMap("char-quests", charQuests);
      sendQuestState(ws, charQuestState);
      sendCompanionsUpdate(ws, charQuestState);
      return;
    }
    if (op === "choose") {
      const q = String(message.quest || "");
      const stage = String(message.stage || "");
      const pick = String(message.pick || "");
      if (!q || q.length > 120 || stage.length > 120 || pick.length > 120) return;
      charQuestState.list = Array.isArray(charQuestState.list) ? charQuestState.list : [];
      let entry = charQuestState.list.find(x => x.quest === q);
      if (!entry) {
        entry = { quest: q, stage, done: [], credited: [], epic: true, chose: {}, parts: [], level: 0 };
        charQuestState.list.push(entry);
      }
      if (entry.stage !== null) {
        creditEpicStageCompletion(charId, ws, q, stage, undefined, pick, charQuestState);
        return;
      }
      sendQuestState(ws, charQuestState);
      return;
    }
    if (op === "part" || op === "clue") {
      const q = String(message.quest || "");
      const stage = String(message.stage || "");
      const part = op === "clue" ? message.clue : message.part;
      if (!q || q.length > 120 || !stage || stage.length > 120 || typeof part !== "string" || !part || part.length > 120) return;
      charQuestState.list = Array.isArray(charQuestState.list) ? charQuestState.list : [];
      const entry = charQuestState.list.find(item => item.quest === q && item.stage === stage && item.stage !== null);
      if (!entry) return;
      entry.epic = true;
      entry.parts = Array.isArray(entry.parts) ? entry.parts : [];
      if (!entry.parts.includes(part)) {
        entry.parts.push(part);
        charQuests.set(charId, charQuestState);
        saveMap("char-quests", charQuests);
      }
      const senderPlace = room.get(id)?.place ?? currentRegion;
      const packet = JSON.stringify({ t: "quest", op: "part", quest: q, stage, part, by: char?.name || "Trainer" });
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(packet);
      }
      for (const [playerId, player] of room) {
        if (playerId !== id && player.ws.readyState === WebSocket.OPEN && (player.place ?? currentRegion) === senderPlace) {
          player.ws.send(packet);
        }
      }
      return;
    }
    ws.send(JSON.stringify({ t: "quest", ok: true, ...message }));
    return;
  }

  if (type === "npc") {
    const targetNpc = String(message.id || message.npc || message.k || "").toLowerCase();
    const questKey = String(message.quest || "");
    const op = String(message.op || "");

    // Milestone Story Progression: Prof. Oak (visit-oak)
    if (targetNpc === "oak" || targetNpc === "desk:oak" || questKey === "visit-oak") {
      const charQuestState = charQuests.get(charId) || { list: [], qp: 0, unlocks: [], wornTitle: null };
      charQuestState.list = Array.isArray(charQuestState.list) ? charQuestState.list : [];
      charQuestState.unlocks = Array.isArray(charQuestState.unlocks) ? charQuestState.unlocks : [];
      let entry = charQuestState.list.find(x => x.quest === "visit-oak");
      const firstCompletion = entry?.stage !== "done";
      if (!entry) {
        entry = { quest: "visit-oak", stage: "done", done: ["dex", "starter-balls"] };
        charQuestState.list.push(entry);
      } else {
        entry.stage = "done";
      }
      if (!charQuestState.unlocks.includes("title.pokedex_bearer")) {
        charQuestState.unlocks.push("title.pokedex_bearer");
      }
      if (firstCompletion) charQuestState.qp = (charQuestState.qp || 0) + 50;
      charQuests.set(charId, charQuestState);
      saveMap("char-quests", charQuests);

      char.hasDex = true;
      characters.set(charId, char);
      saveMap("characters", characters);

      const oakPages = [
        "Prof. Oak: Ah, welcome! You must be new to Pallet Town.",
        "Prof. Oak: Here is your Pokédex! It automatically records data on Pokémon you've seen or caught.",
        "Prof. Oak: Take these Pokéballs as well. Throw them at weakened wild Pokémon to catch them!",
        "Prof. Oak: A grand adventure awaits you. Head north along Route 1 toward Viridian City!"
      ];

      ws.send(JSON.stringify({
        t: "npc",
        ok: true,
        id: "oak",
        quest: "visit-oak",
        done: true,
        ...(firstCompletion ? { reward: { dex: true, balls: 10, items: { pokeBall: 10, potion: 5, antidote: 3, repel: 2 } } } : {}),
        pages: oakPages,
      }));
      ws.send(JSON.stringify({
        t: "quest",
        op: "credit",
        quest: "visit-oak",
        stage: "done",
        unlocks: formatQuestUnlocks(["dex", "starter-balls", "title.pokedex_bearer"]),
      }));
      if (firstCompletion) grantQuestReward(ctx, "visit-oak");
      return;
    }

    // Milestone Story Progression: Prof. Elm (visit-elm)
    if (targetNpc === "elm" || targetNpc === "desk:elm" || questKey === "visit-elm") {
      const charQuestState = charQuests.get(charId) || { list: [], qp: 0, unlocks: [], wornTitle: null };
      charQuestState.list = Array.isArray(charQuestState.list) ? charQuestState.list : [];
      charQuestState.unlocks = Array.isArray(charQuestState.unlocks) ? charQuestState.unlocks : [];
      let entry = charQuestState.list.find(x => x.quest === "visit-elm");
      const firstCompletion = entry?.stage !== "done";
      if (!entry) {
        entry = { quest: "visit-elm", stage: "done", done: ["dex", "starter-balls"] };
        charQuestState.list.push(entry);
      } else {
        entry.stage = "done";
      }
      if (!charQuestState.unlocks.includes("title.egg_researcher")) {
        charQuestState.unlocks.push("title.egg_researcher");
      }
      if (firstCompletion) charQuestState.qp = (charQuestState.qp || 0) + 50;
      charQuests.set(charId, charQuestState);
      saveMap("char-quests", charQuests);

      char.hasDex = true;
      characters.set(charId, char);
      saveMap("characters", characters);

      const elmPages = [
        "Prof. Elm: Hello there! Welcome to my laboratory in New Bark Town.",
        "Prof. Elm: I study Pokémon evolution and breeding. Here is your Pokédex to help my research!",
        "Prof. Elm: And here are some Pokéballs. Always treat your Pokémon with love and care!"
      ];

      ws.send(JSON.stringify({
        t: "npc",
        ok: true,
        id: "elm",
        quest: "visit-elm",
        done: true,
        ...(firstCompletion ? { reward: { dex: true, balls: 10, items: { pokeBall: 10, potion: 5, antidote: 3, repel: 2 } } } : {}),
        pages: elmPages,
      }));
      ws.send(JSON.stringify({
        t: "quest",
        op: "credit",
        quest: "visit-elm",
        stage: "done",
        unlocks: formatQuestUnlocks(["dex", "starter-balls", "title.egg_researcher"]),
      }));
      if (firstCompletion) grantQuestReward(ctx, "visit-elm");
      return;
    }

    // Scripted NPC / Trainer Battle & Dialogue locking state machine
    if (op === "lock") {
      const npcKey = String(message.k || message.id || "");
      const isTalk = !!message.talk;
      const existing = activeNpcLocks.get(npcKey);

      if (existing && existing.id !== id && !isTalk && !existing.talk) {
        // NPC is already locked in battle by another player
        ws.send(JSON.stringify({
          t: "npc",
          op: "busy",
          k: npcKey,
          id: existing.id,
          name: existing.name,
        }));
        return;
      }

      // Lock acquired
      activeNpcLocks.set(npcKey, {
        charId,
        id,
        name: char?.name || charId,
        talk: isTalk,
        at: Date.now(),
        roomKey: roomKeyFor(currentRegion, channel, eventId),
      });

      // Reply 'ok' to the requester so dialogue or battle commences immediately!
      ws.send(JSON.stringify({
        t: "npc",
        op: "ok",
        k: npcKey,
      }));

      // Broadcast 'on' to other players in the room
      for (const [otherId, other] of room) {
        if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
          other.ws.send(JSON.stringify({
            t: "npc",
            op: "on",
            k: npcKey,
            id,
            name: char?.name || charId,
            talk: isTalk ? 1 : 0,
          }));
        }
      }
      return;
    }

    if (op === "free") {
      const npcKey = String(message.k || message.id || "");
      const existing = activeNpcLocks.get(npcKey);
      if (existing && existing.id === id) {
        activeNpcLocks.delete(npcKey);
      }
      const isTalk = !!message.talk;
      const result = String(message.r || "quit");

      // Broadcast 'off' to other players in the room
      for (const [otherId, other] of room) {
        if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
          other.ws.send(JSON.stringify({
            t: "npc",
            op: "off",
            k: npcKey,
            id,
            name: char?.name || charId,
            r: result,
            talk: isTalk ? 1 : 0,
          }));
        }
      }

      ws.send(JSON.stringify({
        t: "npc",
        op: "free",
        ok: true,
        k: npcKey,
      }));
      recordClassNpcOutcome(ctx, npcKey, result);
      recordGroupNpcOutcome(ctx, npcKey, result);
      trainerDefeatHook?.(ctx, npcKey, result);
      return;
    }

    if (op === "say") {
      const npcKey = String(message.k || message.id || "");
      for (const [otherId, other] of room) {
        if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
          other.ws.send(JSON.stringify({
            t: "npc",
            op: "say",
            k: npcKey,
            text: String(message.text || ""),
            id,
          }));
        }
      }
      return;
    }

    if (op === "feel") {
      const npcKey = String(message.k || message.id || "");
      for (const [otherId, other] of room) {
        if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
          other.ws.send(JSON.stringify({
            t: "npc",
            op: "feel",
            k: npcKey,
            e: message.e,
            id,
          }));
        }
      }
      return;
    }

    ws.send(JSON.stringify({ t: "npc", ok: true, ...message }));
    return;
  }
}

export function handleBattle(ctx, message) {
  const type = message.t;
  if (!(type === "pc" || type === "errand" || type === "quest" || type === "npc")) return false;
  processBattle(ctx, message);
  return true;
}
