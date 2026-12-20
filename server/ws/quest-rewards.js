
import { charQuests, questRewardClaims, saves, saveMap } from "../state.js";

const QUEST_REWARDS = new Map([
  ["visit-oak", { pokeBall: 10, potion: 5, antidote: 3, repel: 2 }],
  ["visit-elm", { pokeBall: 10, potion: 5, antidote: 3, repel: 2 }],
]);

function completedQuestIds(charId) {
  const state = charQuests.get(charId);
  const completed = new Set((Array.isArray(state?.list) ? state.list : [])
    .filter((entry) => !Array.isArray(entry) && entry?.stage === "done")
    .map((entry) => String(entry.quest ?? "")));
  if (state?.list?.some((entry) => entry?.quest === "visit-oak" && entry.stage === "done")) completed.add("visit-oak");
  if (state?.list?.some((entry) => entry?.quest === "visit-elm" && entry.stage === "done")) completed.add("visit-elm");
  return completed;
}

export function grantQuestReward(ctx, questId) {
  const items = QUEST_REWARDS.get(questId);
  if (!items) return false;
  const claimKey = `${ctx.charId}:${questId}`;
  if (questRewardClaims.has(claimKey)) return false;

  const saveKey = `${ctx.charId}:MAIN`;
  const currentSave = saves.get(saveKey);
  let rev = Date.now();
  if (currentSave?.data && typeof currentSave.data === "object") {
    const data = structuredClone(currentSave.data);
    const inventory = data.items && typeof data.items === "object" && !Array.isArray(data.items) ? data.items : {};
    for (const [item, quantity] of Object.entries(items)) {
      inventory[item] = Math.max(0, Number(inventory[item] ?? 0)) + quantity;
    }
    data.items = inventory;
    rev = (currentSave.rev ?? 0) + 1;
    saves.set(saveKey, { ...currentSave, data, rev, savedAt: Date.now() });
    saveMap("saves", saves);
  }

  questRewardClaims.set(claimKey, { charId: ctx.charId, quest: questId, items, at: Date.now() });
  saveMap("quest-reward-claims", questRewardClaims);
  ctx.ws.send(JSON.stringify({
    t: "settled",
    id: `quest_${ctx.charId}_${questId}`,
    why: `quest reward: ${questId}`,
    delta: { items },
    rev,
    quiet: true,
  }));
  return true;
}

export function grantCompletedQuestRewards(ctx) {
  for (const questId of completedQuestIds(ctx.charId)) grantQuestReward(ctx, questId);
}