const ROUND2 = (value) => Math.round(Number(value || 0) * 100) / 100;
const ROUND3 = (value) => Math.round(Number(value || 0) * 1000) / 1000;

function normalizeArea(area) {
  const raw = String(area || "").trim();
  if (!raw) return "";
  if (raw.startsWith("world-")) return `world:${raw.slice(6)}`;
  return raw;
}

function isHuLocale() {
  try {
    const htmlLang = (document.documentElement?.lang || "").toLowerCase();
    const stored = (localStorage.getItem("lang") || localStorage.getItem("pmp.lang") || "").toLowerCase();
    const pref = stored || htmlLang || (navigator.language || "").toLowerCase();
    return pref.startsWith("hu");
  } catch {
    return true;
  }
}

function normHp(world, actor) {
  return Math.min(1, Math.max(0, Math.round((world.hp[actor] / Math.max(1, world.maxHp[actor])) * 1000) / 1000));
}

function isWildHostCandidate(world, actor) {
  if (!world.alive[actor] || world.dying[actor]) return false;
  if (world.kind[actor] < 2) return false;
  if (world.owner[actor] >= 0) return false;
  if (world.serverWild[actor] || world.puppet[actor] || world.resident[actor] || world.dummy[actor]) return false;
  return true;
}

function isMyTrainer(world, trainerOrActor) {
  if (trainerOrActor === undefined || trainerOrActor === null) return false;
  if (typeof trainerOrActor === "number") {
    return trainerOrActor === 0 || world.owner?.[trainerOrActor] === 0;
  }
  if (world.me && trainerOrActor === world.me) return true;
  return trainerOrActor.actor === 0;
}

function buildWireFromActor(world, actor, wildId, claims) {
  const kind = world.kind[actor];
  const national = Math.max(0, kind - 2);
  const gOff = actor * 6;
  const grades = world.grades
    ? [
        world.grades[gOff] ?? 3,
        world.grades[gOff + 1] ?? 3,
        world.grades[gOff + 2] ?? 3,
        world.grades[gOff + 3] ?? 3,
        world.grades[gOff + 4] ?? 3,
        world.grades[gOff + 5] ?? 3,
      ]
    : [3, 3, 3, 3, 3, 3];
  const wire = {
    id: wildId,
    national,
    level: world.level?.[actor] || 1,
    x: ROUND2(world.px[actor]),
    z: ROUND2(world.pz[actor]),
    facing: ROUND2(world.facing[actor] ?? 0),
    anim: world.action?.[actor] | 0,
    hp: normHp(world, actor),
    grades,
    size: Number.isFinite(world.size?.[actor]) ? ROUND3(world.size[actor]) : 1,
    nature: world.nature?.[actor] ?? 0,
    shiny: !!world.shiny?.[actor],
    tier: world.tier?.[actor] ?? 0,
    gender: world.gender?.[actor] ?? 0,
    seed: world.seeds?.[actor] ?? ((wildId * 2654435761) >>> 0),
  };
  if (world.crystal?.[actor]) wire.crystal = true;
  if (world.abilSlot && world.abilSlot[actor] >= 0 && world.abilSlot[actor] <= 2) wire.abil = world.abilSlot[actor];
  if (world.temper?.[actor] !== undefined) wire.temper = world.temper[actor];
  if (world.safariBits?.[actor]) wire.md = world.safariBits[actor];
  if (world.var?.[actor]) wire.var = world.var[actor];
  if ((world.air?.[actor] || 0) > 0.05) wire.air = ROUND2(world.air[actor]);
  const ownerId = claims.get(wildId);
  if (ownerId) wire.by = ownerId;
  return wire;
}

function computeBaseExp(world, actor) {
  const national = Math.max(0, (world.kind[actor] || 2) - 2);
  const level = world.level[actor] || 5;
  const baseYield = world.growth?.get?.(national)?.yield ?? 64;
  return Math.max(15, Math.round((baseYield * level) / 5));
}

