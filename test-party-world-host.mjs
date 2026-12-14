import assert from "node:assert/strict";
import { WebSocket } from "ws";
import { activeParties, rooms } from "./server/state.js";
import { findActiveParty } from "./server/rooms.js";
import { handleWebSocketMessage } from "./server/ws/handlers.js";
import { partyHostSessions, syncPartyHost } from "./server/ws/party-host.js";

function makeMockConn(id, username, charName, region, channel = 1) {
  const sent = [];
  const ws = {
    readyState: WebSocket.OPEN,
    send(raw) {
      sent.push(JSON.parse(raw));
    },
  };
  const key = `${region}:${channel}`;
  if (!rooms.has(key)) {
    const r = new Map();
    r.region = region;
    rooms.set(key, r);
  }
  const room = rooms.get(key);
  const player = {
    id,
    ws,
    place: region === "world-kanto" ? "world:kanto" : region === "world-johto" ? "world:johto" : region,
    char: { id: `char_${id}`, name: charName, user: username },
  };
  room.set(id, player);
  const ctx = {
    ws,
    id,
    charId: player.char.id,
    char: player.char,
    account: { username },
    currentRegion: region,
    channel,
    room,
  };
  return {
    id,
    ws,
    sent,
    player,
    room,
    ctx,
    send(msg) {
      handleWebSocketMessage(ctx, msg);
    },
    drain() {
      return sent.splice(0, sent.length);
    },
  };
}

// Clean global maps before running isolated server-logic tests
activeParties.clear();
partyHostSessions.clear();
rooms.clear();

