import WebSocket from "ws";
import assert from "assert";

const port = 8086;
process.env.PORT = String(port);

const baseUrl = `http://127.0.0.1:${port}`;
const wsUrl = `ws://127.0.0.1:${port}/ws?region=world-kanto&n=1`;

// Spawn server
const { spawn } = await import("child_process");
const serverProc = spawn("node", ["server.js"], {
  env: { ...process.env, PORT: String(port) },
  stdio: "inherit",
});

try {
  // Wait for server to be ready
  for (let i = 0; i < 20; i++) {
    try {
      const res = await fetch(`${baseUrl}/api/stats`);
      if (res.ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }

  console.log("Server ready on port", port);

  async function post(path, body, token) {
    const res = await fetch(`${baseUrl}${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: await res.json() };
  }

  async function get(path, token) {
    const res = await fetch(`${baseUrl}${path}`, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
    return { status: res.status, body: await res.json() };
  }

  // 1. Create two test accounts & characters
  const sfx = Math.random().toString(36).slice(2, 8);
  const u1 = "guser1_" + sfx;
  const u2 = "guser2_" + sfx;

  const reg1 = await post("/api/register", { username: u1, password: "Password123!" });
  assert.strictEqual(reg1.status, 200);
  const tok1 = reg1.body.token;

  const c1Res = await post("/api/characters", { name: "LeaderChar" }, tok1);
  const char1 = c1Res.body;

  const reg2 = await post("/api/register", { username: u2, password: "Password123!" });
  assert.strictEqual(reg2.status, 200);
  const tok2 = reg2.body.token;

  const c2Res = await post("/api/characters", { name: "MemberChar" }, tok2);
  const char2 = c2Res.body;

  console.log("Created users & characters:", char1.name, char2.name);

  // 2. Test GET /api/guild when not in guild
  const g1Before = await get(`/api/guild?char=${char1.id}`, tok1);
  assert.strictEqual(g1Before.status, 200);
  assert.strictEqual(g1Before.body.guild, null);
  assert(Array.isArray(g1Before.body.invites), "invites must be an array");
  assert.strictEqual(g1Before.body.invites.length, 0);
  console.log("OK: GET /api/guild for non-guild character returns guild: null and invites: []");

  // 3. Connect WebSockets for both players
  function createClient(token, char) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(
        `ws://127.0.0.1:${port}/ws?region=world-kanto&n=1&c=${char.id}`,
        ["pmp", `key.${token}`],
      );
      const incoming = [];
      const listeners = [];
      ws.on("message", (data) => {
        const text = data.toString();
        try {
          const msg = JSON.parse(text);
          incoming.push(msg);
          if (msg.t === "welcome") {
            ws.send(JSON.stringify({
              t: "join", v: 6, place: "world-kanto", look: null,
              party: null, a: [1, 2, 3, 4, 5], m: null, fr: 1,
            }));
          }
          for (const l of [...listeners]) l(msg);
        } catch {}
      });
      ws.on("error", reject);

      const waitFor = (predicate, timeout = 3000) => {
        return new Promise((res, rej) => {
          for (const m of incoming) {
            if (predicate(m)) return res(m);
          }
          const t = setTimeout(() => rej(new Error(`Timeout waiting for message: predicate not matched. Incoming: ${JSON.stringify(incoming)}`)), timeout);
          const l = (m) => {
            if (predicate(m)) {
              clearTimeout(t);
              const idx = listeners.indexOf(l);
              if (idx !== -1) listeners.splice(idx, 1);
              res(m);
            }
          };
          listeners.push(l);
        });
      };

      waitFor((m) => m.t === "welcome")
        .then(() => new Promise((r) => setTimeout(r, 100)))
        .then(() => resolve({ ws, waitFor, incoming }));
    });
  }

  const p1 = await createClient(tok1, char1);
  const p2 = await createClient(tok2, char2);
  console.log("Both players connected to WebSocket");

  // 4. Player 1 creates guild via /guild create
  const guildName = "Guild_" + sfx;
  p1.ws.send(JSON.stringify({ t: "chat", text: `/guild create ${guildName}` }));
  const createAck = await p1.waitFor((m) => m.t === "sys" && m.text.includes("founded the guild"));
  assert(createAck.text.includes(guildName));
  console.log("OK: /guild create works:", createAck.text);

  // 5. Verify GET /api/guild reflects guild leadership
  const g1After = await get(`/api/guild?char=${char1.id}`, tok1);
  assert.strictEqual(g1After.status, 200);
  assert.strictEqual(g1After.body.guild.name, guildName);
  assert.strictEqual(g1After.body.guild.leads, true);
  assert(Array.isArray(g1After.body.members));
  assert.strictEqual(g1After.body.members.length, 1);
  assert.strictEqual(g1After.body.members[0].name, "LeaderChar");
  assert.strictEqual(g1After.body.members[0].leader, true);
  console.log("OK: GET /api/guild returns properly formatted guild and members object");

  // 6. Player 1 invites Player 2
  p1.ws.send(JSON.stringify({ t: "chat", text: `/guild invite MemberChar` }));
  const p1InvAck = await p1.waitFor((m) => m.t === "sys" && m.text.includes("Invited MemberChar"));
  const p2InvRecv = await p2.waitFor((m) => m.t === "sys" && m.text.includes("invited you to join"));
  assert(p1InvAck);
  assert(p2InvRecv);
  console.log("OK: /guild invite notified both inviter and invitee");

  // 7. Check Player 2 invites via GET /api/guild
  const g2Before = await get(`/api/guild?char=${char2.id}`, tok2);
  assert.strictEqual(g2Before.body.guild, null);
  assert.strictEqual(g2Before.body.invites.length, 1);
  assert.strictEqual(g2Before.body.invites[0].name, guildName);
  assert.strictEqual(g2Before.body.invites[0].by, "LeaderChar");
  console.log("OK: Player 2 sees pending guild invite in /api/guild");

  // 8. Player 2 joins guild via /guild join
  p2.ws.send(JSON.stringify({ t: "chat", text: `/guild join ${guildName}` }));
  const p2JoinAck = await p2.waitFor((m) => m.t === "sys" && m.text.includes("You joined"));
  const p1JoinNotif = await p1.waitFor((m) => m.t === "sys" && m.text.includes("joined the guild"));
  assert(p2JoinAck);
  assert(p1JoinNotif);
  console.log("OK: /guild join succeeded and notified members");

  // 9. Verify members list contains both players
  const g1WithMember = await get(`/api/guild?char=${char1.id}`, tok1);
  assert.strictEqual(g1WithMember.body.members.length, 2);
  console.log("OK: /api/guild members list contains 2 members");

  // 10. Guild chat broadcast test
  p2.ws.send(JSON.stringify({ t: "chat", text: "/guild Hello fellow guild members!" }));
  const guildChatMsg = await p1.waitFor((m) => m.t === "chat" && m.ch === "u" && m.text.includes("Hello fellow"));
  assert.strictEqual(guildChatMsg.name, "MemberChar");
  assert.strictEqual(guildChatMsg.ch, "u");
  console.log("OK: Guild chat broadcast received on channel 'u'");

  // 11. Player 2 leaves guild
  p2.ws.send(JSON.stringify({ t: "chat", text: "/guild leave" }));
  const p2LeaveAck = await p2.waitFor((m) => m.t === "sys" && m.text.includes("You left"));
  const p1LeaveNotif = await p1.waitFor((m) => m.t === "sys" && m.text.includes("left the guild"));
  assert(p2LeaveAck);
  assert(p1LeaveNotif);
  console.log("OK: /guild leave works and notifies guild members");

  // 12. Mask kits test (Ame.looks filter error prevention)
  p1.ws.send(JSON.stringify({ t: "mask", op: "kits" }));
  const maskKitsMsg = await p1.waitFor((m) => m.t === "mask" && m.op === "kits");
  assert(Array.isArray(maskKitsMsg.list), "mask kits list must be an array");
  console.log("OK: Mask kits response returns valid array list");

  // 13. Quest state verification (epicState tuple format test)
  p1.ws.send(JSON.stringify({ t: "quest", op: "state" }));
  const questStateMsg = await p1.waitFor((m) => m.t === "quest" && m.op === "state");
  assert(Array.isArray(questStateMsg.list), "quest list must be an array");
  for (const item of questStateMsg.list) {
    assert(Array.isArray(item), "each quest item must be an array tuple [quest, stage, chose, parts, lv]");
  }
  assert(Array.isArray(questStateMsg.unlocks), "quest unlocks must be an array");
  for (const u of questStateMsg.unlocks) {
    assert(Array.isArray(u), "each unlock item must be an array tuple [category, value]");
  }
  console.log("OK: Quest state response verified with valid tuple formats");

  p1.ws.close();
  p2.ws.close();

  console.log("\n=== ALL GUILD TESTS PASSED SUCCESSFULLY! ===");
} finally {
  serverProc.kill("SIGTERM");
}
