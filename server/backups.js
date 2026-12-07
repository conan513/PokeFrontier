import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

import { dataDir } from "./config.js";

export const SQLITE_BACKUP_INTERVAL_MS = 6 * 60 * 60 * 1000;

const BACKUP_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_BACKUPS = 120;
const BACKUP_PREFIX = "local-server-";

export async function createSqliteBackup(store, {
  directory = path.join(dataDir, "backups"),
  now = Date.now(),
} = {}) {
  await fs.mkdir(directory, { recursive: true, mode: 0o700 });
  await fs.chmod(directory, 0o700);

  const timestamp = new Date(now).toISOString().replace(/[-:.]/g, "");
  const filename = `${BACKUP_PREFIX}${timestamp}-${randomUUID()}.sqlite`;
  const destination = path.join(directory, filename);
  const temporary = `${destination}.tmp`;

  await fs.writeFile(temporary, "", { flag: "wx", mode: 0o600 });
  try {
    await store.backup(temporary);
    await fs.chmod(temporary, 0o600);
    await fs.rename(temporary, destination);
    return destination;
  } catch (error) {
    await fs.rm(temporary, { force: true }).catch((cleanupError) => {
      console.error("Failed to remove an incomplete SQLite backup", cleanupError);
    });
    throw error;
  }
}

export async function pruneSqliteBackups(directory = path.join(dataDir, "backups"), {
  now = Date.now(),
  retentionMs = BACKUP_RETENTION_MS,
  maxBackups = MAX_BACKUPS,
} = {}) {
  let entries;
  try {
    entries = await fs.readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") return;
    throw error;
  }

  const backups = [];
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.startsWith(BACKUP_PREFIX) || !entry.name.endsWith(".sqlite")) continue;
    const file = path.join(directory, entry.name);
    const stats = await fs.stat(file);
    backups.push({ file, modifiedAt: stats.mtimeMs });
  }

  backups.sort((a, b) => b.modifiedAt - a.modifiedAt);
  const cutoff = now - retentionMs;
  for (let index = 0; index < backups.length; index += 1) {
    if (index >= maxBackups || backups[index].modifiedAt < cutoff) {
      await fs.rm(backups[index].file);
    }
  }
}

export function startSqliteBackupScheduler(store, {
  directory = path.join(dataDir, "backups"),
  intervalMs = SQLITE_BACKUP_INTERVAL_MS,
  retentionMs = BACKUP_RETENTION_MS,
  maxBackups = MAX_BACKUPS,
  logger = console,
} = {}) {
  let activeBackup = null;

  const runBackup = () => {
    if (activeBackup) return activeBackup;
    activeBackup = (async () => {
      try {
        const backup = await createSqliteBackup(store, { directory });
        logger.info(`[sqlite-backup] Created ${backup}`);
        try {
          await pruneSqliteBackups(directory, { retentionMs, maxBackups });
        } catch (error) {
          logger.error("[sqlite-backup] Retention cleanup failed", error);
        }
      } catch (error) {
        logger.error("[sqlite-backup] Backup failed", error);
      }
    })().finally(() => {
      activeBackup = null;
    });
    return activeBackup;
  };

  void runBackup();
  const timer = setInterval(() => {
    void runBackup();
  }, intervalMs);
  timer.unref();

  return async () => {
    clearInterval(timer);
    if (activeBackup) await activeBackup;
  };
}
