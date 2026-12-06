import fs from "node:fs";
import path from "node:path";

const DEFAULT_REASON_HU = "A kliens és a szerver éppen frissül. Kis türelmet!";
const DEFAULT_REASON_EN = "Client and server are currently updating. Back in a moment!";
const STALE_AUTO_LOCK_MS = 30 * 60 * 1000;

export function getMaintenanceLockPath(baseRoot = process.cwd()) {
  return path.join(baseRoot, "data", "maintenance.lock");
}

function parseBoolEnv(value) {
  if (typeof value !== "string") return false;
  const normalized = value.trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes" || normalized === "on";
}

export function getMaintenanceState(baseRoot = process.cwd()) {
  if (parseBoolEnv(process.env.MAINTENANCE_MODE) || parseBoolEnv(process.env.POKEFRONTIER_MAINTENANCE)) {
    return {
      active: true,
      mode: "env",
      reason: process.env.MAINTENANCE_REASON || DEFAULT_REASON_HU,
      reasonEn: process.env.MAINTENANCE_REASON_EN || DEFAULT_REASON_EN,
      step: process.env.MAINTENANCE_STEP || "",
      startedAt: null,
    };
  }

  const lockPath = getMaintenanceLockPath(baseRoot);
  if (!fs.existsSync(lockPath)) {
    return { active: false, mode: null, reason: null, reasonEn: null, step: null, startedAt: null };
  }

  let parsed = {};
  let stat = null;
  try {
    stat = fs.statSync(lockPath);
    const raw = fs.readFileSync(lockPath, "utf8").trim();
    if (raw.startsWith("{")) {
      parsed = JSON.parse(raw);
    } else if (raw) {
      parsed = { reason: raw };
    }
  } catch {
    // Even if mid-write/corrupt, treat an existing lock file as active maintenance briefly.
  }

  const startedAt = Number.isFinite(Number(parsed.startedAt))
    ? Number(parsed.startedAt)
    : (stat ? Math.round(stat.mtimeMs) : Date.now());
  const isManual = parsed.manual === true;

  // Guard against forgotten automatic build locks after an ungraceful crash/kill.
  if (!isManual && Number.isFinite(startedAt) && Date.now() - startedAt > STALE_AUTO_LOCK_MS) {
    return { active: false, mode: "stale", reason: null, reasonEn: null, step: null, startedAt };
  }

  return {
    active: true,
    mode: isManual ? "manual" : "auto",
    reason: typeof parsed.reason === "string" && parsed.reason.trim() ? parsed.reason.trim() : DEFAULT_REASON_HU,
    reasonEn: typeof parsed.reasonEn === "string" && parsed.reasonEn.trim() ? parsed.reasonEn.trim() : DEFAULT_REASON_EN,
    step: typeof parsed.step === "string" ? parsed.step.trim() : "",
    progress: Number.isFinite(Number(parsed.progress)) ? Math.max(0, Math.min(100, Number(parsed.progress))) : null,
    startedAt,
  };
}

export function isMaintenanceActive(baseRoot = process.cwd()) {
  return getMaintenanceState(baseRoot).active;
}

export function setMaintenanceLock(baseRoot = process.cwd(), options = {}) {
  const lockPath = getMaintenanceLockPath(baseRoot);
  fs.mkdirSync(path.dirname(lockPath), { recursive: true });
  const payload = {
    manual: options.manual === true,
    auto: options.manual !== true,
    pid: process.pid,
    startedAt: options.startedAt ?? Date.now(),
    updatedAt: Date.now(),
    reason: options.reason || DEFAULT_REASON_HU,
    reasonEn: options.reasonEn || DEFAULT_REASON_EN,
    step: options.step || "",
    ...(Number.isFinite(Number(options.progress)) ? { progress: Number(options.progress) } : {}),
  };
  const tmpPath = `${lockPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2) + "\n", "utf8");
  fs.renameSync(tmpPath, lockPath);
  return payload;
}

export function clearMaintenanceLock(baseRoot = process.cwd(), { onlyAuto = false } = {}) {
  const lockPath = getMaintenanceLockPath(baseRoot);
  if (!fs.existsSync(lockPath)) return false;
  if (onlyAuto) {
    try {
      const raw = fs.readFileSync(lockPath, "utf8").trim();
      const parsed = raw.startsWith("{") ? JSON.parse(raw) : {};
      if (parsed.manual === true) return false;
    } catch {
      // Remove unreadable auto lock cleanly.
    }
  }
  fs.rmSync(lockPath, { force: true });
  return true;
}
