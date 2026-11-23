import path from "node:path";
import fs from "node:fs";

export const port = Number(process.env.PORT ?? 8090);
export const host = process.env.HOST ?? "0.0.0.0";
export const root = process.cwd();

export const dataDir = path.join(root, "data");
fs.mkdirSync(dataDir, { recursive: true });

export const tlsCert = process.env.TLS_CERT;
export const tlsKey = process.env.TLS_KEY;
if (Boolean(tlsCert) !== Boolean(tlsKey)) {
  throw new Error("Set both TLS_CERT and TLS_KEY, or neither.");
}
if (tlsCert && (!fs.existsSync(tlsCert) || !fs.existsSync(tlsKey))) {
  throw new Error("TLS certificate or key file does not exist.");
}
export const secure = Boolean(tlsCert && tlsKey);

export const GAME_EPOCH = Date.UTC(2026, 0, 1);
export const GAME_DAY_MS = 30 * 60_000;
export const GAME_SEASON_MS = 28 * GAME_DAY_MS;
export const GAME_SEASONS = ["Spring", "Summer", "Autumn", "Winter"];

export const KNOWN_RELAY_TYPES = new Set([
  "p", "c", "an", "look", "face", "line", "hooked", "bite", "bob"
]);

export const config = {
  port,
  host,
  root,
  dataDir,
  tlsCert,
  tlsKey,
  secure,
  GAME_EPOCH,
  GAME_DAY_MS,
  GAME_SEASON_MS,
  GAME_SEASONS,
  KNOWN_RELAY_TYPES,
};
