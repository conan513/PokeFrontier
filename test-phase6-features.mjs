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
    body: JSON.stringify({ data: { items: { pokeBall: 2 }, progress: { money: 100 }, party: [], box: [] } }),
  });
  assert.strictEqual(initialSave.status, 200, "Initial cloud save should succeed");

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

  const homeLayout = await sendAndWait(wsA, { t: "home", op: "layout", home: "pallet_cottage_1", layout: [[1, 2, "sofa"]] }, m => m.t === "home" && m.op === "layout");
  assert.strictEqual(homeLayout.home, "pallet_cottage_1", "Home layout should persist");

  const homeStation = await sendAndWait(wsA, { t: "home", op: "stations", home: "pallet_cottage_1", s: { stands: [] } }, m => m.t === "home" && m.op === "stations");
  assert.strictEqual(homeStation.home, "pallet_cottage_1", "Home stations should persist");
  console.log("✓ Housing leasing, layouts, and stations verified");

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
