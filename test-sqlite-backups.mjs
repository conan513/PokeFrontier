import assert from "node:assert/strict";
import { mkdtemp, readdir, rm, stat, utimes, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";

import {
  createSqliteBackup,
  pruneSqliteBackups,
  SQLITE_BACKUP_INTERVAL_MS,
  startSqliteBackupScheduler,
} from "./server/backups.js";
import { SqliteStore } from "./sqlite-store.mjs";

const root = await mkdtemp(path.join(os.tmpdir(), "pokefrontier-sqlite-backup-"));
const store = new SqliteStore(path.join(root, "source"));

try {
  assert.ok(SQLITE_BACKUP_INTERVAL_MS <= 8 * 60 * 60 * 1000);

  const expected = { party: [{ national: 95, level: 27, tier: 2 }], rev: 42 };
  store.set("save", expected);
  const backup = await createSqliteBackup(store, { directory: path.join(root, "manual") });
  const backupDb = new Database(backup, { readonly: true, fileMustExist: true });
  assert.deepEqual(JSON.parse(backupDb.prepare("SELECT value FROM kv WHERE name=?").get("save").value), expected);
  backupDb.close();
  assert.equal((await stat(backup)).mode & 0o777, 0o600);

  const schedulerDir = path.join(root, "scheduled");
  const logs = [];
  const errors = [];
  const stop = startSqliteBackupScheduler(store, {
    directory: schedulerDir,
    intervalMs: 25,
    retentionMs: 60_000,
    maxBackups: 2,
    logger: {
      info: (message) => logs.push(message),
      error: (message, error) => errors.push({ message, error }),
    },
  });

  const deadline = Date.now() + 2_000;
  while (logs.length < 3 && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  await stop();

  assert.ok(logs.length >= 3, "scheduler should create startup and interval backups");
  assert.deepEqual(errors, []);
  const files = (await readdir(schedulerDir)).filter((name) => name.endsWith(".sqlite"));
  assert.equal(files.length, 2, "retention should cap the number of snapshots");
  const expiredName = "local-server-expired.sqlite";
  const expiredPath = path.join(schedulerDir, expiredName);
  await writeFile(expiredPath, "old");
  const expiredAt = new Date(Date.now() - 120_000);
  await utimes(expiredPath, expiredAt, expiredAt);
  await pruneSqliteBackups(schedulerDir, { retentionMs: 60_000, maxBackups: 2 });
  assert.ok(!(await readdir(schedulerDir)).includes(expiredName), "retention should remove old snapshots");

  const newest = (await Promise.all(files.map(async (name) => {
    const file = path.join(schedulerDir, name);
    return { file, modifiedAt: (await stat(file)).mtimeMs };
  })))
    .sort((a, b) => b.modifiedAt - a.modifiedAt)[0].file;
  const scheduledDb = new Database(newest, { readonly: true, fileMustExist: true });
  assert.deepEqual(JSON.parse(scheduledDb.prepare("SELECT value FROM kv WHERE name=?").get("save").value), expected);
  scheduledDb.close();
} finally {
  store.close();
  await rm(root, { recursive: true, force: true });
}

console.log("SQLite scheduled backups: ok");
