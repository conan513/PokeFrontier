import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pokefrontier-api-contract-"));
const previousCwd = process.cwd();
process.chdir(tempDir);

let server;
let wss;
let sqlite;
try {
  const { WebSocket, WebSocketServer } = await import("ws");
  const { requestListener } = await import(new URL("./server/routes/index.js", import.meta.url));
  const { setupWebSocket } = await import(new URL("./server/ws/index.js", import.meta.url));
  const state = await import(new URL("./server/state.js", import.meta.url));
  const { mailQueue, rooms, staffBoard, staffServerCaps, users, characters, saves, charQuests, charFactions, guilds, reports, userBlocks } = state;
  sqlite = state.sqlite;
  const { presenceSockets } = await import(new URL("./server/rooms.js", import.meta.url));
  const { handleWebSocketMessage } = await import(new URL("./server/ws/handlers.js", import.meta.url));
  server = http.createServer(requestListener);
  wss = new WebSocketServer({ noServer: true });
  setupWebSocket(server, wss);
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

  const registered = await request("/api/register", "POST", {
    username: `contract_${Date.now()}`,
    password: "Contract123!",
  });
  assert.equal(registered.status, 200);
  const token = registered.body.token;
  assert.equal(sqlite.get("tokens")?.[token]?.username, registered.body.user);
  assert.equal((await request("/api/blocks")).status, 401);
  assert.deepEqual((await request("/api/blocks", "GET", undefined, token)).body, { blocks: [] });
  assert.equal((await request("/api/blocks", "POST", { user: "another_trainer", on: true })).status, 401);
  const blocked = await request("/api/blocks", "POST", { user: "Another_Trainer", on: true }, token);
  assert.deepEqual(blocked.body, { ok: true, user: "another_trainer" });
  assert.deepEqual((await request("/api/blocks", "GET", undefined, token)).body.blocks, [{ user: "another_trainer" }]);
  assert.equal((await request("/api/blocks", "POST", { user: registered.body.user, on: true }, token)).status, 400);
  assert.equal((await request("/api/blocks", "POST", { user: "another_trainer", on: false }, token)).status, 200);
  assert.deepEqual((await request("/api/blocks", "GET", undefined, token)).body.blocks, []);
  userBlocks.set("another_trainer", [{ user: registered.body.user.toLowerCase() }]);
  assert.equal((await request("/api/friends", "POST", { user: "another_trainer" }, token)).status, 403);
  userBlocks.delete("another_trainer");
  const playerReport = await request("/api/player-report", "POST", {
    user: "another_trainer", reason: "harassment", note: "Contract report",
  }, token);
  assert.equal(playerReport.status, 200);
  assert.equal(playerReport.body.ok, true);
  assert.deepEqual(reports.get(playerReport.body.id).body, {
    type: "player", by: registered.body.user, user: "another_trainer",
    reason: "harassment", note: "Contract report",
  });
  assert.equal((await request("/api/player-report", "POST", { user: "another_trainer", reason: "harassment" })).status, 401);
  userBlocks.delete(registered.body.user.toLowerCase());
  reports.delete(playerReport.body.id);
  fs.mkdirSync(path.join(tempDir, "assets"), { recursive: true });
  fs.writeFileSync(path.join(tempDir, "assets", "test-font.woff2"), "wOF2");
  const woff2Response = await fetch(`${origin}/assets/test-font.woff2`);
  assert.equal(woff2Response.status, 200);
  assert.equal(woff2Response.headers.get("content-type"), "font/woff2");
  fs.writeFileSync(path.join(tempDir, "assets", "world-littleroot.json"), "{}");
  const mapJsonResponse = await fetch(`${origin}/assets/world-littleroot.json`);
  assert.equal(mapJsonResponse.status, 200);
  assert.equal(mapJsonResponse.headers.get("cache-control"), "no-cache, no-store, must-revalidate");
  fs.mkdirSync(path.join(tempDir, "chunks"), { recursive: true });
  fs.writeFileSync(path.join(tempDir, "chunks", "test.a1b2c3d4.pk"), "chunk-payload-test");
  const chunkRangeResponse = await fetch(`${origin}/chunks/test.a1b2c3d4.pk`, {
    headers: { range: "bytes=6-12" },
  });
  assert.equal(chunkRangeResponse.status, 206);
  assert.equal(chunkRangeResponse.headers.get("content-range"), "bytes 6-12/18");
  assert.equal(chunkRangeResponse.headers.get("cache-control"), "public, max-age=31536000, immutable");
  assert.equal(await chunkRangeResponse.text(), "payload");
  const username = registered.body.user.toLowerCase();
  assert.equal((await request("/api/seat", "POST", { server: "am" })).status, 401);
  const seat = await request("/api/seat", "POST", { server: "am" }, token);
  assert.equal(seat.status, 200);
  assert.deepEqual(seat.body, { ok: true });
  assert.equal((await request("/api/seat", "POST", {}, token)).status, 400);
  assert.equal((await request("/api/rules/agree", "POST", { version: 1 })).status, 401);
  const rulesAgree = await request("/api/rules/agree", "POST", { version: 1 }, token);
  assert.equal(rulesAgree.status, 200);
  assert.deepEqual(rulesAgree.body, { ok: true, version: 1 });
  users.set(username, { ...users.get(username), roles: ["admin"] });
  assert.equal((await request("/api/email", "POST", { email: "contract@example.com" }, token)).status, 503);
  assert.equal((await request("/api/reset/request", "POST", { name: username })).status, 503);

  const leaderCharId = `leader-contract-${Date.now()}`;
  const unplayedCharId = `${leaderCharId}-unplayed`;
  characters.set(leaderCharId, {
    id: leaderCharId, user: username, name: "Local Contract Trainer",
    ratings: { standard: { elo: 1425, wins: 3, losses: 1, streak: 2 } },
  });
  characters.set(unplayedCharId, {
    id: unplayedCharId, user: username, name: "Unplayed Contract Trainer",
    ratings: { standard: { elo: 1200, wins: 0, losses: 0, streak: 0 } },
  });
  saves.set(`${leaderCharId}:MAIN`, {
    data: {
      trainerLevel: 12,
      progress: {
        hasDex: true,
        caught: [1, 25, 25],
        seen: { 1: ["Pallet Town"], 2: ["Route 1"], 25: ["Route 2"] },
        factions: { league: 250, rocket: 375 },
        tower: { best: { "battle-tower": 7 } },
      },
    },
  });
  charQuests.set(leaderCharId, { unlocks: ["title.pokedex_bearer", "title.pokedex_bearer", "dex"] });
  charFactions.set(leaderCharId, { faction: "league", standing: 999 });
  guilds.set(leaderCharId, { guild: "Contract Guild" });
  const originalFetch = globalThis.fetch;
  let externalLeaderFetches = 0;
  globalThis.fetch = async (url, options) => {
    if (String(url).startsWith(origin)) return originalFetch(url, options);
    externalLeaderFetches++;
    throw new Error(`Unexpected external leaderboard request: ${url}`);
  };
  try {
    const leaders = await request("/api/leaders");
    assert.equal(leaders.status, 200);
    const groups = leaders.body.groups;
    const board = (groupId, boardId) => groups.find((group) => group.id === groupId).boards.find((item) => item.id === boardId);
    assert.equal(board("dex", "caught").rows[0].name, "Local Contract Trainer");
    assert.equal(board("dex", "caught").rows[0].value, 2, "duplicate species should count once");
    assert.equal(board("dex", "seen").rows[0].value, 3);
    assert.deepEqual(board("ranked", "standard").rows[0], {
      name: "Local Contract Trainer", value: 1425, note: "4 games",
    });
    assert.equal(board("ranked", "standard").rows.length, 1, "unplayed default ratings must not rank");
    assert.equal(board("tower", "battle-tower").rows[0].value, 7);
    assert.equal(board("factions", "league").rows[0].value, 250);
    assert.equal(board("factions", "rocket").rows[0].value, 375);
    assert.equal(board("trainers", "level").rows[0].value, 12);
    assert.equal(board("trainers", "titles").rows[0].value, 1);
    assert.equal(board("guilds", "members").rows[0].name, "Contract Guild");
    assert.equal(board("guilds", "members").rows[0].value, 1);
    const card = await request(`/api/card?user=${encodeURIComponent(username)}`);
    assert.equal(card.body.card.seen, 3, "object-shaped seen species should be counted");
    assert.equal(externalLeaderFetches, 0, "leaderboard endpoint must not fetch upstream data");
  } finally {
    globalThis.fetch = originalFetch;
    characters.delete(leaderCharId);
    characters.delete(unplayedCharId);
    saves.delete(`${leaderCharId}:MAIN`);
    charQuests.delete(leaderCharId);
    charFactions.delete(leaderCharId);
    guilds.delete(leaderCharId);
  }
  assert.deepEqual((await request("/api/parties", "GET", undefined, token)).body.parties, []);
  assert.equal((await request("/api/patreon/link", "POST", {}, token)).status, 501);

  const boxPut = await request("/api/account-box", "POST", {
    put: { uid: "contract-mon", mon: { uid: "contract-mon", national: 25, level: 5, nick: "Spark", shiny: true } },
  }, token);
  assert.equal(boxPut.status, 200);
  const boxSearch = await request("/api/account-box/search?dex=25&nick=spar&shiny=1&min=1&max=10&page=0", "GET", undefined, token);
  assert.equal(boxSearch.body.total, 1);
  assert.equal(boxSearch.body.list[0].uid, "contract-mon");

  const editDraft = await request("/api/edit/draft", "PUT", { kind: "map", key: "route-contract", body: { rows: [] } }, token);
  assert.equal(editDraft.status, 200);
  assert.equal((await request("/api/edit/drafts")).body.drafts[0].key, "route-contract");

  assert.equal((await request("/api/rp/told", "POST", {}, token)).status, 200);
  assert.equal((await request("/api/rp", "GET", undefined, token)).body.told, true);

  const draftBody = { regions: { "world-kanto": [] } };
  assert.equal((await request("/api/workshop/draft?kind=map", "PUT", { kind: "map", body: draftBody }, token)).status, 200);
  assert.deepEqual((await request("/api/workshop/draft?kind=map", "GET", undefined, token)).body.body, draftBody);
  const submitted = await request("/api/workshop/submit", "POST", {
    kind: "map", title: "Route contract", note: "Test submission", body: draftBody,
  }, token);
  assert.equal(submitted.status, 201);
  const submissionId = submitted.body.submission.id;
  assert.equal((await request("/api/workshop/mine", "GET", undefined, token)).body.submissions.length, 1);

  const review = await request("/api/workshop/review", "GET", undefined, token);
  assert.equal(review.body.submissions[0].id, submissionId);
  assert.deepEqual((await request(`/api/workshop/review/one?id=${submissionId}`, "GET", undefined, token)).body.body, draftBody);
  const decision = await request("/api/workshop/decide", "POST", { id: submissionId, verdict: "accept" }, token);
  assert.equal(decision.body.status, "accepted");
  assert.ok(users.get(username).roles.includes("editor"));

  const charResponse = await request("/api/characters", "POST", { name: "Contract Trainer" }, token);
  const charId = charResponse.body.id;
  assert.equal((await request(`/api/save?char=${charId}`, "PUT", {
    data: { party: [{ national: 25, level: 5 }, [133, 5]], box: [], progress: { money: 10 } },
  }, token)).status, 200);
  assert.equal((await request("/api/staff/players", "GET", undefined, token)).body.players.length, 1);
  assert.equal((await request(`/api/staff/profile?account=${username}`, "GET", undefined, token)).body.characters[0].id, charId);
  assert.equal((await request(`/api/staff/save?char=${charId}`, "GET", undefined, token)).body.save.data.progress.money, 10);
  assert.equal((await request("/api/staff/give", "POST", { char: charId, money: 5, items: { pokeBall: 2 } }, token)).status, 200);
  assert.equal((await request(`/api/staff/economy?char=${charId}`, "PUT", { money: 99 }, token)).body.economy.money, 99);
  assert.equal((await request("/api/staff/rp", "POST", { account: username, delta: 5 }, token)).body.rp, 105);
  assert.ok(Array.isArray((await request("/api/staff/reports", "GET", undefined, token)).body.reports));
  assert.ok(Array.isArray((await request("/api/staff/log", "GET", undefined, token)).body.entries));

  const eventStart = Date.now() + 60_000;
  const event = await request("/api/staff/events", "POST", {
    name: "Contract event", rules: "Test rules", kind: "tag", place: "world-kanto",
    starts: eventStart, ends: eventStart + 3_600_000,
  }, token);
  assert.equal(event.status, 201);
  assert.equal(event.body.event.name, "Contract event");
  assert.equal((await request("/api/staff/events/entries", "POST", {
    id: event.body.event.id, user: username,
  }, token)).status, 200);
  assert.equal((await request("/api/staff/events/stock", "POST", {
    id: event.body.event.id, cm: username, item: "pokeBall", n: 10,
  }, token)).status, 200);
  const notices = [];
  rooms.set("contract:1", new Map([[1, {
    ws: { readyState: 1, send: (raw) => notices.push(JSON.parse(raw)) },
  }]]));
  assert.equal((await request("/api/staff/events/announce", "POST", {
    id: event.body.event.id,
  }, token)).status, 200);
  rooms.delete("contract:1");
  assert.equal(notices[0].t, "notice");
  const listedEvent = (await request("/api/staff/events", "GET", undefined, token)).body.events[0];
  assert.equal(listedEvent.entries, 1);
  assert.equal(listedEvent.stock[0].left, 10);
  assert.equal((await request("/api/staff/events/winners", "POST", {
    id: event.body.event.id, winners: [{ user: username, note: "Winner", item: "pokeBall", n: 1 }],
  }, token)).status, 200);
  const prizes = (await request("/api/staff/prizes", "GET", undefined, token)).body;
  assert.equal(prizes.pending.length, 1);
  const prizeId = prizes.pending[0].id;
  assert.ok(Number.isSafeInteger(Number(prizeId)));
  assert.equal((await request("/api/staff/prizes", "POST", { id: Number(prizeId), ok: true }, token)).status, 200);
  assert.equal(mailQueue.get(`user:${username}`)?.length, 1);

  const boardPost = await request("/api/staff/board/post", "POST", {
    kind: "request", text: "Contract request", request: { kind: "bug", urgent: true },
  }, token);
  assert.equal(boardPost.status, 200);
  assert.ok(boardPost.body.post.thread);
  assert.equal((await request("/api/staff/board", "GET", undefined, token)).body.posts.length, 1);
  assert.equal(staffBoard.get("posts")[0].extra.urgent, true);
  assert.deepEqual((await request("/api/staff/board/snapshot", "GET", undefined, token)).body.rowData, {});

  assert.equal((await request("/api/staff/flag", "POST", { user: username, note: "Contract flag" }, token)).status, 200);
  assert.equal((await request("/api/staff/flags", "GET", undefined, token)).body.flags.length, 1);
  assert.equal((await request("/api/staff/servers", "PUT", { server: "local", cap: 25 }, token)).status, 200);
  assert.equal(staffServerCaps.get("local"), 25);
  assert.equal((await request("/api/staff/cash", "GET", undefined, token)).status, 503);
  for (const [endpoint, method] of [
    ["/api/credits", "GET"],
    ["/api/credits/pass", "POST"],
    ["/api/credits/piece", "POST"],
    ["/api/afdian/credits", "POST"],
    ["/api/stripe/codes", "GET"],
    ["/api/stripe/credits", "POST"],
    ["/api/stripe/manage", "POST"],
    ["/api/stripe/redeem", "POST"],
  ]) {
    assert.equal((await request(endpoint, method, method === "POST" ? {} : undefined, token)).status, 503, endpoint);
  }

  const secondUsername = `rst_${Date.now().toString().slice(-9)}`;
  const secondAccount = await request("/api/register", "POST", {
    username: secondUsername, password: "OldPassword123!",
  });
  const kickedSessions = [];
  rooms.set("contract-reset:1", new Map([[2, {
    char: { user: secondUsername },
    ws: { close: (code, reason) => kickedSessions.push([code, reason]) },
  }]]));
  const presenceSession = {
    user: secondUsername,
    ws: { close: (code, reason) => kickedSessions.push([code, reason]) },
  };
  presenceSockets.add(presenceSession);
  const reset = await request("/api/staff/password", "POST", { account: secondUsername }, token);
  rooms.delete("contract-reset:1");
  presenceSockets.delete(presenceSession);
  assert.equal(reset.status, 200);
  assert.deepEqual(kickedSessions, [[4005, "SignedOut"], [4005, "SignedOut"]]);
  assert.equal((await request("/api/me", "GET", undefined, secondAccount.body.token)).status, 401);
  const secondLogin = await request("/api/login", "POST", {
    username: secondUsername, password: reset.body.password,
  });
  assert.equal(secondLogin.status, 200);
  users.set(secondUsername.toLowerCase(), {
    ...users.get(secondUsername.toLowerCase()), roles: ["mod"],
  });
  assert.equal((await request("/api/staff/password", "POST", { account: username }, secondLogin.body.token)).status, 403);

  const translationReplies = [];
  const peerMessages = [];
  const wsContext = {
    ws: { send: (raw) => translationReplies.push(JSON.parse(raw)) },
    room: new Map([[2, { ws: { readyState: 1, send: (raw) => peerMessages.push(JSON.parse(raw)) } }]]),
    char: { name: "Contract Trainer" },
    account: { username },
    id: 1,
  };
  handleWebSocketMessage({
    ...wsContext,
  }, { t: "tr", n: 42, text: "hello" });
  assert.deepEqual(translationReplies, [{ t: "tr", n: 42, later: true }]);
  handleWebSocketMessage(wsContext, { t: "arrived" });
  handleWebSocketMessage(wsContext, { t: "polish" });
  assert.deepEqual(peerMessages, []);

  const currentMe = await request("/api/me", "GET", undefined, token);
  assert.deepEqual(currentMe.body.characters[0].team, [25, 133]);
  const removed = await request(`/api/characters/${charId}`, "DELETE", undefined, token);
  assert.equal(removed.status, 200);
  assert.equal((await request(`/api/characters/${charId}/restore`, "POST", {}, token)).status, 200);

  const nativeFetch = globalThis.fetch;
  let pewterFetches = 0;
  let downloadedRegionFetches = 0;
  const worldEditCacheDir = path.join(tempDir, "data", "world-edits-upstream");
  fs.mkdirSync(worldEditCacheDir, { recursive: true });
  const downloadedPayload = {
    at: 200,
    rows: [["s", 4, "downloaded", 200], ["f", 5, "downloaded", 200]],
  };
  const downloadedBytes = gzipSync(Buffer.from(JSON.stringify(downloadedPayload)));
  const downloadedSha256 = crypto.createHash("sha256").update(downloadedBytes).digest("hex");
  const downloadedFile = "world-cache.json.gz";
  fs.writeFileSync(path.join(worldEditCacheDir, downloadedFile), downloadedBytes);
  fs.writeFileSync(path.join(worldEditCacheDir, "manifest.json"), JSON.stringify({
    version: 1,
    stamps: { "world-cache": 200 },
    regions: {
      "world-cache": {
        file: downloadedFile,
        stamp: 200,
        compressedBytes: downloadedBytes.length,
        sha256: downloadedSha256,
      },
    },
  }));
  globalThis.fetch = async (input, options) => {
    const requestUrl = new URL(input instanceof Request ? input.url : input);
    if (requestUrl.origin === "https://api.pokem.onl" && requestUrl.pathname === "/api/world/edits") {
      if (requestUrl.searchParams.has("stamps")) {
        return new Response(JSON.stringify({ stamps: { "world-pewter": 100, "world-cache": 200 } }), {
          status: 200, headers: { "content-type": "application/json" },
        });
      }
      if (requestUrl.searchParams.get("region") === "world-pewter") {
        pewterFetches++;
        return new Response(JSON.stringify({
          at: 100,
          rows: [["f", 1, "official", 100], ["s", 2, "official", 100]],
        }), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (requestUrl.searchParams.get("region") === "world-cache") {
        downloadedRegionFetches++;
        return new Response(JSON.stringify({ at: 200, rows: [["s", 4, "upstream", 200]] }), {
          status: 200, headers: { "content-type": "application/json" },
        });
      }
    }
    return nativeFetch(input, options);
  };
  try {
    await request("/api/world/edits?region=contract-region", "PUT", { region: "contract-region", rows: [["s", 1, "a"], ["f", 2, "b"], ["r", 3, "c"]] }, token);
    const editsFilteredResp = await fetch(`${origin}/api/world/edits?region=contract-region&layers=sr`);
    assert.equal(editsFilteredResp.status, 200);
    const editsFiltered = JSON.parse((await editsFilteredResp.text()).trim().split("\n")[0]);
    assert.deepEqual(editsFiltered.rows.map((r) => r[0]).sort(), ["r", "s"]);

    await request("/api/world/edits?region=world-pewter", "PUT", {
      region: "world-pewter", rows: [["f", 1, "local"]],
    }, token);
    const pewterResponse = await fetch(`${origin}/api/world/edits?region=world-pewter&layers=sf`);
    assert.equal(pewterResponse.status, 200);
    const pewterEdits = JSON.parse((await pewterResponse.text()).trim().split("\n")[0]);
    assert.deepEqual(pewterEdits.rows.map((row) => row.slice(0, 3)), [
      ["f", 1, "local"],
      ["s", 2, "official"],
    ]);
    const cachedPewterResponse = await fetch(`${origin}/api/world/edits?region=world-pewter&layers=sf`);
    assert.equal(cachedPewterResponse.status, 200);
    assert.equal(pewterFetches, 1, "official edit payload should be cached for repeated local requests");

    const downloadedResponse = await fetch(`${origin}/api/world/edits?region=world-cache&layers=s`);
    assert.equal(downloadedResponse.status, 200);
    const downloadedEdits = JSON.parse((await downloadedResponse.text()).trim().split("\n")[0]);
    assert.deepEqual(downloadedEdits.rows.map((row) => row.slice(0, 3)), [["s", 4, "downloaded"]]);
    assert.equal(downloadedRegionFetches, 0, "pre-downloaded region edits should be served without an upstream request");

    const stampsResp = await request("/api/world/edits?stamps");
    assert.equal(stampsResp.status, 200);
    assert.ok(stampsResp.body.stamps["contract-region"] > 0);
    assert.ok(stampsResp.body.stamps["world-pewter"] > 100);
    const regionsResp = await request("/api/world/edits");
    assert.ok(regionsResp.body.regions.some((r) => r.region === "contract-region"));
    assert.ok(regionsResp.body.regions.some((r) => r.region === "world-pewter"));
  } finally {
    globalThis.fetch = nativeFetch;
  }
  const backup = await request("/api/staff/map-backups", "POST", { source: "contract-region" }, token);
  assert.equal(backup.status, 200);
  assert.equal((await request("/api/staff/map-backups?source=contract-region", "GET", undefined, token)).body.backups.length, 1);
  assert.equal((await request("/api/staff/map-backups", "POST", { restore: backup.body.id }, token)).status, 200);

  // WS edit & turf must not crash against object-shaped worldEdits
  handleWebSocketMessage({ ...wsContext, charId, currentRegion: "contract-region" }, { t: "edit", region: "contract-region", at: Date.now() });
  handleWebSocketMessage({ ...wsContext, charId, currentRegion: "contract-region" }, { t: "turf", op: "hold", site: "saffron" });

  // Party card binary PNG upload & retrieval
  const pngBytes = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("contract-png")]);
  const cardUpload = await fetch(`${origin}/api/party-card`, {
    method: "POST",
    headers: { "content-type": "image/png", authorization: `Bearer ${token}` },
    body: pngBytes,
  });
  assert.equal(cardUpload.status, 200);
  const cardUploadJson = await cardUpload.json();
  assert.match(cardUploadJson.id, /^[0-9a-f]{64}$/);
  const cardImg = await fetch(`${origin}/api/party-card/${cardUploadJson.id}.png`);
  assert.equal(cardImg.status, 200);
  assert.equal(cardImg.headers.get("content-type"), "image/png");

  // Account box real UI schemas (mons, take string, shift, rename, search.mons)
  const boxGrid = await request("/api/account-box?box=0&grid", "GET", undefined, token);
  assert.ok(Array.isArray(boxGrid.body.mons) && boxGrid.body.mons.length === 1);
  assert.equal(boxGrid.body.counts.length, 200);
  assert.equal((await request("/api/account-box", "POST", { box: 0, name: "Starters" }, token)).status, 200);
  assert.equal((await request("/api/account-box", "POST", { shift: "contract-mon", to: 5 }, token)).status, 200);
  assert.equal((await request("/api/account-box/search?dex=25", "GET", undefined, token)).body.mons[0].slot, 5);
  const boxTake = await request("/api/account-box", "POST", { char: charId, rev: 1, take: "contract-mon" }, token);
  assert.equal(boxTake.status, 200);
  assert.equal(boxTake.body.why, "Account Box: taken out");

  // Ladder, card?char=, silph fee, grace tickets, save slot & baseRev conflict
  characters.set(charId, { ...characters.get(charId), ratings: { standard: { elo: 1350, wins: 2, losses: 1, streak: 1 } } });
  const ladderFmt = await request(`/api/ladder?format=standard&char=${charId}`);
  assert.equal(ladderFmt.body.top[0].games, 3);
  assert.equal(ladderFmt.body.mine.rating, 1350);
  const ladderSummary = await request(`/api/ladder?char=${charId}`);
  assert.equal(ladderSummary.body.ratings.standard.games, 3);
  assert.equal((await request(`/api/card?char=${charId}`)).body.user, registered.body.user);

  const grace = await request(`/api/grace?char=${charId}`, "POST", {}, token);
  assert.ok(Array.isArray(grace.body.tickets) && grace.body.tickets.length === 4);
  assert.match(grace.body.tickets[0].seed, /^[0-9a-f]{32}$/);

  const silphShort = await request("/api/silph", "POST", { char: charId, rev: 1, ref: { from: "party", i: 0 }, ball: "pokeBall" }, token);
  assert.equal(silphShort.status, 400);
  await request("/api/staff/give", "POST", { char: charId, money: 1000 }, token);
  const silph = await request("/api/silph", "POST", { char: charId, rev: 1, ref: { from: "party", i: 0 }, ball: "pokeBall" }, token);
  assert.equal(silph.status, 200);
  assert.equal(silph.body.delta.money, -500);
  assert.equal(silph.body.delta.edit[0].mon.national, 25);
  assert.equal(silph.body.delta.edit[0].mon.level, 5);
  assert.equal(silph.body.delta.edit[0].mon.ball, "pokeBall");

  // Silph own ball from save.data.bag + clear broken dura + beam set/clear + missing target 404
  const silphKey = `${charId}:MAIN`;
  const silphPrevSave = structuredClone(saves.get(silphKey));
  const silphBaseSave = structuredClone(silphPrevSave);
  silphBaseSave.data.party[0] = { uid: "mon_silph_1", national: 25, level: 12, dura: 0, ball: "pokeBall", moves: [84, 98] };
  silphBaseSave.data.bag = { masterBall: 1 };
  silphBaseSave.data.progress.money = 10000;
  saves.set(silphKey, silphBaseSave);

  const silphOwn = await request("/api/silph", "POST", {
    char: charId,
    rev: silphBaseSave.rev,
    ref: { from: "party", i: 0, uid: "mon_silph_1" },
    ball: "masterBall",
    own: true,
  }, token);
  assert.equal(silphOwn.status, 200);
  assert.equal(silphOwn.body.delta.money, -300);
  assert.deepEqual(silphOwn.body.delta.items, { masterBall: -1 });
  assert.equal(silphOwn.body.delta.edit[0].mon.national, 25);
  assert.equal(silphOwn.body.delta.edit[0].mon.level, 12);
  assert.equal(silphOwn.body.delta.edit[0].mon.ball, "masterBall");
  assert.equal(silphOwn.body.delta.edit[0].mon.dura, undefined);
  assert.deepEqual(silphOwn.body.delta.edit[0].mon.moves, [84, 98]);
  assert.equal(saves.get(silphKey).data.bag.masterBall, undefined);

  const silphBeam = await request("/api/silph", "POST", {
    char: charId,
    rev: silphOwn.body.rev,
    ref: { from: "party", i: 0, uid: "mon_silph_1" },
    beam: "ember",
  }, token);
  assert.equal(silphBeam.status, 200);
  assert.equal(silphBeam.body.delta.money, -6000);
  assert.equal(silphBeam.body.delta.edit[0].mon.beam, "ember");
  assert.equal(silphBeam.body.delta.edit[0].mon.national, 25);

  const silphBeamClear = await request("/api/silph", "POST", {
    char: charId,
    rev: silphBeam.body.rev,
    ref: { from: "party", i: 0, uid: "mon_silph_1" },
    beam: "",
  }, token);
  assert.equal(silphBeamClear.status, 200);
  assert.equal(silphBeamClear.body.delta.money, -500);
  assert.equal("beam" in silphBeamClear.body.delta.edit[0].mon, false);
  assert.equal("beam" in saves.get(silphKey).data.party[0], false);

  const silphMissing = await request("/api/silph", "POST", {
    char: charId,
    rev: silphBeamClear.body.rev,
    ref: { from: "party", i: 0, uid: "nonexistent_uid" },
    ball: "ultraBall",
  }, token);
  assert.equal(silphMissing.status, 404);
  assert.equal(saves.get(silphKey).data.progress.money, 3200);
  saves.set(silphKey, silphPrevSave);

  const slotSave = await request(`/api/save?char=${charId}`, "PUT", { slot: "ALT", baseRev: 0, data: { progress: { money: 77 } } }, token);
  assert.equal(slotSave.status, 200);
  assert.equal((await request(`/api/save?char=${charId}&slot=ALT`, "GET", undefined, token)).body.data.progress.money, 77);
  const conflictSave = await request(`/api/save?char=${charId}`, "PUT", { slot: "ALT", baseRev: 0, data: { progress: { money: 1 } } }, token);
  assert.equal(conflictSave.status, 409);

  // Plaza card, gift claim -> mailQueue, send -> sent count
  assert.equal((await request("/api/plaza/card", "PUT", { card: { msg: "Hello", mon: 25 } }, token)).status, 200);
  assert.equal((await request("/api/plaza/gift", "POST", { id: "gift_welcome_pack" }, token)).status, 200);
  assert.equal((await request("/api/plaza/gift", "POST", { id: "gift_welcome_pack" }, token)).status, 400);
  const plazaView = await request("/api/plaza", "GET", undefined, token);
  assert.equal(plazaView.body.card.msg, "Hello");
  assert.equal(plazaView.body.gifts[0].claimed, true);
  assert.equal((await request("/api/plaza/send", "POST", { all: true }, token)).body.sent, 0);

  // Staff schema parity: roles.changed, global economy, reach warn, staff/save, staff/mon, staff/flags, staff/log
  const rolesResp = await request("/api/staff/roles", "POST", { accounts: [secondUsername], add: ["cm"] }, token);
  assert.ok(Array.isArray(rolesResp.body.changed) && rolesResp.body.changed[0].roles.includes("cm"));
  const econResp = await request("/api/staff/economy?earn=1.5&spend=0.8", "PUT", undefined, token);
  assert.equal(econResp.status, 200);
  assert.equal(econResp.body.economy.earn, 1.5);
  assert.equal((await request("/api/staff/reach", "POST", { user: username, act: "warn", text: "Be kind" }, token)).status, 200);
  const staffSave = await request(`/api/staff/save?char=${charId}`, "GET", undefined, token);
  assert.equal(staffSave.body.char, charId);
  assert.ok(Array.isArray(staffSave.body.party));
  const staffMonEdit = await request("/api/staff/mon", "POST", { char: charId, ref: { from: "party", i: 0 }, mon: { national: 26, level: 22 } }, token);
  assert.equal(staffMonEdit.status, 200);
  assert.equal(saves.get(`${charId}:MAIN`).data.party[0].national, 26);
  const flagsBody = (await request("/api/staff/flags", "GET", undefined, token)).body;
  assert.equal(flagsBody.flags[0].target, registered.body.user);
  assert.equal(flagsBody.flags[0].detail, "Contract flag");
  const logBody = (await request("/api/staff/log", "GET", undefined, token)).body;
  assert.ok(Array.isArray(logBody.log) && logBody.log.length > 0);

  // WS /api/line queue & WS gameplay handlers (collector, mask, snag, cook, race)
  await new Promise((resolve, reject) => {
    const lineWs = new WebSocket(`${origin.replace(/^http/, "ws")}/api/line?server=local`, [`key.${token}`]);
    lineWs.on("message", (raw) => {
      try {
        assert.deepEqual(JSON.parse(raw.toString()), { t: "go" });
        lineWs.close();
        resolve();
      } catch (err) {
        reject(err);
      }
    });
    lineWs.on("error", reject);
  });

  const gpReplies = [];
  const gpCtx = {
    ws: { readyState: 1, send: (raw) => gpReplies.push(JSON.parse(raw)) },
    room: new Map(),
    char: { id: charId, name: "Contract Trainer", user: registered.body.user },
    charId,
    account: { username: registered.body.user },
    currentRegion: "world-kanto",
    id: 99,
  };
  handleWebSocketMessage(gpCtx, { t: "mask", op: "make", alias: "Shadow", look: { hat: 1 }, rev: 1 });
  assert.ok(gpReplies.some((m) => m.t === "refused" && m.of === "mask"));
  await request("/api/staff/give", "POST", { char: charId, money: 2000 }, token);
  handleWebSocketMessage(gpCtx, { t: "mask", op: "make", alias: "Shadow", look: { hat: 1 }, rev: 1 });
  assert.ok(gpReplies.some((m) => m.t === "mask" && m.op === "made" && m.kit.alias === "Shadow"));
  handleWebSocketMessage(gpCtx, { t: "snag", op: "collect" });
  assert.ok(gpReplies.some((m) => m.t === "snag" && m.op === "collected"));
  handleWebSocketMessage(gpCtx, { t: "collector", op: "sell", ref: { from: "party", i: 0 }, price: 500, rev: 1 });
  assert.ok(gpReplies.some((m) => m.t === "settled" && m.why === "collector" && m.delta?.money === 500));
  handleWebSocketMessage(gpCtx, { t: "cook", op: "done", round: 1 });
  assert.ok(gpReplies.some((m) => m.t === "settled" && m.why === "cook"));
  handleWebSocketMessage(gpCtx, { t: "race", op: "finish", c: "kanto", ms: 4321 });
  handleWebSocketMessage(gpCtx, { t: "race", op: "desk", c: "kanto" });
  assert.equal(gpReplies.at(-1).rows[0].ms, 4321);
  handleWebSocketMessage(gpCtx, { t: "mv", op: "unstuck", n: 1 });
  assert.deepEqual(gpReplies.at(-1), { t: "mv", op: "unstuck", own: true });

  // Cross-channel party invite (by id & by user), duel challenge, trade invite, and seam=1 non-eviction
  const p1Replies = [];
  const p2Replies = [];
  const roomCh0 = new Map();
  const roomCh1 = new Map();
  const char2Id = `${charId}_peer`;
  const p1Obj = {
    id: 501,
    ws: { readyState: 1, send: (raw) => p1Replies.push(JSON.parse(raw)), close: () => {} },
    char: { id: charId, name: "PeerOne", user: registered.body.user },
    place: "world-kanto",
  };
  const p2Obj = {
    id: 502,
    ws: { readyState: 1, send: (raw) => p2Replies.push(JSON.parse(raw)), close: () => {} },
    char: { id: char2Id, name: "PeerTwo", user: secondUsername },
    place: "world-kanto",
  };
  roomCh0.set(501, p1Obj);
  roomCh1.set(502, p2Obj);
  rooms.set("world-kanto:0", roomCh0);
  rooms.set("world-kanto:1", roomCh1);
  const p1Ctx = {
    ws: p1Obj.ws,
    room: roomCh0,
    char: p1Obj.char,
    charId,
    account: { username: registered.body.user },
    currentRegion: "world-kanto",
    id: 501,
  };
  const p2Ctx = {
    ws: p2Obj.ws,
    room: roomCh1,
    char: p2Obj.char,
    charId: char2Id,
    account: { username: secondUsername },
    currentRegion: "world-kanto",
    id: 502,
  };
  try {
    // Party invite from Friends/Chat (to: 0, user) across channels
    handleWebSocketMessage(p1Ctx, { t: "party", op: "invite", to: 0, user: secondUsername });
    const partyInv = p2Replies.find((m) => m.t === "party" && m.op === "invite");
    assert.ok(partyInv, "peer across channels should receive party invite by username");
    handleWebSocketMessage(p2Ctx, { t: "party", op: "answer", id: partyInv.id, ok: true });
    assert.ok(p1Replies.some((m) => m.t === "party" && m.op === "state" && m.members.length === 2));

    // Duel challenge across channels
    handleWebSocketMessage(p1Ctx, { t: "duel", op: "challenge", to: 502, rules: { team: 3 } });
    const duelChal = p2Replies.find((m) => m.t === "duel" && m.op === "challenged");
    assert.ok(duelChal, "peer across channels should receive duel challenge");
    handleWebSocketMessage(p2Ctx, { t: "duel", op: "answer", id: duelChal.id, ok: true });
    assert.ok(p1Replies.some((m) => m.t === "duel" && m.op === "start" && m.id === duelChal.id));

    // Trade invite across channels (and with seam offset 2**40)
    handleWebSocketMessage(p1Ctx, { t: "invite", to: 502 + 2 ** 40, kind: "trade" });
    const tradeInv = p2Replies.find((m) => m.t === "invite" && m.kind === "trade");
    assert.ok(tradeInv, "peer across channels/seam should receive trade invite");
    handleWebSocketMessage(p2Ctx, { t: "answer", id: tradeInv.from ?? tradeInv.id, ok: true });
    assert.ok(p1Replies.some((m) => m.t === "trade" && m.op === "open"));
    assert.ok(p2Replies.some((m) => m.t === "trade" && m.op === "open"));

    // Elevator lift call should update server schedule and reply to BOTH caller and other rooms
    p1Replies.length = 0;
    p2Replies.length = 0;
    handleWebSocketMessage(p1Ctx, { t: "lift", car: "room:kanto:12:1", stop: 3 });
    const p1Lift = p1Replies.find((m) => m.t === "lift" && m.car === "room:kanto:12:1");
    const p2Lift = p2Replies.find((m) => m.t === "lift" && m.car === "room:kanto:12:1");
    assert.ok(p1Lift && Array.isArray(p1Lift.stops) && p1Lift.stops.includes(3) && Number.isFinite(p1Lift.from) && Number.isFinite(p1Lift.t0));
    assert.ok(p2Lift && Array.isArray(p2Lift.stops) && p2Lift.stops.includes(3));

    // seam=1 connection must not evict p1Obj main connection
    await new Promise((resolve, reject) => {
      const seamWs = new WebSocket(`${origin.replace(/^http/, "ws")}/ws?region=world-kanto&n=0&c=${charId}&seam=1`, ["pokem-onl", `key.${token}`]);
      seamWs.on("message", (raw) => {
        try {
          const msg = JSON.parse(raw.toString());
          assert.equal(msg.t, "sw");
          assert.ok(roomCh0.has(501), "seam=1 must not evict active main player socket");
          seamWs.close();
          resolve();
        } catch (err) {
          reject(err);
        }
      });
      seamWs.on("error", reject);
    });
  } finally {
    rooms.delete("world-kanto:0");
    rooms.delete("world-kanto:1");
  }

  await request("/api/mod/ban", "POST", { user: username, days: 1 }, token);
  assert.equal((await request("/api/mod/bans", "GET", undefined, token)).body.bans.length, 1);
  assert.equal((await request(`/api/mod/ban?user=${username}`, "DELETE", undefined, token)).status, 200);
  assert.equal((await request("/api/mod/bans", "GET", undefined, token)).body.bans.length, 0);

  assert.equal((await request("/api/unknown-client-route")).status, 404);

  // Phone player letters: realtime push on presence + WS, drain-on-read, group array, char-name resolution, and claim isolation
  {
    const letterRegB = await request("/api/register", "POST", {
      username: `letter_b_${Date.now()}`,
      password: "Password123!",
    });
    assert.equal(letterRegB.status, 200);
    const letterTokenB = letterRegB.body.token;
    const letterUserB = letterRegB.body.user;
    const letterCharB = await request("/api/characters", "POST", { name: "LetterBuddy", starter: "Charmander" }, letterTokenB);
    assert.equal(letterCharB.status, 200);

    const wsUrl = origin.replace(/^http/, "ws");
    const presB = new WebSocket(`${wsUrl}/api/presence?c=${letterCharB.body.id}`, ["pmp.v1", `key.${letterTokenB}`]);
    const gameWsB = new WebSocket(`${wsUrl}/ws?region=world-kanto&n=1&c=${letterCharB.body.id}`, ["pmp.v1", `key.${letterTokenB}`]);
    const presMsgs = [];
    const gameMsgs = [];
    presB.on("message", (d) => { try { presMsgs.push(JSON.parse(d.toString())); } catch {} });
    gameWsB.on("message", (d) => { try { gameMsgs.push(JSON.parse(d.toString())); } catch {} });
    await Promise.all([
      new Promise((r) => presB.once("open", r)),
      new Promise((r) => gameWsB.once("open", r)),
    ]);

    const sendSingle = await request("/api/letter", "POST", { to: `@${letterUserB}`, text: "Realtime hello!" }, token);
    assert.equal(sendSingle.status, 200);
    assert.equal(sendSingle.body.ok, true);
    presB.send(JSON.stringify({ t: "state", state: "solo", region: "world:kanto" }));
    gameWsB.send(JSON.stringify({ t: "wild", op: "seek", species: [10, 13] }));
    await new Promise((r) => setTimeout(r, 150));
    assert.ok(presMsgs.some((m) => m.t === "letter"), "Presence socket should receive realtime letter push");
    assert.ok(presMsgs.some((m) => m.t === "stalls" && m.place === "world:kanto" && Array.isArray(m.list)), "Presence state should trigger stalls sync");
    assert.ok(gameMsgs.some((m) => m.t === "welcome" && m.v === 7 && m.cap === 120), "Welcome should include client parity fields");
    assert.ok(gameMsgs.some((m) => m.t === "wild" && m.op === "chain" && Array.isArray(m.links)), "Wild seek should reply with wild chain");
    assert.ok(gameMsgs.some((m) => m.t === "letter"), "World WS should also receive realtime letter push");

    const beforeClaimLen = gameMsgs.length;
    gameWsB.send(JSON.stringify({ t: "claim", rev: 1 }));
    await new Promise((r) => setTimeout(r, 150));
    assert.ok(gameMsgs.slice(beforeClaimLen).some((m) => m.t === "settled" && m.why === "claim"));
    assert.equal(gameMsgs.slice(beforeClaimLen).filter((m) => m.t === "letter" || m.t === "mail").length, 0);

    const fetched1 = await request("/api/letters", "GET", undefined, letterTokenB);
    assert.equal(fetched1.status, 200);
    assert.equal(fetched1.body.letters.length, 1);
    assert.equal(fetched1.body.letters[0].text, "Realtime hello!");

    const fetched2 = await request("/api/letters", "GET", undefined, letterTokenB);
    assert.equal(fetched2.status, 200);
    assert.equal(fetched2.body.letters.length, 0, "Fetched letters must be drained so login/poll never re-notifies");

    const sendGroup = await request("/api/letter", "POST", { to: [letterUserB], text: "Group hello!" }, token);
    assert.equal(sendGroup.status, 200);
    const fetchedGroup = await request("/api/letters", "GET", undefined, letterTokenB);
    assert.equal(fetchedGroup.body.letters.length, 1);
    assert.ok(Array.isArray(fetchedGroup.body.letters[0].grp) && fetchedGroup.body.letters[0].grp.includes(letterUserB.toLowerCase()));

    const sendByChar = await request("/api/letter", "POST", { to: "LetterBuddy", text: "Char lookup hello!" }, token);
    assert.equal(sendByChar.status, 200);
    const fetchedByChar = await request("/api/letters", "GET", undefined, letterTokenB);
    assert.equal(fetchedByChar.body.letters.length, 1);
    assert.equal(fetchedByChar.body.letters[0].text, "Char lookup hello!");

    // Real PC settled ops (hold, nick, mark, lock, stow, unstow, move/release) + Mart ask/save sync + Vendor Permit + cross handoff
    await request(`/api/save?char=${letterCharB.body.id}`, "PUT", {
      slot: "MAIN",
      data: {
        progress: { money: 20000, bank: 0 },
        bag: { oranBerry: 2, pokeBall: 1 },
        party: [{ uid: "mon-1", national: 4, level: 5, hp: 0.2, status: 1, injuries: 2 }, { uid: "mon-2", national: 25, level: 5, item: "oranBerry" }],
        box: [{ uid: "mon-3", national: 1, level: 5, pc: 0 }],
      },
    }, letterTokenB);
    const beforePcLen = gameMsgs.length;
    gameWsB.send(JSON.stringify({ t: "pc", id: "pc-1", op: "hold", uid: "mon-1", item: "oranBerry" }));
    gameWsB.send(JSON.stringify({ t: "pc", id: "pc-2", op: "nick", uid: "mon-1", nick: "Blaze" }));
    gameWsB.send(JSON.stringify({ t: "pc", id: "pc-3", op: "stow", item: "pokeBall", n: 1 }));
    gameWsB.send(JSON.stringify({ t: "pc", id: "pc-4", op: "unstow", item: "pokeBall", n: 1 }));
    gameWsB.send(JSON.stringify({ t: "pc", id: "pc-5", op: "move", moves: [{ uid: "mon-2", to: "gone" }] }));
    gameWsB.send(JSON.stringify({ t: "mart", op: "visit", mart: "viridian-poke-mart", ask: 41 }));
    gameWsB.send(JSON.stringify({ t: "mart", op: "buy", item: "pokeBall", n: 2, ask: 42 }));
    gameWsB.send(JSON.stringify({ t: "mart", op: "buy", item: "pokeBall", n: 999, ask: 43 }));
    gameWsB.send(JSON.stringify({ t: "mart", op: "sell", item: "pokeBall", n: 1, ask: 44 }));
    gameWsB.send(JSON.stringify({ t: "mart", op: "buy", mart: "viridian-poke-mart", item: "vendorPermit", n: 1, ask: 45 }));
    gameWsB.send(JSON.stringify({ t: "mart", op: "buy", mart: "viridian-poke-mart", item: "pokeBall", n: 10, ask: 46 }));
    gameWsB.send(JSON.stringify({ t: "mart", op: "buy", mart: "viridian-poke-mart", item: "maxRevive", n: 1, ask: 47 }));
    gameWsB.send(JSON.stringify({ t: "mart", op: "visit", mart: "viridian-poke-mart", ask: 48 }));
    gameWsB.send(JSON.stringify({ t: "errand", op: "start", quest: "oaks-parcel" }));
    gameWsB.send(JSON.stringify({ t: "marks", add: [["open.kanto.trough-pump", 0]] }));
    gameWsB.send(JSON.stringify({ t: "cross", to: "world:cave-secret-bases" }));
    gameWsB.send(JSON.stringify({ t: "fa", c: [[9, 0, 14, 0, 1]] }));
    await new Promise((r) => setTimeout(r, 150));
    const syncMsgs = gameMsgs.slice(beforePcLen);
    assert.ok(syncMsgs.some((m) => m.t === "settled" && m.why === "pc hold" && m.delta?.mons?.[0]?.item === "oranBerry" && m.delta?.items?.oranBerry === -1));
    assert.ok(syncMsgs.some((m) => m.t === "settled" && m.why === "pc nick" && m.delta?.mons?.[0]?.nick === "Blaze"));
    assert.ok(syncMsgs.some((m) => m.t === "settled" && m.why === "pc stow" && m.delta?.pc?.pokeBall === 1 && m.delta?.items?.pokeBall === -1));
    assert.ok(syncMsgs.some((m) => m.t === "settled" && m.why === "pc unstow" && m.delta?.pc?.pokeBall === -1 && m.delta?.items?.pokeBall === 1));
    assert.ok(syncMsgs.some((m) => m.t === "settled" && m.why === "pc move" && m.delta?.moves?.[0]?.to === "gone" && m.delta?.items?.oranBerry === 1));
    assert.ok(syncMsgs.some((m) => m.t === "mart" && m.op === "seen" && m.ask === 41 && Array.isArray(m.permit) && m.permit[0] === "Viridian City" && m.permit[1] === 5000 && m.patrons?.town === "Viridian City"));
    assert.ok(syncMsgs.some((m) => m.t === "mart" && m.op === "bought" && m.ask === 42 && m.money === -200 && Array.isArray(m.gifts)));
    assert.ok(syncMsgs.some((m) => m.t === "mart" && m.op === "sold" && m.ask === 44 && m.money === 50 && Array.isArray(m.gifts)));
    assert.ok(syncMsgs.some((m) => m.t === "mart" && m.op === "bought" && m.ask === 45 && m.item === "vendorPermit" && m.money === -5000));
    assert.ok(syncMsgs.some((m) => m.t === "settled" && m.why === "bought Vendor Permit" && Array.isArray(m.delta?.permitWait) && m.delta.permitWait[0] === "world:kanto|Viridian City"));
    assert.ok(syncMsgs.some((m) => m.t === "mart" && m.op === "bought" && m.ask === 46 && m.item === "pokeBall" && m.money === -1000 && m.gifts?.[0]?.[0] === "premierBall" && m.gifts?.[0]?.[1] === 1));
    assert.ok(syncMsgs.some((m) => m.t === "mart" && m.op === "bought" && m.ask === 47 && m.item === "maxRevive" && m.money === -4000));
    assert.ok(syncMsgs.some((m) => m.t === "mart" && m.op === "seen" && m.ask === 48 && m.permit?.[5] === 1));
    assert.ok(syncMsgs.some((m) => m.t === "mart" && m.op === "no" && m.why === "money" && m.ask === 43));
    assert.ok(syncMsgs.some((m) => m.t === "errand" && m.op === "done" && m.of === "start" && m.quest === "oaks-parcel" && typeof m.since === "number"));
    assert.ok(syncMsgs.some((m) => m.t === "hand" && m.to === "world:cave-secret-bases"));
    assert.ok(syncMsgs.some((m) => m.t === "y" && m.a === 9));
    assert.ok(syncMsgs.some((m) => m.t === "settled" && m.why === "a fight" && m.delta?.mons?.some((x) => x.uid === "mon-1" && x.hp === 1 && x.status === 0 && x.injuries === 0)));
    assert.ok(syncMsgs.some((m) => m.t === "held" && m.h?.[0]?.uid === "mon-1" && m.h?.[0]?.hp === 1));
    const syncedSave = await request(`/api/save?char=${letterCharB.body.id}`, "GET", undefined, letterTokenB);
    assert.equal(syncedSave.body.data.progress.money, 9850);
    assert.equal(syncedSave.body.data.bag.oranBerry, 2);
    assert.equal(syncedSave.body.data.bag.pokeBall, 12);
    assert.equal(syncedSave.body.data.bag.premierBall, 1);
    assert.equal(syncedSave.body.data.bag.maxRevive, 1);
    assert.deepEqual(syncedSave.body.data.progress.market.permitWait["world:kanto|Viridian City"], [0]);
    assert.equal(syncedSave.body.data.party[0].nick, "Blaze");
    assert.equal(syncedSave.body.data.party[0].hp, 1);
    assert.equal(syncedSave.body.data.party[0].status, 0);
    assert.equal(syncedSave.body.data.party[0].injuries, 0);

    presB.close();
    gameWsB.close();
  }

  // Maintenance mode page & 503 gate verification
  fs.mkdirSync(path.join(tempDir, "maintenance"), { recursive: true });
  fs.writeFileSync(path.join(tempDir, "maintenance", "workshop.jpg"), "fakejpg");
  fs.writeFileSync(path.join(tempDir, "index.html"), "<html><body>OK</body></html>");
  const previewRes = await fetch(`${origin}/maintenance`);
  assert.equal(previewRes.status, 200);
  const previewHtml = await previewRes.text();
  assert.match(previewHtml, /Pokemon Forever/);
  assert.match(previewHtml, /\/maintenance\/workshop\.jpg/);
  assert.match(previewHtml, /fallback-svg/);

  const maintEnable = await request("/api/maintenance", "POST", {
    active: true,
    step: "1/3 · Kliens frissítése...",
    progress: 40,
  }, token);
  assert.equal(maintEnable.status, 200);
  assert.equal(maintEnable.body.active, true);

  const blockedRoot = await fetch(`${origin}/`, { headers: { accept: "text/html" } });
  assert.equal(blockedRoot.status, 503);
  assert.match(blockedRoot.headers.get("content-type") || "", /text\/html/);
  assert.match(blockedRoot.headers.get("cache-control") || "", /no-store/);
  const blockedRootHtml = await blockedRoot.text();
  assert.match(blockedRootHtml, /1\/3 · Kliens frissítése\.\.\./);

  const blockedAsset = await fetch(`${origin}/assets/game.js`);
  assert.equal(blockedAsset.status, 503);
  assert.equal((await blockedAsset.json()).error, "maintenance");

  const allowedImg = await fetch(`${origin}/maintenance/workshop.jpg`);
  assert.equal(allowedImg.status, 200);

  const maintStats = await request("/api/stats");
  assert.equal(maintStats.status, 200);
  assert.equal(maintStats.body.status, "maintenance");
  assert.equal(maintStats.body.closed, true);
  assert.equal(maintStats.body.maintenance.active, true);

  await new Promise((resolve) => {
    const wsBlocked = new WebSocket(`${origin.replace(/^http/, "ws")}/ws?region=world-kanto&n=0`);
    wsBlocked.on("unexpected-response", (_req, res) => {
      assert.equal(res.statusCode, 503);
      res.resume();
      resolve();
    });
    wsBlocked.on("error", () => resolve());
  });

  const maintDisable = await request("/api/maintenance", "POST", { active: false }, token);
  assert.equal(maintDisable.status, 200);
  assert.equal(maintDisable.body.active, false);

  const resumedRoot = await fetch(`${origin}/`, { headers: { accept: "text/html" } });
  assert.equal(resumedRoot.status, 200);
  const resumedStats = await request("/api/stats");
  assert.equal(resumedStats.body.status, "on");
  assert.equal(resumedStats.body.closed, false);

  console.log("Client HTTP API contract checks passed.");
} finally {
  if (wss) {
    for (const client of wss.clients) client.terminate();
    await new Promise((resolve) => wss.close(resolve));
  }
  if (server?.listening) {
    const closed = new Promise((resolve) => server.close(resolve));
    server.closeAllConnections?.();
    await closed;
  }
  sqlite?.close();
  process.chdir(previousCwd);
  fs.rmSync(tempDir, { recursive: true, force: true });
}