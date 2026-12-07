import assert from "node:assert";
import WebSocket from "ws";

const BASE_URL = process.env.BASE_URL;
if (!BASE_URL) {
  throw new Error("Set BASE_URL to an isolated test server; this test creates persistent accounts and characters.");
}
const WS_URL = BASE_URL.replace(/^http/, "ws");

async function run() {
  console.log("=== Testing Phase 6: Missing Minigames, Housing, Social & Story Progression ===");

  // 1. Setup user and character
  const userA = `p6a_${Math.random().toString(36).slice(2, 8)}`;
  const passA = "password123";

  const regRes = await fetch(`${BASE_URL}/api/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: userA, password: passA }),
  });
  const regData = await regRes.json();
  assert.strictEqual(regRes.status, 200, "Register A should succeed");
  const tokenA = regData.token;
  assert.ok(tokenA, "tokenA should exist");

  const charRes = await fetch(`${BASE_URL}/api/characters`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${tokenA}`,
    },
    body: JSON.stringify({ name: "Phase 6 Test Hero", starter: "Bulbasaur" }),
  });
  const charData = await charRes.json();
  assert.strictEqual(charRes.status, 200, "Character creation should succeed");
  const charA = charData.id;
  const initialSave = await fetch(`${BASE_URL}/api/save?char=${charA}&slot=MAIN`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenA}` },
    body: JSON.stringify({
      data: {
        items: { pokeBall: 2 },
        progress: { money: 5000, bank: 40 },
        party: [
          { uid: "home-trainee", national: 1, level: 5, grades: [3, 3, 3, 3, 3, 3], train: [0, 0, 0, 0, 0, 0], moves: [] },
          { uid: "home-stays", national: 4, level: 5, grades: [3, 3, 3, 3, 3, 3], train: [0, 0, 0, 0, 0, 0], moves: [] },
        ],
        box: [],
      },
    }),
  });
  assert.strictEqual(initialSave.status, 200, "Initial cloud save should succeed");
  const initialSaveData = await initialSave.json();

  // 2. Setup second user for social relays
  const userB = `p6b_${Math.random().toString(36).slice(2, 8)}`;
  const regResB = await fetch(`${BASE_URL}/api/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: userB, password: passA }),
  });
  const regDataB = await regResB.json();
  assert.strictEqual(regResB.status, 200, "Register B should succeed");
  const tokenB = regDataB.token;
  assert.ok(tokenB, "tokenB should exist");

  const charResB = await fetch(`${BASE_URL}/api/characters`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${tokenB}`,
    },
    body: JSON.stringify({ name: "Buddy", starter: "Charmander" }),
  });
  const charDataB = await charResB.json();
  const charB = charDataB.id;
  const initialSaveB = await fetch(`${BASE_URL}/api/save?char=${charB}&slot=MAIN`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenB}` },
    body: JSON.stringify({ data: { progress: { money: 200 }, party: [], box: [] } }),
  });
  assert.strictEqual(initialSaveB.status, 200, "Buddy's cloud save should succeed");

  // 3. Connect WebSockets
  const region = "world-kanto";
  const channel = 1;
  const wsA = new WebSocket(`${WS_URL}/ws?region=${region}&n=${channel}&c=${charA}`, ["pmp", `key.${tokenA}`]);
  const wsB = new WebSocket(`${WS_URL}/ws?region=${region}&n=${channel}&c=${charB}`, ["pmp", `key.${tokenB}`]);

  const receivedA = [];
  const receivedB = [];
  wsA.on("message", (data) => {
    try { receivedA.push(JSON.parse(data.toString())); } catch {}
  });
  wsB.on("message", (data) => {
    try { receivedB.push(JSON.parse(data.toString())); } catch {}
  });

  await Promise.all([
    new Promise(res => wsA.once("open", res)),
    new Promise(res => wsB.once("open", res)),
  ]);

  // Wait for initial connection messages
  await new Promise(r => setTimeout(r, 600));

  // Verify initial housing synchronization
  const homeDoors = receivedA.find(m => m.t === "home" && m.op === "doors");
  assert.ok(homeDoors, "wsA should receive initial home doors packet");
  const homeMarket = receivedA.find(m => m.t === "home" && m.op === "market");
  assert.ok(homeMarket && homeMarket.cap === 3, "wsA should receive initial home market rates");
  assert.ok(receivedA.some(m => m.t === "home" && m.op === "jobs" && Array.isArray(m.list)), "wsA should receive its training jobs");
  console.log("✓ Initial housing synchronization verified");

  // Helper function to send and wait for specific response
  function sendAndWait(ws, sentPayload, predicate, timeoutMs = 2500) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        ws.removeListener("message", listener);
        reject(new Error(`Timeout waiting for packet matching predicate for ${JSON.stringify(sentPayload)}`));
      }, timeoutMs);

      const listener = (data) => {
        try {
          const parsed = JSON.parse(data.toString());
          if (predicate(parsed)) {
            clearTimeout(timer);
            ws.removeListener("message", listener);
            resolve(parsed);
          }
        } catch {}
      };
      ws.on("message", listener);
      ws.send(JSON.stringify(sentPayload));
    });
  }

  function waitForMessage(messages, ws, predicate, timeoutMs = 2500) {
    const existing = messages.find(predicate);
    if (existing) return Promise.resolve(existing);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        ws.removeListener("message", listener);
        reject(new Error("Timed out waiting for broadcast message"));
      }, timeoutMs);
      const listener = (data) => {
        try {
          const parsed = JSON.parse(data.toString());
          if (predicate(parsed)) {
            clearTimeout(timer);
            ws.removeListener("message", listener);
            resolve(parsed);
          }
        } catch {}
      };
      ws.on("message", listener);
    });
  }

  // Bank transfers are server-authoritative and require the latest committed save revision.
  const banked = await sendAndWait(
    wsA,
    { t: "pc", op: "bank", n: 25, rev: initialSaveData.rev, id: "phone-bank-deposit" },
    m => m.t === "pc" && m.op === "bank" && m.id === "phone-bank-deposit",
  );
  assert.strictEqual(banked.ok, true, "Bank deposit should be accepted");
  const afterDeposit = await (await fetch(`${BASE_URL}/api/save?char=${charA}&slot=MAIN`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  })).json();
  assert.deepStrictEqual(
    { money: afterDeposit.data.progress.money, bank: afterDeposit.data.progress.bank },
    { money: 4975, bank: 65 },
    "Bank deposit should atomically persist both balances",
  );
  await sendAndWait(
    wsA,
    { t: "pc", op: "bank", n: 25, rev: initialSaveData.rev, id: "phone-bank-deposit" },
    m => m.t === "pc" && m.op === "bank" && m.id === "phone-bank-deposit",
  );
  const afterDuplicateDeposit = await (await fetch(`${BASE_URL}/api/save?char=${charA}&slot=MAIN`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  })).json();
  assert.deepStrictEqual(
    { money: afterDuplicateDeposit.data.progress.money, bank: afterDuplicateDeposit.data.progress.bank },
    { money: 4975, bank: 65 },
    "Retrying a bank request should not apply the transfer twice",
  );
  const staleBank = await sendAndWait(
    wsA,
    { t: "pc", op: "unbank", n: 5, rev: initialSaveData.rev, id: "phone-bank-stale" },
    m => m.t === "refused" && m.of === "pc" && m.id === "phone-bank-stale",
  );
  assert.strictEqual(staleBank.why, "stale", "Bank should reject requests based on stale saves");
  const withdrawn = await sendAndWait(
    wsA,
    { t: "pc", op: "unbank", n: 5, rev: afterDeposit.rev, id: "phone-bank-withdraw" },
    m => m.t === "pc" && m.op === "unbank" && m.id === "phone-bank-withdraw",
  );
  assert.strictEqual(withdrawn.ok, true, "Bank withdrawal should be accepted");
  console.log("✓ Phone bank deposits, withdrawals, and stale-revision protection verified");

  // 4. Test Wardrobe: buy, dye, mix
  console.log("Testing Wardrobe functions...");
  const boughtWardrobe = await sendAndWait(wsA, { t: "wardrobe", op: "buy", item: "beret" }, m => m.t === "wardrobe" && m.op === "bought" && m.item === "beret");
  assert.strictEqual(boughtWardrobe.ok, true, "Wardrobe buy should succeed");

  const dyedWardrobe = await sendAndWait(wsA, { t: "wardrobe", op: "dye", piece: "beret", colour: "blue" }, m => m.t === "wardrobe" && m.op === "dyed" && m.item === "blue");
  assert.strictEqual(dyedWardrobe.piece, "beret", "Wardrobe dye should succeed");

  const mixedWardrobe = await sendAndWait(wsA, { t: "wardrobe", op: "mix", item: "purpleDye" }, m => m.t === "wardrobe" && m.op === "mixed");
  assert.strictEqual(mixedWardrobe.ok, true, "Wardrobe mix should succeed");
  console.log("✓ Wardrobe buy, dye, mix verified");

  // 5. Test Housing: lease, layout, stations, invite
  console.log("Testing Housing system...");
  const leaseHome = await sendAndWait(wsA, { t: "home", op: "lease", home: "pallet_cottage_1", district: "kanto" }, m => m.t === "home" && m.op === "mine");
  assert.ok(Array.isArray(leaseHome.leases) && leaseHome.leases.length > 0, "Home leasing should return active lease");
  assert.strictEqual(leaseHome.leases[0].fund, 0, "New Home leases should expose their rent-fund balance");
  const currentSave = await (await fetch(`${BASE_URL}/api/save?char=${charA}&slot=MAIN`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  })).json();
  const homeFunded = await sendAndWait(
    wsA,
    { t: "home", op: "fund", home: "pallet_cottage_1", n: 150, rev: currentSave.rev },
    m => m.t === "home" && m.op === "mine" && m.leases?.some(lease => lease.home === "pallet_cottage_1" && lease.fund === 150),
  );
  assert.strictEqual(homeFunded.leases[0].fund, 150, "Home funding should update the persistent rent fund");
  const updatedSave = await (await fetch(`${BASE_URL}/api/save?char=${charA}&slot=MAIN`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  })).json();
  assert.strictEqual(updatedSave.data.progress.money, 4830, "Home funding should persist the matching money deduction");
  const homeAccess = await sendAndWait(
    wsA,
    { t: "home", op: "access", home: "pallet_cottage_1", mode: "locked" },
    m => m.t === "home" && m.op === "mine" && m.leases?.some(lease => lease.home === "pallet_cottage_1" && lease.access === "locked"),
  );
  assert.strictEqual(homeAccess.leases[0].access, "locked", "Home access settings should persist");
  const homeAccessBroadcast = await waitForMessage(
    receivedB,
    wsB,
    m => m.t === "home" && m.op === "doors" && m.list?.some(door => door[0] === "pallet_cottage_1" && door[2] === "locked"),
  );
  assert.ok(homeAccessBroadcast, "Home access changes should reach other connected players");
  const unauthorizedAccess = await sendAndWait(
    wsB,
    { t: "home", op: "access", home: "pallet_cottage_1", mode: "open" },
    m => m.t === "home" && m.op === "no",
  );
  assert.match(unauthorizedAccess.text, /do not own/i, "Only the home owner may change access");

  const homeLayout = await sendAndWait(wsA, { t: "home", op: "layout", home: "pallet_cottage_1", layout: [[1, 2, "sofa"]] }, m => m.t === "home" && m.op === "layout");
  assert.strictEqual(homeLayout.home, "pallet_cottage_1", "Home layout should persist");

  const homeStation = await sendAndWait(wsA, { t: "home", op: "stations", home: "pallet_cottage_1", s: { stands: [] } }, m => m.t === "home" && m.op === "stations");
  assert.strictEqual(homeStation.home, "pallet_cottage_1", "Home stations should persist");
  await sendAndWait(
    wsB,
    { t: "home", op: "lease", home: "buddy_home", district: "kanto" },
    m => m.t === "home" && m.op === "mine" && m.leases?.some(lease => lease.home === "buddy_home"),
  );
  await sendAndWait(
    wsB,
    { t: "home", op: "job", act: "offer", home: "buddy_home", price: 10 },
    m => m.t === "home" && m.op === "stations" && m.home === "buddy_home" && m.s?.offer === 10,
  );
  const beforeTraining = await (await fetch(`${BASE_URL}/api/save?char=${charA}&slot=MAIN`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  })).json();
  const trainingJob = await sendAndWait(
    wsA,
    {
      t: "home",
      op: "job",
      act: "leave",
      home: "buddy_home",
      mon: { from: "party", i: 0, national: 1, level: 5, uid: "home-trainee" },
      stat: 1,
      price: 10,
      rev: beforeTraining.rev,
    },
    m => m.t === "home" && m.op === "jobs" && m.list?.some(job => job.home === "buddy_home"),
  );
  const activeJob = trainingJob.list.find(job => job.home === "buddy_home");
  assert.ok(activeJob && activeJob.paid === 70, "Leaving a Pokémon should create a fully funded seven-day training job");
  const whileTraining = await (await fetch(`${BASE_URL}/api/save?char=${charA}&slot=MAIN`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  })).json();
  assert.deepStrictEqual(whileTraining.data.party.map(mon => mon.uid), ["home-stays"], "The Pokémon should be safely held outside the party while training");
  assert.strictEqual(whileTraining.data.progress.money, 4760, "Training should charge its quoted game-day price");
  const returnedJobs = await sendAndWait(
    wsA,
    { t: "home", op: "job", act: "back", id: activeJob.id, rev: whileTraining.rev },
    m => m.t === "home" && m.op === "jobs" && !m.list?.some(job => job.id === activeJob.id),
  );
  assert.ok(Array.isArray(returnedJobs.list), "Returning training should update the phone's job list");
  const afterTraining = await (await fetch(`${BASE_URL}/api/save?char=${charA}&slot=MAIN`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  })).json();
  assert.deepStrictEqual(afterTraining.data.party.map(mon => mon.uid), ["home-stays", "home-trainee"], "The trained Pokémon should return to the party");
  const trainedMon = afterTraining.data.party.find(mon => mon.uid === "home-trainee");
  assert.ok(Array.isArray(trainedMon.train) && trainedMon.train[1] > 0 && trainedMon.train[1] <= 10, "Returning the Pokémon should apply its elapsed stat training");
  const spentDays = Math.min(activeJob.days, Math.max(0, Math.ceil((Date.now() - activeJob.since) / (30 * 60_000))));
  const expectedRefund = activeJob.paid - spentDays * activeJob.price;
  assert.strictEqual(afterTraining.data.progress.money, 4760 + expectedRefund, "Taking a Pokémon back should refund training days not yet begun");
  const afterBusinessPayment = await (await fetch(`${BASE_URL}/api/save?char=${charB}&slot=MAIN`, {
    headers: { Authorization: `Bearer ${tokenB}` },
  })).json();
  assert.strictEqual(afterBusinessPayment.data.progress.money, 200 + spentDays * activeJob.price, "Training fees should be paid to the home owner");
  console.log("✓ Housing leasing, layouts, and stations verified");

  // 5b. Test full Home client protocol: take, cross -> layout/stations, station actions, kick, leave
  const takeHomeSave = await (await fetch(`${BASE_URL}/api/save?char=${charA}&slot=MAIN`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  })).json();
  const takeRes = await sendAndWait(
    wsA,
    { t: "home", op: "take", home: "eterna-condominiums.1", fund: 100, rev: takeHomeSave.rev },
    m => m.t === "home" && m.op === "mine" && m.leases?.some(lease => lease.home === "eterna-condominiums.1" && lease.fund === 100),
  );
  assert.strictEqual(takeRes.leases.find(l => l.home === "eterna-condominiums.1")?.rent, 64, "op: take should calculate real catalog rent");

  const [enterLayout, enterStations] = await Promise.all([
    waitForMessage(receivedA, wsA, m => m.t === "home" && m.op === "layout" && m.home === "eterna-condominiums.1"),
    sendAndWait(
      wsA,
      { t: "cross", to: "room:eterna:6:101" },
      m => m.t === "home" && m.op === "stations" && m.home === "eterna-condominiums.1",
    ),
  ]);
  assert.ok(Array.isArray(enterLayout.layout), "Entering a home room must send home layout packet");
  assert.ok(Array.isArray(enterStations.s?.rig), "Entering a home room must send home stations packet");

  await sendAndWait(
    wsB,
    { t: "cross", to: "room:eterna:6:101" },
    m => m.t === "home" && m.op === "stations" && m.home === "eterna-condominiums.1",
  );

  const saveForTrain = await (await fetch(`${BASE_URL}/api/save?char=${charA}&slot=MAIN`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  })).json();
  const traineeIdx = saveForTrain.data.party.findIndex(m => m.uid === "home-trainee");
  const trainSet = await sendAndWait(
    wsA,
    {
      t: "home",
      op: "station",
      act: "train",
      home: "eterna-condominiums.1",
      mon: { from: "party", i: traineeIdx, uid: "home-trainee", national: 1 },
      stat: 2,
      rev: saveForTrain.rev,
    },
    m => m.t === "home" && m.op === "stations" && m.home === "eterna-condominiums.1" && m.s?.rig?.length === 1,
  );
  assert.strictEqual(trainSet.s.rig[0].uid, "home-trainee");

  const saveForUntrain = await (await fetch(`${BASE_URL}/api/save?char=${charA}&slot=MAIN`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  })).json();
  await sendAndWait(
    wsA,
    { t: "home", op: "station", act: "untrain", home: "eterna-condominiums.1", i: 0, uid: "home-trainee", rev: saveForUntrain.rev },
    m => m.t === "home" && m.op === "stations" && m.home === "eterna-condominiums.1" && m.s?.rig?.length === 0,
  );

  const saveForShow = await (await fetch(`${BASE_URL}/api/save?char=${charA}&slot=MAIN`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  })).json();
  const showIdx = saveForShow.data.party.findIndex(m => m.uid === "home-trainee");
  await sendAndWait(
    wsA,
    { t: "home", op: "station", act: "show", home: "eterna-condominiums.1", mon: { from: "party", i: showIdx, uid: "home-trainee" }, rev: saveForShow.rev },
    m => m.t === "home" && m.op === "stations" && m.home === "eterna-condominiums.1" && m.s?.stands?.length === 1,
  );
  await sendAndWait(
    wsA,
    { t: "home", op: "station", act: "price", home: "eterna-condominiums.1", i: 0, uid: "home-trainee", price: 25 },
    m => m.t === "home" && m.op === "stations" && m.home === "eterna-condominiums.1" && m.s?.stands?.[0]?.price === 25,
  );

  const saveB = await (await fetch(`${BASE_URL}/api/save?char=${charB}&slot=MAIN`, {
    headers: { Authorization: `Bearer ${tokenB}` },
  })).json();
  const afterBuy = await sendAndWait(
    wsB,
    { t: "home", op: "station", act: "buy", home: "eterna-condominiums.1", i: 0, uid: "home-trainee", price: 25, rev: saveB.rev },
    m => m.t === "home" && m.op === "stations" && m.home === "eterna-condominiums.1" && m.s?.stands?.length === 0 && m.s?.till === 25,
  );
  assert.strictEqual(afterBuy.s.till, 25, "Buying from display stand should credit owner till");

  const saveForTill = await (await fetch(`${BASE_URL}/api/save?char=${charA}&slot=MAIN`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  })).json();
  await sendAndWait(
    wsA,
    { t: "home", op: "station", act: "till", home: "eterna-condominiums.1", rev: saveForTill.rev },
    m => m.t === "home" && m.op === "stations" && m.home === "eterna-condominiums.1" && !m.s?.till,
  );

  wsA.send(JSON.stringify({ t: "home", op: "kick", home: "eterna-condominiums.1", to: charB }));
  const kickedOut = await waitForMessage(receivedB, wsB, m => m.t === "home" && m.op === "out" && m.home === "eterna-condominiums.1");
  assert.strictEqual(kickedOut.home, "eterna-condominiums.1", "Host kick should send home out packet to guest");

  await Promise.all([
    sendAndWait(wsA, { t: "cross", to: region }, m => m.t === "sky"),
    sendAndWait(wsB, { t: "cross", to: region }, m => m.t === "sky"),
  ]);
  const leaveRes = await sendAndWait(
    wsA,
    { t: "home", op: "leave", home: "eterna-condominiums.1" },
    m => m.t === "home" && m.op === "mine" && !m.leases?.some(lease => lease.home === "eterna-condominiums.1"),
  );
  assert.ok(!leaveRes.leases.some(l => l.home === "eterna-condominiums.1"), "op: leave should remove the home lease");
  console.log("✓ Home rent/leave, room layout/stations, rig/stand/till stations, and kick verified");

  if (process.env.PHONE_TESTS_ONLY === "1") {
    wsA.close();
    wsB.close();
    console.log("=== PHONE BANK AND HOME TESTS PASSED ===");
    return;
  }

  // 6. Test Minigames & Overworld Activities
  console.log("Testing Minigames & Campsite activities...");
  // Table (Game corner)
  const tableSpin = await sendAndWait(wsA, { t: "table", op: "spin", round: 101, stake: 50 }, m => m.t === "table" && m.op === "spun");
  assert.ok(tableSpin.at >= 0 && tableSpin.at <= 36, "Table spin should return pocket");

  // Tour (Battle bus)
  const tourOffer = await sendAndWait(wsA, { t: "tour", op: "offer", seller: "bus_kanto" }, m => m.t === "tour" && m.op === "offer");
  assert.strictEqual(tourOffer.seller, "bus_kanto", "Tour offer should return vendor offer");

  // Digging
  const digRes = await sendAndWait(wsA, { t: "dig", x: 10, z: 20 }, m => m.t === "dig" && m.ok);
  assert.strictEqual(digRes.ok, true, "Digging should succeed");

  // Campsite Cooking & Stirring
  const stirRes = await sendAndWait(wsA, { t: "cook", op: "stir", round: 1, grade: 2 }, m => m.t === "cook" && m.op === "stir");
  assert.strictEqual(stirRes.grade, 2, "Cooking stir should register grade");

  const cookDone = await sendAndWait(wsA, { t: "cook", op: "done", round: 1 }, m => m.t === "cook" && m.op === "done");
  assert.ok(Array.isArray(cookDone.out), "Cooking done should award snacks");
  console.log("✓ Casino tables, Tour, Digging and Campsite cooking verified");

  // 7. Test Social Faction, Codename, Mask, Care, Duty
  console.log("Testing Social Faction, Disguise, Care, Duty...");
  const factionRes = await sendAndWait(wsA, { t: "faction", faction: "rocket", standing: 250 }, m => m.t === "faction" && m.faction === "rocket");
  assert.strictEqual(factionRes.standing, 250, "Faction standing should update");

  const codeRes = await sendAndWait(wsA, { t: "codename", code: "Agent_Silver" }, m => m.t === "codename" && m.code === "Agent_Silver");
  assert.strictEqual(codeRes.ok, true, "Codename should update");

  const maskRes = await sendAndWait(wsA, { t: "mask", kit: "rocket_grunt" }, m => m.t === "mask" && m.op === "change");
  assert.strictEqual(maskRes.kit, "rocket_grunt", "Mask disguise should change");

  const careWalk = await sendAndWait(wsA, { t: "care", op: "walk", n: 100 }, m => m.t === "care" && m.op === "walk");
  assert.strictEqual(careWalk.n, 100, "Care walk steps should accumulate");

  const dutyRes = await sendAndWait(wsA, { t: "duty", op: "answer", id: "call_99" }, m => m.t === "duty" && m.op === "out");
  assert.strictEqual(dutyRes.why, "clear", "Duty answer should clear dispatch");
  console.log("✓ Factions, Codenames, Mask salon, Daycare and Police duty verified");

  // 8. Test Quests & Deep Story Progression (visit-oak & visit-elm)
  console.log("Testing Quests & Milestone Story Progression...");
  // Quest Title wear
  const wearTitle = await sendAndWait(wsA, { t: "quest", op: "wear", title: "Champion" }, m => m.t === "quest" && m.op === "worn");
  assert.strictEqual(wearTitle.title, "Champion", "Worn title should update");
  const wornTitleRoster = await waitForMessage(
    receivedB,
    wsB,
    message => message.t === "roster" && message.add?.some(player => player.char === charA && player.ti === "Champion"),
  );
  assert.ok(wornTitleRoster, "Other players should receive the worn title in the roster");

  // Prof. Oak story script (visit-oak)
  const oakNpc = await sendAndWait(wsA, { t: "npc", id: "oak", quest: "visit-oak" }, m => m.t === "npc" && m.id === "oak" && m.done);
  assert.strictEqual(oakNpc.reward.dex, true, "Prof. Oak must grant Pokédex");
  assert.strictEqual(oakNpc.reward.balls, 10, "Prof. Oak must grant the Pokéballs from the quest definition");
  await sendAndWait(wsA, { t: "quest", op: "state" }, m => m.t === "quest" && m.op === "state");
  const oakSettlement = receivedA.find(m => m.t === "settled" && m.id === `quest_${charA}_visit-oak`);
  assert.deepStrictEqual(oakSettlement?.delta.items, { pokeBall: 10, potion: 5, antidote: 3, repel: 2 }, "Oak rewards must be delivered to inventory");
  assert.ok(Array.isArray(oakNpc.pages) && oakNpc.pages.length > 0, "Prof. Oak must return dialogue pages");

  // Prof. Elm story script (visit-elm)
  const elmNpc = await sendAndWait(wsA, { t: "npc", id: "elm", quest: "visit-elm" }, m => m.t === "npc" && m.id === "elm" && m.done);
  assert.strictEqual(elmNpc.reward.dex, true, "Prof. Elm must grant Pokédex");
  assert.strictEqual(elmNpc.reward.balls, 10, "Prof. Elm must grant the Pokéballs from the quest definition");
  await sendAndWait(wsA, { t: "quest", op: "state" }, m => m.t === "quest" && m.op === "state");
  const elmSettlement = receivedA.find(m => m.t === "settled" && m.id === `quest_${charA}_visit-elm`);
  assert.deepStrictEqual(elmSettlement?.delta.items, { pokeBall: 10, potion: 5, antidote: 3, repel: 2 }, "Elm rewards must be delivered to inventory");
  const cloudSave = await (await fetch(`${BASE_URL}/api/save?char=${charA}&slot=MAIN`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  })).json();
  assert.deepStrictEqual(cloudSave.data.items, { pokeBall: 22, potion: 10, antidote: 6, repel: 4 }, "Quest rewards must persist in the cloud inventory");
  assert.ok(Array.isArray(elmNpc.pages) && elmNpc.pages.length > 0, "Prof. Elm must return dialogue pages");

  const repeatOak = await sendAndWait(wsA, { t: "npc", id: "oak", quest: "visit-oak" }, m => m.t === "npc" && m.id === "oak" && m.done);
  const repeatElm = await sendAndWait(wsA, { t: "npc", id: "elm", quest: "visit-elm" }, m => m.t === "npc" && m.id === "elm" && m.done);
  assert.strictEqual(repeatOak.reward, undefined, "Oak should not advertise the one-time reward twice");
  assert.strictEqual(repeatElm.reward, undefined, "Elm should not advertise the one-time reward twice");
  await sendAndWait(wsA, { t: "quest", op: "step", quest: "repeat-test", stage: "step_1", part: "intro" }, m => m.t === "quest" && m.quest === "repeat-test");
  const duplicateStep = await sendAndWait(wsA, { t: "quest", op: "step", quest: "repeat-test", stage: "step_1", part: "intro" }, m => m.t === "quest" && m.op === "state");
  assert.strictEqual(duplicateStep.qp, 110, "Repeated quest progress should return the existing server state without duplicate credit");
  const questState = await sendAndWait(wsA, { t: "quest", op: "state" }, m => m.t === "quest" && m.op === "state");
  assert.strictEqual(questState.qp, 110, "Oak, Elm and a quest step should only award their first completion credit");
  console.log("✓ Milestone Story progression (visit-oak, visit-elm) verified");

  // 9. Test Party & Friends coordinate relay (mate & friendat)
  console.log("Testing Party mate & Friendat coordinate relay...");
  // Form party between A and B
  wsA.send(JSON.stringify({ t: "party", op: "invite", to: charB }));
  await new Promise(r => setTimeout(r, 200));
  const invitePkt = receivedB.find(m => m.t === "party" && (m.op === "invite" || m.op === "invited"));
  assert.ok(invitePkt, "Buddy should receive party invite");
  wsB.send(JSON.stringify({ t: "party", op: "answer", id: invitePkt.id, ok: true }));
  await new Promise(r => setTimeout(r, 400));

  // Send movement from A, Buddy should receive mate relay
  const matePromise = new Promise(resolve => {
    wsB.on("message", function onMsg(d) {
      try {
        const p = JSON.parse(d.toString());
        if (p.t === "mate") {
          wsB.removeListener("message", onMsg);
          resolve(p);
        }
      } catch {}
    });
  });

  wsA.send(JSON.stringify({
    t: "s",
    a: [42.5, 0.0, 78.2, 0, 0, 0],
    m: "run",
    ts: Date.now(),
  }));

  const mateReceived = await Promise.race([
    matePromise,
    new Promise((_, reject) => setTimeout(() => reject(new Error("Timeout waiting for mate packet on wsB")), 2000)),
  ]);
  assert.strictEqual(mateReceived.t, "mate");
  assert.strictEqual(mateReceived.at[0], 42.5);
  console.log("✓ Party member real-time position relay (mate) verified");

  // Clean up
  wsA.close();
  wsB.close();

  console.log("=== ALL PHASE 6 SERVER FEATURES PASSED CLEANLY! ===");
}

run().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
