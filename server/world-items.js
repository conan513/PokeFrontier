import fs from "node:fs";
import path from "node:path";
import { root } from "./config.js";

const worldItemsByRegion = new Map();

function worldMapId(region) {
  if (typeof region !== "string") return null;
  const mapId = region.startsWith("world-")
    ? region.slice("world-".length)
    : region.startsWith("world:")
      ? region.slice("world:".length)
      : null;
  if (mapId === null) return null;
  return /^[a-z0-9][a-z0-9-]*$/i.test(mapId) ? mapId : null;
}

function getWorldItems(region) {
  if (worldItemsByRegion.has(region)) return worldItemsByRegion.get(region);
  const mapId = worldMapId(region);
  if (!mapId) return null;

  const file = path.join(root, "assets", `${mapId}.json`);
  let data;
  try {
    data = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") {
      worldItemsByRegion.set(region, null);
      return null;
    }
    throw error;
  }

  const items = new Map(
    (Array.isArray(data?.items) ? data.items : [])
      .filter((item) => item && typeof item.id === "string")
      .map((item) => [item.id, item]),
  );
  worldItemsByRegion.set(region, items);
  return items;
}

export function getWorldItem(region, id) {
  if (typeof id !== "string" || !id || id.length > 160) return null;
  return getWorldItems(region)?.get(id) ?? null;
}

export function getWorldItemFlag(region, item) {
  const mapId = worldMapId(region);
  if (!mapId || typeof item?.id !== "string") return null;
  return `item.${mapId}.${item.id}`;
}
