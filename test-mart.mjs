import assert from "node:assert";
import WebSocket from "ws";
import { spawn } from "node:child_process";

const TEST_PORT = 8089;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const WS_URL = `ws://127.0.0.1:${TEST_PORT}`;

async function main() {
  console.log("=== Testing Mart, Game Corner, Wardrobe & Tour Economy Settlement ===");

  const serverProc = spawn("node", ["server.js"], {
    env: { ...process.env, PORT: String(TEST_PORT), HOST: "127.0.0.1" },
    stdio: "pipe",
  });

  await new Promise((resolve) => setTimeout(resolve, 1500));

  try {
    // 1. Create user & char
    const user = `econUser_${Date.now()}`;
    const regRes = await fetch(`${BASE_URL}/api/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: user, password: "password123" }),
    });
    const regData = await regRes.json();
    assert.strictEqual(regRes.status, 200);

    const charRes = await fetch(`${BASE_URL}/api/characters`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${regData.token}`,
      },
      body: JSON.stringify({ name: "RedEcon", starter: "Pikachu" }),
    });
    const charData = await charRes.json();
    assert.strictEqual(charRes.status, 200);

    // 2. Connect WebSocket
    const ws = new WebSocket(
      `${WS_URL}/ws?region=world-kanto&n=0&c=${charData.id}`,
      ["pmp", `key.${regData.token}`]
    );
    await new Promise((resolve, reject) => {
      ws.on("open", resolve);
      ws.on("error", reject);
    });

    const sendAndCollect = (req, types) => {
      return new Promise((resolve) => {
        const received = {};
        const handler = (raw) => {
          const msg = JSON.parse(raw.toString());
          if (types.includes(msg.t)) {
            received[msg.t] = msg;
            if (types.every((t) => received[t])) {
              ws.off("message", handler);
              resolve(received);
            }
          }
        };
        ws.on("message", handler);
        ws.send(JSON.stringify(req));
      });
    };

    // Test visit -> seen
    console.log("1. Testing Mart op: visit -> seen");
    const { mart: seenReply } = await sendAndCollect(
      { t: "mart", op: "visit", mart: "kanto-mart", rev: 100 },
      ["mart"]
    );
    assert.strictEqual(seenReply.ok, true);
    assert.strictEqual(seenReply.op, "seen");

    // Test buy -> bought + settled
    console.log("2. Testing Mart op: buy -> bought + settled");
    const { mart: buyReply, settled: buySettle } = await sendAndCollect(
      { t: "mart", op: "buy", mart: "kanto-mart", item: "pokeBall", n: 5, rev: 101 },
      ["mart", "settled"]
    );
    assert.strictEqual(buyReply.ok, true);
    assert.strictEqual(buyReply.op, "bought");
    assert.strictEqual(buyReply.money, -500); // pokeBall canonical price is 100 * 5 = 500 (-totalPrice)
    assert.strictEqual(buySettle.delta.money, -500);
    assert.strictEqual(buySettle.delta.items.pokeBall, 5);

    // Test sell -> sold + settled
    console.log("3. Testing Mart op: sell -> sold + settled");
    const { mart: sellReply, settled: sellSettle } = await sendAndCollect(
      { t: "mart", op: "sell", mart: "kanto-mart", item: "pokeBall", n: 2, rev: 102 },
      ["mart", "settled"]
    );
    assert.strictEqual(sellReply.ok, true);
    assert.strictEqual(sellReply.op, "sold");
    assert.strictEqual(sellReply.money, 100); // 50 * 2
    assert.strictEqual(sellSettle.delta.money, 100);
    assert.strictEqual(sellSettle.delta.items.pokeBall, -2);

    // Test cart -> paid + settled
    console.log("4. Testing Mart op: cart -> paid + settled");
    const { mart: cartReply, settled: cartSettle } = await sendAndCollect(
      { t: "mart", op: "cart", mart: "kanto-mart", lines: [{ item: "potion", n: 3 }], rev: 103 },
      ["mart", "settled"]
    );
    assert.strictEqual(cartReply.ok, true);
    assert.strictEqual(cartReply.op, "paid");
    assert.strictEqual(cartSettle.delta.money, -900); // potion price 300 * 3
    assert.strictEqual(cartSettle.delta.items.potion, 3);

    // Test Game Corner pack -> packed + settled
    console.log("5. Testing Game Corner op: pack -> packed + settled");
    const { corner: packReply, settled: packSettle } = await sendAndCollect(
      { t: "corner", op: "pack", k: 2, rev: 104 },
      ["corner", "settled"]
    );
    assert.strictEqual(packReply.ok, true);
    assert.strictEqual(packReply.op, "packed");
    assert.strictEqual(packSettle.delta.money, -2000); // 1000 * 2
    assert.strictEqual(packSettle.delta.items.coins, 100); // 50 * 2

    // Test Game Corner prize -> prized + settled
    console.log("6. Testing Game Corner op: prize -> prized + settled");
    const { corner: prizeReply, settled: prizeSettle } = await sendAndCollect(
      { t: "corner", op: "prize", shelf: "celadon", key: "f0", rev: 105 },
      ["corner", "settled"]
    );
    assert.strictEqual(prizeReply.ok, true);
    assert.strictEqual(prizeReply.op, "prized");
    assert.strictEqual(prizeSettle.delta.items.coins, -4000); // TM13 costs 4000 coins
    assert.strictEqual(prizeSettle.delta.items.tm13, 1);

    // Test Game Corner quit -> quitted + settled
    console.log("7. Testing Game Corner op: quit (Voltorb Flip) -> quitted + settled");
    const { corner: quitReply, settled: quitSettle } = await sendAndCollect(
      { t: "corner", op: "quit", coins: 75, rev: 106 },
      ["corner", "settled"]
    );
    assert.strictEqual(quitReply.ok, true);
    assert.strictEqual(quitReply.op, "quitted");
    assert.strictEqual(quitSettle.delta.items.coins, 75);

    // Test Wardrobe buy -> bought + settled
    console.log("8. Testing Wardrobe op: buy -> bought + settled");
    const { wardrobe: wReply, settled: wSettle } = await sendAndCollect(
      { t: "wardrobe", op: "buy", item: "dye_aqua", rev: 107 },
      ["wardrobe", "settled"]
    );
    assert.strictEqual(wReply.ok, true);
    assert.strictEqual(wReply.op, "bought");
    assert.strictEqual(wSettle.delta.money, -3500); // aqua dye costs 3500
    assert.strictEqual(wSettle.delta.items.dye_aqua, 1);

    // Test Tour buy -> sold + settled
    console.log("9. Testing Tour op: buy -> sold + settled");
    const { tour: tourReply, settled: tourSettle } = await sendAndCollect(
      { t: "tour", op: "buy", seller: "bus_1", rev: 108 },
      ["tour", "settled"]
    );
    assert.strictEqual(tourReply.ok, true);
    assert.strictEqual(tourReply.op, "sold");
    assert.strictEqual(tourSettle.delta.money, -500);

    ws.close();
    console.log("All economy and settlement tests passed successfully!");
  } finally {
    serverProc.kill();
  }
}

main().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
