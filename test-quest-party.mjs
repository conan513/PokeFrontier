const origin = "http://127.0.0.1:8082";
const suffix = Math.random().toString(36).slice(2, 8);
const reg = await fetch(origin + "/api/register", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ username: "q_" + suffix, password: "Quest123!" }),
});
const session = await reg.json();
const charRes = await fetch(origin + "/api/characters", {
  method: "POST",
  headers: { "content-type": "application/json", authorization: "Bearer " + session.token },
  body: JSON.stringify({ name: "Quest" }),
});
const char = await charRes.json();
const headers = { authorization: "Bearer " + session.token, "content-type": "application/json" }; 
await fetch(origin + "/api/quests?char=" + char.id, {
  method: "PUT", headers,
  body: JSON.stringify({ quests: [{ id: "lost-on-quarry-road", step: 1 }], npc: { banri: { talked: true } } }),
});
await fetch(origin + "/api/party?char=" + char.id, {
  method: "PUT", headers,
  body: JSON.stringify({ members: [char.id] }),
});
const quests = await (await fetch(origin + "/api/quests?char=" + char.id, { headers })).json();
const party = await (await fetch(origin + "/api/party?char=" + char.id, { headers })).json();
console.log(JSON.stringify({ quests, party }, null, 2));
