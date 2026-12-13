import http from "node:http";
import https from "node:https";
import fs from "node:fs";
import { WebSocketServer } from "ws";

import { config } from "./server/config.js";
import { warmWorldChunks } from "./server/assets.js";
import { startSqliteBackupScheduler } from "./server/backups.js";
import { sqlite } from "./server/state.js";
import { requestListener } from "./server/routes/index.js";
import { setupWebSocket } from "./server/ws/index.js";
import { startMaintenance, setupGracefulShutdown } from "./server/maintenance.js";

const server = config.secure
  ? https.createServer({ cert: fs.readFileSync(config.tlsCert), key: fs.readFileSync(config.tlsKey) }, requestListener)
  : http.createServer(requestListener);

const wss = new WebSocketServer({ noServer: true });
setupWebSocket(server, wss);

startSqliteBackupScheduler(sqlite);
startMaintenance();
setupGracefulShutdown(server);

server.listen(config.port, config.host, () => {
  const scheme = config.secure ? "https" : "http";
  console.log(`Local pokem-compatible server listening on ${scheme}://${config.host}:${config.port}`);
  if (config.host === "0.0.0.0" && !config.secure) {
    console.log(`Open ${scheme}://localhost:${config.port} in your browser (required for OPFS ROM persistence instead of memory store)`);
  }
  warmWorldChunks().catch((error) => console.warn("World chunk warmup failed", error.message));
});

export { server, wss };
