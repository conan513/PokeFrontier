const origin = "http://127.0.0.1:8082";

async function trainer(name, uid, money) {
  const suffix = Math.random().toString(36).slice(2, 8);
  const session = await fetch(`${origin}/api/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: `${name}_${suffix}`, password: "Trade123!" }),
  }).then((response) => response.json());
  const char = await fetch(`${origin}/api/characters`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${session.token}` },
    body: JSON.stringify({ name }),
  }).then((response) => response.json());
  const data = {
    name,
    party: [{ uid, national: 1, level: 5, moves: [] }],
    box: [],
    bag: {},
    progress: { money, flags: [], seen: 1, caught: 1, quests: [], tracked: [], visited: [] },
  };
  const response = await fetch(`${origin}/api/save?char=${char.id}&slot=MAIN`, {
    method: "PUT",
    headers: { "content-type": "application/json", authorization: `Bearer ${session.token}` },
    body: JSON.stringify({ slot: "MAIN", baseRev: 0, savedAt: Date.now(), version: 1, data }),
  });
  if (!response.ok) throw new Error("could not seed test save");
  return { session, char, data };
}

const a = await trainer("TradeA", "test-mon-a", 1000);
const b = await trainer("TradeB", "test-mon-b", 500);
const trade = await fetch(`${origin}/api/trades`, {
  method: "POST",
  headers: { "content-type": "application/json", authorization: `Bearer ${a.session.token}` },
  body: JSON.stringify({ char: a.char.id, to: b.char.id, offer: { pokemonUid: "test-mon-a", money: 100 } }),
}).then((response) => response.json());

const accept = async (trainerAccount, char, offer) => fetch(`${origin}/api/trades/${trade.trade.id}/accept`, {
  method: "POST",
  headers: { "content-type": "application/json", authorization: `Bearer ${trainerAccount.session.token}` },
  body: JSON.stringify({ char: char.id, offer }),
});
await accept(a, a.char, { pokemonUid: "test-mon-a", money: 100 });
const settledResponse = await accept(b, b.char, { pokemonUid: "test-mon-b", money: 50 });
const aSave = await fetch(`${origin}/api/save?char=${a.char.id}&slot=MAIN`, { headers: { authorization: `Bearer ${a.session.token}` } }).then((response) => response.json());
const bSave = await fetch(`${origin}/api/save?char=${b.char.id}&slot=MAIN`, { headers: { authorization: `Bearer ${b.session.token}` } }).then((response) => response.json());
const state = await settledResponse.json();
const result = {
  settled: settledResponse.ok && state.settled,
  aHasBMon: aSave.data.party.some((mon) => mon.uid === "test-mon-b"),
  bHasAMon: bSave.data.party.some((mon) => mon.uid === "test-mon-a"),
  aMoney: aSave.data.progress.money,
  bMoney: bSave.data.progress.money,
};

const invalidTrade = await fetch(`${origin}/api/trades`, {
  method: "POST",
  headers: { "content-type": "application/json", authorization: `Bearer ${a.session.token}` },
  body: JSON.stringify({ char: a.char.id, to: b.char.id, offer: { pokemonUid: "not-owned" } }),
}).then((response) => response.json());
await fetch(`${origin}/api/trades/${invalidTrade.trade.id}/accept`, {
  method: "POST",
  headers: { "content-type": "application/json", authorization: `Bearer ${a.session.token}` },
  body: JSON.stringify({ char: a.char.id }),
});
const rejectedOffer = await fetch(`${origin}/api/trades/${invalidTrade.trade.id}/accept`, {
  method: "POST",
  headers: { "content-type": "application/json", authorization: `Bearer ${b.session.token}` },
  body: JSON.stringify({ char: b.char.id }),
});
result.invalidPokemonOfferRejected = rejectedOffer.status === 409;
console.log(JSON.stringify(result, null, 2));
if (!result.settled || !result.aHasBMon || !result.bHasAMon || result.aMoney !== 950 || result.bMoney !== 550 || !result.invalidPokemonOfferRejected) process.exitCode = 1;
