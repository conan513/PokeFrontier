import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.dirname(fileURLToPath(import.meta.url));
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pokefrontier-stalls-"));
const previousCwd = process.cwd();
let server;
let sqlite;

try {
  process.chdir(tempDir);
  const { requestListener } = await import(new URL("./server/routes/index.js", import.meta.url));
  const state = await import(new URL("./server/state.js", import.meta.url));
  sqlite = state.sqlite;
  server = http.createServer(requestListener);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const request = async (endpoint, method = "GET", body, token) => {
    const response = await fetch(`${origin}${endpoint}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { "content-type": "application/json" }),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, body: await response.json() };
  };

  const register = async (username) => {
    const result = await request("/api/register", "POST", { username, password: "StallTest123!" });
    assert.equal(result.status, 200);
    return result.body;
  };
  const suffix = Date.now().toString(36);
  const sellerAccount = await register(`seller_${suffix}`);
  const buyerAccount = await register(`buyer_${suffix}`);
  const sellerCharacter = await request("/api/characters", "POST", { name: "Stall Seller" }, sellerAccount.token);
  const buyerCharacter = await request("/api/characters", "POST", { name: "Stall Buyer" }, buyerAccount.token);
  assert.equal(sellerCharacter.status, 200);
  assert.equal(buyerCharacter.status, 200);
  const sellerId = sellerCharacter.body.id;
  const buyerId = buyerCharacter.body.id;

  await request(`/api/save?char=${sellerId}`, "PUT", {
    slot: "MAIN",
    data: {
      progress: { money: 1000 },
      bag: { oranBerry: 4 },
      party: [
        { uid: "stall-keeper", national: 25, level: 8 },
        { uid: "stall-for-sale", national: 4, level: 7 },
        { uid: "stall-for-purchase", national: 7, level: 9 },
        { uid: "stall-remaining", national: 1, level: 6 },
      ],
      box: [],
    },
  }, sellerAccount.token);
  await request(`/api/save?char=${buyerId}`, "PUT", {
    slot: "MAIN",
    data: {     progress: { money: 750 }, bag: {}, party: [], box: [] },
  }, buyerAccount.token);

  const opened = await request("/api/stall", "POST", {
    op: "open",
    char: sellerId,
    place: "world-kanto",
    title: "Berry Stall",
    keeper: { from: "party", i: 0, uid: "stall-keeper" },
    lots: [
      { item: "oranBerry", n: 3, price: 100 },
      { mon: { from: "party", i: 1, uid: "stall-for-sale" }, price: 500 },
      { mon: { from: "party", i: 2, uid: "stall-for-purchase" }, price: 500 },
    ],
  }, sellerAccount.token);
  assert.equal(opened.status, 200);
  assert.equal(opened.body.delta.items.oranBerry, -3);
  assert.deepEqual(opened.body.delta.moves, [
    { uid: "stall-keeper", to: "gone" },
    { uid: "stall-for-sale", to: "gone" },
    { uid: "stall-for-purchase", to: "gone" },
  ]);
  const stall = opened.body.list.find((entry) => entry.ownerChar === sellerId);
  assert.ok(stall);
  assert.equal(stall.owner, sellerAccount.user);
  assert.equal(stall.ownerName, sellerCharacter.body.name);
  assert.deepEqual(stall.keeper, [25, false]);
  assert.notEqual(opened.body.id, stall.id);
  const publicList = await request("/api/stalls?place=world%3Akanto");
  assert.equal(publicList.body.list[0].place, "world:kanto");
  assert.equal(publicList.body.list[0].till, undefined);
  const sellerAfterOpen = await request(`/api/save?char=${sellerId}`, "GET", undefined, sellerAccount.token);
  assert.equal(sellerAfterOpen.body.data.bag.oranBerry, 1);
  assert.deepEqual(sellerAfterOpen.body.data.party.map((mon) => mon.uid), ["stall-remaining"]);

  const wrongOwner = await request("/api/stall", "POST", { op: "till", char: sellerId }, buyerAccount.token);
  assert.equal(wrongOwner.status, 403);

  const edited = await request("/api/stall", "POST", {
    op: "edit",
    char: sellerId,
    title: "Fresh Berry Stall",
    keep: [{ i: 0, price: 125 }, { i: 2, price: 500 }],
  }, sellerAccount.token);
  assert.equal(edited.status, 200);
  assert.equal(edited.body.why, "stall updated");
  assert.equal(edited.body.delta.give[0].uid, "stall-for-sale");
  assert.equal(edited.body.list[0].title, "Fresh Berry Stall");
  assert.equal(edited.body.list[0].lots[0].price, 125);
  assert.equal(edited.body.list[0].lots[1].mon.uid, "stall-for-purchase");

  const buy = () => request("/api/stall", "POST", {
    op: "buy",
    char: buyerId,
    id: stall.id,
    lot: 0,
    n: 1,
    what: "oranBerry",
    price: 125,
  }, buyerAccount.token);
  const firstPurchase = await buy();
  const secondPurchase = await buy();
  assert.equal(firstPurchase.status, 200);
  assert.equal(secondPurchase.status, 200);
  assert.deepEqual(firstPurchase.body.delta, { money: -125, items: { oranBerry: 1 } });
  assert.notEqual(firstPurchase.body.id, secondPurchase.body.id);
  const monPurchase = await request("/api/stall", "POST", {
    op: "buy",
    char: buyerId,
    id: stall.id,
    lot: 1,
    n: 1,
    price: 500,
  }, buyerAccount.token);
  assert.equal(monPurchase.status, 200);
  assert.equal(monPurchase.body.delta.give[0].uid, "stall-for-purchase");
  const insufficientPurchase = await request("/api/stall", "POST", {
    op: "buy",
    char: buyerId,
    id: stall.id,
    lot: 0,
    n: 1,
    what: "oranBerry",
    price: 125,
  }, buyerAccount.token);
  assert.equal(insufficientPurchase.status, 409);
  const buyerAfterPurchase = await request(`/api/save?char=${buyerId}`, "GET", undefined, buyerAccount.token);
  assert.equal(buyerAfterPurchase.body.data.progress.money, 0);
  assert.equal(buyerAfterPurchase.body.data.bag.oranBerry, 2);
  assert.ok(buyerAfterPurchase.body.data.party.some((mon) => mon.uid === "stall-for-purchase"));

  const sellerBeforeTill = await request(`/api/save?char=${sellerId}`, "GET", undefined, sellerAccount.token);
  const overflowData = sellerBeforeTill.body.data;
  overflowData.progress.money = Number.MAX_SAFE_INTEGER;
  const savedOverflow = await request(`/api/save?char=${sellerId}`, "PUT", {
    slot: "MAIN",
    data: overflowData,
  }, sellerAccount.token);
  assert.equal(savedOverflow.status, 200);
  const overflowCollection = await request("/api/stall", "POST", { op: "till", char: sellerId }, sellerAccount.token);
  assert.equal(overflowCollection.status, 409);
  const normalData = await request(`/api/save?char=${sellerId}`, "GET", undefined, sellerAccount.token);
  normalData.body.data.progress.money = 1000;
  const savedNormal = await request(`/api/save?char=${sellerId}`, "PUT", {
    slot: "MAIN",
    data: normalData.body.data,
  }, sellerAccount.token);
  assert.equal(savedNormal.status, 200);

  const collected = await request("/api/stall", "POST", { op: "till", char: sellerId }, sellerAccount.token);
  assert.equal(collected.status, 200);
  assert.equal(collected.body.delta.money, 750);
  const closed = await request("/api/stall", "POST", { op: "close", char: sellerId }, sellerAccount.token);
  assert.equal(closed.status, 200);
  assert.equal(closed.body.delta.items.oranBerry, 1);
  assert.ok(closed.body.delta.give.some((mon) => mon.uid === "stall-keeper"));
  const sellerAfterClose = await request(`/api/save?char=${sellerId}`, "GET", undefined, sellerAccount.token);
  assert.equal(sellerAfterClose.body.data.progress.money, 1750);
  assert.equal(sellerAfterClose.body.data.bag.oranBerry, 2);
  assert.deepEqual(
    new Set(sellerAfterClose.body.data.party.map((mon) => mon.uid)),
    new Set(["stall-keeper", "stall-for-sale", "stall-remaining"]),
  );

  const expiring = await request("/api/stall", "POST", {
    op: "open",
    char: sellerId,
    place: "world:kanto",
    keeper: { uid: "stall-keeper" },
    lots: [{ item: "oranBerry", n: 1, price: 200 }],
  }, sellerAccount.token);
  assert.equal(expiring.status, 200);
  state.stalls.get("world:kanto")[0].expiresAt = Date.now() - 1;
  const afterExpiry = await request("/api/stalls?place=world%3Akanto");
  assert.deepEqual(afterExpiry.body.list, []);
  const sellerAfterExpiry = await request(`/api/save?char=${sellerId}`, "GET", undefined, sellerAccount.token);
  assert.equal(sellerAfterExpiry.body.data.bag.oranBerry, 2);
  assert.ok(sellerAfterExpiry.body.data.party.some((mon) => mon.uid === "stall-keeper"));

  console.log("Stall listing, editing, buying, payout, close, and expiry tests passed.");
} finally {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  sqlite?.close();
  process.chdir(previousCwd);
  fs.rmSync(tempDir, { recursive: true, force: true });
}
