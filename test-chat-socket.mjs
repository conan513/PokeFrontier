import assert from "node:assert/strict";
import http from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import { setupWebSocket } from "./server/ws/index.js";
import { characters, rooms, tokens, userBlocks } from "./server/state.js";
import { requestListener } from "./server/routes/index.js";
import { handleWebSocketMessage } from "./server/ws/handlers.js";

const suffix = `${Date.now()}_${Math.random().toString(36).slice(2)}`;
const tokenA = `chat_test_${suffix}_a`;
const tokenB = `chat_test_${suffix}_b`;
const usernameA = `ChatTesterA_${suffix}`;
const usernameB = `ChatTesterB_${suffix}`;
const charA = { id: `chat-char-a-${suffix}`, user: usernameA, name: "Chat Tester A" };
const charB = { id: `chat-char-b-${suffix}`, user: usernameB, name: "Chat Tester B" };
tokens.set(tokenA, { username: usernameA });
tokens.set(tokenB, { username: usernameB });
characters.set(charA.id, charA);
characters.set(charB.id, charB);

const server = http.createServer(requestListener);
const wss = new WebSocketServer({ noServer: true });
setupWebSocket(server, wss);
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const address = server.address();
const socketUrl = `ws://127.0.0.1:${address.port}/api/chat/socket?langs=am%2Chu`;

function connect(token) {
  return new WebSocket(socketUrl, ["pmp", `key.${token}`]);
}

function nextMessage(ws, predicate) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      ws.off("message", onMessage);
      reject(new Error("Timed out waiting for chat socket message"));
    }, 3000);
    const onMessage = (raw) => {
      const message = JSON.parse(raw.toString());
      if (!predicate(message)) return;
      clearTimeout(timeout);
      ws.off("message", onMessage);
      resolve(message);
    };
    ws.on("message", onMessage);
  });
}

