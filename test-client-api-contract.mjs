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
  const { users } = await import(new URL("./server/state.js", import.meta.url));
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
  const username = registered.body.user.toLowerCase();
  assert.equal((await request("/api/seat", "POST", { server: "am" })).status, 401);
  const seat = await request("/api/seat", "POST", { server: "am" }, token);
  assert.equal(seat.status, 200);
  assert.deepEqual(seat.body, { ok: true });
  assert.equal((await request("/api/seat", "POST", {}, token)).status, 400);
  users.set(username, { ...users.get(username), roles: ["admin"] });

  assert.deepEqual((await request("/api/leaders")).body.groups, []);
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
  assert.equal((await request(`/api/save?char=${charId}`, "PUT", { data: { party: [], box: [], progress: { money: 10 } } }, token)).status, 200);
  assert.equal((await request("/api/staff/players", "GET", undefined, token)).body.players.length, 1);
  assert.equal((await request(`/api/staff/profile?account=${username}`, "GET", undefined, token)).body.characters[0].id, charId);
  assert.equal((await request(`/api/staff/save?char=${charId}`, "GET", undefined, token)).body.save.data.progress.money, 10);
  assert.equal((await request("/api/staff/give", "POST", { char: charId, money: 5, items: { pokeBall: 2 } }, token)).status, 200);
  assert.equal((await request(`/api/staff/economy?char=${charId}`, "PUT", { money: 99 }, token)).body.economy.money, 99);
  assert.equal((await request("/api/staff/rp", "POST", { account: username, delta: 5 }, token)).body.rp, 105);
  assert.ok(Array.isArray((await request("/api/staff/reports", "GET", undefined, token)).body.reports));
  assert.ok(Array.isArray((await request("/api/staff/log", "GET", undefined, token)).body.entries));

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