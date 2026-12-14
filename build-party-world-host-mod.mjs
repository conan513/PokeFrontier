#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export async function buildPartyWorldHostMod(projectRoot = process.cwd()) {
  const assetsDir = path.join(projectRoot, "assets");
  const modDir = path.join(projectRoot, "mods", "party-world-host");
  const modJsonPath = path.join(modDir, "mod.json");

  const game = fs.readFileSync(path.join(assetsDir, "game.js"), "utf8");
  const names = fs.readFileSync(path.join(assetsDir, "names.js"), "utf8");

  const wildRecvMatch = game.match(
    /case`wilds`:case`wd`:case`wild`:this\.wilds\.receive\(e\);return;/,
  );
  const frameMatch = game.match(
    /this\.wilds\.frame\(e\),this\.fights\.frame\(e\),/,
  );
  const onServerWildMatch = game.match(
    /([\w$]+)\.onServerWild=\(e,t\)=>([\w$]+)\.owns\(e\)\|\|([\w$]+)\.wilds\.touch\(e,t\)/,
  );
  const worldCaughtMatch = game.match(
    /else if\(e\.type===([\w$]+)\.Caught\)\{e\.actor!==void 0&&\(([\w$]+)\.delete\(e\.actor\),([\w$]+)\.wilds\.fightOver\(e\.actor,`caught`\)\);/,
  );
  const worldEscapedMatch = game.match(
    /case ([\w$]+)\.Escaped:([\w$]+)\(([\w$]+)\.ballOpen,n\)\|\|([\w$]+)\.escaped\(\);break;/,
  );

  const puppetHitMatch = names.match(
    /a===0\?this\.events\.push\(\{type:14,x:this\.px\[e\],y:this\.py\[e\]\+\.9,z:this\.pz\[e\],power:0,dirX:t,dirZ:n,actor:e,move:r\.id\}\):\(this\.flash\[e\]=1,this\.hitType\[e\]=r\.type,this\.squash\[e\]=\.6,this\.events\.push\(\{type:1,x:this\.px\[e\],y:this\.py\[e\]\+\.6,z:this\.pz\[e\],power:Math\.min\(3,\.6\+r\.power\/80\),dirX:t,dirZ:n,actor:e,move:r\.id,mult:a,from:i\}\),this\.shared\|\|this\.contactHold\(e,i,r\),this\.moveFx\.grip\.on\[e\]>=0&&i>=0&&i<Z&&this\.moveFx\.grip\.struck\(e,this\.estimate\(e,r,i\),a>=2\)\)/,
  );
  const ballGateMatch = names.match(
    /if\(s>=0&&this\.serverWild\[s\]&&!\(this\.ballGate\?this\.ballGate\(s,n\.by\):this\.onServerWild\?\.\(s\)\)\)\{this\.balls\.splice\(t,1\),this\.ballGate&&this\.catching\.dropped\(n,n\.x,this\.ballGround\(n\.x,n\.z,n\.y\),n\.z\),this\.events\.push\(\{type:6,x:n\.x,y:n\.y,z:n\.z,power:\.5,dirX:0,dirZ:0,actor:s,\.\.\.this\.ballBy\(n\)\}\);continue\}/,
  );
  const inBallStartMatch = names.match(
    /this\.inBall\[s\]=1,this\.vx\[s\]=0,this\.vz\[s\]=0,this\.action\[s\]=0,/,
  );
  const catchKeptCallMatch = names.match(
    /this\.catchKept&&!this\.catchKept\(r\)&&\(t\.success=!1\)/,
  );

  const missing = Object.entries({
    wildRecvMatch,
    frameMatch,
    onServerWildMatch,
    worldCaughtMatch,
    worldEscapedMatch,
    puppetHitMatch,
    ballGateMatch,
    inBallStartMatch,
    catchKeptCallMatch,
  }).filter(([, v]) => !v).map(([k]) => k);

  if (missing.length) {
    throw new Error(`Could not detect party-world-host anchors: ${missing.join(", ")}`);
  }

  const manifest = {
    clientScripts: ["party-world-host.js"],
    patches: [
      {
        asset: "game.js",
        find: wildRecvMatch[0],
        replace: `${wildRecvMatch[0]}case\`phost\`:globalThis.__pfPartyWorld?.onMessage?.(e,this);return;`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: frameMatch[0],
        replace: `this.wilds.frame(e),globalThis.__pfPartyWorld?.onFrame?.(this,e),this.fights.frame(e),`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: onServerWildMatch[0],
        replace: `${onServerWildMatch[1]}.onServerWild=(e,t)=>{if(${onServerWildMatch[2]}.owns(e))return!0;let n=globalThis.__pfPartyWorld?.touchPuppet?.(e,t);return n!==null&&n!==void 0?n:${onServerWildMatch[3]}.wilds.touch(e,t)}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: worldCaughtMatch[0],
        replace: `else if(e.type===${worldCaughtMatch[1]}.Caught){e.actor!==void 0&&(globalThis.__pfPartyWorld?.onWorldCaught?.(e),${worldCaughtMatch[2]}.delete(e.actor),${worldCaughtMatch[3]}.wilds.fightOver(e.actor,\`caught\`));`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: worldEscapedMatch[0],
        replace: `case ${worldEscapedMatch[1]}.Escaped:globalThis.__pfPartyWorld?.onWorldEscaped?.(e),${worldEscapedMatch[2]}(${worldEscapedMatch[3]}.ballOpen,n)||${worldEscapedMatch[4]}.escaped();break;`,
        expected: 1,
      },
      {
        asset: "names.js",
        find: puppetHitMatch[0],
        replace: puppetHitMatch[0].replace(
          "a>=2))",
          "a>=2),globalThis.__pfPartyWorld?.onPuppetHit?.(this,e,t,n,r,i,a,this.estimate(e,r,i)))",
        ),
        expected: 1,
      },
      {
        asset: "names.js",
        find: ballGateMatch[0],
        replace: `if(s>=0&&(globalThis.__pfPartyWorld?.canThrowBall?.(s,n.by)===!1||this.serverWild[s]&&!(this.ballGate?this.ballGate(s,n.by):this.onServerWild?.(s)))){this.balls.splice(t,1),(this.ballGate||globalThis.__pfPartyWorld?.mode!==\`off\`)&&this.catching.dropped(n,n.x,this.ballGround(n.x,n.z,n.y),n.z),this.events.push({type:6,x:n.x,y:n.y,z:n.z,power:.5,dirX:0,dirZ:0,actor:s,...this.ballBy(n)});continue}`,
        expected: 1,
      },
      {
        asset: "names.js",
        find: inBallStartMatch[0],
        replace: `${inBallStartMatch[0]}globalThis.__pfPartyWorld?.onBallStart?.(this,s,n),`,
        expected: 1,
      },
      {
        asset: "names.js",
        find: catchKeptCallMatch[0],
        replace: `this.catchKept&&!this.catchKept(r,n)&&(t.success=!1)`,
        expected: 1,
      },
    ],
  };

  fs.mkdirSync(modDir, { recursive: true });
  fs.writeFileSync(modJsonPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  return manifest;
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const manifest = await buildPartyWorldHostMod(path.resolve(path.dirname(fileURLToPath(import.meta.url))));
  console.log(`Prepared party-world-host mod (${manifest.patches.length} patches, ${manifest.clientScripts.length} client script).`);
}
