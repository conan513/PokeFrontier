import assert from "node:assert/strict";
import WebSocket from "ws";

const origin = process.env.TEST_ORIGIN ?? "http://127.0.0.1:8090";
const wsOrigin = origin.replace(/^http/, "ws");
const suffix = Date.now().toString(36);

async function register(name) {
  const response = await fetch(`${origin}/api/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: `wildparty_${suffix}_${name}`, password: "WildParty123!" }),
  });
  assert.equal(response.status, 200, "account registration should succeed");
  const session = await response.json();
  const characterResponse = await fetch(`${origin}/api/characters`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${session.token}` },
    body: JSON.stringify({ name: `Wild${name}${suffix.slice(-6)}` }),
  });
  assert.equal(characterResponse.status, 200, "character creation should succeed");
  return { session, character: await characterResponse.json() };
}

async function connect(account, region = "world-kanto", channel = 0) {
  const params = new URLSearchParams({ region, n: String(channel), c: account.character.id });
  const ws = new WebSocket(`${wsOrigin}/ws?${params}`, ["pmp", `key.${account.session.token}`]);
  const messages = [];
  ws.on("message", (raw) => {
    try { messages.push(JSON.parse(raw.toString())); } catch {}
  });
  const welcome = await waitFor(ws, messages, (message) => message.t === "welcome", "welcome");
  return { ws, messages, welcome };
}

function waitFor(ws, messages, predicate, label) {
  const found = messages.find(predicate);
  if (found) return Promise.resolve(found);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off("message", onMessage);
      reject(new Error(`expected ${label} timed out`));
    }, 5000);
    const onMessage = (raw) => {
      try {
        const message = JSON.parse(raw.toString());
        if (predicate(message)) {
          clearTimeout(timer);
          ws.off("message", onMessage);
          resolve(message);
        }
      } catch {}
    };
    ws.on("message", onMessage);
  });
}

