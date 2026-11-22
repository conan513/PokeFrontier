import assert from "node:assert";
import WebSocket from "ws";

const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:8082";
const WS_URL = BASE_URL.replace(/^http/, "ws");

async function run() {
  console.log("=== Testing Newly Implemented Missing Features ===");

  // 1. Setup a test user and character
  const userA = `usr_${Date.now()}`;
  const passA = "password123";

  const regRes = await fetch(`${BASE_URL}/api/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: userA, password: passA }),
  });
  const regData = await regRes.json();
  assert.strictEqual(regRes.status, 200, "Register should succeed");
  const tokenA = regData.token;

  // Create character
  const charRes = await fetch(`${BASE_URL}/api/characters`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${tokenA}`,
    },
    body: JSON.stringify({ name: "Red", starter: "Pikachu" }),
  });
  const charData = await charRes.json();
  assert.strictEqual(charRes.status, 200, "Character creation should succeed");
  const charA = charData.id;

  // 2. Test GET /api/card
  console.log("1. Testing GET /api/card...");
  const cardRes = await fetch(`${BASE_URL}/api/card?user=${encodeURIComponent(userA)}`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  });
  assert.strictEqual(cardRes.status, 200, "GET /api/card should return 200");
  const cardData = await cardRes.json();
  assert.strictEqual(cardData.ok, true, "card response ok");
  assert.strictEqual(cardData.user, userA);
  assert.ok(Array.isArray(cardData.card), "card property should be an array of lines");
  console.log(" -> Card lines:", cardData.card);

  // 3. Test GET /api/ladder
  console.log("2. Testing GET /api/ladder...");
  const ladderRatingsRes = await fetch(`${BASE_URL}/api/ladder?char=${encodeURIComponent(charA)}`);
  assert.strictEqual(ladderRatingsRes.status, 200);
  const ladderRatings = await ladderRatingsRes.json();
  assert.strictEqual(ladderRatings.ok, true);
  assert.ok(ladderRatings.ratings.standard, "should have standard rating");

  const ladderFormatRes = await fetch(`${BASE_URL}/api/ladder?format=standard&char=${encodeURIComponent(charA)}`);
  assert.strictEqual(ladderFormatRes.status, 200);
  const ladderFormat = await ladderFormatRes.json();
  assert.strictEqual(ladderFormat.ok, true);
  assert.ok(Array.isArray(ladderFormat.ladder), "ladder array exists");
  assert.ok(ladderFormat.you, "you ranking exists");
  console.log(" -> Ratings & format ladder OK");

  // 4. Test POST /api/convert
  console.log("3. Testing POST /api/convert...");
  // Create a guest user first
  const guestUser = `gst_${Date.now()}`;
  const guestRegRes = await fetch(`${BASE_URL}/api/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: guestUser, password: "tempGuestPassword" }),
  });
  const guestData = await guestRegRes.json();
  const guestToken = guestData.token;

  // Create guest character
  const guestCharRes = await fetch(`${BASE_URL}/api/characters`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${guestToken}`,
    },
    body: JSON.stringify({ name: "GuestTrainer", starter: "Charmander" }),
  });
  const guestChar = await guestCharRes.json();

  // Convert to real account
  const newUsername = `perm_${Date.now()}`;
  const convertRes = await fetch(`${BASE_URL}/api/convert`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${guestToken}`,
    },
    body: JSON.stringify({ username: newUsername, password: "newStrongPassword" }),
  });
  assert.strictEqual(convertRes.status, 200, "Convert should return 200");
  const convertData = await convertRes.json();
  assert.strictEqual(convertData.ok, true);
  assert.strictEqual(convertData.user, newUsername);
  assert.ok(convertData.token, "should return new session token");
  assert.ok(convertData.characters.some(c => c.name === "GuestTrainer"), "guest character migrated");
  console.log(" -> Account conversion OK");

  // 5. Test WebSocket features (wild, pc, mart, fishing line relay)
  console.log("4. Testing WebSocket features (wild, pc, mart, line relay)...");
  const ws1 = new WebSocket(`${WS_URL}/ws?region=world-kanto&n=0&c=${charA}`, [`pmp`, `key.${tokenA}`]);

  await new Promise((resolve, reject) => {
    ws1.on("open", resolve);
    ws1.on("error", reject);
  });

  // Wait for welcome
  await new Promise(r => setTimeout(r, 100));

  // Test PC operation
  const pcPromise = new Promise(resolve => {
    const handler = (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.t === "pc") {
        ws1.off("message", handler);
        resolve(msg);
      }
    };
    ws1.on("message", handler);
  });
  ws1.send(JSON.stringify({ t: "pc", op: "deposit", box: 0, slot: 2 }));
  const pcReply = await pcPromise;
  assert.strictEqual(pcReply.ok, true, "PC reply should be ok");
  assert.strictEqual(pcReply.op, "deposit");

  // Test Mart operation
  const martPromise = new Promise(resolve => {
    const handler = (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.t === "mart") {
        ws1.off("message", handler);
        resolve(msg);
      }
    };
    ws1.on("message", handler);
  });
  ws1.send(JSON.stringify({ t: "mart", op: "buy", item: "pokeBall", count: 5 }));
  const martReply = await martPromise;
  assert.strictEqual(martReply.ok, true);
  assert.strictEqual(martReply.item, "pokeBall");

  // Test Wild call & spawn
  const wildPromise = new Promise(resolve => {
    const handler = (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.t === "wd" && msg.add?.some(wild => wild.national === 25)) {
        ws1.off("message", handler);
        resolve(msg.add.find(wild => wild.national === 25));
      }
    };
    ws1.on("message", handler);
  });
  ws1.send(JSON.stringify({ t: "wild", op: "call", national: 25, x: 12.5, z: 34.2 }));
  const wildSpawn = await wildPromise;
  assert.strictEqual(wildSpawn.national, 25);
  console.log(" -> PC, Mart, Wild Spawn OK");

  // Test Fishing line relay to another client
  const userB = `usrB_${Date.now()}`;
  const regB = await (await fetch(`${BASE_URL}/api/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: userB, password: "password123" }),
  })).json();
  const charB = (await (await fetch(`${BASE_URL}/api/characters`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${regB.token}` },
    body: JSON.stringify({ name: "Blue", starter: "Squirtle" }),
  })).json()).id;

  const ws2 = new WebSocket(`${WS_URL}/ws?region=world-kanto&n=0&c=${charB}`, [`pmp`, `key.${regB.token}`]);
  await new Promise((resolve, reject) => {
    ws2.on("open", resolve);
    ws2.on("error", reject);
  });

  const linePromise = new Promise(resolve => {
    ws2.on("message", (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.kind === "line" && msg.what === "hooked") {
          resolve(msg);
        }
      } catch {}
    });
  });

  ws1.send(JSON.stringify({ kind: "line", what: "hooked", dx: 3.2, dz: -1.5 }));
  const linePkt = await linePromise;
  assert.strictEqual(linePkt.what, "hooked");
  console.log(" -> Fishing line relay OK");

  ws1.close();
  ws2.close();

  console.log("All missing feature tests passed successfully!");
}

run().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
