import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pokefrontier-api-contract-"));
const previousCwd = process.cwd();
process.chdir(tempDir);

let server;
try {
  const { requestListener } = await import(new URL("./server/routes/index.js", import.meta.url));
  const { mailQueue, rooms, sqlite, staffBoard, staffServerCaps, users, characters, saves, charQuests, charFactions, guilds } =
    await import(new URL("./server/state.js", import.meta.url));
  const { presenceSockets } = await import(new URL("./server/rooms.js", import.meta.url));
  const { handleWebSocketMessage } = await import(new URL("./server/ws/handlers.js", import.meta.url));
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

  const registered = await request("/api/register", "POST", {
    username: `contract_${Date.now()}`,
    password: "Contract123!",
  });
  assert.equal(registered.status, 200);
  const token = registered.body.token;
  assert.equal(sqlite.get("tokens")?.[token]?.username, registered.body.user);
  fs.mkdirSync(path.join(tempDir, "assets"), { recursive: true });
  fs.writeFileSync(path.join(tempDir, "assets", "test-font.woff2"), "wOF2");
  const woff2Response = await fetch(`${origin}/assets/test-font.woff2`);
  assert.equal(woff2Response.status, 200);
  assert.equal(woff2Response.headers.get("content-type"), "font/woff2");
  const username = registered.body.user.toLowerCase();
  assert.equal((await request("/api/seat", "POST", { server: "am" })).status, 401);
  const seat = await request("/api/seat", "POST", { server: "am" }, token);
  assert.equal(seat.status, 200);
  assert.deepEqual(seat.body, { ok: true });
  assert.equal((await request("/api/seat", "POST", {}, token)).status, 400);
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

  await request("/api/world/edits?region=contract-region", "PUT", { region: "contract-region", rows: [["tile", 1]] });
  const backup = await request("/api/staff/map-backups", "POST", { source: "contract-region" }, token);
  assert.equal(backup.status, 200);
  assert.equal((await request("/api/staff/map-backups?source=contract-region", "GET", undefined, token)).body.backups.length, 1);
  assert.equal((await request("/api/staff/map-backups", "POST", { restore: backup.body.id }, token)).status, 200);

  await request("/api/mod/ban", "POST", { user: username, days: 1 }, token);
  assert.equal((await request("/api/mod/bans", "GET", undefined, token)).body.bans.length, 1);
  assert.equal((await request(`/api/mod/ban?user=${username}`, "DELETE", undefined, token)).status, 200);
  assert.equal((await request("/api/mod/bans", "GET", undefined, token)).body.bans.length, 0);

  assert.equal((await request("/api/unknown-client-route")).status, 404);
  console.log("Client HTTP API contract checks passed.");
} finally {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  process.chdir(previousCwd);
  fs.rmSync(tempDir, { recursive: true, force: true });
}