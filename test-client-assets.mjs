import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { buildClientAssets } from "./build-client-assets.mjs";
import { buildLegacyClientFeaturesMod } from "./build-legacy-client-features-mod.mjs";
import { applyModPatches, applyWikiPatches, composeModOverlays } from "./build-mod-overlays.mjs";
import { buildPokemonForeverMod } from "./build-pokemon-forever-mod.mjs";
import { buildRomAutoloadMod } from "./build-rom-autoload-mod.mjs";
import { buildTerrainHealsAsset } from "./build-terrain-heals.mjs";
import { canAccessLocalRomSource } from "./server/local-rom-access.js";
import { resolveModOverride } from "./server/mods.js";

await buildLegacyClientFeaturesMod();

const clientAssetManifest = JSON.parse(fs.readFileSync(new URL("./assets/client-assets.json", import.meta.url), "utf8"));
const aliasSourceByName = new Map(Object.entries(clientAssetManifest.aliases).map(([source, alias]) => [alias, source]));
function readClientAsset(asset) {
  const outputPath = new URL(`./assets/${asset}`, import.meta.url);
  if (fs.existsSync(outputPath)) return fs.readFileSync(outputPath, "utf8");
  const source = aliasSourceByName.get(asset);
  if (source === asset) {
    const sourcePath = new URL(`./client-source/assets/${source}`, import.meta.url);
    if (fs.existsSync(sourcePath)) return fs.readFileSync(sourcePath, "utf8");
  }
  throw new Error(`Client asset is missing: ${asset}`);
}
function findWorldAsset(name) {
  for (const [source, alias] of Object.entries(clientAssetManifest.aliases)) {
    if (!source.endsWith(".json")) continue;
    const content = readClientAsset(alias);
    if (!new RegExp(`"name"\\s*:\\s*${JSON.stringify(name)}`).test(content)) continue;
    const data = JSON.parse(content);
    if (data.name === name && Array.isArray(data.paths)) return alias;
  }
  throw new Error(`Could not find current client map data for ${name}`);
}

const root = fs.mkdtempSync(path.join(os.tmpdir(), "pokefrontier-client-assets-"));
const brandSourceText = fs.readFileSync(new URL("./mods/pokemon-forever/src/brand.js", import.meta.url), "utf8");
const romAutoloadSourceText = fs.readFileSync(new URL("./mods/rom-autoload/src/rom-autoload.js", import.meta.url), "utf8");
const wikiMenuManifest = JSON.parse(fs.readFileSync(new URL("./mods/wiki-menu/mod.json", import.meta.url), "utf8"));
const connectionRecoveryManifest = JSON.parse(fs.readFileSync(new URL("./mods/connection-recovery/mod.json", import.meta.url), "utf8"));
const onlineCountManifest = JSON.parse(fs.readFileSync(new URL("./mods/online-count-refresh/mod.json", import.meta.url), "utf8"));
const enabledMods = JSON.parse(fs.readFileSync(new URL("./mods/enabled.json", import.meta.url), "utf8")).enabled;
const legacyManifest = JSON.parse(fs.readFileSync(new URL("./mods/legacy-client-features/mod.json", import.meta.url), "utf8"));
const legacyServerRegionsPatch = legacyManifest.patches.find((patch) => patch.find.includes("id:`am`,name:`North America`"));
const magnetTrainManifest = JSON.parse(fs.readFileSync(new URL("./mods/magnet-train-stations/mod.json", import.meta.url), "utf8"));
const trainScheduleAsset = magnetTrainManifest.patches.find((patch) => patch.find.includes("id:`goldenrod-station`")).asset;
const trainWorkerAsset = magnetTrainManifest.patches.find((patch) => patch.asset === "build.worker.js" && patch.find.includes("id:`goldenrod-station`")).asset;
const goldenrodSpecAsset = magnetTrainManifest.patches.find((patch) => patch.find.includes('"buildings.11"')).asset;
const legacyFullscreenSource = fs.readFileSync(new URL("./mods/legacy-client-features/src/fullscreen.js", import.meta.url), "utf8");
const wikiMenuAsset = applyModPatches(
  readClientAsset("authoredworld.js"),
  wikiMenuManifest.patches,
  "wiki-menu",
  "authoredworld.js",
);
const connectionRecoveryAsset = applyModPatches(
  readClientAsset("game.js"),
  connectionRecoveryManifest.patches,
  "connection-recovery",
  "game.js",
);
const magnetTrainAssets = new Map(
  [...new Set([trainScheduleAsset, trainWorkerAsset, goldenrodSpecAsset, "authoredworld.js", "game.js"])].map((asset) => [
    asset,
    applyModPatches(
      readClientAsset(asset),
      magnetTrainManifest.patches,
      "magnet-train-stations",
      asset,
    ),
  ]),
);

function magnetTrainStop(source, id) {
  const start = source.indexOf(`id:\`${id}\``);
  assert.notEqual(start, -1, `Expected ${id} in the Magnet Train schedule`);
  const match = /at:\[(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)\]/.exec(source.slice(start, start + 180));
  assert.ok(match, `Expected coordinates for ${id}`);
  return [Number(match[1]), Number(match[2])];
}

function segmentIntersectsRect(a, b, rect) {
  let low = 0;
  let high = 1;
  for (const [origin, delta, min, max] of [
    [a[0], b[0] - a[0], rect.minX, rect.maxX],
    [a[1], b[1] - a[1], rect.minZ, rect.maxZ],
  ]) {
    if (delta === 0) {
      if (origin < min || origin > max) return false;
      continue;
    }
    let enter = (min - origin) / delta;
    let exit = (max - origin) / delta;
    if (enter > exit) [enter, exit] = [exit, enter];
    low = Math.max(low, enter);
    high = Math.min(high, exit);
    if (low > high) return false;
  }
  return true;
}

