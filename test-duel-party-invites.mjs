import WebSocket from "ws";

const origin = process.env.TEST_SERVER_ORIGIN ?? "http://127.0.0.1:8082";
const wsOrigin = origin.replace(/^http/, "ws");
async function createTrainer(name) {
  const suffix = Math.random().toString(36).slice(2, 8);
  const registration = await fetch(`${origin}/api/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: `${name}_${suffix}`, password: "Invite123!" }),
  });
  const session = await registration.json();
  const response = await fetch(`${origin}/api/characters`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${session.token}` },
    body: JSON.stringify({ name }),
  });
  return { session, char: await response.json() };
}
function connect(trainer) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${wsOrigin}/ws?region=world-kanto&n=0&c=${trainer.char.id}`, ["pmp", `key.${trainer.session.token}`]);
    const messages = [];
    ws.on("message", (data) => {
      try { messages.push(JSON.parse(data.toString())); } catch {}
    });
    ws.once("open", () => resolve({ ws, messages }));
    ws.once("error", reject);
  });
}
const trainerA = await createTrainer("DuelA");
const trainerB = await createTrainer("DuelB");
const a = await connect(trainerA);
const b = await connect(trainerB);
await new Promise((resolve) => setTimeout(resolve, 100));
const aId = a.messages.find((m) => m.t === "welcome")?.you;
const bId = b.messages.find((m) => m.t === "welcome")?.you;
if (!aId || !bId) throw new Error("welcome frame missing");

a.ws.send(JSON.stringify({ t: "duel", op: "challenge", to: bId, rules: { team: 1 } }));
await new Promise((resolve) => setTimeout(resolve, 50));
const challenged = b.messages.find((m) => m.t === "duel" && m.op === "challenged");
if (!challenged) throw new Error("duel challenge was not delivered");
b.ws.send(JSON.stringify({ t: "duel", op: "answer", id: challenged.id, ok: true }));
await new Promise((resolve) => setTimeout(resolve, 50));

const invalidMods = { leadDmg: "invalid" };
a.ws.send(JSON.stringify({ t: "duel", op: "ready", id: challenged.id, team: [], mods: invalidMods }));
await new Promise((resolve) => setTimeout(resolve, 50));
const duelInvalidModsRejected = a.messages.some((m) => m.t === "duel" && m.op === "cancelled" && m.why === "invalid-modifiers");

const modsA = { leadDmg: 0.25, typeDmg: 0.1 };
const modsB = { superEff: 0.4, focusFire: 0.2 };
a.ws.send(JSON.stringify({ t: "duel", op: "ready", id: challenged.id, team: [], mods: modsA }));
b.ws.send(JSON.stringify({ t: "duel", op: "ready", id: challenged.id, team: [], mods: modsB }));
await new Promise((resolve) => setTimeout(resolve, 100));
const duelModsSynced =
  JSON.stringify(a.messages.find((m) => m.t === "duel" && m.op === "whistle")?.mods) === JSON.stringify(modsB) &&
  JSON.stringify(b.messages.find((m) => m.t === "duel" && m.op === "whistle")?.mods) === JSON.stringify(modsA);

b.ws.send(JSON.stringify({ t: "party", op: "invite", to: aId }));
await new Promise((resolve) => setTimeout(resolve, 50));
const partyInvite = a.messages.find((m) => m.t === "party" && m.op === "invite");
if (!partyInvite) throw new Error("party invite was not delivered");
a.ws.send(JSON.stringify({ t: "party", op: "answer", id: partyInvite.id, ok: true }));
await new Promise((resolve) => setTimeout(resolve, 100));

a.ws.send(JSON.stringify({ t: "invite", to: bId, kind: "trade" }));
await new Promise((resolve) => setTimeout(resolve, 50));
const tradeInvite = b.messages.find((m) => m.t === "invite" && m.kind === "trade");
if (!tradeInvite) throw new Error("trade invite was not delivered");
b.ws.send(JSON.stringify({ t: "answer", id: aId, ok: true }));
await new Promise((resolve) => setTimeout(resolve, 50));

b.ws.send(JSON.stringify({ t: "invite", to: aId, kind: "battle" }));
await new Promise((resolve) => setTimeout(resolve, 50));
const battleInvite = a.messages.find((m) => m.t === "invite" && m.kind === "battle");
if (!battleInvite) throw new Error("battle invite was not delivered");
a.ws.send(JSON.stringify({ t: "answer", id: bId, ok: true }));
await new Promise((resolve) => setTimeout(resolve, 50));

const blockResponse = await fetch(`${origin}/api/blocks`, {
  method: "POST",
  headers: { "content-type": "application/json", authorization: `Bearer ${trainerB.session.token}` },
  body: JSON.stringify({ user: trainerA.session.user, on: true }),
});
if (!blockResponse.ok) throw new Error("could not set block for invite test");
const priorRejectedBattleInvites = a.messages.filter((m) => m.t === "answer" && m.kind === "battle" && m.ok === false).length;
a.ws.send(JSON.stringify({ t: "invite", to: bId, kind: "battle" }));
await new Promise((resolve) => setTimeout(resolve, 50));
const blockedBattleInviteRejected =
  b.messages.filter((m) => m.t === "invite" && m.kind === "battle").length === 0 &&
  a.messages.filter((m) => m.t === "answer" && m.kind === "battle" && m.ok === false).length === priorRejectedBattleInvites + 1;
await fetch(`${origin}/api/blocks`, {
  method: "POST",
  headers: { "content-type": "application/json", authorization: `Bearer ${trainerB.session.token}` },
  body: JSON.stringify({ user: trainerA.session.user, on: false }),
});

const result = {
  duelChallengeDelivered: Boolean(challenged),
  duelAccepted: a.messages.some((m) => m.t === "duel" && m.op === "answer" && m.ok === true),
  duelModsSynced,
  duelInvalidModsRejected,
  partyInviteDelivered: Boolean(partyInvite),
  partyStateA: a.messages.some((m) => m.t === "party" && m.op === "state"),
  partyStateB: b.messages.some((m) => m.t === "party" && m.op === "state"),
  tradeInviteDelivered: Boolean(tradeInvite),
  tradeMatched: a.messages.some((m) => m.t === "match" && m.kind === "trade"),
  battleInviteDelivered: Boolean(battleInvite),
  battleMatched: a.messages.some((m) => m.t === "match" && m.kind === "battle") && b.messages.some((m) => m.t === "match" && m.kind === "battle"),
  blockedBattleInviteRejected,
};
console.log(JSON.stringify(result, null, 2));
a.ws.close();
b.ws.close();
if (!Object.values(result).every(Boolean)) process.exitCode = 1;
