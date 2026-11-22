import WebSocket from "ws";
import fs from "node:fs";

const ws = new WebSocket(
  "wss://127.0.0.1:8443/api/presence?c=tls-test",
  ["pmp", "key.tls-test"],
  { ca: fs.readFileSync("certs/cert.pem") },
);
const timeout = setTimeout(() => {
  console.error("timeout");
  ws.terminate();
  process.exitCode = 1;
}, 5000);
ws.on("open", () => ws.send(JSON.stringify({ t: "state", state: "online", region: "world-kanto" })));
ws.on("message", (data) => {
  console.log(data.toString());
  clearTimeout(timeout);
  ws.close();
});
ws.on("error", (error) => {
  console.error(error.message);
  clearTimeout(timeout);
  process.exitCode = 1;
});
