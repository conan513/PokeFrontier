#!/usr/bin/env node
import { pathToFileURL } from "node:url";
import {
  clearMaintenanceLock,
  getMaintenanceLockPath,
  getMaintenanceState,
  setMaintenanceLock,
} from "./server/maintenance-mode.js";

const args = process.argv.slice(2);
const command = (args[0] || "status").toLowerCase();

function runCli() {
  const cwd = process.cwd();
  switch (command) {
    case "on":
    case "enable": {
      const reason = args.slice(1).join(" ").trim() || undefined;
      const state = setMaintenanceLock(cwd, { manual: true, reason, reasonEn: reason });
      console.log(`Maintenance mode ENABLED (${getMaintenanceLockPath(cwd)}): ${state.reason}`);
      break;
    }
    case "off":
    case "disable": {
      const removed = clearMaintenanceLock(cwd, { onlyAuto: false });
      console.log(removed ? "Maintenance mode DISABLED." : "Maintenance mode was already off.");
      break;
    }
    case "auto-on": {
      const step = args[1] || "Kliens és modok frissítése folyamatban...";
      const progress = args[2] !== undefined ? Number(args[2]) : undefined;
      const current = getMaintenanceState(cwd);
      const state = setMaintenanceLock(cwd, {
        manual: current.mode === "manual",
        startedAt: current.active && current.startedAt ? current.startedAt : Date.now(),
        step,
        progress,
      });
      console.log(`Maintenance update lock active: ${state.step}`);
      break;
    }
    case "step": {
      const step = args[1] || "";
      const progress = args[2] !== undefined ? Number(args[2]) : undefined;
      const current = getMaintenanceState(cwd);
      setMaintenanceLock(cwd, {
        manual: current.mode === "manual",
        startedAt: current.active && current.startedAt ? current.startedAt : Date.now(),
        ...(current.reason ? { reason: current.reason } : {}),
        ...(current.reasonEn ? { reasonEn: current.reasonEn } : {}),
        step,
        progress,
      });
      break;
    }
    case "auto-off": {
      const removed = clearMaintenanceLock(cwd, { onlyAuto: true });
      console.log(removed ? "Maintenance update lock cleared." : "Kept manual/absent maintenance lock.");
      break;
    }
    case "status": {
      const state = getMaintenanceState(cwd);
      console.log(JSON.stringify(state, null, 2));
      break;
    }
    default: {
      console.error("Usage: node maintenance.mjs [on [reason] | off | auto-on [step] [pct] | step <step> [pct] | auto-off | status]");
      process.exitCode = 1;
    }
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  runCli();
}