const magnetTrainMapFiles = {
  "goldenrod-station": findWorldAsset("Goldenrod"),
  "saffron-station": findWorldAsset("Saffron"),
};
const patchedTrainData = magnetTrainAssets.get(trainScheduleAsset);
const patchedTrainWorker = magnetTrainAssets.get(trainWorkerAsset);
const patchedTrainWorld = magnetTrainAssets.get("authoredworld.js");
const patchedTrainGame = magnetTrainAssets.get("game.js");
assert.ok(enabledMods.includes("wiki-menu"), "The updater must keep the Wiki menu mod enabled");
assert.ok(enabledMods.includes("connection-recovery"), "The updater must keep reconnect notices enabled");
assert.ok(patchedTrainWorld.includes("transit.ticketsHead"), "Train stations should expose a localized ticket/departure interaction");
assert.ok(patchedTrainWorld.includes("return this.boardTold(i)"), "The platform board should remain available when no train is currently boarding");
assert.match(patchedTrainGame, /[\w$]+\.chopCue\(\)\?\?[\w$]+\.cue\(\):null/, "The station interaction should appear in the client's action cue");
assert.match(patchedTrainGame, /&&![\w$]+\.chopCue\(\)&&![\w$]+\.cue\(\)/, "The station interaction should take priority over examining nearby obstacles");
assert.ok(wikiMenuAsset.includes("(e??document.body).appendChild(t);let n=document.createElement(`button`)"), "The Wiki button should follow Settings in the in-game menu");
assert.ok(wikiMenuAsset.includes("n.textContent=z(`settings.wiki`,`Wiki`)"), "The Wiki menu item should use the existing localized label");
assert.match(wikiMenuAsset, /window\.open\([\w$]+\(\),`_blank`,`noopener`\)/, "The Wiki menu item should open the configured Wiki in a new tab");
assert.ok(connectionRecoveryAsset.includes("wasOnline=!1;connectionNoticeOffline=!1;"), "Reconnect notices should start clear for a new client session");
assert.match(connectionRecoveryAsset, /this\.connectionNoticeOffline=!0,this\.ui\.notice\([\w$]+\(`net\.connectionLost`/, "A lost connection should show one transient notice");
assert.match(connectionRecoveryAsset, /this\.connectionNoticeOffline&&\(this\.connectionNoticeOffline=!1,this\.ui\.notice\([\w$]+\(`net\.connectionRestored`/, "A successful reconnect should show a transient restored notice");
for (const [station, mapFile] of Object.entries(magnetTrainMapFiles)) {
  const map = JSON.parse(readClientAsset(mapFile));
  const stop = magnetTrainStop(patchedTrainData, station);
  assert.deepEqual(magnetTrainStop(patchedTrainWorker, station), stop, `${station} must match in the worker schedule`);
  assert.ok(map.paths.filter((path) => path.rail).some((rail) => {
    const minDistance = Math.min(...rail.points.slice(1).map((point, index) => {
      const start = rail.points[index];
      const dx = point[0] - start[0];
      const dz = point[1] - start[1];
      const t = Math.max(0, Math.min(1, ((stop[0] - start[0]) * dx + (stop[1] - start[1]) * dz) / (dx * dx + dz * dz)));
      return Math.hypot(stop[0] - (start[0] + t * dx), stop[1] - (start[1] + t * dz));
    }));
    return minDistance <= rail.width / 2;
  }), `${station} must be on its walkable rail path`);
}

const goldenrodMap = JSON.parse(readClientAsset(magnetTrainMapFiles["goldenrod-station"]));
const goldenrodSpec = JSON.parse(magnetTrainAssets.get(goldenrodSpecAsset));
const stationOverride = goldenrodSpec.s.find(([key]) => key === "buildings.11")?.[1];
assert.ok(stationOverride, "Expected the saved Goldenrod Station override");
const goldenrodStation = { ...goldenrodMap.buildings[11], ...stationOverride };
const stationRect = {
  minX: goldenrodStation.x,
  maxX: goldenrodStation.x + goldenrodStation.w,
  minZ: goldenrodStation.z,
  maxZ: goldenrodStation.z + goldenrodStation.d,
};
assert.ok(goldenrodMap.paths.filter((path) => path.rail).every((rail) => rail.points.slice(1).every((point, index) =>
  !segmentIntersectsRect(rail.points[index], point, {
    minX: stationRect.minX - rail.width / 2,
    maxX: stationRect.maxX + rail.width / 2,
    minZ: stationRect.minZ - rail.width / 2,
    maxZ: stationRect.maxZ + rail.width / 2,
  })
)), "Goldenrod Station's collision footprint must not cover the rail");

const legacyGrantPatch = legacyManifest.patches.find((patch) => patch.find.includes("this.serverDecides"));
assert.ok(legacyGrantPatch, "Expected grant patch in legacy-client-features");
const legacyXpAsset = applyModPatches(
  fs.readFileSync(new URL(`./assets/${legacyGrantPatch.asset}`, import.meta.url), "utf8"),
  legacyManifest.patches,
  "legacy-client-features",
  legacyGrantPatch.asset,
);
const legacyGameAsset = applyModPatches(
  readClientAsset("game.js"),
  legacyManifest.patches,
  "legacy-client-features",
  "game.js",
);
const legacyServerUrlAsset = applyModPatches(
  readClientAsset("server-url.js"),
  legacyManifest.patches,
  "legacy-client-features",
  "server-url.js",
);
assert.ok(legacyServerRegionsPatch, "Expected the legacy mod to restrict server selection to Europe");
const legacyServerRegionsAsset = applyModPatches(
  readClientAsset(legacyServerRegionsPatch.asset),
  legacyManifest.patches,
  "legacy-client-features",
  legacyServerRegionsPatch.asset,
);
const legacySettingsAsset = applyModPatches(
  readClientAsset("authoredworld.js"),
  legacyManifest.patches,
  "legacy-client-features",
  "authoredworld.js",
);
assert.match(brandSourceText, /pokemon-forever-phone-wordmark/);
assert.match(brandSourceText, /flex-direction:column/);
assert.match(brandSourceText, /font-size:12cqw/);
assert.match(romAutoloadSourceText, /rows\.every\(\(row\) => row\.classList\.contains\("ok"\)\)/);
assert.match(romAutoloadSourceText, /async function waitForGateState\(gate\)/);
assert.ok(romAutoloadSourceText.indexOf("const rows = await waitForGateState(gate)") < romAutoloadSourceText.indexOf('fetch("/api/local-roms"'));
assert.match(legacyFullscreenSource, /webkitRequestFullscreen/);
assert.match(legacyFullscreenSource, /Fullscreen requires HTTPS or localhost/);
assert.match(legacyFullscreenSource, /position:absolute;top:10px;right:10px/);
assert.ok(legacyManifest.patches.some((patch) => patch.find.includes("this.serverDecides")));
assert.match(legacyFullscreenSource, /requestFullscreen/);
assert.match(legacyFullscreenSource, /fullscreenchange/);
assert.ok(!legacyXpAsset.includes("grant(e,t){if(this.serverDecides||this.breed.isEgg(e))return;"));
assert.ok(legacyXpAsset.includes("Math.round(t*this.held.expMul(e))"), "grant patch should preserve held-item XP bonuses");
assert.ok(!legacyServerUrlAsset.includes("api.pokem.onl"));
assert.ok(legacyServerUrlAsset.includes("var t=`https://91.146.159.189:8090`"));
const serverRegions = legacyServerRegionsAsset.match(/var e=(\[\{id:`eu`[^;]+?\}\]),t=/)?.[1] ?? "";
assert.deepEqual(
  [...serverRegions.matchAll(/\{id:`([^`]+)`/g)].map((match) => match[1]),
  ["eu"],
  "Only the Europe server should remain",
);
assert.ok(serverRegions.includes("name:`Europe`,short:`EU`,base:0,hint:`weur`"));
assert.ok(serverRegions.includes("machine:`https://91.146.159.189:8090`"));
assert.ok(legacyServerRegionsAsset.includes("t===`am`||t===`ap`"), "Old region selections should resolve to Europe");
assert.ok(legacyGameAsset.includes("serverNow=this.savedPick===`am`||this.savedPick===`ap`?`eu`:this.savedPick??`eu`"), "Default server selection should start on Europe");
assert.ok(legacyGameAsset.includes("JSON.parse(_m)"), "World WebSocket wrapper should parse JSON text frames from the local server");
assert.match(legacySettingsAsset, /<em class="mark titan" title="\$\{[\w$]+\(`pokebox\.titanBenefit`/);
assert.match(legacySettingsAsset, /<em class="mark strong" title="\$\{[\w$]+\(`pokebox\.strongBenefit`/);
assert.match(legacySettingsAsset, /<em class="mark shiny" title="\$\{[\w$]+\(`pokebox\.shinyBenefit`/);
assert.match(legacySettingsAsset, /<em class="mark crystal" title="\$\{[\w$]+\(`pokebox\.crystalBenefit`/);
assert.match(legacyGameAsset, /legacyBattleHpTags/);
assert.match(legacyGameAsset, /updateBattleHpOverlay\(\)/);
assert.ok(legacyGameAsset.includes("specialMarks(e){"));
assert.ok(legacyGameAsset.includes('class="pkb-mark crystal"'));
assert.ok(legacyGameAsset.includes('class="pkb-mark strong"'));
assert.ok(legacyGameAsset.includes('class="pkb-mark titan"'));
assert.ok(legacyGameAsset.includes('class="dot crystal"'));
assert.ok(!legacyGameAsset.includes("AD(e)==="));
assert.ok(legacyGameAsset.includes("pokebox.crystalBenefit"));
assert.ok(legacyGameAsset.includes("pokebox.shinyBenefit"));
assert.ok(legacyGameAsset.includes("pokebox.strongBenefit"));
assert.ok(legacyGameAsset.includes("pokebox.titanBenefit"));
assert.ok(
  legacyGameAsset.includes("Channel list unavailable; using Europe channel 1"),
  "The single Europe channel should remain selectable if its list request fails",
);
assert.ok(legacyGameAsset.includes("this.list=[{n:1,count:0,fights:!1}]"));
assert.ok(legacyGameAsset.includes("[PokeFrontier CHANNELS] list received"));
assert.ok(legacyGameAsset.includes("[PokeFrontier CHANNELS] list request failed"));
for (const stage of ["opening", "join request failed", "join response", "transport selected", "socket opened", "socket closed", "disconnect requested", "disconnect callsite"]) {
  assert.ok(legacyGameAsset.includes(`[PokeFrontier WS] ${stage}`), `The client should log the ${stage} connection stage`);
}
const playsOnlineMatch = legacyGameAsset.match(/playsOnline\(\)\{([^}]+)\}/);
const meansOnlineMatch = legacyGameAsset.match(/meansOnline\(e=!1\)\{([^}]+)\}/);
assert.ok(playsOnlineMatch, "The client should preserve its online gameplay gate");
assert.ok(meansOnlineMatch, "The client should preserve its online connection-status gate");
const playsOnline = new Function(`return function(){${playsOnlineMatch[1]}}`)();
const meansOnline = new Function(`return function(e=false){${meansOnlineMatch[1]}}`)();
assert.equal(playsOnline.call({ cloud: true, touring: false }), true, "Online gameplay should stay enabled outside solo tours");
assert.equal(playsOnline.call({ cloud: true, touring: true }), false, "Solo tours should stay offline");
assert.equal(meansOnline.call({ shared: true, session: {}, retryAt: 0, touring: false }), true, "An active session should be recognized as online");
assert.equal(meansOnline.call({ shared: true, session: {}, retryAt: Infinity, touring: false }), false, "A permanently disconnected session should remain offline");
assert.match(legacyGameAsset, /pokebox\.slotLevel.*level:this\.lvStr\([\w$]+\)/);
assert.ok(legacyGameAsset.includes("Rare alternate colouration. Purely visual"));
assert.ok(legacyGameAsset.includes("grants +15% Max HP"));
assert.ok(legacyGameAsset.includes("grants +60% Max HP"));
assert.ok(!legacyGameAsset.includes("sell for 1.5x the regular offer"));
assert.ok(!legacyGameAsset.includes("sell for 1.1x the regular offer"));
assert.ok(!legacyGameAsset.includes("sell for 1.25x the regular offer"));
assert.match(legacyGameAsset, /hatchedOn:Date\.now\(\)/);
assert.match(legacyGameAsset, /evolvedOn:Date\.now\(\)/);
assert.ok(legacyGameAsset.includes("n.hatchedOn=Math.floor(t.hatchedOn)"));
assert.ok(legacyGameAsset.includes("n.evolvedOn=Math.floor(t.evolvedOn)"));
assert.match(legacyGameAsset, /else if\(a\.evolve\)\{let _idx=Number\(a\.evolve\),_w=this\.host\.world\(\),_to=_w\.evolveTo\[_idx\]\|\|_w\.dueEvolutionOf\?\.\(_idx\)\|\|0;if\(_to\)\{_w\.evolveTo\[_idx\]=_to;[\w$]+\.includes\(_idx\)\|\|[\w$]+\.push\(_idx\);this\.close\?\.\(\)\}\}/);
assert.ok(!legacyGameAsset.includes("else if(a.evolve)this.host.evolveAgain?.(Number(a.evolve)),this.render();"));
assert.match(legacyGameAsset, /toLocaleString\([\w$]+,\{year:`numeric`,month:`short`,day:`numeric`,hour:`numeric`,minute:`2-digit`\}\)/);
assert.match(legacyGameAsset, /menus\.hatchedOn/);
assert.match(legacyGameAsset, /menus\.evolvedOn/);
assert.match(legacyGameAsset, /![\w$]+\(e\)\|\|![\w$]+\(\)\|\|![\w$]+\.fights\.on\?!1:/);
assert.match(legacyGameAsset, /ready:\(e,t\)=>[\w$]+\.sendDuel\(\{op:`ready`,id:e,team:t,mods:[\w$]+\.skills\.mods\?\?\{\}\}\)/);
assert.match(legacyGameAsset, /[\w$]+\.commit\(\)\.then\(o=>o===null\?t\?\.\([\w$]+\(`works\.noSave`/);
assert.match(legacyGameAsset, /sendPc\(\{op:`bank`,n:r,rev:o\}/);
assert.match(legacyGameAsset, /sendPc\(\{op:`unbank`,n:r,rev:o\}/);
assert.match(legacyGameAsset, /this\.foeMods=e\.mods\?\?null/);
assert.match(legacyGameAsset, /r\.skills\.setOwnerMods\(this\.trainer,this\.foeMods\)/);
assert.match(legacyGameAsset, /e\.skills\.setOwnerMods\(this\.trainer,null\)/);
assert.match(legacyGameAsset, /\.update\([\w$]+,(?:[\w$]+\.size\?\[\]:)?\[0,\.\.\.[\w$]+\.party\],e=>e===0\?[\w$]+\.[\w$]+\*\.95:[\w$]+\.drawnHeight\([\w$]+\.kind\[e\]-2\),`off`,[\w$]+,-1\)/);
assert.ok(!legacyGameAsset.includes(".get(`foeHpBar`)"));
assert.match(legacyGameAsset, /r\.fill\.style\.background=a/);
const hpOverlayStart = legacyGameAsset.indexOf("function updateBattleHpOverlay");
const hpOverlayEnd = legacyGameAsset.indexOf("var __pfAutoBattle", hpOverlayStart);
const hpOverlay = legacyGameAsset.slice(hpOverlayStart, hpOverlayEnd);
assert.match(hpOverlay, /#ef5350/);
assert.match(hpOverlay, /#4da3ff/);
assert.ok(hpOverlay.includes("a=i?`#ef5350`:`#4da3ff`"));
assert.ok(!hpOverlay.includes("#50c878"));
assert.ok(!hpOverlay.includes("#f5c542"));
assert.match(legacyGameAsset, /function [\w$]+\(e,t\)\{let n=[\w$]+\(e\);if\(!1\)/);
assert.ok(legacyGameAsset.includes('#btn-ball .pball[data-ball="greatBall"]'));
assert.ok(!legacyGameAsset.includes("syncLegacyDailySideQuests"));
assert.ok(!legacyGameAsset.includes("legacyDailyHash"));
assert.ok(!legacyGameAsset.includes("dailyRepeats"));
assert.ok(!legacyGameAsset.includes("syncLegacyBattleWilds"));
assert.ok(!legacyGameAsset.includes("syncLegacyPartyWilds"));
assert.ok(!legacyGameAsset.includes("legacyPartyWildIds"));
assert.ok(!legacyGameAsset.includes("op:`positions`"));
assert.ok(!legacyGameAsset.includes("e.auto){let n=B.party.find"));
assert.match(legacyGameAsset, /sendHeld\(e\)\{this\.inChannel\(\)&&this\.send\(\{t:`held-state`,on:e\}\)\}/);
assert.ok(!legacyGameAsset.includes("sendPc({op:`hold`"));
assert.match(legacyGameAsset, /signedIn:\(\)=>[\w$]+\.meansOnline\(\),[^}]*,ask:\(\)=>!1,/);
assert.ok(!legacySettingsAsset.includes("hpBars"));
assert.ok(!legacySettingsAsset.includes("foeHpBar"));
assert.ok(legacySettingsAsset.includes("battleHpBars:{"));
const indexHtmlText = fs.readFileSync(new URL("./index.html", import.meta.url), "utf8");
assert.ok(!/material-symbols-[A-Za-z0-9_-]+\.woff2/.test(indexHtmlText));
assert.ok(!indexHtmlText.includes("pokem.onl"));
assert.ok(indexHtmlText.includes("https://91.146.159.189:8090/"));
const generatedGameText = fs.readFileSync(new URL("./mods/_generated/assets/game.js", import.meta.url), "utf8");
const generatedStatusBadgeText = fs.readFileSync(new URL("./mods/_generated/assets/status-badge.js", import.meta.url), "utf8");
const wildsDueMatch = legacyGameAsset.match(/wildsDue\(e\)\{([^}]+)\}/);
assert.ok(wildsDueMatch, "The client should define local wild-spawn gating");
const wildsDue = new Function(`return function(e){${wildsDueMatch[1]}}`)();
assert.equal(wildsDue.call({
  touring: false,
  realPlaysOnline: () => true,
  inChannel: () => false,
  region: "world:kanto",
}, "world:kanto"), false, "local wild spawns should not wait for server data while disconnected");
assert.equal(wildsDue.call({
  touring: false,
  realPlaysOnline: () => true,
  inChannel: () => true,
  region: "world:kanto",
}, "world:kanto"), false, "the connected world should use client-local wild spawns");
const statsCachePatch = onlineCountManifest.patches.find((patch) => patch.asset === "status-badge.js");
assert.ok(statsCachePatch, "Online-count refresh should shorten the shared server-stats cache");
assert.ok(generatedStatusBadgeText.includes(statsCachePatch.replace), "The shared stats cache should expire before the next online-count poll");
assert.ok(!generatedGameText.includes("/w/0/health"));
assert.match(generatedGameText, /measurePings\(\)\{return this\.pinging\?\?=\(async\(\)=>\{[\s\S]*?\/api\/ping/);
assert.ok(!generatedGameText.includes("`keydown`,`focus`"));
assert.ok(generatedGameText.includes("navigator.userActivation.hasBeenActive"));
assert.ok(!generatedGameText.includes("pokem.onl Staff"));
assert.ok(!generatedGameText.includes("title:`pokem.onl`"));
const generatedAwText = fs.readFileSync(new URL("./mods/_generated/assets/authoredworld.js", import.meta.url), "utf8");
assert.ok(generatedAwText.includes("c=document.createElement(`canvas`).getContext(`2d`,{willReadFrequently:!0}),l=new Map"));
for (const assetName of [...new Set(legacyManifest.patches.map((patch) => patch.asset).filter((asset) => asset.endsWith(".js")))]) {
  const generatedText = fs.readFileSync(new URL(`./mods/_generated/assets/${assetName}`, import.meta.url), "utf8");
  assert.ok(!/https?:\/\/[^"`\x27\s<>]*?pokem\.onl/i.test(generatedText), `${assetName} must not reference pokem.onl URLs`);
}

try {
  const assets = path.join(root, "assets");
  const sourceAssets = path.join(root, "client-source", "assets");
  fs.mkdirSync(assets, { recursive: true });
  fs.mkdirSync(sourceAssets, { recursive: true });

  const terrainRoot = path.join(root, "terrain-cache");
  const terrainAssets = path.join(terrainRoot, "assets");
  fs.mkdirSync(terrainAssets, { recursive: true });
  fs.mkdirSync(path.join(terrainRoot, "mods", "legacy-client-features"), { recursive: true });
  fs.writeFileSync(path.join(terrainAssets, "names.js"), "export {};");
  fs.writeFileSync(path.join(terrainAssets, "test.json"), JSON.stringify({ size: 1 }));
  const terrainMapPath = path.join(terrainAssets, "world-test.json");
  fs.writeFileSync(terrainMapPath, JSON.stringify({ h: [] }));
  await buildTerrainHealsAsset(terrainRoot);
  const terrainCachePath = path.join(terrainRoot, "mods", "legacy-client-features", "terrain-heals-cache.json");
  const initialTerrainCache = fs.readFileSync(terrainCachePath, "utf8");
  const initialTerrainSignature = JSON.parse(initialTerrainCache).regions.test.sig;
  fs.writeFileSync(path.join(terrainAssets, "names.js"), "throw new Error('cache hit must not load client bundle');");
  fs.utimesSync(terrainMapPath, new Date("2000-01-01T00:00:00Z"), new Date("2000-01-01T00:00:00Z"));
  await buildTerrainHealsAsset(terrainRoot);
  assert.equal(fs.readFileSync(terrainCachePath, "utf8"), initialTerrainCache, "map mtime-only changes should reuse cached terrain heals");
  fs.writeFileSync(terrainMapPath, JSON.stringify({ h: [], revision: 1 }));
  await buildTerrainHealsAsset(terrainRoot);
  const updatedTerrainSignature = JSON.parse(fs.readFileSync(terrainCachePath, "utf8")).regions.test.sig;
  assert.notEqual(updatedTerrainSignature, initialTerrainSignature, "changed map contents should invalidate terrain-heal cache");

  const sources = {
    "main-ABCDEFGH.js": 'import("./feature-IJKLMNOP.js"); import("./feature-QRSTUVWX.js");',
    "main-style-QRSTUVWX.css": 'body { background: url("./icon-YZabcdef.png"); }',
    "feature-IJKLMNOP.js": 'export const icon = "/assets/icon-YZabcdef.png";',
    "feature-QRSTUVWX.js": "export const second = true;",
    "icon-YZabcdef.png": "image-bytes",
  };
  for (const [name, content] of Object.entries(sources)) {
    fs.writeFileSync(path.join(sourceAssets, name), content);
  }
  fs.writeFileSync(path.join(assets, "legacy-unreferenced-a234567B.js"), "preserve me in source");
  fs.writeFileSync(path.join(assets, "cave-camp-cut.js"), "normal hyphenated filename");
  fs.writeFileSync(path.join(assets, "cave-celadon-grotto-2.js"), "collision alias");
  fs.writeFileSync(path.join(root, "client-build.json"), JSON.stringify({
    entry: "main-ABCDEFGH.js",
    styles: ["main-style-QRSTUVWX.css"],
    files: Object.keys(sources),
  }));

  const result = buildClientAssets(root);
  assert.equal(result.entry, "main.js");
  assert.match(fs.readFileSync(path.join(assets, "main.js"), "utf8"), /import\("\.\/feature\.js"\)/);
  assert.match(fs.readFileSync(path.join(assets, "main.js"), "utf8"), /import\("\.\/feature-2\.js"\)/);
  assert.ok(fs.existsSync(path.join(assets, "feature-2.js")));
  assert.match(fs.readFileSync(path.join(assets, "main-style.css"), "utf8"), /\.\/icon\.png/);
  assert.equal(fs.readFileSync(path.join(sourceAssets, "main-ABCDEFGH.js"), "utf8"), sources["main-ABCDEFGH.js"]);
  assert.equal(fs.readFileSync(path.join(sourceAssets, "legacy-unreferenced-a234567B.js"), "utf8"), "preserve me in source");
  assert.equal(fs.readFileSync(path.join(assets, "cave-camp-cut.js"), "utf8"), "normal hyphenated filename");
  assert.equal(fs.readFileSync(path.join(assets, "cave-celadon-grotto-2.js"), "utf8"), "collision alias");
  assert.equal(fs.readdirSync(assets).some((name) => {
    if (/-\d+\.[^.]+$/.test(name)) return false;
    const match = /-([A-Za-z0-9_-]{8})\.[^.]+$/.exec(name);
    return match && /[A-Z0-9_]/.test(match[1]);
  }), false);
  assert.match(fs.readFileSync(path.join(assets, "client-entry-core.js"), "utf8"), /main-style\.css/);
  assert.match(fs.readFileSync(path.join(assets, "client-entry.js"), "utf8"), /client-entry-core\.js/);
  assert.throws(() => applyModPatches("base", [{ asset: "game.js", find: "missing", replace: "changed" }], "stale-mod", "game.js"), /expected 1 match/);

  for (const id of ["mod-a", "mod-b"]) {
    const modAssets = path.join(root, "mods", id, "assets");
    fs.mkdirSync(modAssets, { recursive: true });
    fs.writeFileSync(path.join(modAssets, "main.js"), id);
  }
  const enabledPath = path.join(root, "mods", "enabled.json");
  fs.writeFileSync(enabledPath, JSON.stringify({ enabled: ["mod-a", "mod-b"] }));
  assert.equal(resolveModOverride("/assets/main.js", root), path.join(root, "mods", "mod-a", "assets", "main.js"));
  assert.equal(resolveModOverride("/assets/../../secret.js", root), null);
  assert.equal(resolveModOverride("/index.html", root), null);

  fs.writeFileSync(enabledPath, JSON.stringify({ enabled: ["mod-b"] }));
  assert.equal(resolveModOverride("/assets/main.js", root), path.join(root, "mods", "mod-b", "assets", "main.js"));

  const wikiRoot = path.join(root, "wiki");
  fs.mkdirSync(path.join(wikiRoot, "assets"), { recursive: true });
  fs.mkdirSync(path.join(wikiRoot, "hu"), { recursive: true });
  fs.writeFileSync(path.join(wikiRoot, "index.html"), "<title>pokem.onl wiki</title>");
  fs.writeFileSync(path.join(wikiRoot, "hu", "index.html"), "<title>pokem.onl wiki</title>");
  fs.writeFileSync(path.join(wikiRoot, "assets", "wiki.js"), "P(`The pokem.onl wiki`);");
  const wikiBrandPatch = {
    paths: ["index.html", "hu/index.html"],
    find: "pokem.onl wiki",
    replace: "Pokémon Forever Wiki",
    expected: 1,
  };
  assert.equal(
    applyWikiPatches("<title>pokem.onl wiki</title>", [wikiBrandPatch], "test-mod", "index.html"),
    "<title>Pokémon Forever Wiki</title>",
  );
  assert.throws(() => applyWikiPatches("upstream changed", [wikiBrandPatch], "test-mod", "index.html"), /expected 1 match/);

  const romModSource = path.join(root, "mods", "rom-autoload", "src");
  const foreverModSource = path.join(root, "mods", "pokemon-forever", "src");
  const tweakMod = path.join(root, "mods", "test-tweak");
  fs.mkdirSync(romModSource, { recursive: true });
  fs.mkdirSync(foreverModSource, { recursive: true });
  fs.mkdirSync(tweakMod, { recursive: true });
  fs.writeFileSync(path.join(romModSource, "rom-autoload.js"), "autoLoadLocalRoms();");
  fs.writeFileSync(path.join(foreverModSource, "brand.js"), "applyPokemonForeverBrand();");
  const oldWordmark = '<span>p</span><i class="pokeball" aria-hidden="true"></i><span>kem</span><span class="tld">.onl</span>';
  const newWordmark = '<span>Pokemon</span> <span class="tld">Forever</span>';
  const oldLandingWordmark = `<h1 class="mark" aria-label="pokem.onl">${oldWordmark}</h1>`;
  const newLandingWordmark = `<h1 class="mark" aria-label="Pokemon Forever">${newWordmark}</h1>`;
  const oldPhoneWordmark = '<span class="splash">p<i class="pokeball"></i>kem<b>.onl</b></span>';
  const newPhoneWordmark = '<span class="splash pokemon-forever-splash"><span>Pokemon</span><b>Forever</b></span>';
  const gateLegal = "Use only copies of games you own. pokem.onl is an unofficial fan game, not affiliated with Nintendo, The Pokémon Company or GAME FREAK, and supplies no game files.";
  const landingLegal = "pokem.onl is an unofficial, free fan game. It is not affiliated with or endorsed by Nintendo, The Pokémon Company, GAME FREAK or Creatures, and it supplies no game files: everything from the games is read from copies you provide.";
  const ownFiles = "Use only copies of games you own. pokem.onl supplies no game files.";
  const gateReady = "!e.missing.length&&!e.unparsed.some(i)&&![...t.keys()].some(i)&&a()";
  const gateCallback = "};yb&&(";
  fs.writeFileSync(path.join(assets, "game.js"), `missing:vp.filter(e=>!e.games.some(e=>t.has(e))); ${gateReady}; ${gateCallback} ${gateLegal}; legalNotice(); firstHook();${oldWordmark.repeat(3)}`);
  fs.writeFileSync(path.join(assets, "landing-2.js"), `${oldLandingWordmark}${oldPhoneWordmark}${landingLegal}${ownFiles}`);
  fs.writeFileSync(path.join(assets, "landing.css"), "#landing .splash{font:800 14cqw/1 var(--dv-font); color:#fff;justify-content:center;align-items:baseline;display:flex;position:absolute;top:22%;left:0;right:0}");
  fs.writeFileSync(path.join(assets, "client-entry-core.js"), "bootClient();");
  fs.writeFileSync(path.join(root, "manifest.webmanifest"), JSON.stringify({ name: "Old name", short_name: "Old" }));
  fs.writeFileSync(path.join(root, "mods", "rom-autoload", "mod.json"), JSON.stringify({
    clientScripts: ["rom-autoload.js"],
    patches: [
      { asset: "game.js", find: "missing:vp.filter(e=>!e.games.some(e=>t.has(e)))", replace: "missing:yp.filter(e=>!e.games.some(e=>t.has(e)))", expected: 1 },
      { asset: "game.js", find: gateReady, replace: "!e.missing.length&&!e.unparsed.some(i)&&![...t.keys()].some(i)&&(!window.__pmpRomAutoloadRequired||window.__pmpRomAutoloadDone)&&a()", expected: 1 },
      { asset: "game.js", find: gateCallback, replace: "};window.addEventListener(\"pmp-rom-autoload-done\",f);yb&&(", expected: 1 },
    ],
  }));
  fs.writeFileSync(path.join(root, "mods", "pokemon-forever", "mod.json"), JSON.stringify({
    clientScripts: ["brand.js"],
    wikiPatches: [
      wikiBrandPatch,
      {
        path: "assets/wiki.js",
        find: "The pokem.onl wiki",
        replace: "The Pokémon Forever Wiki",
        expected: 1,
      },
    ],
    patches: [
      { asset: "game.js", find: oldWordmark, replace: newWordmark, expected: 3 },
      { asset: "landing-2.js", find: oldLandingWordmark, replace: newLandingWordmark, expected: 1 },
      { asset: "landing-2.js", find: oldPhoneWordmark, replace: newPhoneWordmark, expected: 1 },
      { asset: "landing.css", find: "#landing .splash{font:800 14cqw/1 var(--dv-font);", replace: "#landing .splash{font:800 12cqw/1 var(--dv-font);white-space:normal;", expected: 1 },
      { asset: "landing.css", find: "justify-content:center;align-items:baseline;display:flex;position:absolute;top:22%;left:0;right:0", replace: "justify-content:center;align-items:center;flex-direction:column;display:flex;position:absolute;top:22%;left:50%;right:auto;transform:translateX(-50%);width:100%;box-sizing:border-box;text-align:center", expected: 1 },
      { asset: "game.js", find: gateLegal, replace: gateLegal.replaceAll("pokem.onl", "Pokemon Forever"), expected: 1 },
      { asset: "landing-2.js", find: landingLegal, replace: landingLegal.replaceAll("pokem.onl", "Pokemon Forever"), expected: 1 },
      { asset: "landing-2.js", find: ownFiles, replace: ownFiles.replaceAll("pokem.onl", "Pokemon Forever"), expected: 1 },
    ],
  }));
  fs.writeFileSync(path.join(tweakMod, "mod.json"), JSON.stringify({
    patches: [{ asset: "game.js", find: "firstHook()", replace: "firstHook(); secondHook()", expected: 1 }],
  }));
  fs.writeFileSync(enabledPath, JSON.stringify({ enabled: ["pokemon-forever", "rom-autoload", "test-tweak"] }));
  buildRomAutoloadMod(root);
  buildPokemonForeverMod(root);
  const composed = composeModOverlays(root);
  const foreverAssets = path.join(root, "mods", "pokemon-forever", "assets");
  assert.equal(JSON.parse(fs.readFileSync(path.join(foreverAssets, "pokemon-forever.webmanifest"), "utf8")).name, "Pokemon Forever");
  const composedGame = fs.readFileSync(path.join(root, "mods", "_generated", "assets", "game.js"), "utf8");
  const composedEntry = fs.readFileSync(path.join(root, "mods", "_generated", "assets", "client-entry.js"), "utf8");
  assert.match(composedGame, /missing:yp\.filter/);
  assert.match(composedGame, /__pmpRomAutoloadRequired\|\|window\.__pmpRomAutoloadDone/);
  assert.match(composedGame, /pmp-rom-autoload-done/);
  assert.match(composedGame, /firstHook\(\); secondHook\(\)/);
  assert.match(composedGame, /legalNotice\(\)/);
  assert.equal(composedGame.split(oldWordmark).length - 1, 0);
  assert.equal(composedGame.split(newWordmark).length - 1, 3);
  assert.ok(composedGame.includes(gateLegal.replaceAll("pokem.onl", "Pokemon Forever")));
  assert.ok(!composedGame.includes(gateLegal));
  const composedLanding = fs.readFileSync(path.join(root, "mods", "_generated", "assets", "landing-2.js"), "utf8");
  assert.ok(composedLanding.includes(landingLegal.replaceAll("pokem.onl", "Pokemon Forever")));
  assert.ok(composedLanding.includes(ownFiles.replaceAll("pokem.onl", "Pokemon Forever")));
  assert.ok(composedLanding.includes(newLandingWordmark));
  assert.ok(!composedLanding.includes(oldLandingWordmark));
  assert.ok(composedLanding.includes(newPhoneWordmark));
  assert.ok(!composedLanding.includes(oldPhoneWordmark));
  const phoneCss = fs.readFileSync(path.join(root, "mods", "_generated", "assets", "landing.css"), "utf8");
  assert.match(phoneCss, /font:800 12cqw\/1 var\(--dv-font\);white-space:normal/);
  assert.match(phoneCss, /align-items:center;flex-direction:column/);
  assert.ok(!composedLanding.includes("pokem.onl"));
  assert.ok(composed.patchedAssets.includes("game.js"));
  assert.match(composedEntry, /client-entry-core\.js/);
  assert.ok(composedEntry.indexOf("mod-pokemon-forever-brand.js") < composedEntry.indexOf("mod-rom-autoload-rom-autoload.js"));
  assert.equal(fs.existsSync(path.join(foreverAssets, "game.js")), false);
  assert.equal(fs.existsSync(path.join(romModSource, "..", "assets", "game.js")), false);
  assert.equal(composed.patchedWiki.length, 3);
  assert.equal(
    resolveModOverride("/wiki/index.html", root),
    path.join(root, "mods", "_generated", "wiki", "index.html"),
  );
  assert.equal(
    resolveModOverride("/wiki/hu/index.html", root),
    path.join(root, "mods", "_generated", "wiki", "hu", "index.html"),
  );
  assert.equal(
    fs.readFileSync(path.join(root, "mods", "_generated", "wiki", "assets", "wiki.js"), "utf8"),
    "P(`The Pokémon Forever Wiki`);",
  );
  assert.equal(resolveModOverride("/wiki/../../secret", root), null);

  const previousRemote = process.env.ROM_SOURCE_ALLOW_REMOTE;
  delete process.env.ROM_SOURCE_ALLOW_REMOTE;
  assert.equal(canAccessLocalRomSource({ socket: { remoteAddress: "::ffff:127.0.0.1" } }), true);
  assert.equal(canAccessLocalRomSource({ socket: { remoteAddress: "192.168.1.25" } }), false);
  process.env.ROM_SOURCE_ALLOW_REMOTE = "1";
  assert.equal(canAccessLocalRomSource({ socket: { remoteAddress: "192.168.1.25" } }), true);
  if (previousRemote === undefined) delete process.env.ROM_SOURCE_ALLOW_REMOTE;
  else process.env.ROM_SOURCE_ALLOW_REMOTE = previousRemote;

  const repoGeneratedGame = path.join(process.cwd(), "mods", "_generated", "assets", "game.js");
  const repoGeneratedAw = path.join(process.cwd(), "mods", "_generated", "assets", "authoredworld.js");
  if (fs.existsSync(repoGeneratedGame) && fs.existsSync(repoGeneratedAw)) {
    for (const jsFile of fs.readdirSync(path.join(process.cwd(), "mods", "_generated", "assets"))) {
      if (jsFile.endsWith(".js")) {
        execFileSync(process.execPath, ["--check", path.join(process.cwd(), "mods", "_generated", "assets", jsFile)], { stdio: "pipe" });
      }
    }
    const genGame = fs.readFileSync(repoGeneratedGame, "utf8");
    const genAw = fs.readFileSync(repoGeneratedAw, "utf8");
    assert.match(genAw, /let _pfY=\(\)=>new Promise\(e=>setTimeout\(e,0\)\)/);
    assert.match(genAw, /var [\w$]+=1024,/);
    assert.match(genGame, /\{near:320,far:520\};/);
    assert.match(genGame, /let _rows=\[\.\.\.n\.rows\.values\(\)\];await new Promise\(e=>setTimeout\(e,0\)\);/);
    assert.match(genGame, /fileTextAsync\?await [\w$]+\.fileTextAsync/);
    assert.match(genGame, /legacyAutoBattleBtn/);
    assert.match(genGame, /let actors=[\w$]+\.who\(\)/);
    assert.ok(!genGame.includes("XU.who()"));
    assert.match(genGame, /updateLegacyAutoBattle\(\)/);
    assert.match(genGame, /setInterval\(\(\)=>\{[\w$]+\(\),[\w$]+\(\)\},6e4\)/);
    assert.match(genGame, /(?:await this\.ensure\(e,n\)\.catch\(\(\)=>\{\}\)|this\.cache\(e,n\)),await new Promise\(e=>setTimeout\(e,250\)\)/);
    assert.match(genGame, /\(\(i\.changes\?\?\[\]\)\.map\(e=>e\.title\),i\.version\|\|t\)/);
    assert.match(genGame, /c\.place\?\.startsWith\(`room:`\)&&n\.key!==c\.place\?await [\w$]+\(c\.place,u\.at\)/);
    assert.match(genGame, /t\.where\?[\w$]+\(t\.where\):``/);
    assert.match(genGame, /e\.indoorAt\?\(e\.name\?/);
    assert.match(genGame, /roomTarget\(_forBeacon=!1\)\{let e=this\.h\.place\(\);/);
    assert.ok(genGame.includes("let _rt=this.roomTarget(!0);return _rt&&t.push(_rt),t"));
    assert.ok(genGame.includes("if(_forBeacon&&ids.some(x=>b.mark(x)))return null"));
    assert.match(genGame, /=9e5,[\w$]+=6e4,[\w$]+=6e4,[\w$]+=3e4,[\w$]+=15e3,/);
    assert.match(genGame, /setInterval\(\(\)=>this\.flushSaves\(!1\),3e4\)/);
    assert.match(genGame, /addEventListener\(`pagehide`,\(\)=>\{[\w$]+\(`full`\);for\(let _e of [\w$]+\.dirty\)/);
    assert.ok(genGame.includes("_w.ride?.on||_w.ride?.behind)return;"), "Auto-battle should pause while riding a mount");
    assert.ok(genGame.includes("__pfLiftAckAt"), "Lift should fall back to local schedule if server does not ack");
    assert.match(genGame, /epicPart\(e\.quest,e\.stage,e\.part\),[\w$]+\.book\.epicRetry\?\.\(\)/);
    assert.match(genGame, /mirror:\(\)=>null,(?:mateHere:\(\)=>[\w$]+\.mateHere\(\),)?playsOnline:\(\)=>!1/);
    assert.match(genGame, /epics\.get\(`kanto-tower-rival`\)\?\.stage===`streak`/);
    assert.match(genGame, /let t=this\.host\.uids\(\),_xy=this\.d\?\.spec\?[\w$]+\(this\.d\.spec\):null;/);
    assert.match(genGame, /siteNewer:\(\)=>fetch\(`\/api\/stats\?fresh=\$\{Date\.now\(\)\}`/);
    assert.match(genGame, /@keyframes pf-stale-in/);
    assert.match(genGame, /#stale\{top:max\(12px,env\(safe-area-inset-top\)\);left:50%;right:auto;bottom:auto;transform:translateX\(-50%\)/);
    assert.match(genGame, /\{"world-mt-silver":\[\[682,735,679,730\]\]\}/);
    const terrainHealOverride = resolveModOverride("/assets/world-terrain-heals.json", process.cwd());
    assert.equal(terrainHealOverride, path.join(process.cwd(), "mods", "legacy-client-features", "assets", "world-terrain-heals.json"));
    assert.ok(fs.existsSync(terrainHealOverride), "terrain-heal asset should be generated for the mod override");
    const terrainHealData = JSON.parse(fs.readFileSync(terrainHealOverride, "utf8"));
    const terrainHealCache = JSON.parse(fs.readFileSync(path.join(process.cwd(), "mods", "legacy-client-features", "terrain-heals-cache.json"), "utf8"));
    for (const region of ["pewter", "lavender"]) {
      assert.ok(terrainHealCache.regions[region], `Expected terrain analysis for ${region}`);
    }
    for (const [region, corrections] of Object.entries(terrainHealData)) {
      assert.ok(Array.isArray(corrections) && corrections.length > 0 && corrections.length % 2 === 0,
        `Expected valid terrain corrections for ${region}`);
    }
    assert.equal(genGame.includes("world-terrain-heals.json"), Object.keys(terrainHealData).length > 0,
      "The client should fetch terrain corrections only when the current bundle needs them");
    const repoClientAssets = JSON.parse(fs.readFileSync(path.join(process.cwd(), "assets", "client-assets.json"), "utf8"));
    const aliasedJsonSet = new Set(Object.values(repoClientAssets.aliases));
    const strayAssetJsons = fs.readdirSync(path.join(process.cwd(), "assets"))
      .filter((name) => name.endsWith(".json") && name !== "client-assets.json" && !aliasedJsonSet.has(name));
    assert.deepEqual(strayAssetJsons, [], "Expected no duplicate/stale map JSON files outside client-assets aliases");
    // Gym Leader level cap & origLevel checks
    const repoGeneratedNames = path.join(process.cwd(), "mods", "_generated", "assets", "names.js");
    assert.ok(fs.existsSync(repoGeneratedNames));
    const genNames = fs.readFileSync(repoGeneratedNames, "utf8");
    assert.match(genNames, /origLevel=new Uint8Array\([\w$]+\);gymCap\(/);
    assert.match(genNames, /trueLevel\(e\)\{return this\.origLevel\[e\]>0\?this\.origLevel\[e\]:\(this\.ownLevel\.get\(e\)\?\?this\.level\[e\]\)\}/);
    assert.match(genNames, /r===this\.me&&this\.applyCap\(n\)/);
    assert.match(genNames, /bag\.gymCapReached/);
    assert.match(genAw, /\$\{t\.level\[n\]\}\$\{t\.origLevel\?\.\[n\]>t\.level\[n\]\?` \(\$\{t\.origLevel\[n\]\}\)`:\`\`\}/);
    assert.match(genAw, /\$\{t\.level\}\$\{t\.origLevel>t\.level\?` \(\$\{t\.origLevel\}\)`:\`\`\}/);
    assert.match(genGame, /level:[\w$]+\.trueLevel\(e\),exp:/);
    assert.match(genGame, /main\.gymCapUp/);
    assert.match(genGame, /lvStr\(e\)\{let t=this\.effLv\(e\);return e&&e\.egg===void 0&&e\.level>t\?`\$\{t\} \(\$\{e\.level\}\)`:\`\$\{t\}\`\}/);
    assert.match(genGame, /gymCap:\(\)=>[\w$]+\.gymCap\([\w$]+\.progress\.badges\.length\)/);
    const regionZoneMatch = genGame.match(/let n=([\w$]+),r=n\?\.spawnOf\.get/);
    assert.ok(regionZoneMatch && !new RegExp(`\\b${regionZoneMatch[1]}\\.(me|syncCap|gymCap|trueLevel|applyCap)\\b`).test(genGame), "Must bind World methods to World instance, never Region/Zone");
    assert.match(genGame, /menus\.capOverNote/);
    assert.match(genGame, /menus\.capAtNote/);
    assert.match(genGame, /__pfLiftWait/);
    assert.match(genNames, /=800,[\w$]+=4e3,[\w$]+=400;/);
    if (genNames.includes("get badges()")) {
      assert.ok(!/\.me\.badges=/.test(genGame), "Must not assign read-only me.badges getter in generated game.js");
    }
    assert.match(genAw, /hud\.capOverNote/);
    assert.match(genAw, /hud\.capAtNote/);
    assert.match(genAw, /class="pf-cap-hint" style="grid-column:1\/-1;/);
    // Extract and unit-test updateLegacyAutoBattle engagement vs combat move selection
    const autoFnMatch = genGame.match(/function updateLegacyAutoBattle\(\)\{[\s\S]*?break\}\}\}\}/);
    assert.ok(autoFnMatch, "Generated game.js should include updateLegacyAutoBattle");
    {
      const commands = [];
      const orderMatch = genGame.match(/updateBattleHpOverlay\(\),updateLegacyAutoBattle\(\)/);
      assert.ok(orderMatch);
      const bodyStr = autoFnMatch[0];
      // Extract world/order variables used in updateLegacyAutoBattle
      const worldVar = bodyStr.match(/let _w=([\w$]+);/)?.[1];
      const ordCtlVar = bodyStr.match(/([\w$]+)\.hostile\(/)?.[1];
      assert.ok(worldVar && ordCtlVar);
      const world = {
        staging: false,
        formal: null,
        ride: { on: false, behind: false, mount: -1 },
        inRealFight: false,
        battle: -1,
        arena: -1,
        nFoes: 0,
        foes: new Int32Array(0),
        controlled: 0,
        party: [1],
        alive: [1, 1, 1],
        inBall: [0, 0, 0],
        dying: [0, 0, 0],
        action: [0, 0, 0],
        stun: [0, 0, 0],
        ceasefire: () => false,
        ordMove: [-1, -1, -1],
        ordT: [-1, 2, -1],
        moves: [0, 0, 0, 0, 105, 68, 33, 0], // slot0=Recover(heal/intent3), slot1=Counter(arch22/intent0,pow0), slot2=Tackle(damage/intent0,pow40)
        cooldown: [0, 0, 0, 0, 0, 0, 0, 0],
        px: [0, 0, 10],
        pz: [0, 0, 0],
        hp: [100, 40, 50],
        maxHp: [100, 100, 50],
        facing: [0, 0, 0],
        beset: () => -1,
        chaser: () => -1,
        nearestFoe: () => -1,
        canUse: () => true,
        tricks: { blocked: () => false },
        moveFx: { of: (m) => (m === 68 ? { arch: 22, roles: 1 } : m === 33 ? { arch: 1, roles: 1 } : null) },
        intentOf: (m) => (m === 105 ? 3 : 0),
        moveDef: (m) => ({ power: m === 33 ? 40 : 0 }),
        reachOf: (m) => (m === 68 ? 6 : 2),
        inReach: () => false,
        calls: { clear: () => {} },
        command: (a, slot, tgt) => { commands.push({ a, slot, foe: tgt.foe }); return { did: "attack", target: tgt.foe }; },
      };
      const fakeDoc = { querySelector: () => null };
      const autoCtx = {
        document: fakeDoc,
        performance: { now: () => 5000 },
        __pfAutoBattle: true,
        __pfAutoLast: 0,
        __pfAutoSlot: new Map(),
        __pfAutoAt: new Map(),
        [worldVar]: world,
        [ordCtlVar]: {
          hostile: (id) => id === 2,
          who: () => [1],
          confirmAt: () => {},
        },
        updateLegacyAutoBattle: null,
      };
      vm.runInNewContext(`${bodyStr}; this.updateLegacyAutoBattle = updateLegacyAutoBattle;`, autoCtx);
      // Out of combat while walking onto wild target 2 (`ordT[1] = 2`, not yet in battle):
      // auto battle must stay dormant until combat has actually started
      autoCtx.updateLegacyAutoBattle();
      assert.deepEqual(commands, []);
      // Once engaged in combat (nFoes > 0), auto battle activates and picks moves normally
      autoCtx.__pfAutoLast = 0;
      autoCtx.__pfAutoAt.clear();
      world.nFoes = 1;
      world.foes = new Int32Array([2]);
      world.hp[1] = 40;
      autoCtx.updateLegacyAutoBattle();
      assert.deepEqual(commands, [{ a: 1, slot: 0, foe: 2 }]);
      // With high HP in combat, picks Tackle (slot 2) over Counter (slot 1)
      commands.length = 0;
      autoCtx.__pfAutoLast = 0;
      autoCtx.__pfAutoAt.clear();
      world.hp[1] = 100;
      autoCtx.updateLegacyAutoBattle();
      assert.deepEqual(commands, [{ a: 1, slot: 2, foe: 2 }]);
    }
    // Extract and unit-test runtime gymCap / applyCap / syncCap / trueLevel logic directly
    const capSnippetMatch = genNames.match(/gymCap\(e=this\.me\?\.badges\?\?0\)\{[\s\S]*?syncCap\(e=this\.me\)\{[\s\S]*?return n\}/);
    assert.ok(capSnippetMatch, "Generated names.js should expose gymCap..syncCap methods");
    const FakeWorld = new Function(`
      return class FakeWorld {
        constructor() {
          this.me = { actor: 0, badges: 0, party: [1, 2], dueling: false };
          this.owner = [0, 0, 0];
          this.alive = [1, 1, 1];
          this.level = new Uint8Array([0, 32, 8]);
          this.origLevel = new Uint8Array(3);
          this.maxHp = new Float32Array([100, 120, 40]);
          this.hp = new Float32Array([60, 60, 40]);
          this.ownLevel = new Map();
          this.serverDecides = false;
          this.breed = { isEgg: () => false };
          this.tower = { holds: () => false };
        }
        hpFor(e) { return this.level[e] * 4; }
        fainted(e) { return this.hp[e] <= 0; }
        ${capSnippetMatch[0]}
      };
    `)();
    const fw = new FakeWorld();
    assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((b) => fw.gymCap(b)), [10, 15, 28, 34, 40, 47, 53, 59, 100, 100]);
    fw.syncCap();
    assert.equal(fw.level[1], 10);
    assert.equal(fw.origLevel[1], 32);
    assert.equal(fw.trueLevel(1), 32);
    assert.equal(fw.maxHp[1], 40);
    assert.equal(fw.hp[1], 20);
    assert.equal(fw.level[2], 8);
    assert.equal(fw.origLevel[2], 0);
    assert.equal(fw.trueLevel(2), 8);
    fw.me.badges = 1;
    fw.syncCap();
    assert.equal(fw.level[1], 15);
    assert.equal(fw.origLevel[1], 32);
    fw.me.badges = 3;
    fw.syncCap();
    assert.equal(fw.level[1], 32);
    assert.equal(fw.origLevel[1], 0);
    assert.equal(fw.trueLevel(1), 32);
    // Online mode (serverDecides = true) must still enforce the Gym Leader level cap
    const fwOnline = new FakeWorld();
    fwOnline.serverDecides = true;
    assert.equal(fwOnline.capForActor(1), 10);
    assert.equal(fwOnline.capForActor(2), 10);
    fwOnline.syncCap();
    assert.equal(fwOnline.level[1], 10);
    assert.equal(fwOnline.origLevel[1], 32);
    const huLocale = fs.readFileSync(path.join(process.cwd(), "mods", "hungarian-locale", "assets", "hu.js"), "utf8");
    assert.match(huLocale, /"bag\.gymCapReached":/);
    assert.match(huLocale, /"main\.gymCapUp":/);
    assert.match(huLocale, /"menus\.capOverNote":/);
    assert.match(huLocale, /"hud\.capAtNote":/);
    const genManifest = JSON.parse(fs.readFileSync(path.join(process.cwd(), "mods", "_generated", "build-manifest.json"), "utf8"));
    assert.match(String(genManifest.version || ""), /\+[a-f0-9]{8}$/);
    assert.match(String(genManifest.client || ""), /^[a-f0-9]{12}$/);
    assert.ok(generatedGameText.includes("e===`weather`||e===`boats`"), "Phone go() must handle boats screen");
    assert.ok(generatedGameText.includes("case`mail`:this.claim(e.n);return;case`letter`:e.tr?this.host.translated?.(e.tr):this.fetchLetters();return;"), "World WS must handle live letter notifications");
    assert.ok(generatedGameText.includes("async fetchLetters(){if(!this.session||!this.host.ready())return;"), "fetchLetters must wait for host readiness");
    assert.ok(generatedGameText.includes("!this.log.some(x=>!x.me&&x.who===c&&x.text===n&&x.irl===o)"), "Phone letter handler must deduplicate delivered messages");

    // Verify battle recall -> pick switch target does not re-throw the recalled Pokémon
    {
      const eetStart = generatedGameText.search(/function [\w$]+\(\)\{let e=!![\w$]+\.formal\?\.duel;/);
      assert.ok(eetStart >= 0, "Expected battle auto-send function in generated game.js");
      const eetEnd = generatedGameText.indexOf("var ", eetStart);
      assert.ok(eetEnd > eetStart, "Expected end of battle auto-send function in generated game.js");
      const eetSrc = generatedGameText.slice(eetStart, eetEnd);
      const eetHeader = eetSrc.match(/^function ([\w$]+)\(\)\{let e=!!([\w$]+)\.formal\?\.duel;if\(!e&&\(([\w$]+)\.ending\|\|\2\.leaving\)\)\{([\w$]+)=0;return\}if\(e\?\2\.staging\|\|([\w$]+)>0\|\|([\w$]+)\(\):\2\.battle<0\|\|\5>0\|\|\2\.hp\[0\]<=0\|\|\6\(\)\|\|([\w$]+)>=0\|\|\2\.walker>=0\|\|\2\.staging\)\{\4=0,\(!\2\.formal\|\|\2\.staging\)&&\(([\w$]+)\(\),([\w$]+)\.length=0\);return\}(?:let t=\2\.party\.filter\(([\w$]+)\)\.length;if\(t>=\(e\?1:\2\.formal\?\.field\?\?1\)\)\{\4=0,\8\(\),\9\.length=0;for\(let e of \2\.party\)\10\(e\)&&\9\.push\(e\);return\}|if\(\2\.party\.some\(([\w$]+)\)\)\{\4=0,\8\(\),\9\.length=0;for\(let e of \2\.party\)\11\(e\)&&\9\.push\(e\);return\})/);
      assert.ok(eetHeader, "Expected Eet header identifiers");
      const [, eetFn, wVar, endObjVar, dwVar, koVar, r2Fn, c4Var, jwClearFn, kwVar, jwNewFn, jwOldFn] = eetHeader;
      const jwFn = jwNewFn ?? jwOldFn;
      const eetBody = eetSrc.match(new RegExp(`${kwVar}\\.length&&=\\(!([\\w$]+)&&!${wVar}\\.staging&&${kwVar}\\.some\\(e=>!${wVar}\\.alive\\[e\\]\\|\\|${wVar}\\.dying\\[e\\]\\|\\|${wVar}\\.hp\\[e\\]<=0\\)&&\\(([\\w$]+)=!0\\),0\\);let [\\w$]+=([\\w$]+)\\.fight,[\\w$]+=[\\w$]+=>([\\w$]+)\\([\\w$]+\\)(?:&&!!${wVar}\\.inBall\\[[\\w$]+\\])?&&\\(!e\\|\\|!![\\w$]+\\?\\.allowed\\([\\w$]+\\)\\),([\\w$]+)=\\[\\.\\.\\.([\\w$]+)\\.selected\\]\\[0\\],[\\w$]+=([\\w$]+)>=0&&[\\w$]+\\(\\7\\)&&${wVar}\\.inBall\\[\\7\\]\\?\\7:-1,[\\s\\S]*?let [\\w$]+=[\\w$]+>=0\\?[^;]+?:([\\w$]+)\\(\\);if\\([\\w$]+===\`open\`\\|\\|[\\w$]+===null&&\\+\\+${dwVar}<40\\|\\|([\\w$]+)\\.is\\(\`throw\`\\)\\|\\|${wVar}\\.ballCd>8\\|\\|${wVar}\\.catchT>0\\|\\|${wVar}\\.balls\\.some\\(e=>e\\.carry>=0\\)\\)return;let [\\w$]+=\\1&&[\\w$]+\\(\\1\\.a\\)&&${wVar}\\.inBall\\[\\1\\.a\\]\\?\\1:null,[\\w$]+=\\1\\?\\{x:\\1\\.x,z:\\1\\.z\\}:void 0;${jwClearFn}\\(\\),[\\w$]+>=0\\?([\\w$]+)\\([\\w$]+,[\\w$]+\\):\\5!==void 0&&[\\w$]+\\(\\5\\)&&${wVar}\\.inBall\\[\\5\\]\\?\\10\\(\\5,[\\w$]+\\):[\\w$]+\\?\\10\\([\\w$]+\\.a,[\\w$]+\\):\\10\\([\\w$]+\\)\\}$`));
      assert.ok(eetBody, "Expected patched recall fallback in battle auto-send function");
      const [, rwVar, awVar, netVar, qwFn, , orderVar, pwVar, detFn, muVar, mwFn] = eetBody;
      const eetKo = eetSrc.match(new RegExp(`if\\(!e&&[\\w$]+<0\\)\\{([\\w$]+)=([\\w$]+)\\(([\\w$]+)\\[${wVar}\\.battle\\]\\),([\\w$]+)\\(([\\w$]+)\\(\`main\\.trainerWonNoMons\``));
      assert.ok(eetKo, "Expected KO handler identifiers in battle auto-send function");
      const [, a1Var, ustFn, trainersVar, p1Fn, i18nFn] = eetKo;

      const zwRegex = new RegExp(`function ([\\w$]+)\\(e,t=!0\\)\\{e<0\\|\\|\\(${qwFn}\\(e\\)\\?\\(${orderVar}\\.selected\\.clear\\(\\),e>=0&&${orderVar}\\.selected\\.add\\(e\\),${jwFn}\\(e\\)&&([\\w$]+)\\(([\\w$]+)\\(e\\),${wVar}\\.px\\[e\\],${wVar}\\.py\\[e\\]\\+1\\.4,${wVar}\\.pz\\[e\\],\`weak\`\\),e>=0&&${jwFn}\\(e\\)&&([\\w$]+)\\(\\)&&!${wVar}\\.staging&&\\(${pwVar}=-1\\),e>=0&&${wVar}\\.leadOpen\\?\\(([\\w$]+)=${wVar}\\.inBall\\[e\\]\\?e:-1,([\\w$]+)&&([\\w$]+)\\(!1\\)\\):e>=0&&${wVar}\\.inBall\\[e\\]&&\\4\\(\\)&&!${wVar}\\.staging\\?\\(${wVar}\\.party\\.some\\(${jwFn}\\)\\?\\(\\(!${netVar}\\.fight\\|\\|${netVar}\\.fight\\.allowed\\(e\\)\\)&&\\(${pwVar}=e\\),([\\w$]+)\\(e\\)\\):${netVar}\\.fight&&!${netVar}\\.fight\\.allowed\\(e\\)\\?\\(([\\w$]+)\\(null\\),\\2\\(${i18nFn}\\(\`main\\.notInYourTeam\`,\`Not in your team for this duel\`\\),${wVar}\\.px\\[0\\],${wVar}\\.py\\[0\\]\\+${wVar}\\.air\\[0\\]\\+1\\.8,${wVar}\\.pz\\[0\\],\`weak\`\\)\\):\\(${pwVar}=e,\\6&&\\7\\(!1\\)\\)\\):e>=0&&${wVar}\\.inBall\\[e\\]\\?t&&!\\(\\6&&([\\w$]+)===e\\)\\?\\7\\(!0,e\\):!t&&\\6&&\\7\\(!1\\):\\6&&\\10>=0&&\\7\\(!1\\),([\\w$]+)>=0&&\\11!==e&&([\\w$]+)\\(-1\\),([\\w$]+)\\(\\),([\\w$]+)\\(\\),([\\w$]+)\\(\\),([\\w$]+)\\(\`pick\`\\)\\):\\(\\9\\(null\\),${wVar}\\.party\\.includes\\(e\\)&&\\2\\(${i18nFn}\\(\`main\\.cantBattleNow\`,\`\\{name\\} can't battle right now\`,\\{name:\\3\\(e\\)\\}\\),${wVar}\\.px\\[0\\],${wVar}\\.py\\[0\\]\\+${wVar}\\.air\\[0\\]\\+1\\.8,${wVar}\\.pz\\[0\\],\`weak\`\\)\\)\\)\\}`);
      const zwMatch = generatedGameText.match(zwRegex) ?? (() => {
        let zwSrc = "";
        let zwFn = "";
        for (const match of generatedGameText.matchAll(/function ([\w$]+)\(e,t=!0\)\{/g)) {
          const end = generatedGameText.indexOf("function ", match.index + match[0].length);
          const candidate = generatedGameText.slice(match.index, end < 0 ? undefined : end);
          if (candidate.includes("main.notInYourTeam") && candidate.includes("leadOpen")
            && candidate.includes("main.cantBattleNow")) {
            [zwFn] = match.slice(1);
            zwSrc = candidate;
            break;
          }
        }
        assert.ok(zwSrc, "Expected party selection function in generated game.js");
        const capture = (pattern, label) => {
          const result = zwSrc.match(pattern);
          assert.ok(result, `Expected ${label} in party selection function`);
          return result;
        };
        const [, jFn] = capture(/[\w$]+\(e\)&&([\w$]+)\(Q\(e\),/, "battle notice call");
        const [, qFn] = capture(/[\w$]+\(e\)&&[\w$]+\(([\w$]+)\(e\),/, "Pokémon name call");
        const [, xwFn] = capture(/(?:[\w$]+>=0&&)?[\w$]+\(e\)&&([\w$]+)\(\)&&![\w$]+\.staging&&/, "battle state check");
        const [, iwVar] = capture(/leadOpen\?\(([\w$]+)=[\w$]+\.inBall\[e\]/, "lead-open state");
        const [, cuVar, buFn] = capture(/leadOpen\?\([\w$]+=[\w$]+\.inBall\[e\]\?e:-1,([\w$]+)&&([\w$]+)\(!1\)/, "Poké Ball state");
        const [, tetFn] = capture(/\.party\.some\([\w$]+\)\?\([\s\S]*?,([\w$]+)\(e\)\):/, "battle send call");
        const [, , djFn] = capture(/\.fight&&!([\w$]+)\.fight\.allowed\(e\)\?\(([\w$]+)\(null\),/, "duel rejection");
        const [, , fuVar] = capture(/!\(([\w$]+)&&([\w$]+)===e\)\?[\w$]+\(!0,e\)/, "recall target state");
        const [, zuVar, , awFn] = capture(/,([\w$]+)>=0&&([\w$]+)!==e&&([\w$]+)\(-1\),/, "battle selection reset");
        const [, rgFn, k7Fn, b7Fn, klFn] = capture(/,([\w$]+)\(\),([\w$]+)\(\),([\w$]+)\(\),([\w$]+)\(`pick`\)/, "selection refresh calls");
        return [
          zwSrc, zwFn, jFn, qFn, xwFn, iwVar, cuVar, buFn, tetFn, djFn,
          fuVar, zuVar, awFn, rgFn, k7Fn, b7Fn, klFn,
        ];
      })();
      assert.ok(zwMatch, "Expected patched party selection function in generated game.js");
      const [
        zwSrc, zwFn, jFn, qFn, xwFn, iwVar, cuVar, buFn, tetFn, djFn, fuVar, zuVar, awFn, rgFn, k7Fn, b7Fn, klFn,
      ] = zwMatch;
      const sent = [];
      const toasts = [];
      const ctx = {
        [wVar]: {
          formal: { duel: false },
          staging: false,
          battle: 5,
          leaving: false,
          hp: { 0: 100, 1: 50, 2: 50 },
          px: { 0: 0, 1: 10, 2: 0 },
          py: { 0: 0, 1: 0, 2: 0 },
          pz: { 0: 0, 1: 20, 2: 0 },
          air: { 0: 0, 1: 0, 2: 0 },
          party: [1, 2],
          inBall: { 1: 1, 2: 1 },
          alive: { 1: 1, 2: 1 },
          dying: { 1: 0, 2: 0 },
          walker: -1,
          ballCd: 0,
          catchT: 0,
          balls: [],
          mirrored: false,
          leadOpen: false,
          koCause: () => "ko",
        },
        [endObjVar]: { ending: false },
        [koVar]: 0,
        [c4Var]: -1,
        [r2Fn]: () => false,
        [jwFn]: (id) => ctx[wVar].alive[id] && !ctx[wVar].dying[id] && !ctx[wVar].inBall[id],
        [qwFn]: (id) => id === 1 || id === 2,
        [xwFn]: () => ctx[wVar].battle >= 0 || !!ctx[wVar].formal?.duel,
        [orderVar]: { selected: new Set([1]) },
        [netVar]: { fight: null },
        [pwVar]: -1,
        [dwVar]: 0,
        [rwVar]: { a: 1, x: 10, z: 20 },
        [kwVar]: [],
        [awVar]: false,
        [cuVar]: false,
        [fuVar]: -1,
        [zuVar]: -1,
        [iwVar]: -1,
        [muVar]: { is: () => false },
        [buFn]: (on, id = -1) => { ctx[cuVar] = on; ctx[fuVar] = on ? id : -1; },
        [tetFn]: () => {},
        [detFn]: () => "open",
        [jwClearFn]: () => { ctx[rwVar] = null; ctx[awVar] = false; },
        [mwFn]: (mon, spot) => { sent.push({ mon, spot: spot ? { x: spot.x, z: spot.z } : null }); ctx[wVar].inBall[mon] = 0; },
        [qFn]: (id) => `Mon${id}`,
        [jFn]: (msg) => toasts.push(msg),
        [i18nFn]: (_k, def) => def,
        [djFn]: () => {},
        [awFn]: () => {},
        [rgFn]: () => {},
        [k7Fn]: () => {},
        [b7Fn]: () => {},
        [klFn]: () => {},
        [trainersVar]: {},
        [a1Var]: null,
        [ustFn]: () => "",
        [p1Fn]: () => {},
      };
      vm.runInNewContext(`${eetSrc}\n${zwSrc}`, ctx);

      // 1) Recall mon 1 -> pick mon 2 -> Eet() immediately sends mon 2 to mon 1's spot
      ctx[eetFn]();
      assert.equal(sent.length, 0);
      ctx[zwFn](2);
      assert.equal(ctx[pwVar], 2);
      assert.equal(ctx[cuVar], false);
      ctx[eetFn]();
      assert.deepEqual(sent, [{ mon: 2, spot: { x: 10, z: 20 } }]);

      // 2) Timeout with no pick -> re-sends recalled mon 1
      sent.length = 0;
      ctx[wVar].inBall[1] = 1;
      ctx[wVar].inBall[2] = 1;
      ctx[pwVar] = -1;
      ctx[orderVar].selected = new Set([1]);
      ctx[rwVar] = { a: 1, x: 10, z: 20 };
      ctx[detFn] = () => "due";
      ctx[eetFn]();
      assert.deepEqual(sent, [{ mon: 1, spot: { x: 10, z: 20 } }]);

      // 3) Defensive fallback: if W.selected is 2 even when PW=-1 on due, sends 2 (not 1)
      sent.length = 0;
      ctx[wVar].inBall[1] = 1;
      ctx[wVar].inBall[2] = 1;
      ctx[pwVar] = -1;
      ctx[orderVar].selected = new Set([2]);
      ctx[rwVar] = { a: 1, x: 10, z: 20 };
      ctx[eetFn]();
      assert.deepEqual(sent, [{ mon: 2, spot: { x: 10, z: 20 } }]);

      // 4) Duel team restriction blocks disallowed pick
      sent.length = 0;
      toasts.length = 0;
      ctx[wVar].inBall[1] = 1;
      ctx[wVar].inBall[2] = 1;
      ctx[pwVar] = -1;
      ctx[orderVar].selected = new Set([1]);
      ctx[rwVar] = { a: 1, x: 10, z: 20 };
      ctx[netVar].fight = { allowed: (id) => id === 1 };
      ctx[zwFn](2);
      assert.equal(ctx[pwVar], -1);
      assert.ok(toasts.includes("Not in your team for this duel"));
    }
  }
  console.log("Stable client aliases and mod overlays passed.");
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}