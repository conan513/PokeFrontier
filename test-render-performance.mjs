import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import vm from "node:vm";
import { safeStatic } from "./server/assets.js";

const source = fs.readFileSync("assets/main-DMtqJSTg.js", "utf8");
assert.ok(!fs.readFileSync("index.html", "utf8").includes("perf=20261124"));
assert.ok(!fs.readFileSync("assets/main-D5mxPXcB.js", "utf8").includes("perf=20261124"));
assert.ok(!fs.readFileSync("assets/landing-HkF5GQn3.js", "utf8").includes("perf=20261124"));
assert.ok(!fs.readFileSync("assets/landing-BEsPKKdM.js", "utf8").includes("perf=20261124"));
assert.ok(fs.readFileSync("assets/src-xUuy2AAv.js", "utf8").includes("./main-DMtqJSTg.js"));

const queueStart = source.indexOf("var streamUpdateQueue = [],");
const queueEnd = source.indexOf("function applyStreamUpdate(e, t, n, r) {", queueStart);
assert.ok(queueStart >= 0 && queueEnd > queueStart);

const queueCode = `${source.slice(queueStart, queueEnd)}
function applyStreamUpdate(world, stream, target, changes) {
  globalThis.applied.push(changes);
}
globalThis.enqueue = U$;`;
const frames = [];
const queueContext = {
  applied: [],
  requestAnimationFrame: (callback) => frames.push(callback),
};
vm.runInNewContext(queueCode, queueContext);

const batches = [{ gone: [9], arrived: [1, 2, 3] }];
queueContext.enqueue({}, { drain: () => batches.shift() ?? null }, null);
let frameCount = 0;
while (frames.length) {
  frames.shift()();
  frameCount++;
  assert.ok(frameCount <= 3);
}
assert.equal(frameCount, 3);
assert.deepEqual(
  queueContext.applied.map((batch) => Array.from(batch.arrived)),
  [[1], [2], [3]],
);
assert.deepEqual(Array.from(queueContext.applied[0].gone), [9]);

const governorStart = source.indexOf("function BZ() {");
const governorEnd = source.indexOf("function oRe(e) {", governorStart);
assert.ok(governorStart >= 0 && governorEnd > governorStart);
const governorContext = {
  N: {
    mode: "auto",
    tier: "low",
    cap: 0,
    fpsCap() {
      return this.cap;
    },
    get(key) {
      return key === "performance" ? this.mode : undefined;
    },
    get tier() {
      return this._tier;
    },
    set tier(value) {
      this._tier = value;
    },
    _tier: "low",
  },
  CQ: { maxFps: 0 },
  bL: { frameMs: 0 },
};
vm.runInNewContext(
  `${source.slice(governorStart, governorEnd)}; BZ();`,
  governorContext,
);
assert.equal(governorContext.CQ.maxFps, 30);
governorContext.N.tier = "high";
vm.runInNewContext("BZ();", governorContext);
assert.equal(governorContext.CQ.maxFps, 0);
governorContext.N.mode = "low";
governorContext.N.tier = "low";
governorContext.N.cap = 60;
vm.runInNewContext("BZ();", governorContext);
assert.equal(governorContext.CQ.maxFps, 60);

const server = http.createServer((request, response) => safeStatic(request, response));
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
try {
  const response = await fetch(
    `http://127.0.0.1:${server.address().port}/assets/main-DMtqJSTg.js`,
  );
  assert.equal(response.status, 200);
  assert.equal(
    response.headers.get("cache-control"),
    "no-cache, no-store, must-revalidate",
  );
  assert.ok((await response.text()).includes("streamUpdateQueue"));
} finally {
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
}

console.log("Render performance checks passed: chunk queue, CPU cap, and single-URL bundle delivery.");