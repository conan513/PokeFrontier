import fs from "node:fs";

const origin = "http://127.0.0.1:8082";
const username = `persist_${Math.random().toString(36).slice(2, 8)}`;

const reg = await fetch(`${origin}/api/register`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ username, password: "Capture123!" }),
});
const session = await reg.json();

const charRes = await fetch(`${origin}/api/characters`, {
  method: "POST",
  headers: { "content-type": "application/json", authorization: `Bearer ${session.token}` },
  body: JSON.stringify({ name: "Persist" }),
});
const char = await charRes.json();

const put = await fetch(`${origin}/api/save?char=${char.id}&slot=MAIN`, {
  method: "PUT",
  headers: { "content-type": "application/json", authorization: `Bearer ${session.token}` },
  body: JSON.stringify({ slot: "MAIN", baseRev: 0, savedAt: Date.now(), version: 1, data: { region: "world-kanto", clock: 42 } }),
});
const putJson = await put.json();

const get = await fetch(`${origin}/api/save?char=${char.id}&slot=MAIN`, {
  headers: { authorization: `Bearer ${session.token}` },
});
const getJson = await get.json();

console.log(JSON.stringify({
  registered: reg.ok,
  characterCreated: charRes.ok,
  saved: put.ok,
  revision: putJson.rev,
  loadedData: getJson.data,
}, null, 2));

for (const file of ["users.json", "characters.json", "saves.json"]) {
  const output = `data/${file}`;
  console.log(output, fs.existsSync(output) ? fs.statSync(output).size : 0);
}