function createPartyWorldController() {
  const state = {
    mode: "off", // "off" | "host" | "guest"
    area: "",
    leaderId: "",
    guests: new Set(),
    claims: new Map(), // wildId -> initiatorId
    __net: null,
    // Host tracking
    nextWildId: 1,
    hostSlotMeta: new Map(), // actor -> { wildId, kind, level }
    hostActorByWildId: new Map(), // wildId -> actor
    lastSent: new Map(), // wildId -> wire snapshot
    lastSnapAt: 0,
    lastTickAt: 0,
    lastToastAt: -Infinity,
    recentlyCaught: new Map(),
  };

  function netRef(explicitNet) {
    if (explicitNet) state.__net = explicitNet;
    return state.__net;
  }

  function showToast(text, net) {
    const now = performance.now();
    if (now - state.lastToastAt < 900) return;
    state.lastToastAt = now;
    const clientNet = netRef(net);
    try {
      const world = clientNet?.host?.world?.();
      if (world && typeof globalThis.__pfShowHudNotice === "function") {
        globalThis.__pfShowHudNotice(text, world.px?.[0] ?? 0, (world.py?.[0] ?? 0) + 1.8, world.pz?.[0] ?? 0, "weak");
        return;
      }
      if (clientNet?.ui?.notice) {
        clientNet.ui.notice(text);
        return;
      }
      clientNet?.host?.saySelf?.(text, undefined, true);
    } catch {
      // ignore UI errors
    }
  }

  function showDenyToast(net) {
    const msg = isHuLocale()
      ? "Csak az kaphatja el, aki a harcot kezdeményezte!"
      : "Only the trainer who started this fight can catch it!";
    showToast(msg, net);
  }

  function clearHostTracking() {
    state.hostSlotMeta.clear();
    state.hostActorByWildId.clear();
    state.lastSent.clear();
    state.lastSnapAt = 0;
    state.lastTickAt = 0;
  }

  function markRecentlyCaught(wid) {
    const numId = Number(wid);
    if (!Number.isFinite(numId) || numId <= 0) return;
    const now = performance.now();
    state.recentlyCaught.set(numId, now + 10000);
    if (state.recentlyCaught.size > 200) {
      for (const [k, exp] of state.recentlyCaught) {
        if (exp <= now) state.recentlyCaught.delete(k);
      }
    }
  }

  function isRecentlyCaught(wid) {
    const numId = Number(wid);
    const exp = state.recentlyCaught.get(numId);
    if (!exp) return false;
    if (performance.now() >= exp) {
      state.recentlyCaught.delete(numId);
      return false;
    }
    return true;
  }

  function applyClaimsObject(claimsObj) {
    state.claims.clear();
    if (!claimsObj || typeof claimsObj !== "object") return;
    for (const [k, v] of Object.entries(claimsObj)) {
      const wid = Number(k);
      if (Number.isFinite(wid) && wid > 0 && v) {
        state.claims.set(wid, String(v));
      }
    }
  }

  function syncClaimIntoPuppets(net) {
    const wildMap = net?.wilds?.wilds;
    if (!wildMap) return;
    for (const [wid, entry] of wildMap) {
      const claimBy = state.claims.get(wid);
      if (claimBy) {
        entry.wire.by = claimBy;
      } else if (entry.wire?.by) {
        delete entry.wire.by;
      }
    }
  }

  function stopGuestWorld(net, reasonArea) {
    const clientNet = netRef(net);
    const prevArea = reasonArea || state.area;
    try {
      clientNet?.wilds?.end?.();
    } catch {}
    if (prevArea) {
      try {
        clientNet?.host?.wildsOn?.(prevArea, false);
      } catch {}
    }
    const here = normalizeArea(clientNet?.here?.() || clientNet?.host?.wd?.()?.key || "");
    if (here && here !== prevArea) {
      try {
        clientNet?.host?.wildsOn?.(here, false);
      } catch {}
    }
  }

  function resetToOff(net, reasonArea) {
    const wasGuest = state.mode === "guest";
    const prevArea = reasonArea || state.area;
    state.mode = "off";
    state.area = "";
    state.leaderId = "";
    state.guests.clear();
    state.claims.clear();
    clearHostTracking();
    if (wasGuest) {
      stopGuestWorld(net, prevArea);
    }
  }

  function scanAndBroadcastHost(net, now) {
    const clientNet = netRef(net);
    const world = clientNet?.host?.world?.();
    if (!world || !clientNet?.here) return;

    const currentArea = normalizeArea(clientNet.here() || clientNet.host?.wd?.()?.key || "");
    if (!currentArea || currentArea !== state.area) {
      // Wait for server `place` reconciliation; don't leak wilds from another area.
      return;
    }

    const currentWires = new Map();
    const add = [];
    const moved = [];
    const ko = [];
    const koMeta = [];
    const out = [];

    const liveActorSet = new Set();
    for (let a = 0; a < world.count; a++) {
      if (!isWildHostCandidate(world, a)) continue;
      liveActorSet.add(a);

      let slot = state.hostSlotMeta.get(a);
      if (!slot || slot.kind !== world.kind[a] || slot.level !== (world.level[a] || 1)) {
        if (slot) {
          state.hostActorByWildId.delete(slot.wildId);
        }
        const wildId = state.nextWildId++;
        slot = { wildId, kind: world.kind[a], level: world.level[a] || 1 };
        state.hostSlotMeta.set(a, slot);
        state.hostActorByWildId.set(wildId, a);
      } else {
        state.hostActorByWildId.set(slot.wildId, a);
      }

      const wildId = slot.wildId;

      // Detect if Host (Leader) locally engaged an unclaimed wild first
      if (!state.claims.has(wildId) && clientNet.you) {
        const injuredLocally = world.hp[a] < world.maxHp[a];
        const chasingLocal = world.aggro?.[a] >= 0 && isMyTrainer(world, world.aggro[a]);
        const targetLocal = world.target?.[a] >= 0 && isMyTrainer(world, world.target[a]);
        const recentFight = world.fightT?.[a] > 0 && (world.tick - world.fightT[a]) <= 20 && !world.inBall?.[a];
        if (injuredLocally || chasingLocal || targetLocal || recentFight) {
          state.claims.set(wildId, String(clientNet.you));
          clientNet.send({ t: "phost", op: "claim-init", area: state.area, wildId });
        }
      }

      const wire = buildWireFromActor(world, a, wildId, state.claims);
      currentWires.set(wildId, wire);
    }

    // Detect vanished / fainted actors
    for (const [actor, slot] of [...state.hostSlotMeta.entries()]) {
      if (liveActorSet.has(actor)) continue;
      const wildId = slot.wildId;
      state.hostSlotMeta.delete(actor);
      state.hostActorByWildId.delete(wildId);
      const prev = state.lastSent.get(wildId);
      state.lastSent.delete(wildId);
      if (!prev) continue;

      if (world.dying?.[actor] > 0 || (world.hp?.[actor] <= 0 && !world.alive?.[actor])) {
        const vx = ROUND2(world.vx?.[actor] ?? 0);
        const vz = ROUND2(world.vz?.[actor] ?? 0);
        ko.push([wildId, vx, vz, 3]);
        koMeta.push({
          id: wildId,
          national: prev.national,
          level: prev.level,
          exp: Math.max(15, Math.round(64 * prev.level / 5)),
        });
      } else {
        out.push(wildId);
      }
      state.claims.delete(wildId);
    }

    // Full snapshot every 2000ms or first pass
    if (!state.lastSnapAt || now - state.lastSnapAt >= 2000) {
      state.lastSnapAt = now;
      state.lastTickAt = now;
      state.lastSent.clear();
      const px = world.px?.[0] ?? 0;
      const pz = world.pz?.[0] ?? 0;
      const ordered = [...currentWires.entries()].sort(([, a], [, b]) => {
        const da = (a.x - px) ** 2 + (a.z - pz) ** 2;
        const db = (b.x - px) ** 2 + (b.z - pz) ** 2;
        return da - db;
      });
      const list = [];
      for (const [wid, wire] of ordered) {
        list.push(wire);
        state.lastSent.set(wid, wire);
      }
      clientNet.send({ t: "phost", op: "snap", area: state.area, list });
      if (ko.length || out.length) {
        clientNet.send({ t: "phost", op: "tick", area: state.area, ...(ko.length ? { ko, koMeta } : {}), ...(out.length ? { out } : {}) });
      }
      return;
    }

    if (now - state.lastTickAt < 100) return;
    state.lastTickAt = now;

    for (const [wid, wire] of currentWires) {
      const prev = state.lastSent.get(wid);
      if (!prev) {
        add.push(wire);
        state.lastSent.set(wid, wire);
        continue;
      }
      const posMoved = Math.abs(wire.x - prev.x) >= 0.04 || Math.abs(wire.z - prev.z) >= 0.04;
      const hpChanged = Math.abs(wire.hp - prev.hp) >= 0.002;
      const animChanged = wire.anim !== prev.anim || Math.abs(wire.facing - prev.facing) >= 0.06;
      const claimChanged = (wire.by || "") !== (prev.by || "");
      const airChanged = Math.abs((wire.air || 0) - (prev.air || 0)) >= 0.05;
      if (posMoved || hpChanged || animChanged || claimChanged || airChanged) {
        moved.push([
          wid,
          wire.x,
          wire.z,
          wire.facing,
          wire.anim,
          wire.by ?? 0,
          wire.air ?? 0,
          0,
          wire.hp,
          0,
        ]);
        state.lastSent.set(wid, wire);
      }
    }

    if (add.length || moved.length || ko.length || out.length) {
      clientNet.send({
        t: "phost",
        op: "tick",
        area: state.area,
        ...(add.length ? { add } : {}),
        ...(moved.length ? { s: moved } : {}),
        ...(ko.length ? { ko } : {}),
        ...(koMeta.length ? { koMeta } : {}),
        ...(out.length ? { out } : {}),
      });
    }
  }

  function applyGuestHitOnHost(net, msg) {
    const world = net?.host?.world?.();
    if (!world) return;
    const wid = Number(msg.wildId);
    if (msg.initiatorId) state.claims.set(wid, String(msg.initiatorId));
    const actor = state.hostActorByWildId.get(wid);
    if (actor === undefined || !world.alive[actor] || world.dying[actor]) return;

    const maxHp = Math.max(1, world.maxHp[actor]);
    const dmg = Math.max(1, Math.round(msg.dmg > 0 ? msg.dmg : maxHp * (msg.dmgFrac || 0.1)));
    const nextHp = Math.max(0, world.hp[actor] - dmg);
    world.hp[actor] = nextHp;
    world.flash[actor] = 1;
    world.squash[actor] = 0.6;
    world.hitType[actor] = msg.moveType ?? 0;
    world.fightT[actor] = world.tick;

    const remotePlayer = net.remotes?.get?.(msg.fromId);
    const remoteView = net.views?.get?.(msg.fromId)?.at;
    const remoteOut = Array.isArray(remoteView?.outs) && remoteView.outs.length > 0 ? remoteView.outs[0] : null;
    const attackerX = Number.isFinite(remoteOut?.[2])
      ? remoteOut[2]
      : (Number.isFinite(remoteView?.m?.[1]) ? remoteView.m[1] : remotePlayer?.x);
    const attackerZ = Number.isFinite(remoteOut?.[3])
      ? remoteOut[3]
      : (Number.isFinite(remoteView?.m?.[2]) ? remoteView.m[2] : remotePlayer?.z);
    const attackerActor = -1;

    world.events?.push?.({
      type: 1,
      x: world.px[actor],
      y: (world.py[actor] || 0) + 0.6,
      z: world.pz[actor],
      power: Math.min(3, 0.6 + (msg.power || 40) / 80),
      dirX: 0,
      dirZ: 0,
      actor,
      move: msg.move || 33,
      mult: msg.mult || 1,
      ...(attackerActor >= 0 ? { from: attackerActor } : {}),
    });

    if (nextHp <= 0) {
      const exp = computeBaseExp(world, actor);
      const national = Math.max(0, world.kind[actor] - 2);
      const level = world.level[actor] || 1;
      world.hp[actor] = 0;
      world.dying[actor] = 48;
      world.action[actor] = 0;
      world.stun[actor] = 0;
      world.airV[actor] = Math.max(world.airV[actor] || 0, 5);
      world.events?.push?.({
        type: 3,
        x: world.px[actor],
        y: world.py[actor] || 0,
        z: world.pz[actor],
        power: 1,
        dirX: 0,
        dirZ: 0,
        actor,
      });
      state.lastSent.delete(wid);
      state.hostActorByWildId.delete(wid);
      state.hostSlotMeta.delete(actor);
      state.claims.delete(wid);
      net.send({
        t: "phost",
        op: "tick",
        area: state.area,
        ko: [[wid, ROUND2(world.vx[actor] || 0), ROUND2(world.vz[actor] || 0), 3]],
        koMeta: [{ id: wid, national, level, exp }],
      });
    } else if (Number.isFinite(attackerX) && Number.isFinite(attackerZ)) {
      // Orient wild Pokémon toward attacking party guest / Pokémon so battles feel responsive
      const dx = attackerX - world.px[actor];
      const dz = attackerZ - world.pz[actor];
      if (Math.hypot(dx, dz) > 0.1) {
        world.facing[actor] = Math.atan2(dz, dx);
      }
    }
  }

  function applyKoXpOnGuest(net, msg) {
    const world = net?.host?.world?.();
    if (!world || typeof world.grant !== "function") return;
    const baseExp = Math.max(10, Number(msg.exp) || 25);
    const activeParty = (world.me?.party || world.party || []).filter(
      (a) => a >= 0 && world.alive[a] && !world.inBall[a] && !world.dying[a],
    );
    const targets = activeParty.length ? activeParty : (world.me?.lead >= 0 ? [world.me.lead] : []);
    for (const a of targets) {
      world.grant(a, Math.max(5, Math.round(baseExp / Math.max(1, targets.length))));
    }
  }

  function getWildIdForActor(actor) {
    if (actor === undefined || actor < 0) return -1;
    if (state.mode === "guest") {
      return state.__net?.wilds?.byActor?.get?.(actor) ?? -1;
    }
    if (state.mode === "host") {
      return state.hostSlotMeta.get(actor)?.wildId ?? -1;
    }
    return -1;
  }

  return {
    get mode() {
      return state.mode;
    },
    get area() {
      return state.area;
    },

    onMessage(msg, net) {
      const clientNet = netRef(net);
      if (!msg || msg.t !== "phost") return;
      const op = msg.op;

      if (op === "off") {
        resetToOff(clientNet, msg.area);
        return;
      }

      if (op === "host") {
        if (state.mode === "guest") stopGuestWorld(clientNet, state.area);
        state.mode = "host";
        state.area = normalizeArea(msg.area);
        state.leaderId = String(msg.leaderId || clientNet?.you || "");
        state.guests = new Set(Array.isArray(msg.guests) ? msg.guests : []);
        applyClaimsObject(msg.claims);
        state.recentlyCaught.clear();
        clearHostTracking();
        return;
      }

      if (op === "guests") {
        if (state.mode === "host" && normalizeArea(msg.area) === state.area) {
          state.guests = new Set(Array.isArray(msg.guests) ? msg.guests : []);
          if (msg.claims) applyClaimsObject(msg.claims);
          state.lastSnapAt = 0;
        }
        return;
      }

      if (op === "guest") {
        const nextArea = normalizeArea(msg.area);
        if (state.mode === "guest" && state.area && state.area !== nextArea) {
          stopGuestWorld(clientNet, state.area);
        }
        clearHostTracking();
        state.recentlyCaught.clear();
        state.mode = "guest";
        state.area = nextArea;
        state.leaderId = String(msg.leaderId || "");
        applyClaimsObject(msg.claims);
        if (clientNet?.wilds) {
          clientNet.host?.wildsOn?.(nextArea, true);
          clientNet.wilds.begin();
        }
        return;
      }

      if (op === "claim") {
        const wid = Number(msg.wildId);
        if (msg.claims) applyClaimsObject(msg.claims);
        else if (wid > 0 && msg.by) state.claims.set(wid, String(msg.by));
        if (state.mode === "guest") syncClaimIntoPuppets(clientNet);
        return;
      }

      if (op === "ball-deny") {
        const wid = Number(msg.wildId);
        if (wid > 0 && msg.by) state.claims.set(wid, String(msg.by));
        showDenyToast(clientNet);
        return;
      }

      // Host-only incoming events from guests
      if (state.mode === "host" && normalizeArea(msg.area) === state.area) {
        if (op === "hit") {
          applyGuestHitOnHost(clientNet, msg);
          return;
        }
        if (op === "inball") {
          const wid = Number(msg.wildId);
          const actor = state.hostActorByWildId.get(wid);
          const world = clientNet?.host?.world?.();
          if (actor !== undefined && world && world.alive[actor]) {
            world.inBall[actor] = 1;
            world.vx[actor] = 0;
            world.vz[actor] = 0;
            world.action[actor] = 0;
            world.flash[actor] = 1;
          }
          return;
        }
        if (op === "outball") {
          const wid = Number(msg.wildId);
          const actor = state.hostActorByWildId.get(wid);
          const world = clientNet?.host?.world?.();
          if (actor !== undefined && world && world.alive[actor]) {
            world.inBall[actor] = 0;
            world.flash[actor] = 1;
            world.squash[actor] = 0.6;
          }
          return;
        }
        if (op === "caught") {
          const wid = Number(msg.wildId);
          const actor = state.hostActorByWildId.get(wid);
          const world = clientNet?.host?.world?.();
          state.claims.delete(wid);
          state.lastSent.delete(wid);
          state.hostActorByWildId.delete(wid);
          if (actor !== undefined) {
            state.hostSlotMeta.delete(actor);
            if (world?.alive?.[actor]) {
              world.inBall[actor] = 0;
              world.despawn(actor);
            }
          }
          return;
        }
      }

      // Guest-only incoming updates from host
      if (state.mode === "guest" && normalizeArea(msg.area) === state.area && clientNet?.wilds) {
        if (op === "snap") {
          if (msg.claims) applyClaimsObject(msg.claims);
          if (!clientNet.wilds.active) {
            clientNet.host?.wildsOn?.(state.area, true);
            clientNet.wilds.begin?.();
          }
          const filtered = (msg.list || []).filter((entry) => entry && !isRecentlyCaught(entry.id));
          clientNet.wilds.receive({ t: "wilds", list: filtered });
          syncClaimIntoPuppets(clientNet);
          return;
        }
        if (op === "tick") {
          if (msg.claims) applyClaimsObject(msg.claims);
          if (!clientNet.wilds.active) {
            clientNet.host?.wildsOn?.(state.area, true);
            clientNet.wilds.begin?.();
          }
          const world = clientNet.host?.world?.();
          for (const wid of msg.out ?? []) {
            const numId = Number(wid);
            state.claims.delete(numId);
            markRecentlyCaught(numId);
            const entry = clientNet.wilds.wilds?.get?.(numId);
            if (entry && entry.actor >= 0 && world) {
              world.inBall[entry.actor] = 0;
            }
          }
          for (const koTup of msg.ko ?? []) {
            const wid = Number(Array.isArray(koTup) ? koTup[0] : koTup);
            state.claims.delete(wid);
          }
          const filteredAdd = Array.isArray(msg.add) ? msg.add.filter((entry) => entry && !isRecentlyCaught(entry.id)) : msg.add;
          const filteredS = Array.isArray(msg.s) ? msg.s.filter((tup) => Array.isArray(tup) && !isRecentlyCaught(tup[0])) : msg.s;
          clientNet.wilds.receive({
            t: "wd",
            add: filteredAdd,
            s: filteredS,
            ko: msg.ko,
            out: msg.out,
            cry: msg.cry,
          });
          syncClaimIntoPuppets(clientNet);
          return;
        }
        if (op === "inball") {
          const entry = clientNet.wilds.wilds?.get?.(Number(msg.wildId));
          const world = clientNet.host?.world?.();
          if (entry && entry.actor >= 0 && world) {
            world.inBall[entry.actor] = 1;
            world.vx[entry.actor] = 0;
            world.vz[entry.actor] = 0;
            world.flash[entry.actor] = 1;
            clientNet.wilds.hold?.(entry.actor, performance.now() + 15000);
          }
          return;
        }
        if (op === "outball") {
          const entry = clientNet.wilds.wilds?.get?.(Number(msg.wildId));
          const world = clientNet.host?.world?.();
          if (entry && entry.actor >= 0 && world) {
            world.inBall[entry.actor] = 0;
            world.flash[entry.actor] = 1;
            world.squash[entry.actor] = 0.6;
            clientNet.wilds.hold?.(entry.actor, 0);
          }
          return;
        }
        if (op === "ko-xp") {
          applyKoXpOnGuest(clientNet, msg);
        }
      }
    },

    onFrame(net) {
      const clientNet = netRef(net);
      if (state.mode !== "host") return;
      scanAndBroadcastHost(clientNet, performance.now());
    },

    touchPuppet(actor) {
      if (state.mode !== "guest") return null;
      const clientNet = state.__net;
      if (!clientNet?.wilds?.byActor?.has?.(actor)) return null;
      // Allow any co-located party member to initiate or assist in battle against shared wilds
      return true;
    },

    onPuppetHit(world, targetActor, _dx, _dz, moveDef, attackerActor, mult, estDamage) {
      if (state.mode !== "guest" || !state.__net) return;
      if (attackerActor !== 0 && world.owner?.[attackerActor] !== 0) return;
      const wid = state.__net.wilds?.byActor?.get?.(targetActor);
      if (wid === undefined) return;

      if (!state.claims.has(wid) && state.__net.you) {
        state.claims.set(wid, String(state.__net.you));
      }
      const maxHp = Math.max(1, world.maxHp?.[targetActor] || 20);
      const dmg = Math.max(1, Math.round(estDamage || Math.max(1, (moveDef?.power || 30) * 0.4 * (mult || 1))));
      state.__net.send({
        t: "phost",
        op: "hit",
        area: state.area,
        wildId: wid,
        dmg,
        dmgFrac: ROUND3(dmg / maxHp),
        move: moveDef?.id ?? 0,
        moveType: moveDef?.type ?? 0,
        mult: mult ?? 1,
        power: moveDef?.power ?? 0,
        x: ROUND2(world.px?.[targetActor] ?? 0),
        z: ROUND2(world.pz?.[targetActor] ?? 0),
      });
    },

    canThrowBall(targetActor, thrower) {
      if (state.mode === "off" || !state.__net) return true;
      const world = state.__net.host?.world?.();
      if (!world || !isMyTrainer(world, thrower)) return true;
      const wid = getWildIdForActor(targetActor);
      if (wid <= 0) return true;

      const initiatorId = state.claims.get(wid);
      if (initiatorId && initiatorId !== String(state.__net.you)) {
        showDenyToast(state.__net);
        return false;
      }
      if (!initiatorId && state.__net.you) {
        state.claims.set(wid, String(state.__net.you));
      }
      state.__net.send({ t: "phost", op: "ball-try", area: state.area, wildId: wid });
      return true;
    },

    canCatch(targetActor, thrower) {
      if (state.mode === "off" || !state.__net) return true;
      const world = state.__net.host?.world?.();
      if (thrower !== undefined && world && !isMyTrainer(world, thrower)) return false;
      const wid = getWildIdForActor(targetActor);
      if (wid <= 0) return true;

      const initiatorId = state.claims.get(wid);
      if (initiatorId && initiatorId !== String(state.__net.you)) {
        showDenyToast(state.__net);
        state.__net.send({ t: "phost", op: "outball", area: state.area, wildId: wid });
        return false;
      }
      return true;
    },

    onBallStart(world, targetActor, ball) {
      if (state.mode === "off" || !state.__net) return;
      if (!isMyTrainer(world, ball?.by)) return;
      const wid = getWildIdForActor(targetActor);
      if (wid <= 0) return;
      if (state.mode === "guest") {
        state.__net.wilds?.hold?.(targetActor, performance.now() + 9000);
      }
      state.__net.send({
        t: "phost",
        op: "inball",
        area: state.area,
        wildId: wid,
        ball: ball?.item || "pokeBall",
      });
    },

    onWorldEscaped(event) {
      if (state.mode === "off" || !state.__net || event?.actor === undefined) return;
      const wid = getWildIdForActor(event.actor);
      if (wid <= 0) return;
      if (state.mode === "guest") {
        state.__net.wilds?.hold?.(event.actor, 0);
      }
      state.__net.send({ t: "phost", op: "outball", area: state.area, wildId: wid });
    },

    onWorldCaught(event) {
      if (state.mode === "off" || !state.__net || event?.actor === undefined) return;
      const wid = getWildIdForActor(event.actor);
      if (wid <= 0) return;

      const world = state.__net.host?.world?.();
      state.claims.delete(wid);
      markRecentlyCaught(wid);

      if (state.mode === "guest") {
        state.__net.wilds?.wilds?.delete?.(wid);
        state.__net.wilds?.byActor?.delete?.(event.actor);
        if (world && event.power !== 2) {
          // Promote caught puppet into a normal owned party member on Guest
          world.puppet[event.actor] = 0;
          world.serverWild[event.actor] = 0;
        }
      } else if (state.mode === "host") {
        state.hostActorByWildId.delete(wid);
        state.hostSlotMeta.delete(event.actor);
        state.lastSent.delete(wid);
      }

      state.__net.send({
        t: "phost",
        op: "caught",
        area: state.area,
        wildId: wid,
        ball: event.ball || "pokeBall",
      });
    },
  };
}

globalThis.__pfPartyWorld = createPartyWorldController();
export default globalThis.__pfPartyWorld;