const clients = [];
try {
  const leader = await connect(await register("A"));
  clients.push(leader);
  const member = await connect(await register("B"));
  clients.push(member);

  assert.equal(leader.welcome.wilds, 0, "the server should keep global server-managed wildlife disabled");

  leader.ws.send(JSON.stringify({ t: "party", op: "invite", to: member.welcome.you }));
  const invitation = await waitFor(member.ws, member.messages, (message) => message.t === "party" && message.op === "invite", "party invitation");
  const leaderPartyState = waitFor(leader.ws, leader.messages, (message) => message.t === "party" && message.op === "state" && message.members.length === 2, "leader party state");
  const memberPartyState = waitFor(member.ws, member.messages, (message) => message.t === "party" && message.op === "state" && message.members.length === 2, "member party state");
  member.ws.send(JSON.stringify({ t: "party", op: "answer", id: invitation.id, ok: true }));
  await Promise.all([leaderPartyState, memberPartyState]);

  member.ws.send(JSON.stringify({ t: "held-state", on: true }));
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert(!leader.messages.some((message) => message.t === "held-state" || message.t === "held"), "held-state packets must not reach the held-item list receiver");
  member.ws.send(JSON.stringify({ t: "held", on: false }));
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert(!leader.messages.some((message) => message.t === "held"), "legacy boolean held packets must not be relayed as held-item lists");

  const existingWild = {
    id: "leader-existing-wild",
    national: 25,
    level: 8,
    x: 41.25,
    z: 62.5,
    facing: 1.2,
    anim: 0,
    hp: 1,
    grades: [4, 3, 3, 2, 3, 4],
  };
  const memberSnapshot = waitFor(member.ws, member.messages, (message) => message.t === "wilds" && message.list?.some((wild) => wild.id === existingWild.id), "member existing wild snapshot");
  leader.ws.send(JSON.stringify({ t: "wild", op: "sync", list: [existingWild] }));
  const memberState = await memberSnapshot;
  assert.deepEqual(memberState.list.find((wild) => wild.id === existingWild.id), existingWild, "existing leader wilds should retain their full data for party members");
  assert(!leader.messages.some((message) => message.t === "wilds" && message.list?.some((wild) => wild.id === existingWild.id)), "leader should keep native wildlife rather than receive frozen puppet copies");

  const leaderSpawn = waitFor(leader.ws, leader.messages, (message) => message.t === "wd" && message.add?.some((wild) => wild.national === 25), "leader client wild spawn");
  const memberSpawn = waitFor(member.ws, member.messages, (message) => message.t === "wd" && message.add?.some((wild) => wild.national === 25), "relayed party wild spawn");
  leader.ws.send(JSON.stringify({ t: "wild", op: "call", national: 25, x: 12.5, z: 34.2 }));
  const [leaderPacket, memberPacket] = await Promise.all([leaderSpawn, memberSpawn]);
  const leaderWild = leaderPacket.add.find((wild) => wild.national === 25);
  const memberWild = memberPacket.add.find((wild) => wild.national === 25);
  assert.deepEqual(memberWild, leaderWild, "party members should receive the leader’s exact wild ID, species, and coordinates");

  const followerSpawnCount = member.messages.filter((message) => message.t === "wd" && message.add?.some((wild) => wild.national === 133)).length;
  member.ws.send(JSON.stringify({ t: "wild", op: "call", national: 133, x: 99, z: 99 }));
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(member.messages.filter((message) => message.t === "wd" && message.add?.some((wild) => wild.national === 133)).length, followerSpawnCount, "non-leader clients should not originate party wild spawns");

  const syncedPosition = waitFor(member.ws, member.messages, (message) => message.t === "wd" && message.s?.[0]?.[0] === existingWild.id, "leader position update");
  leader.ws.send(JSON.stringify({ t: "wild", op: "positions", list: [[existingWild.id, 15, 37, 1.4, 1, "", 0, 0, 0.8, 0, 12345]] }));
  const positionPacket = await syncedPosition;
  assert.deepEqual(positionPacket.s[0].slice(1, 3), [15, 37], "party members should receive leader wild position updates");
  assert.equal(positionPacket.s[0][10], 12345, "party wild updates should preserve the leader frame timestamp");

  const sharedWildId = leaderWild.id;
  const memberClaim = waitFor(member.ws, member.messages, (message) => message.t === "wild" && message.op === "claimed" && message.id === sharedWildId, "party member wild assist");
  member.ws.send(JSON.stringify({ t: "wild", op: "claim", id: sharedWildId }));
  await memberClaim;
  const leaderBusy = waitFor(leader.ws, leader.messages, (message) => message.t === "wild" && message.op === "busy" && message.id === sharedWildId && message.by === member.welcome.you, "competing leader claim rejection");
  leader.ws.send(JSON.stringify({ t: "wild", op: "claim", id: sharedWildId }));
  await leaderBusy;

  const failedCapture = waitFor(leader.ws, leader.messages, (message) => message.t === "wild" && message.op === "ballout" && message.id === sharedWildId, "party failed-capture event");
  member.ws.send(JSON.stringify({ t: "wild", op: "ballout", id: sharedWildId }));
  await failedCapture;
  const wildAfterMiss = waitFor(member.ws, member.messages, (message) => message.t === "wilds" && message.list?.some((wild) => wild.id === sharedWildId), "wild state after failed capture");
  member.ws.send(JSON.stringify({ t: "wild", op: "pull" }));
  assert((await wildAfterMiss).list.some((wild) => wild.id === sharedWildId), "failed capture should leave the wild in shared party state");

  const lateMember = await connect(await register("C"));
  clients.push(lateMember);
  leader.ws.send(JSON.stringify({ t: "party", op: "invite", to: lateMember.welcome.you }));
  const lateInvitation = await waitFor(lateMember.ws, lateMember.messages, (message) => message.t === "party" && message.op === "invite", "late party invitation");
  const joinedParty = waitFor(lateMember.ws, lateMember.messages, (message) => message.t === "party" && message.op === "state" && message.members.length === 3, "late member party state");
  const lateSnapshot = waitFor(lateMember.ws, lateMember.messages, (message) => message.t === "wd" && message.add?.some((wild) => wild.id === sharedWildId), "leader wildlife snapshot for late member");
  lateMember.ws.send(JSON.stringify({ t: "party", op: "answer", id: lateInvitation.id, ok: true }));
  await Promise.all([joinedParty, lateSnapshot]);

  const leaderDamage = waitFor(leader.ws, leader.messages, (message) => message.t === "wd" && message.s?.[0]?.[0] === sharedWildId && message.s?.[0]?.[8] === 0.55, "leader shared wild damage");
  const memberDamage = waitFor(member.ws, member.messages, (message) => message.t === "wd" && message.s?.[0]?.[0] === sharedWildId && message.s?.[0]?.[8] === 0.55, "member shared wild damage");
  member.ws.send(JSON.stringify({ t: "wild", op: "pos", id: sharedWildId, x: 12.5, z: 34.2, hp: 0.55, facing: 1.75 }));
  await Promise.all([leaderDamage, memberDamage]);
  const facingLeader = leader.messages.find((message) => message.t === "wd" && message.s?.[0]?.[0] === sharedWildId && message.s?.[0]?.[3] === 1.75);
  const facingMember = member.messages.find((message) => message.t === "wd" && message.s?.[0]?.[0] === sharedWildId && message.s?.[0]?.[3] === 1.75);
  assert(facingLeader, "leader should receive the interacting party member wild facing");
  assert(facingMember, "party member should receive the canonical wild facing");

  const memberStateCount = member.messages.filter((message) => message.t === "wd" && message.s?.[0]?.[0] === sharedWildId).length;
  leader.ws.send(JSON.stringify({ t: "wild", op: "positions", list: [[sharedWildId, 99, 99, 0, 0, "", 0, 0, 0.9]] }));
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(member.messages.filter((message) => message.t === "wd" && message.s?.[0]?.[0] === sharedWildId).length, memberStateCount, "leader snapshots must not overwrite a member-owned encounter");

  const swingLeader = waitFor(leader.ws, leader.messages, (message) => message.t === "wd" && message.sw?.[0]?.[0] === sharedWildId, "leader shared wild swing");
  const swingMember = waitFor(member.ws, member.messages, (message) => message.t === "wd" && message.sw?.[0]?.[0] === sharedWildId, "member shared wild swing");
  member.ws.send(JSON.stringify({ t: "wild", op: "swing", id: sharedWildId, move: 3, x: 12.5, z: 34.2, f: 1.2 }));
  await Promise.all([swingLeader, swingMember]);

  const swingsBeforeLeader = leader.messages.filter((message) => message.t === "wd" && message.sw?.[0]?.[0] === sharedWildId).length;
  leader.ws.send(JSON.stringify({ t: "wild", op: "swing", id: sharedWildId, move: 4, x: 99, z: 99, f: 0 }));
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(leader.messages.filter((message) => message.t === "wd" && message.sw?.[0]?.[0] === sharedWildId).length, swingsBeforeLeader, "non-owner attack effects must not be relayed");

  const hitLeader = waitFor(leader.ws, leader.messages, (message) => message.t === "wd" && message.hit?.[0]?.[0] === sharedWildId, "leader shared wild hit");
  const hitMember = waitFor(member.ws, member.messages, (message) => message.t === "wd" && message.hit?.[0]?.[0] === sharedWildId, "member shared wild hit");
  member.ws.send(JSON.stringify({ t: "wild", op: "hit", id: sharedWildId, move: 3, x: 12.5, z: 34.2, dx: 0.6, dz: -0.8, hp: 0.25 }));
  await Promise.all([hitLeader, hitMember]);

  const hitsBeforeLeader = leader.messages.filter((message) => message.t === "wd" && message.hit?.[0]?.[0] === sharedWildId).length;
  leader.ws.send(JSON.stringify({ t: "wild", op: "hit", id: sharedWildId, move: 4, hp: 0.01 }));
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(leader.messages.filter((message) => message.t === "wd" && message.hit?.[0]?.[0] === sharedWildId).length, hitsBeforeLeader, "non-owner damage must not be relayed");

  const faintLeader = waitFor(leader.ws, leader.messages, (message) => message.t === "wd" && message.out?.includes(sharedWildId), "leader shared wild removal");
  const faintMember = waitFor(member.ws, member.messages, (message) => message.t === "wd" && message.out?.includes(sharedWildId), "member shared wild removal");
  member.ws.send(JSON.stringify({ t: "wild", op: "pos", id: sharedWildId, x: 12.5, z: 34.2, hp: 0, facing: 1.75 }));
  await Promise.all([faintLeader, faintMember]);

  const releaseSpawn = waitFor(leader.ws, leader.messages, (message) => message.t === "wd" && message.add?.some((wild) => wild.national === 133), "release test wild spawn");
  leader.ws.send(JSON.stringify({ t: "wild", op: "call", national: 133, x: 22, z: 44 }));
  const releaseWild = (await releaseSpawn).add.find((wild) => wild.national === 133);
  const releaseClaim = waitFor(member.ws, member.messages, (message) => message.t === "wild" && message.op === "claimed" && message.id === releaseWild.id, "release test wild claim");
  member.ws.send(JSON.stringify({ t: "wild", op: "claim", id: releaseWild.id }));
  await releaseClaim;
  const ownerReleased = waitFor(leader.ws, leader.messages, (message) => message.t === "wd" && message.add?.some((wild) => wild.id === releaseWild.id && !wild.by), "wild owner disconnect release");
  member.ws.close();
  await ownerReleased;

  leader.ws.send(JSON.stringify({ t: "s", a: [44, 0, 66] }));
  await new Promise((resolve) => setTimeout(resolve, 30));
  const crossRegionMember = await connect(await register("D"), "world-johto", 7);
  clients.push(crossRegionMember);
  const followedParty = waitFor(crossRegionMember.ws, crossRegionMember.messages, (message) => message.t === "party" && message.op === "state", "party state after cross-region join");
  const leaderFollow = waitFor(crossRegionMember.ws, crossRegionMember.messages, (message) => message.t === "party" && message.op === "tele" && message.auto === true, "automatic leader follow after cross-region join");
  crossRegionMember.ws.send(JSON.stringify({ t: "party", op: "join", to: String(leader.welcome.you) }));
  await followedParty;
  const followPacket = await leaderFollow;
  assert.equal(followPacket.place, "world-kanto", "cross-region join should target the leader's current world");
  assert.equal(followPacket.key, "world-kanto", "the existing teleport API should receive the leader's world key");
  assert.deepEqual([followPacket.x, followPacket.z], [44, 66], "automatic follow should use the leader's latest position");
  crossRegionMember.ws.send(JSON.stringify({ t: "cross", to: "world-kanto" }));
  crossRegionMember.ws.send(JSON.stringify({ t: "s", a: [44, 0, 66] }));
  const channelPeer = await connect(await register("E"), "world-kanto", 0);
  clients.push(channelPeer);
  assert(channelPeer.welcome.roster.some((player) => player.id === crossRegionMember.welcome.you), "party join should move the member into the leader's channel for the current region");
  const leaderRegionFollow = waitFor(crossRegionMember.ws, crossRegionMember.messages, (message) => message.t === "party" && message.op === "tele" && message.auto === true && message.key === "world-johto", "automatic follow after leader changes regions");
  leader.ws.send(JSON.stringify({ t: "cross", to: "world-johto" }));
  leader.ws.send(JSON.stringify({ t: "s", a: [18, 0, 29] }));
  const regionFollowPacket = await leaderRegionFollow;
  assert.deepEqual([regionFollowPacket.x, regionFollowPacket.z], [18, 29], "leader region changes should follow its first published position");
  crossRegionMember.ws.send(JSON.stringify({ t: "cross", to: "world-johto" }));
  crossRegionMember.ws.send(JSON.stringify({ t: "s", a: [18, 0, 29] }));
  const sharedRoomRoad = waitFor(leader.ws, leader.messages, (message) => message.t === "road" && message.id === crossRegionMember.welcome.you && message.partyTest === "shared-room", "shared channel event relay");
  crossRegionMember.ws.send(JSON.stringify({ t: "road", partyTest: "shared-room" }));
  assert.equal((await sharedRoomRoad).partyTest, "shared-room", "region-following members should relay events through the leader's channel");
  const manualFollow = waitFor(crossRegionMember.ws, crossRegionMember.messages, (message) => message.t === "party" && message.op === "tele" && message.from === leader.welcome.you && message.key === "world-johto" && message.x === 1, "manual party teleport relay");
  leader.ws.send(JSON.stringify({ t: "party", op: "tele", auto: true, key: "world-johto", x: 1, z: 2 }));
  assert.equal((await manualFollow).auto, false, "manual party teleport requests must not spoof automatic follow");

  console.log("Party wildlife relay, disconnect release, and automatic cross-region leader follow passed.");
} finally {
  for (const client of clients) client.ws.close();
}