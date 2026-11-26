import { regionMarks, playerMarks, activeDigHits, regionDigSites, roomPiles, farmPlots, saveMap } from "./state.js";

export const FARM_RIPE_MS = 21600000;
export const FARM_KEPT_MS = 28800000;
export const FARM_WITHER_MS = 259200000;

export function getActiveRegionPiles(region) {
  const list = roomPiles.get(region) ?? [];
  if (!list.length) return [];
  const now = Date.now();
  const active = [];
  let pruned = false;
  for (const pile of list) {
    const createdAt = pile.at ?? now;
    const totalLeft = pile.left ?? 300000;
    const remLeft = totalLeft - (now - createdAt);
    if (remLeft <= 0) {
      pruned = true;
      continue;
    }
    const remFree = Math.max(0, (pile.free ?? 30000) - (now - createdAt));
    active.push({ ...pile, free: remFree, left: remLeft });
  }
  if (pruned) {
    roomPiles.set(region, list.filter(p => (p.left ?? 300000) - (now - (p.at ?? now)) > 0));
    saveMap("piles", roomPiles);
  }
  return active;
}

export function getRegionFarmCrops(region, charId) {
  const now = Date.now();
  let pruned = false;
  let mine = 0;
  for (const [regKey, regObj] of farmPlots.entries()) {
    if (!regObj || typeof regObj !== "object") continue;
    for (const [plotId, row] of Object.entries(regObj)) {
      if (!Array.isArray(row) || now >= Number(row[2]) + FARM_RIPE_MS + FARM_WITHER_MS) {
        delete regObj[plotId];
        pruned = true;
        continue;
      }
      if (charId && row[3] === charId) mine++;
    }
  }
  if (pruned) saveMap("farm", farmPlots);
  const regObj = farmPlots.get(region);
  const rows = regObj && typeof regObj === "object" ? Object.values(regObj) : [];
  return { rows, mine };
}

export function getRegionMarks(region) {
  const map = regionMarks.get(region);
  if (!map) return [];
  const now = Date.now();
  const list = [];
  for (const [flag, info] of map.entries()) {
    if (info.expireAt > 0 && info.expireAt <= now) {
      map.delete(flag);
      continue;
    }
    const rem = info.expireAt > 0 ? Math.max(0, info.expireAt - now) : (info.ms || 0);
    list.push([flag, rem]);
  }
  return list;
}

export function getPlayerInitialMarks(charId, region) {
  const regMarks = getRegionMarks(region);
  const regSet = new Set(regMarks.map(([f]) => f));
  const pMarks = playerMarks.get(charId) ?? [];
  const res = [...regMarks];
  for (const m of pMarks) {
    const flag = Array.isArray(m) ? m[0] : m;
    const ms = Array.isArray(m) ? (m[1] || 0) : 0;
    if (typeof flag === "string" && !regSet.has(flag)) {
      res.push([flag, ms]);
    }
  }
  return res;
}

export function getActiveDigSites(region) {
  const map = regionDigSites.get(region);
  if (!map) return [];
  const now = Date.now();
  const list = [];
  for (const [id, info] of map.entries()) {
    if (info.backAt > 0 && info.backAt <= now) {
      map.delete(id);
      continue;
    }
    const rem = info.backAt > 0 ? Math.max(0, info.backAt - now) : 0;
    list.push([id, rem, info.by]);
  }
  return list;
}

export function getDigSiteKind(siteId) {
  if (typeof siteId !== "string" || !siteId) return "dig";
  const first = siteId[0].toLowerCase();
  if (first === "w") return "chop";
  if (first === "q") return "quarry";
  if (first === "e") return "excavate";
  if (first === "k") return "smash";
  if (first === "d") return "dig";

  const lower = siteId.toLowerCase();
  if (lower.includes("tree") || lower.includes("chop") || lower.includes("wood")) return "chop";
  if (lower.includes("quarry") || lower.includes("rock")) return "quarry";
  if (lower.includes("excavate") || lower.includes("boulder")) return "excavate";
  if (lower.includes("smash") || lower.includes("cracked")) return "smash";
  return "dig";
}

