const origin = "http://127.0.0.1:8082";

async function createTrainer(prefix) {
  const suffix = Math.random().toString(36).slice(2, 8);
  const registration = await fetch(`${origin}/api/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: `${prefix}_${suffix}`, password: "Battle123!" }),
  });
  const session = await registration.json();
  const response = await fetch(`${origin}/api/characters`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${session.token}` },
    body: JSON.stringify({ name: prefix }),
  });
  return { session, character: await response.json() };
}

const owner = await createTrainer("owner");
const stranger = await createTrainer("stranger");
const ownerHeaders = { authorization: `Bearer ${owner.session.token}`, "content-type": "application/json" };
const strangerHeaders = { authorization: `Bearer ${stranger.session.token}`, "content-type": "application/json" };
const battleUrl = `${origin}/api/battles?char=${owner.character.id}`;

await fetch(battleUrl, { method: "PUT", headers: ownerHeaders, body: JSON.stringify({}) });
const actionResponse = await fetch(battleUrl, {
  method: "PUT",
  headers: ownerHeaders,
  body: JSON.stringify({ action: { move: "AncientPower", power: 9999 } }),
});
const action = await actionResponse.json();
const unknownResponse = await fetch(battleUrl, {
  method: "PUT",
  headers: ownerHeaders,
  body: JSON.stringify({ action: { move: "ImpossibleMove", power: 9999 } }),
});
const foreignResponse = await fetch(battleUrl, { headers: strangerHeaders });

const actualDamage = 57 - action.state.enemyHp;
const result = {
  clientPowerIgnored: actualDamage === 55,
  acceptedServerMoveDamage: actualDamage,
  unknownMoveRejected: unknownResponse.status === 400,
  foreignCharacterRejected: foreignResponse.status === 403,
};
console.log(JSON.stringify(result, null, 2));
if (!Object.values(result).filter((value) => typeof value === "boolean").every(Boolean)) process.exitCode = 1;
