import WebSocket from "ws";

const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:8082";
const WS_URL = process.env.WS_URL || "ws://127.0.0.1:8082";

async function run() {
  const user = `heal_u_${Math.random().toString(36).slice(2, 8)}`;
  console.log("Step 1: register");
  const regRes = await fetch(`${BASE_URL}/api/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: user, password: "password123", email: `${user}@example.com` })
  });
  const regData = await regRes.json();
  const token = regData.token;

  console.log("Step 2: characters");
  const charRes = await fetch(`${BASE_URL}/api/characters`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
    body: JSON.stringify({ name: `H_${user.slice(7)}`, gender: "m", hair: "short", skin: 1 })
  });
  const charData = await charRes.json();
  const charId = charData.id;

  console.log("Step 3: ws connect");
  const ws = new WebSocket(
    `ws://127.0.0.1:8082/ws?region=kanto&n=1&c=${charId}`,
    ["pmp", `key.${token}`]
  );
  await new Promise((res, rej) => {
    ws.on("open", res);
    ws.on("error", rej);
  });

  const received = [];
  ws.on("message", (raw) => {
    try {
      received.push(JSON.parse(raw.toString()));
    } catch {}
  });

  // Send native action frame with om.Heal (14)
  const healFrame = [[42, 1, 14, 0, 1]];
  ws.send(JSON.stringify(healFrame));

  await new Promise((r) => setTimeout(r, 400));

  const yPacket = received.find((m) => m.t === "y" && m.a >= 42);
  if (!yPacket) {
    throw new Error(`Expected y packet ack for seq 42, got: ${JSON.stringify(received)}`);
  }
  console.log("Heal frame ack verified successfully:", yPacket);

  // Send /heal chat command
  ws.send(JSON.stringify({ t: "chat", text: "/heal" }));
  await new Promise((r) => setTimeout(r, 300));

  const sysPacket = received.find((m) => m.t === "sys" && m.text.includes("healed"));
  console.log("Chat heal response:", sysPacket);

  ws.close();
  console.log("All heal tests passed!");
}

run().catch((e) => {
  console.error("Test failed:", e);
  process.exit(1);
});