export function pickDigLoot(siteId) {
  const kind = getDigSiteKind(siteId);

  // Rarity tiers ordered by item value (Common -> Uncommon -> Rare -> Very Rare)
  let pool;
  if (kind === "chop") {
    pool = [
      // Common (0 - 120)
      { rarity: "common", item: "stick", weight: 32, min: 1, max: 3 },
      { rarity: "common", item: "log", weight: 28, min: 1, max: 2 },
      {
        rarity: "common",
        items: ["oranBerry", "pechaBerry", "cheriBerry", "rawstBerry", "aspearBerry", "leppaBerry", "sitrusBerry", "lumBerry"],
        weight: 18,
        min: 1,
        max: 2,
      },
      // Uncommon (500)
      { rarity: "uncommon", item: "tinyMushroom", weight: 12, min: 1, max: 1 },
      { rarity: "uncommon", item: "miracleSeed", weight: 4, min: 1, max: 1 },
      { rarity: "uncommon", item: "silverPowder", weight: 3, min: 1, max: 1 },
      // Rare (5000)
      { rarity: "rare", item: "bigMushroom", weight: 3, min: 1, max: 1 },
    ];
  } else if (kind === "quarry") {
    pool = [
      // Common (0)
      { rarity: "common", item: "stone", weight: 42, min: 1, max: 2 },
      { rarity: "common", item: "softSand", weight: 14, min: 1, max: 2 },
      // Uncommon (200 - 1500)
      { rarity: "uncommon", item: "hardStone", weight: 15, min: 1, max: 1 },
      { rarity: "uncommon", items: ["redShard", "blueShard", "yellowShard", "greenShard"], weight: 10, min: 1, max: 1 },
      { rarity: "uncommon", item: "revive", weight: 5, min: 1, max: 1 },
      // Rare (2000 - 3000)
      { rarity: "rare", item: "stardust", weight: 5, min: 1, max: 1 },
      { rarity: "rare", items: ["fireStone", "waterStone", "thunderStone", "leafStone", "moonStone", "sunStone"], weight: 4, min: 1, max: 1 },
      { rarity: "rare", items: ["dampRock", "heatRock", "smoothRock", "icyRock"], weight: 3, min: 1, max: 1 },
      { rarity: "rare", items: ["helixFossil_1", "domeFossil_1", "oldAmber_1"], weight: 1.5, min: 1, max: 1 },
      // Very Rare (9800)
      { rarity: "very_rare", item: "starPiece", weight: 0.5, min: 1, max: 1 },
    ];
  } else if (kind === "excavate") {
    pool = [
      // Common (0 - 200)
      { rarity: "common", item: "stone", weight: 38, min: 2, max: 4 },
      { rarity: "common", item: "hardStone", weight: 20, min: 1, max: 2 },
      // Uncommon (2000 - 3000)
      { rarity: "uncommon", item: "stardust", weight: 14, min: 1, max: 1 },
      {
        rarity: "uncommon",
        items: ["helixFossil_1", "domeFossil_1", "oldAmber_1", "rootFossil_1", "clawFossil_1", "skullFossil_1", "armorFossil_1"],
        weight: 12,
        min: 1,
        max: 1,
      },
      // Rare (6000 - 9800)
      {
        rarity: "rare",
        items: ["helixFossil_2", "domeFossil_2", "oldAmber_2", "rootFossil_2", "clawFossil_2", "skullFossil_2", "armorFossil_2"],
        weight: 7,
        min: 1,
        max: 1,
      },
      { rarity: "rare", item: "bigPearl", weight: 4, min: 1, max: 1 },
      { rarity: "rare", item: "starPiece", weight: 2, min: 1, max: 1 },
      // Very Rare (10000 - 12000 + Plates)
      { rarity: "very_rare", item: "rareBone", weight: 1, min: 1, max: 1 },
      { rarity: "very_rare", item: "nugget", weight: 1, min: 1, max: 1 },
      {
        rarity: "very_rare",
        items: ["helixFossil_3", "domeFossil_3", "oldAmber_3", "rootFossil_3", "clawFossil_3", "skullFossil_3", "armorFossil_3"],
        weight: 0.7,
        min: 1,
        max: 1,
      },
      {
        rarity: "very_rare",
        items: [
          "dracoPlate", "dreadPlate", "earthPlate", "fistPlate", "flamePlate", "iciclePlate", "insectPlate", "ironPlate",
          "meadowPlate", "mindPlate", "pixiePlate", "skyPlate", "splashPlate", "spookyPlate", "stonePlate", "toxicPlate", "zapPlate",
        ],
        weight: 0.3,
        min: 1,
        max: 1,
      },
    ];
  } else if (kind === "smash") {
    pool = [
      // Common (0)
      { rarity: "common", item: "stone", weight: 40, min: 1, max: 2 },
      { rarity: "common", item: "softSand", weight: 16, min: 1, max: 2 },
      // Uncommon (200 - 1500)
      { rarity: "uncommon", item: "hardStone", weight: 16, min: 1, max: 1 },
      { rarity: "uncommon", item: "revive", weight: 8, min: 1, max: 1 },
      { rarity: "uncommon", item: "everstone", weight: 5, min: 1, max: 1 },
      // Rare (2000 - 3000)
      { rarity: "rare", item: "stardust", weight: 7, min: 1, max: 1 },
      { rarity: "rare", items: ["duskStone", "dawnStone", "ovalStone"], weight: 4, min: 1, max: 1 },
      {
        rarity: "rare",
        items: ["helixFossil_1", "domeFossil_1", "oldAmber_1", "rootFossil_1", "clawFossil_1", "skullFossil_1", "armorFossil_1"],
        weight: 3,
        min: 1,
        max: 1,
      },
      // Very Rare (9800)
      { rarity: "very_rare", item: "starPiece", weight: 1, min: 1, max: 1 },
    ];
  } else {
    // dig
    pool = [
      // Common (0 - 100)
      { rarity: "common", item: "softSand", weight: 32, min: 1, max: 2 },
      { rarity: "common", item: "stone", weight: 22, min: 1, max: 2 },
      { rarity: "common", item: "heartScale", weight: 12, min: 1, max: 1 },
      // Uncommon (1400 - 2000)
      { rarity: "uncommon", item: "pearl", weight: 12, min: 1, max: 1 },
      { rarity: "uncommon", item: "revive", weight: 8, min: 1, max: 1 },
      { rarity: "uncommon", item: "stardust", weight: 8, min: 1, max: 1 },
      // Rare (7500 - 9800)
      { rarity: "rare", item: "bigPearl", weight: 3, min: 1, max: 1 },
      { rarity: "rare", item: "starPiece", weight: 1.5, min: 1, max: 1 },
      // Very Rare (10000)
      { rarity: "very_rare", item: "rareBone", weight: 1, min: 1, max: 1 },
      { rarity: "very_rare", item: "nugget", weight: 0.5, min: 1, max: 1 },
    ];
  }

  const totalWeight = pool.reduce((sum, entry) => sum + entry.weight, 0);
  let r = Math.random() * totalWeight;
  let selected = pool[0];
  for (const entry of pool) {
    if (r < entry.weight) {
      selected = entry;
      break;
    }
    r -= entry.weight;
  }

  const item = selected.items
    ? selected.items[Math.floor(Math.random() * selected.items.length)]
    : selected.item;
  const min = selected.min || 1;
  const max = selected.max || 1;
  const count = min === max ? min : Math.floor(Math.random() * (max - min + 1)) + min;

  return { item, count, kind };
}
