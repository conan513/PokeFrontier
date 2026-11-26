import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pokefrontier-quest-rewards-"));
const previousCwd = process.cwd();
process.chdir(tempDir);
fs.mkdirSync("data", { recursive: true });
fs.writeFileSync("data/char-quests.json", JSON.stringify({
  "legacy-char": {
    list: [["visit-oak", "done", [], ["dex", "starter-balls"], 0]],
    qp: 50,
    unlocks: [],
  },
}));

try {
  const state = await import(new URL("./server/state.js", import.meta.url));
  const { grantCompletedQuestRewards } = await import(new URL("./server/ws/quest-rewards.js", import.meta.url));
  const packets = [];
  const ctx = {
    charId: "legacy-char",
    ws: { send: (packet) => packets.push(JSON.parse(packet)) },
  };

  assert.equal(state.charQuests.get("legacy-char").list[0].quest, "visit-oak");
  state.saves.set("legacy-char:MAIN", {
    rev: 8,
    data: { items: { pokeBall: 3, potion: 1 }, progress: { money: 25 } },
  });
  state.saveMap("saves", state.saves);

  grantCompletedQuestRewards(ctx);
  const settled = packets.filter((packet) => packet.t === "settled");
  assert.equal(settled.length, 1, "A completed legacy quest should be granted once on reconnect");
  assert.deepEqual(settled[0].delta.items, { pokeBall: 10, potion: 5, antidote: 3, repel: 2 });
  assert.deepEqual(state.saves.get("legacy-char:MAIN").data.items, {
    pokeBall: 13,
    potion: 6,
    antidote: 3,
    repel: 2,
  });

  grantCompletedQuestRewards(ctx);
  assert.equal(packets.filter((packet) => packet.t === "settled").length, 1, "Reconnecting again must not duplicate the reward");
  assert.equal(state.saves.get("legacy-char:MAIN").data.items.pokeBall, 13);
  console.log("Legacy quest reward backfill and duplicate prevention passed.");
} finally {
  process.chdir(previousCwd);
  fs.rmSync(tempDir, { recursive: true, force: true });
}