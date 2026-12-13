import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocket } from "ws";
import { createWireMemory, decodeWireMessage } from "./server/ws/wire.js";

const repoRoot = path.dirname(fileURLToPath(import.meta.url));
const serverScript = path.join(repoRoot, "server.js");
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "pokefrontier-reconnect-"));

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close((error) => error ? reject(error) : resolve(port));
    });
  });
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function startServer(port) {
  const env = { ...process.env, HOST: "127.0.0.1", PORT: String(port), TLS_CERT: "", TLS_KEY: "" };
  const child = spawn(process.execPath, [serverScript], {
    cwd: dataDir,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.setEncoding("utf8").on("data", (chunk) => { output += chunk; });
  child.stderr.setEncoding("utf8").on("data", (chunk) => { output += chunk; });
  child.getCapturedOutput = () => output;
  const origin = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 10_000;

  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`Test server exited during startup: ${output}`);
    try {
      const response = await fetch(`${origin}/api/me`, { signal: AbortSignal.timeout(500) });
      if (response.status === 401) return child;
    } catch { }
    await delay(50);
  }
  child.kill("SIGTERM");
  throw new Error(`Test server did not start in time: ${output}`);
}

async function stopServer(child) {
  if (!child || child.exitCode !== null) return;
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error("Test server did not stop after SIGTERM"));
    }, 5000);
    child.once("exit", (code, signal) => {
      clearTimeout(timeout);
      if (code !== 0) reject(new Error(`Test server exited unexpectedly (${code ?? signal})`));
      else resolve();
    });
    child.kill("SIGTERM");
  });
}

function nextMessage(ws, predicate) {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timeout);
      ws.off("message", onMessage);
      ws.off("close", onClose);
    };
    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error("Timed out waiting for the reconnect welcome"));
    }, 5000);
    const onMessage = (raw) => {
      let message;
      try { message = JSON.parse(raw.toString()); } catch { return; }
      if (!predicate(message)) return;
      cleanup();
      resolve(message);
    };
    const onClose = (code, reason) => {
      cleanup();
      reject(new Error(`World socket closed before welcome (${code}: ${reason.toString()})`));
    };
    ws.on("message", onMessage);
    ws.on("close", onClose);
    ws.once("error", (error) => {
      cleanup();
      reject(error);
    });
  });
}

async function connectWithJoinTicket(origin, token, charId) {
  const response = await fetch(`${origin}/api/join?region=world-kanto&n=1&c=${encodeURIComponent(charId)}`, {
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(response.status, 200, "the current world join target should be accepted");
  const join = await response.json();
  const address = new URL(join.at);
  address.searchParams.set("ticket", join.ticket);
  const ws = new WebSocket(address.href.replace(/^http:/, "ws:"), ["pmp"]);
  const welcome = nextMessage(ws, (message) => message.t === "welcome");
  await new Promise((resolve, reject) => {
    ws.once("open", resolve);
    ws.once("error", reject);
  });
  return { ws, welcome: await welcome };
}

async function connectWithInvalidToken(origin, charId) {
  const address = new URL(`/ws?region=world-kanto&n=1&c=${encodeURIComponent(charId)}`, origin);
  const ws = new WebSocket(address.href.replace(/^http:/, "ws:"), ["pmp", "key.invalid"]);
  const close = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Invalid world session was not rejected")), 5000);
    ws.once("close", (code, reason) => {
      clearTimeout(timeout);
      resolve({ code, reason: reason.toString() });
    });
    ws.once("error", reject);
  });
  return await close;
}

const port = await freePort();
const origin = `http://127.0.0.1:${port}`;
let child;
let socket;

