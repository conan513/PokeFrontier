import assert from "node:assert/strict";
import { damageShares } from "./assets/damage-xp.js";

const shares = damageShares(new Map([[4, 60], [7, 30], [9, 10]]));
assert.deepEqual(shares, [[4, 0.6], [7, 0.3], [9, 0.1]]);
assert.ok(Math.abs(shares.reduce((total, [, share]) => total + share, 0) - 1) < 1e-12);
assert.deepEqual(damageShares(new Map([[4, 0], [7, -2], [9, Number.NaN]])), []);

console.log("Wild battle XP damage shares passed.");