let clientA;
let clientB;
let ticketClient;
let reusedTicketClient;
try {
  const unauthorizedJoin = await fetch(`http://127.0.0.1:${address.port}/api/join?to=chat`, {
    headers: { authorization: `Bearer invalid_${suffix}` },
  });
  assert.equal(unauthorizedJoin.status, 401);
  const unauthenticatedChatJoin = await fetch(`http://127.0.0.1:${address.port}/api/join?to=chat`);
  assert.equal(unauthenticatedChatJoin.status, 403);

  const joinResponse = await fetch(`http://127.0.0.1:${address.port}/api/join?to=chat&langs=am%2Chu`, {
    headers: { authorization: `Bearer ${tokenA}` },
  });
  assert.equal(joinResponse.status, 200);
  const join = await joinResponse.json();
  assert.equal(typeof join.at, "string");
  assert.equal(typeof join.ticket, "string");
  const ticketUrl = new URL(join.at);
  ticketUrl.searchParams.set("ticket", join.ticket);
  ticketClient = new WebSocket(ticketUrl.href.replace(/^http/, "ws"), ["pmp"]);
  const ticketLogPromise = nextMessage(ticketClient, (message) => message.t === "chatlog");
  await new Promise((resolve, reject) => {
    ticketClient.once("open", resolve);
    ticketClient.once("error", reject);
  });
  assert.deepEqual((await ticketLogPromise).lines, []);

  reusedTicketClient = new WebSocket(ticketUrl.href.replace(/^http/, "ws"), ["pmp"]);
  const reusedTicketClose = await new Promise((resolve, reject) => {
    reusedTicketClient.once("close", (code, reason) => resolve({ code, reason: reason.toString() }));
    reusedTicketClient.once("error", reject);
  });
  assert.equal(reusedTicketClose.code, 4005);
  assert.equal(reusedTicketClose.reason, "SignedOut");

  clientA = connect(tokenA);
  const firstLogPromise = nextMessage(clientA, (message) => message.t === "chatlog");
  await new Promise((resolve, reject) => {
    clientA.once("open", resolve);
    clientA.once("error", reject);
  });
  const initialLog = await firstLogPromise;
  assert.deepEqual(initialLog.lines, []);

  clientB = connect(tokenB);
  const secondLogPromise = nextMessage(clientB, (message) => message.t === "chatlog");
  await new Promise((resolve, reject) => {
    clientB.once("open", resolve);
    clientB.once("error", reject);
  });
  await secondLogPromise;

  const receivedA = nextMessage(clientA, (message) => message.t === "chat" && message.text === "Hello from A");
  const receivedB = nextMessage(clientB, (message) => message.t === "chat" && message.text === "Hello from A");
  clientA.send(JSON.stringify({ t: "say", text: "Hello from A" }));
  const [lineA, lineB] = await Promise.all([receivedA, receivedB]);
  assert.equal(lineA.me, true);
  assert.equal(lineB.me, undefined);
  assert.equal(lineB.name, charA.name);

  const blockedSenderMessages = [];
  const blockedTargetMessages = [];
  const blockedSenderId = "blocked-sender";
  const blockedTargetId = "blocked-target";
  const blockedRoom = new Map([
    [blockedSenderId, { id: blockedSenderId, char: charA, ws: { readyState: WebSocket.OPEN, send: (raw) => blockedSenderMessages.push(JSON.parse(raw)) } }],
    [blockedTargetId, { id: blockedTargetId, char: charB, ws: { readyState: WebSocket.OPEN, send: (raw) => blockedTargetMessages.push(JSON.parse(raw)) } }],
  ]);
  const blockedRoomKey = `block-test-${suffix}`;
  rooms.set(blockedRoomKey, blockedRoom);
  userBlocks.set(usernameB.toLowerCase(), [{ user: usernameA.toLowerCase() }]);
  const blockedContext = {
    ws: blockedRoom.get(blockedSenderId).ws,
    char: charA,
    account: { username: usernameA },
    id: blockedSenderId,
    charId: charA.id,
    currentRegion: "world-kanto",
    room: blockedRoom,
    channel: 1,
  };
  handleWebSocketMessage(blockedContext, { t: "chat", text: `/w @${usernameB} blocked whisper` });
  assert.ok(blockedSenderMessages.some((message) => message.t === "sys" && message.text.includes("does not accept messages")));
  assert.deepEqual(blockedTargetMessages, []);
  handleWebSocketMessage(blockedContext, { t: "invite", to: blockedTargetId, kind: "battle" });
  assert.ok(blockedSenderMessages.some((message) => message.t === "answer" && message.ok === false && message.kind === "battle"));
  assert.deepEqual(blockedTargetMessages, []);
  userBlocks.delete(usernameB.toLowerCase());
  rooms.delete(blockedRoomKey);

  const languageLineA = nextMessage(clientA, (message) => message.t === "chat" && message.lg === "hu");
  const languageLineB = nextMessage(clientB, (message) => message.t === "chat" && message.lg === "hu");
  clientA.send(JSON.stringify({ t: "say", text: "/l hu Szia" }));
  assert.equal((await languageLineA).text, "Szia");
  assert.equal((await languageLineB).ch, "l");

  const invalid = new WebSocket(socketUrl, ["pmp", `key.invalid_${suffix}`]);
  const invalidClose = await new Promise((resolve, reject) => {
    invalid.once("close", (code, reason) => resolve({ code, reason: reason.toString() }));
    invalid.once("error", reject);
  });
  assert.equal(invalidClose.code, 4005);
  assert.equal(invalidClose.reason, "SignedOut");
  console.log("Chat socket handshake, authenticated chat, language channels, and signed-out rejection passed.");
} finally {
  clientA?.close();
  clientB?.close();
  ticketClient?.close();
  reusedTicketClient?.close();
  await new Promise((resolve) => setTimeout(resolve, 20));
  tokens.delete(tokenA);
  tokens.delete(tokenB);
  characters.delete(charA.id);
  characters.delete(charB.id);
  userBlocks.delete(usernameA.toLowerCase());
  userBlocks.delete(usernameB.toLowerCase());
  rooms.delete(`block-test-${suffix}`);
  await new Promise((resolve) => wss.close(resolve));
  await new Promise((resolve) => server.close(resolve));
}