try {
  child = await startServer(port);
  const registerResponse = await fetch(`${origin}/api/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: `Reconnect_${Date.now()}`, password: "Reconnect123!" }),
  });
  assert.equal(registerResponse.status, 200);
  const session = await registerResponse.json();
  const characterResponse = await fetch(`${origin}/api/characters`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${session.token}` },
    body: JSON.stringify({ name: "Restart Trainer" }),
  });
  assert.equal(characterResponse.status, 200);
  const character = await characterResponse.json();

  const rejected = await connectWithInvalidToken(origin, character.id);
  assert.deepEqual(rejected, { code: 4005, reason: "SignedOut" });

  const first = await connectWithJoinTicket(origin, session.token, character.id);
  socket = first.ws;
  assert.equal(first.welcome.user, session.user);
  assert.equal(first.welcome.char, character.id);
  const pendingStatsResponse = await fetch(`${origin}/api/stats`);
  assert.equal(pendingStatsResponse.status, 200);
  assert.equal((await pendingStatsResponse.json()).playing, 0, "a socket awaiting its world join must not count as a playing trainer");
  const pendingChannelsResponse = await fetch(`${origin}/api/channels?region=world-kanto`);
  assert.equal(pendingChannelsResponse.status, 200);
  assert.deepEqual((await pendingChannelsResponse.json()).channels, [{ n: 1, count: 0, fights: false }]);
  socket.send(JSON.stringify({ t: "join", place: "world-kanto" }));
  let liveStats;
  const joinDeadline = Date.now() + 5000;
  while (Date.now() < joinDeadline) {
    const liveStatsResponse = await fetch(`${origin}/api/stats`);
    assert.equal(liveStatsResponse.status, 200);
    liveStats = await liveStatsResponse.json();
    if (liveStats.playing === 1) break;
    await delay(25);
  }
  assert.equal(liveStats.playing, 1, "the live-player count should include a trainer after the world join");
  assert.equal(liveStats.servers.eu, 1, "the Europe server count should include a trainer after the world join");
  assert.match(child.getCapturedOutput(), /\[JOIN DEBUG\] issued join ticket/);
  assert.match(child.getCapturedOutput(), /\[WS CONNECT DEBUG\] world socket authenticated/);
  assert.match(child.getCapturedOutput(), /\[WS CONNECT DEBUG\] world join received/);
  assert.match(child.getCapturedOutput(), /\[CHANNELS DEBUG\] listed channels/);
  assert.ok(!child.getCapturedOutput().includes(session.token), "connection diagnostics must not log the session token");
  const liveChannelsResponse = await fetch(`${origin}/api/channels?region=world-kanto`);
  assert.equal(liveChannelsResponse.status, 200);
  assert.deepEqual((await liveChannelsResponse.json()).channels, [{ n: 1, count: 1, fights: false }]);

  const replacedSocketClosed = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Reconnecting did not replace the stale world socket")), 5000);
    socket.once("close", (code, reason) => {
      clearTimeout(timeout);
      resolve({ code, reason: reason.toString() });
    });
    socket.once("error", reject);
  });
  const reconnected = await connectWithJoinTicket(origin, session.token, character.id);
  assert.equal(reconnected.welcome.user, session.user);
  assert.deepEqual(await replacedSocketClosed, { code: 4000, reason: "TakenElsewhere" });
  socket = reconnected.ws;
  socket.send(JSON.stringify({ t: "join", place: "world-kanto" }));
  const reconnectDeadline = Date.now() + 5000;
  let reconnectedChannels;
  while (Date.now() < reconnectDeadline) {
    const response = await fetch(`${origin}/api/channels?region=world-kanto`);
    assert.equal(response.status, 200);
    reconnectedChannels = (await response.json()).channels;
    if (reconnectedChannels[0]?.count === 1) break;
    await delay(25);
  }
  assert.deepEqual(reconnectedChannels, [{ n: 1, count: 1, fights: false }]);

  const closePromise = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Server restart did not close the connected client")), 5000);
    socket.once("close", (code, reason) => {
      clearTimeout(timeout);
      resolve({ code, reason: reason.toString() });
    });
    socket.once("error", reject);
  });
  await stopServer(child);
  child = null;
  assert.deepEqual(await closePromise, { code: 1012, reason: "Service restart" });

  child = await startServer(port);
  const meResponse = await fetch(`${origin}/api/me`, {
    headers: { authorization: `Bearer ${session.token}` },
  });
  assert.equal(meResponse.status, 200, "the same account token should remain valid after restart");
  const me = await meResponse.json();
  assert.equal(me.user, session.user);
  assert.ok(me.characters.some((entry) => entry.id === character.id), "the same character should remain owned by the account");

  const second = await connectWithJoinTicket(origin, session.token, character.id);
  socket = second.ws;
  assert.equal(second.welcome.user, session.user);
  assert.equal(second.welcome.char, character.id);
  const wireMod = await import("./mods/_generated/assets/server-regions.js");
  const wireClientBytes = wireMod.qt({
    t: "join",
    v: 7,
    place: "world:kanto",
    a: [10.1234, -20.5678, 0, 1.5707963, -1],
    m: [25, 10.1234, -20.5678, 1.57, 0],
    lg: "hu",
  });
  const decodedJoin = decodeWireMessage(Buffer.from(wireClientBytes), createWireMemory());
  assert.equal(decodedJoin?.t, "join");
  assert.ok(Math.abs(decodedJoin.a[0] - 10.1234) < 1e-9, "big-endian float64 coordinates must decode accurately");
  assert.ok(Math.abs(decodedJoin.a[1] - (-20.5678)) < 1e-9, "negative float64 coordinates must decode accurately");
  assert.equal(decodedJoin.a[4], -1);
  // Test ARRAY_ZIGZAG diff in readDiff (11 -> 12 on element 1)
  const diffPacket = Buffer.from([230, 0, 225, 1, 0, 231, 2, 2, 0]);
  const diffMem = createWireMemory();
  diffMem.keyed.set(0, { t: [10, 11] });
  const decodedDiff = decodeWireMessage(diffPacket, diffMem);
  assert.deepEqual(decodedDiff, { t: [10, 12] });
  socket.send(Buffer.from(wireClientBytes));
  console.log("Account identity and world connection survived a server restart.");
} finally {
  if (socket && socket.readyState !== WebSocket.CLOSED) socket.terminate();
  await stopServer(child);
  fs.rmSync(dataDir, { recursive: true, force: true });
}
