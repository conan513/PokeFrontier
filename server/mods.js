import fs from "node:fs";
import path from "node:path";

const enabledModsCache = new Map();

function enabledMods(projectRoot) {
  const configPath = path.join(projectRoot, "mods", "enabled.json");
  try {
    const stat = fs.statSync(configPath);
    const key = `${stat.mtimeMs}:${stat.size}`;
    const cached = enabledModsCache.get(configPath);
    if (cached?.key === key) return cached.mods;
    const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
    const mods = Array.isArray(config.enabled)
      ? config.enabled.filter((id) => typeof id === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(id))
      : [];
    enabledModsCache.set(configPath, { key, mods });
    return mods;
  } catch {
    enabledModsCache.delete(configPath);
    return [];
  }
}

export function resolveModOverride(pathname, projectRoot) {
  if (!pathname.startsWith("/assets/") && !pathname.startsWith("/wiki/")) return null;
  const relative = pathname.slice(1).split("/");
  if (relative.some((part) => !part || part === "." || part === "..")) return null;
  const modsRoot = path.resolve(projectRoot, "mods");
  const generatedRoot = path.resolve(modsRoot, "_generated");
  const generatedCandidate = path.resolve(generatedRoot, ...relative);
  if (generatedCandidate.startsWith(generatedRoot + path.sep)) {
    try {
      if (fs.statSync(generatedCandidate).isFile()) {
        const realRoot = fs.realpathSync(generatedRoot);
        const realCandidate = fs.realpathSync(generatedCandidate);
        if (realCandidate.startsWith(realRoot + path.sep)) return realCandidate;
      }
    } catch { }
  }
  for (const id of enabledMods(projectRoot)) {
    const modRoot = path.resolve(modsRoot, id);
    const candidate = path.resolve(modRoot, ...relative);
    if (!candidate.startsWith(modRoot + path.sep)) continue;
    try {
      if (!fs.statSync(candidate).isFile()) continue;
      const realModRoot = fs.realpathSync(modRoot);
      const realCandidate = fs.realpathSync(candidate);
      if (realCandidate.startsWith(realModRoot + path.sep)) return realCandidate;
    } catch { }
  }
  return null;
}