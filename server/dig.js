import { regionMarks, playerMarks, activeDigHits, regionDigSites } from "./state.js";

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

  let pool;
  if (kind === "chop") {
    pool = [
      { item: "log", weight: 45, min: 1, max: 2 },
      { item: "stick", weight: 20, min: 1, max: 3 },
      {
        items: [
          "oranBerry", "pechaBerry", "cheriBerry", "rawstBerry",
          "aspearBerry", "leppaBerry", "sitrusBerry", "lumBerry",
        ],
        weight: 18,
        min: 1,
        max: 2,
      },
      { item: "tinyMushroom", weight: 7, min: 1, max: 1 },
      { item: "bigMushroom", weight: 4, min: 1, max: 1 },
      { item: "miracleSeed", weight: 4, min: 1, max: 1 },
      { item: "silverPowder", weight: 2, min: 1, max: 1 },
    ];
  } else if (kind === "quarry") {
    pool = [
      { item: "stone", weight: 45, min: 1, max: 2 },
      { item: "hardStone", weight: 14, min: 1, max: 1 },
      { item: "softSand", weight: 10, min: 1, max: 2 },
      { items: ["redShard", "blueShard", "yellowShard", "greenShard"], weight: 10, min: 1, max: 1 },
      { items: ["fireStone", "waterStone", "thunderStone", "leafStone", "moonStone", "sunStone"], weight: 8, min: 1, max: 1 },
      { items: ["dampRock", "heatRock", "smoothRock", "icyRock"], weight: 4, min: 1, max: 1 },
      { item: "stardust", weight: 4, min: 1, max: 1 },
      { item: "starPiece", weight: 2, min: 1, max: 1 },
      { item: "revive", weight: 2, min: 1, max: 1 },
      { items: ["helixFossil_1", "domeFossil_1", "oldAmber_1"], weight: 1, min: 1, max: 1 },
    ];
  } else if (kind === "excavate") {
    pool = [
      {
        items: [
          "helixFossil_1", "domeFossil_1", "oldAmber_1", "rootFossil_1", "clawFossil_1", "skullFossil_1", "armorFossil_1",
          "helixFossil_2", "domeFossil_2", "oldAmber_2", "rootFossil_2", "clawFossil_2", "skullFossil_2", "armorFossil_2",
        ],
        weight: 35,
        min: 1,
        max: 1,
      },
      {
        items: [
          "helixFossil_3", "domeFossil_3", "oldAmber_3", "rootFossil_3", "clawFossil_3", "skullFossil_3", "armorFossil_3",
        ],
        weight: 15,
        min: 1,
        max: 1,
      },
      {
        items: [
          "dracoPlate", "dreadPlate", "earthPlate", "fistPlate", "flamePlate", "iciclePlate", "insectPlate", "ironPlate",
          "meadowPlate", "mindPlate", "pixiePlate", "skyPlate", "splashPlate", "spookyPlate", "stonePlate", "toxicPlate", "zapPlate",
        ],
        weight: 20,
        min: 1,
        max: 1,
      },
      { item: "rareBone", weight: 10, min: 1, max: 1 },
      { item: "nugget", weight: 8, min: 1, max: 1 },
      { item: "starPiece", weight: 7, min: 1, max: 1 },
      { item: "stone", weight: 5, min: 2, max: 4 },
    ];
  } else if (kind === "smash") {
    pool = [
      { item: "stone", weight: 35, min: 1, max: 2 },
      { item: "hardStone", weight: 18, min: 1, max: 1 },
      { item: "softSand", weight: 12, min: 1, max: 2 },
      { item: "stardust", weight: 10, min: 1, max: 1 },
      { item: "starPiece", weight: 5, min: 1, max: 1 },
      { item: "revive", weight: 5, min: 1, max: 1 },
      { items: ["duskStone", "dawnStone", "ovalStone", "everstone"], weight: 7, min: 1, max: 1 },
      {
        items: ["helixFossil_1", "domeFossil_1", "oldAmber_1", "rootFossil_1", "clawFossil_1", "skullFossil_1", "armorFossil_1"],
        weight: 8,
        min: 1,
        max: 1,
      },
    ];
  } else {
    // dig
    pool = [
      { item: "softSand", weight: 25, min: 1, max: 2 },
      { item: "stardust", weight: 20, min: 1, max: 1 },
      { item: "stone", weight: 15, min: 1, max: 2 },
      { item: "heartScale", weight: 12, min: 1, max: 1 },
      { item: "pearl", weight: 8, min: 1, max: 1 },
      { item: "starPiece", weight: 6, min: 1, max: 1 },
      { item: "revive", weight: 5, min: 1, max: 1 },
      { item: "bigPearl", weight: 4, min: 1, max: 1 },
      { item: "rareBone", weight: 3, min: 1, max: 1 },
      { item: "nugget", weight: 2, min: 1, max: 1 },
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
