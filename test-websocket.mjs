import WebSocket from "ws";

const reg = await fetch("http://127.0.0.1:8080/api/register", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ username: `ws_test_${Date.now()}`, password: "secret123" }),
});
const session = await reg.json();

const charRes = await fetch("http://127.0.0.1:8080/api/characters", {
  method: "POST",
  headers: { "content-type": "application/json", authorization: `Bearer ${session.token}` },
  body: JSON.stringify({ name: "Misty" }),
});
const char = await charRes.json();

const ws = new WebSocket(
  `ws://127.0.0.1:8080/ws?region=world-kanto&n=0&c=${char.id}`,
  ["pmp", `key.${session.token}`],
);

ws.on("message", (raw) => {
  const text = raw.toString();
  console.log(text);
  try {
    const message = JSON.parse(text);
    if (message.t === "welcome") {
      ws.send(JSON.stringify({
        t: "join", v: 6, place: "world-kanto", look: null,
        party: null, a: [1, 2, 3, 4, 5], m: null, fr: 1,
      }));
      setTimeout(() => ws.send("ping"), 100);
      setTimeout(() => ws.close(), 500);
    }
  } catch {}
});
ws.on("close", () => process.exit(0));
setTimeout(() => process.exit(2), 3000);