try {
  // --- Part 1: Server party host coordination & catch exclusivity ---
  const leader = makeMockConn("L1", "leader", "Red", "world-kanto", 1);
  const guestA = makeMockConn("G1", "guesta", "Blue", "world-johto", 1);
  const guestB = makeMockConn("G2", "guestb", "Green", "world-kanto", 2);

  // Create party
  leader.send({ t: "party", op: "sign" });
  const pty = findActiveParty("L1");
  assert.ok(pty, "party should be created");

  // Guest A in different region joins party -> NO hosting yet
  guestA.send({ t: "party", op: "join", to: "L1" });
  assert.equal(partyHostSessions.size, 0, "cross-region party must keep local worlds");
  assert.equal(leader.sent.filter((m) => m.t === "phost").length, 0);
  assert.equal(guestA.sent.filter((m) => m.t === "phost").length, 0);

  // Guest A moves into Leader's area (world:kanto) -> Hosting starts
  guestA.drain();
  leader.drain();
  guestA.send({ t: "place", place: "world:kanto", a: [10, 0, 12] });
  const leaderMsgs1 = leader.drain().filter((m) => m.t === "phost");
  const guestAMsgs1 = guestA.drain().filter((m) => m.t === "phost");
  assert.equal(leaderMsgs1[0]?.op, "host", "leader should enter host mode");
  assert.deepEqual(leaderMsgs1[0]?.guests, ["G1"]);
  assert.equal(guestAMsgs1[0]?.op, "guest", "co-located guest should enter guest mode");
  assert.equal(guestAMsgs1[0]?.area, "world:kanto");

  // Host sends wild snapshot
  leader.send({
    t: "phost",
    op: "snap",
    area: "world:kanto",
    list: [
      { id: 101, national: 25, level: 8, x: 14, z: 16, facing: 0, anim: 0, hp: 1 },
      { id: 102, national: 16, level: 5, x: 18, z: 20, facing: 1, anim: 0, hp: 1 },
    ],
  });
  const snapMsgs = guestA.drain().filter((m) => m.t === "phost" && m.op === "snap");
  assert.equal(snapMsgs.length, 1);
  assert.equal(snapMsgs[0].list.length, 2);

  // Late Guest B joins in world:kanto -> receives guest + cached snapshot
  guestB.send({ t: "party", op: "join", to: "L1" });
  const guestBMessages = guestB.drain().filter((m) => m.t === "phost");
  assert.equal(guestBMessages.find((m) => m.op === "guest")?.area, "world:kanto");
  assert.equal(guestBMessages.find((m) => m.op === "snap")?.list?.length, 2, "late guest should receive cached snapshot");
  assert.equal(leader.drain().find((m) => m.t === "phost" && m.op === "guests")?.guests?.length, 2);

  // Guest A initiates fight on wild 101
  guestA.send({ t: "phost", op: "hit", area: "world:kanto", wildId: 101, dmg: 6, dmgFrac: 0.25, move: 33, power: 40 });
  const hitToHost = leader.drain().filter((m) => m.t === "phost");
  assert.ok(hitToHost.some((m) => m.op === "claim" && m.wildId === 101 && m.by === "G1"));
  assert.ok(hitToHost.some((m) => m.op === "hit" && m.wildId === 101 && m.fromId === "G1" && m.initiatorId === "G1"));
  guestA.drain();
  guestB.drain();

  // Guest B assists in battle against wild 101 -> hit reaches Host, claim stays G1
  guestB.send({ t: "phost", op: "hit", area: "world:kanto", wildId: 101, dmg: 8, dmgFrac: 0.35, move: 52, power: 40 });
  const assistToHost = leader.drain().filter((m) => m.t === "phost");
  assert.ok(assistToHost.some((m) => m.op === "hit" && m.fromId === "G2" && m.initiatorId === "G1"));

  // Helper (Guest B) tries to throw ball / catch wild 101 -> DENIED
  guestB.send({ t: "phost", op: "ball-try", area: "world:kanto", wildId: 101 });
  guestB.send({ t: "phost", op: "caught", area: "world:kanto", wildId: 101, ball: "pokeBall" });
  const denyB = guestB.drain().filter((m) => m.t === "phost" && m.op === "ball-deny");
  assert.equal(denyB.length, 2, "assisting guest must not catch initiator's wild");

  // Leader (Host) ALSO cannot catch Guest A's initiated wild 101 -> DENIED
  leader.send({ t: "phost", op: "ball-try", area: "world:kanto", wildId: 101 });
  leader.send({ t: "phost", op: "caught", area: "world:kanto", wildId: 101, ball: "pokeBall" });
  const denyL = leader.drain().filter((m) => m.t === "phost" && m.op === "ball-deny");
  assert.equal(denyL.length, 2, "host must also not catch guest-initiated wild");

  // Initiator (Guest A) catches wild 101 -> SUCCEEDS, Host despawns & Guest B gets out
  guestA.send({ t: "phost", op: "caught", area: "world:kanto", wildId: 101, ball: "greatBall" });
  assert.ok(leader.drain().some((m) => m.t === "phost" && m.op === "caught" && m.wildId === 101));
  assert.ok(guestB.drain().some((m) => m.t === "phost" && m.op === "tick" && m.out?.includes(101)));

  // Caught Pokemon triggers client `info` -> server broadcasts `roster.upd` so leader & party members see updated team
  guestA.send({ t: "info", party: [[25, 8]], card: { money: 100, caught: 5 } });
  const rosterUpdForLeader = leader.drain().find((m) => m.t === "roster" && Array.isArray(m.upd));
  assert.ok(rosterUpdForLeader, "party leader should receive roster.upd on party member catch/info");
  assert.deepEqual(rosterUpdForLeader.upd[0]?.party, [[25, 8]]);
  guestB.drain();

  // Host initiates wild 102, Guest A assists, Host KOs it -> Guest A gets ko-xp, could not catch it
  leader.send({ t: "phost", op: "claim-init", area: "world:kanto", wildId: 102 });
  guestA.drain();
  guestA.send({ t: "phost", op: "hit", area: "world:kanto", wildId: 102, dmg: 4, dmgFrac: 0.2, move: 33 });
  guestA.send({ t: "phost", op: "caught", area: "world:kanto", wildId: 102 });
  assert.ok(guestA.drain().some((m) => m.t === "phost" && m.op === "ball-deny" && m.wildId === 102));
  leader.send({
    t: "phost",
    op: "tick",
    area: "world:kanto",
    ko: [[102, 0, 0, 3]],
    koMeta: [{ id: 102, national: 16, level: 5, exp: 42 }],
  });
  assert.ok(guestA.drain().some((m) => m.t === "phost" && m.op === "ko-xp" && m.wildId === 102 && m.exp === 42));

  // Leader moves to another area -> ALL hosted guests immediately get op: "off" (leader-moved)
  leader.drain();
  guestA.drain();
  guestB.drain();
  leader.send({ t: "place", place: "world:johto", a: [5, 0, 5] });
  assert.equal(guestA.drain().find((m) => m.t === "phost" && m.op === "off")?.why, "leader-moved");
  assert.equal(guestB.drain().find((m) => m.t === "phost" && m.op === "off")?.why, "leader-moved");
  assert.equal(partyHostSessions.size, 0);

  // Leader returns to world:kanto -> hosting resumes; then Leader leaves party -> all members fall back cleanly to local worlds
  leader.send({ t: "place", place: "world:kanto", a: [10, 0, 12] });
  assert.equal(partyHostSessions.size, 1);
  guestA.drain();
  guestB.drain();
  leader.send({ t: "party", op: "leave" });
  assert.equal(guestA.drain().find((m) => m.t === "phost" && m.op === "off")?.why, "leader-left");
  assert.equal(guestB.drain().find((m) => m.t === "phost" && m.op === "off")?.why, "leader-left");
  assert.equal(partyHostSessions.size, 0, "party host session must close cleanly when leader leaves");

  // --- Part 2: Client runtime controller tests ---
  const { default: clientCtl } = await import("./mods/party-world-host/src/party-world-host.js");
  const clientSent = [];
  const wildsOnCalls = [];
  let wildsBegun = 0;
  let wildsEnded = 0;
  const puppetMap = new Map([[201, { actor: 5, wire: { id: 201 } }]]);
  const byActorMap = new Map([[5, 201]]);
  const receivedWildMsgs = [];
  const notices = [];
  const mockWorld = {
    count: 10,
    alive: new Uint8Array(10).fill(1),
    dying: new Uint8Array(10),
    kind: new Uint16Array(10).fill(27),
    owner: new Int32Array(10).fill(-1),
    serverWild: new Uint8Array(10),
    puppet: new Uint8Array(10),
    resident: new Uint8Array(10),
    dummy: new Uint8Array(10),
    inBall: new Uint8Array(10),
    level: new Uint8Array(10).fill(8),
    grades: new Uint8Array(60).fill(4),
    size: new Float32Array(10).fill(1.1),
    nature: new Uint8Array(10).fill(3),
    shiny: new Uint8Array(10),
    tier: new Uint8Array(10).fill(1),
    gender: new Uint8Array(10).fill(1),
    seeds: new Uint32Array(10).fill(987654),
    hp: new Int32Array(10).fill(30),
    maxHp: new Int32Array(10).fill(30),
    px: new Float32Array(10),
    py: new Float32Array(10),
    pz: new Float32Array(10),
    vx: new Float32Array(10),
    vz: new Float32Array(10),
    flash: new Float32Array(10),
    squash: new Float32Array(10),
    hitType: new Uint8Array(10),
    facing: new Float32Array(10),
    action: new Uint8Array(10),
    fightT: new Int32Array(10),
    me: { actor: 0, lead: 1, party: [1] },
    party: [1],
  };
  mockWorld.serverWild[5] = 1;
  mockWorld.puppet[5] = 1;
  mockWorld.owner[1] = 0;

  const mockNet = {
    you: "G_B",
    here: () => "world:kanto",
    send: (pkt) => clientSent.push(pkt),
    ui: { notice: (txt) => notices.push(txt) },
    host: {
      world: () => mockWorld,
      wd: () => ({ key: "world:kanto" }),
      wildsOn: (a, flag) => wildsOnCalls.push([a, flag]),
    },
    wilds: {
      wilds: puppetMap,
      byActor: byActorMap,
      begin: () => { wildsBegun++; },
      end: () => { wildsEnded++; },
      receive: (msg) => receivedWildMsgs.push(msg),
      hold: () => {},
    },
  };

  clientCtl.onMessage({ t: "phost", op: "guest", area: "world:kanto", leaderId: "L1", claims: { 201: "G_A" } }, mockNet);
  assert.equal(clientCtl.mode, "guest");
  assert.equal(wildsBegun, 1);
  assert.deepEqual(wildsOnCalls[0], ["world:kanto", true], "guest mode must pause local wilds");

  // Anyone in party can hit/assist
  assert.equal(clientCtl.touchPuppet(5), true);
  clientCtl.onPuppetHit(mockWorld, 5, 1, 0, { id: 33, type: 0, power: 40 }, 1, 1, 8);
  assert.equal(clientSent.at(-1)?.op, "hit");
  assert.equal(clientSent.at(-1)?.wildId, 201);

  // Non-initiator (G_B) blocked from throwing ball / catching wild 201
  assert.equal(clientCtl.canThrowBall(5, mockWorld.me), false);
  assert.equal(clientCtl.canCatch(5, mockWorld.me), false);
  assert.ok(notices.length >= 1, "denied throw should show user notice");

  // Initiator (G_A) succeeds + late snap/tick must not re-spawn caught wild 201
  mockNet.you = "G_A";
  assert.equal(clientCtl.canThrowBall(5, mockWorld.me), true);
  assert.equal(clientCtl.canCatch(5, mockWorld.me), true);
  clientSent.length = 0;
  clientCtl.onWorldCaught({ actor: 5, power: 1, ball: "pokeBall" });
  assert.equal(clientSent.at(-1)?.op, "caught");
  receivedWildMsgs.length = 0;
  clientCtl.onMessage({ t: "phost", op: "snap", area: "world:kanto", list: [{ id: 201, national: 25 }] }, mockNet);
  assert.deepEqual(receivedWildMsgs.at(-1)?.list, [], "late snap must not resurrect recently caught wild");

  // Off restores local wilds
  clientCtl.onMessage({ t: "phost", op: "off", area: "world:kanto", why: "leader-left" }, mockNet);
  assert.equal(clientCtl.mode, "off");
  assert.equal(wildsEnded, 1);
  assert.deepEqual(wildsOnCalls.at(-1), ["world:kanto", false], "off must restore local wilds");

  // Host mode: scan local wild actor and verify complete wire makeup fields (grades required by Mue/xne)
  mockWorld.serverWild[6] = 0;
  mockWorld.puppet[6] = 0;
  mockWorld.owner[6] = -1;
  mockWorld.kind[6] = 27;
  mockWorld.shiny[6] = 1;
  mockNet.you = "L1";
  clientSent.length = 0;
  clientCtl.onMessage({ t: "phost", op: "host", area: "world:kanto", leaderId: "L1", guests: ["G_B"] }, mockNet);
  assert.equal(clientCtl.mode, "host");
  clientCtl.onFrame(mockNet);
  const hostSnap = clientSent.find((m) => m.op === "snap");
  assert.ok(hostSnap && hostSnap.list.length >= 1, "host onFrame must send snap with wilds");
  const wire = hostSnap.list.find((w) => w.national === 25);
  assert.ok(wire, "snap wire for Pikachu should exist");
  assert.equal(Array.isArray(wire.grades) && wire.grades.length, 6, "wire.grades must be 6-element iterable array");
  assert.equal(typeof wire.size, "number");
  assert.equal(typeof wire.nature, "number");
  assert.equal(typeof wire.shiny, "boolean");
  assert.equal(typeof wire.tier, "number");
  assert.equal(typeof wire.gender, "number");
  assert.equal(typeof wire.seed, "number");

  // Guest -> Host hit orients wild Pokémon toward Guest's remote position
  mockWorld.hp[6] = 40;
  mockWorld.maxHp[6] = 40;
  mockWorld.px[6] = 10;
  mockWorld.pz[6] = 10;
  mockWorld.facing[6] = 0;
  mockNet.remotes = new Map([["G_B", { id: "G_B", x: 10, z: 14, party: [[25, 8]] }]]);
  mockNet.views = new Map([["G_B", { at: { a: [10, 14, 0, 0, 0], outs: [[0, 25, 14, 10, 0, 0, 0, 0]] } }]]);
  clientCtl.onMessage({
    t: "phost",
    op: "hit",
    area: "world:kanto",
    wildId: wire.id,
    fromId: "G_B",
    initiatorId: "G_B",
    dmg: 5,
    move: 33,
    power: 40,
  }, mockNet);
  assert.ok(Math.abs(mockWorld.facing[6]) < 0.05, "host wild should face attacking guest's Pokémon at +x");

  clientCtl.onMessage({ t: "phost", op: "off", area: "world:kanto", why: "test-done" }, mockNet);

  // --- Part 3: Guest -> Leader command beats (Ut.Order / Ut.Call / O.Swing), fl, lg, and non-null party ---
  rooms.clear();
  const lCmd = makeMockConn("LC1", "leaderCmd", "RedCmd", "world:kanto", 1);
  lCmd.send({
    t: "join",
    place: "world:kanto",
    a: [10, 10, 0, 0, 0],
    m: null,
    party: [[6, 36]],
    lg: "hu",
  });
  lCmd.drain();
  const gCmd = makeMockConn("GC1", "guestCmd", "BlueCmd", "world:kanto", 1);
  gCmd.send({
    t: "join",
    place: "world:kanto",
    a: [12, 10, 0, 0, 0],
    m: null,
    party: [[25, 18, "Sparky"]],
    lg: "hu",
  });
  const lJoinMsgs = lCmd.drain();
  const gAddedOnL = lJoinMsgs.find((m) => m.t === "roster" && m.add)?.add?.[0];
  assert.ok(gAddedOnL, "leader should receive guest roster.add on join");
  assert.equal(gAddedOnL.lg, "hu");
  assert.deepEqual(gAddedOnL.party, [[25, 18, "Sparky"]]);

  const gBeats = [
    [0, 122, 10, 1, 0, 0, 0, -1, 0, 0, 0, 0],
    [0, 127, 10, 25, 0, 0, 85, -1, 0, 0, 0, 0],
    [1, 2, 40, 100, 100, 0, 85, 0, 0, 0, 0, 1],
  ];
  gCmd.send({
    t: "s",
    a: [12, 10, 0, 0, 0],
    m: null,
    outs: [[0, 25, 13, 10, 0, 2, 0, 0]],
    fl: [[1, 4, 11, 10, 0, 0]],
    ou: ["uid-pika"],
    hb: ["uid-hb"],
    w: 1,
    u: "uid-ride",
    ts: 2000,
    v: [0, 0],
    b: gBeats,
  });
  const fToLeader = lCmd.drain().find((m) => m.t === "f" && Array.isArray(m.p));
  assert.ok(fToLeader, "leader must receive guest sFrame");
  assert.deepEqual(fToLeader.p[0].b, gBeats);
  assert.deepEqual(fToLeader.p[0].fl, [[1, 4, 11, 10, 0, 0]]);
  assert.deepEqual(fToLeader.p[0].ou, ["uid-pika"]);
  assert.deepEqual(fToLeader.p[0].hb, ["uid-hb"]);
  assert.equal(fToLeader.p[0].w, 1);

  // Late s before join must send party: [] instead of null
  const lateConn = makeMockConn("LATE1", "lateUser", "Late", "world:kanto", 2);
  lCmd.drain();
  lateConn.send({ t: "s", a: [5, 5, 0, 0, 0], m: null, ts: 3000, v: [0, 0] });
  const lateAdd = lCmd.drain().find((m) => m.t === "roster" && m.add)?.add?.find((x) => x.id === "LATE1");
  assert.ok(Array.isArray(lateAdd?.party), "lateAdd must never send party: null");
  lateConn.send({ t: "info", party: [[7, 5]], lg: "en" });
  const infoUpd = lCmd.drain().find((m) => m.t === "roster" && m.upd)?.upd?.find((x) => x.id === "LATE1");
  assert.deepEqual(infoUpd?.party, [[7, 5]], "info must broadcast party update across channels in region");
  assert.equal(infoUpd?.lg, "en");

  console.log("Party world host sharing, co-op combat, initiator catch exclusivity, and clean local fallback verified.");
} finally {
  activeParties.clear();
  partyHostSessions.clear();
  rooms.clear();
}
