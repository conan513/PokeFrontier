import WebSocket from "ws";

const origin = "http://127.0.0.1:8082";

async function register(name) {
  const suffix = Math.random().toString(36).slice(2, 8);
  const reg = await fetch(`${origin}/api/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: `${name}_${suffix}`, password: "Capture123!" }),
  });
  const session = await reg.json();
  const charRes = await fetch(`${origin}/api/characters`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${session.token}` },
    body: JSON.stringify({ name }),
  });
  const char = await charRes.json();
  return { session, char };
}

function connect(account, region = "ride:air-violet-olivine") {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(
      `ws://127.0.0.1:8082/ws?region=${encodeURIComponent(region)}&n=1&c=${account.char.id}`,
      ["pmp", `key.${account.session.token}`],
    );
    const messages = [];
    ws.on("message", (raw) => {
      const text = raw.toString();
      if (text === "pong") messages.push({ t: "pong" });
      else {
        try { messages.push(JSON.parse(text)); } catch {}
      }
    });
    ws.on("open", () => resolve({ ws, messages }));
    ws.on("close", (code, reason) => messages.push({ t: "closed", code, reason: reason.toString() }));
    ws.on("error", (error) => { messages.push({ t: "error", message: error.message }); reject(error); });
  });
}

const first = await register("Aster");
const second = await register("Moss");
const a = await connect(first);
const b = await connect(second);

await new Promise((resolve) => setTimeout(resolve, 100));
a.ws.send(JSON.stringify({
  t: "join", v: 6, place: "ride:air-violet-olivine:973546456",
  look: { body: "ben", height: 0 }, party: [], a: [42.5, 33.1, 0, 0, 0], m: null, fr: 1,
}));
b.ws.send(JSON.stringify({
  t: "join", v: 6, place: "ride:air-violet-olivine:973546456",
  look: { body: "ben", height: 0 }, party: [], a: [43.5, 33.1, 0, 0, 0], m: null, fr: 1,
}));
await new Promise((resolve) => setTimeout(resolve, 100));
a.ws.send(JSON.stringify({ t: "s", a: [42.5, 33.1, 0, 0, 0], m: null, ts: 72005, v: [0, 0] }));
 a.ws.send(JSON.stringify({ t: "pvp", p: { m: [2, 5, 57, 57], tr: [57, 57] } }));
await new Promise((resolve) => setTimeout(resolve, 100));
a.ws.send("ping");
await new Promise((resolve) => setTimeout(resolve, 100));

console.log(JSON.stringify({
  aAll: a.messages,
  bAll: b.messages,
  aWelcome: a.messages.find((x) => x.t === "welcome"),
  bWelcome: b.messages.find((x) => x.t === "welcome"),
  bReceivedRoster: b.messages.filter((x) => x.t === "roster"),
  bReceivedState: b.messages.filter((x) => x.t === "s"),
  bReceivedPvp: b.messages.filter((x) => x.t === "pvp"),
  aPing: a.messages.find((x) => x.t === "pong"),
}, null, 2));

if (!b.messages.some((x) => x.t === "pvp" && x.id === a.messages.find((m) => m.t === "welcome")?.you)) {
  throw new Error("PVP frame was not relayed with the sender id");
}
if (a.messages.some((x) => x.t === "err" && String(x.err).includes("combat prototype"))) {
  throw new Error("obsolete combat prototype error was sent");
}

a.ws.close();
b.ws.close();
