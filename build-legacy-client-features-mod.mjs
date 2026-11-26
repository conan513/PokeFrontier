import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export function buildLegacyClientFeaturesMod(projectRoot = process.cwd()) {
  const assetsDir = path.join(projectRoot, "assets");
  const gamePath = path.join(assetsDir, "game.js");
  const wsPath = path.join(assetsDir, "wallstyles.js");
  const modJsonPath = path.join(projectRoot, "mods", "legacy-client-features", "mod.json");

  const game = fs.readFileSync(gamePath, "utf8");
  const ws = fs.readFileSync(wsPath, "utf8");

  const showFpsMatch = ws.match(/showFps:\{section:`video`,label:([\w$]+)\(`settings\.showFpsPing`,`Show FPS and ping`\),kind:`bool`,def:!1\},cameraShake:/);
  const ogMatch = ws.match(/function ([\w$]+)\(e,t,n,r=!1\)\{let i=\[\];if\(!n\)return i;for\(let\[a,o\]of Object\.entries\(n\.items\?\?\{\}\)\)([\w$]+)\(a\)&&o&&\(r\|\|t\.add\(a,o\),i\.push\(\{kind:`item`,item:a,n:o\}\),a===`pokedex`&&e\.set\(`item\.pokedex`\)\);if\(n\.money\)\{let t=([\w$]+)\(n\.money,([\w$]+)\);r\|\|e\.pay\(t\),i\.push\(\{kind:`money`,n:t\}\)\}/);

  const battleMatch = game.match(/function ([\w$]+)\(\)\{let e=!!B\.formal\?\.duel;/);
  if (!showFpsMatch || !ogMatch || !battleMatch) {
    throw new Error("Could not detect wallstyles or battle anchors for legacy-client-features");
  }

  const labelFn = showFpsMatch[1];
  const [ogFull, ogFn, itemValidFn, clampFn, maxMoneyVar] = ogMatch;
  const battleFn = battleMatch[1];

  const renderCallMatch = game.match(new RegExp(`([\\w$]+\\(\\),${battleFn.replace(/\$/g, "\\$")}\\(\\),[\\w$]+\\(\\),[\\w$]+\\(\\),)`));
  const healMatch = game.match(/function ([\w$]+)\(e=([\w$]+)\.Game,t=10\)\{if\(K\.fights\.on\)\{if\(K\.fights\.heal\(e\),e===[\w$]+\.Center\)for\(let e of\[0,\.\.\.B\.party\]\)B\.inj\.clear\(e\)\}else K\.meansOnline\(\)\?t>0&&setTimeout\(\(\)=>[\w$]+\(e,t-1\),1500\):B\.healParty\(\)\}/);
  const spawnOfMatch = game.match(/let n=([\w$]+),r=n\?\.spawnOf\.get/);
  const vecCamMatch = game.match(/return ([\w$]+)\.copy\(e\)\.project\(([\w$]+)\),\1\.z>1\?/);
  const pickupItemMatch = game.match(/function [\w$]+\(e,t=0\)\{let n=([\w$]+)\.items\[e\],r=[\w$]+\(n\?\.item\?\?``\)\|\|!!n&&[\w$]+\.has\([\w$]+\(z\.region\?\?``,n\.id\)\);if\([\w$]+\.ask\(\{op:r\?`mine`:`take`,id:\1\.items\[e\]\.id\}\)\)return;if\(K\.meansOnline\(\)\)/);
  const chestItemMatch = game.match(/function [\w$]+\(e,t,n,r\)\{if\(e\.item\)\{if\(([\w$]+)\(e\.item\)&&!K\.meansOnline\(\)\)/);
  const catchItemMatch = game.match(/else if\(e\.type===O\.Catch&&e\.item!==void 0&&([\w$]+)\(e\.item\)\)!K\.fights\.live&&!K\.meansOnline\(\)&&U\.add\(e\.item\)/);
  const fetchBallMatch = game.match(/e\.ball&&([\w$]+)\(e\.ball\)\)\{let t=B\.abil\.fetcher\(\);t>=0&&\(!K\.fights\.live&&!K\.meansOnline\(\)&&U\.add\(e\.ball\)/);
  const useItemMatch = game.match(/function [\w$]+\(e,t\)\{let n=k\(e\);if\(([\w$]+)\(\)\)([\w$]+)\(\);else if\(!B\.bagUsable\(\)&&n\.teach===void 0\)/);
  const takeHeldMatch = game.match(/:\(K\.meansOnline\(\)\|\|U\.add\(t,1\),null\)/);
  const giftMonMatch = game.match(/function [\w$]+\(e\)\{if\(K\.meansOnline\(\)\)console\.warn\(`gift #/);
  const catchDropsMatch = game.match(/!r&&!K\.meansOnline\(\)&&([\w$]+)\(t,e\.actor===void 0\?0:B\.tier\[e\.actor\]\)/);
  const koDropsMatch = game.match(/e\.actor!==void 0&&!r&&!t&&!B\.serverWild\[e\.actor\]&&!K\.meansOnline\(\)&&([\w$]+)\(e\.actor\)/);
  const coinsPayMatch = game.match(/e\.power===([\w$]+)\.Coins&&t&&!K\.meansOnline\(\)&&Z\.progress\.pay/);
  const foragePartyMatch = game.match(/B\.forageServed=[\w$]+\(\),B\.partyServed=K\.fights\.on\|\|K\.meansOnline\(\)/);
  const campfireWarmMatch = game.match(/warm:\(\)=>K\.fights\.on\?\(K\.fights\.heal\(([\w$]+)\.Fire,1\),!0\):K\.meansOnline\(\)/);
  const catchOddsMatch = game.match(/if\(K\.meansOnline\(\)\)\{let e=K\.fights\.odds\(r,n\.id\);return e\?[\w$]+\(e,n\.name\):\[M\(`main\.catchOddsWait`/);
  const evolveWaitMatch = game.match(/else if\(!\(t\.t>=5\.5&&([\w$]+)\(\)\)&&t\.t>=5\.5\)/);
  const myHealMatch = game.match(/function [\w$]+\(e=!0,t=([\w$]+)\.Center\)\{e\?([\w$]+)\(t\):K\.meansOnline\(\)\|\|B\.healParty\(\);/);
  const questRestMatch = game.match(/K\.meansOnline\(\)\|\|\(B\.healParty\(\),B\.bond\.rest\(\)\)/);
  const wardrobeInitMatch = game.match(/if\(!\(t\.has\(`wardrobe\.v2`\)\|\|K\.meansOnline\(\)\)\)/);
  const momSuppliesMatch = game.match(/async function [\w$]+\(e,t\)\{let n=Object\.entries\(([\w$]+)\(e\)\);if\(K\.meansOnline\(\)\|\|([\w$]+)\(\)\)/);
  const moveRemindMatch = game.match(/remind:\(e,t,n,r\)=>([\w$]+)\(\)\?`away`:K\.fights\.on\?\(K\.fights\.remind\(e,t,n,r\),!0\):!1/);
  const tradeEvoMatch = game.match(/ask:\(e,t\)=>([\w$]+)\(\)\?`away`:K\.fights\.on\?\(K\.fights\.trade\(e,t\),!0\):!1/);
  const edgesTakeMatch = game.match(/take:\(e,t,n,r,i\)=>K\.meansOnline\(\)\?([\w$]+)\(\)\?\(([\w$]+)\(\),!0\):\(K\.fights\.edge/);
  const serverDecidesMatch = game.match(/B\.serverDecides=K\.playsOnline\(\),([\w$]+\(performance\.now\(\)\),B\.breed\.remote=B\.serverDecides\|\|K\.inChannel\(\))/);
  const supBtnMatch = game.match(/n\.hidden=e\.supporter\(\);let i=document\.getElementById\(`fpsmeter`\)/);
  const supTabMatch = game.match(/,P\.addTab\(`supporter`,\(\)=>M\(`supporter\.title`,`Supporter`\),e=>\{[\w$]+\?\.\(\),[\w$]+=[\w$]+\(e,K,[\w$]+,\(\)=>[\w$]+\([\w$]+,`card`\)\)\},\(\)=>\{[\w$]+\?\.\(\),[\w$]+=null\}\)/);

  if (!renderCallMatch || !healMatch || !spawnOfMatch || !vecCamMatch || !pickupItemMatch || !chestItemMatch || !catchItemMatch || !fetchBallMatch || !useItemMatch || !takeHeldMatch || !giftMonMatch || !catchDropsMatch || !koDropsMatch || !coinsPayMatch || !foragePartyMatch || !campfireWarmMatch || !catchOddsMatch || !evolveWaitMatch || !myHealMatch || !questRestMatch || !wardrobeInitMatch || !momSuppliesMatch || !moveRemindMatch || !tradeEvoMatch || !edgesTakeMatch || !serverDecidesMatch || !supBtnMatch || !supTabMatch) {
    throw new Error("Could not detect game.js anchors for legacy-client-features");
  }

  const renderCall = renderCallMatch[1];
  const [healFull, healFn, healEnum] = healMatch;
  const worldStateVar = spawnOfMatch[1];
  const vecVar = vecCamMatch[1];
  const camVar = vecCamMatch[2];

  // Find whichever stable JS file holds `grant(e,t){if(this.serverDecides||this.breed.isEgg(e))return;`
  let grantAsset = null;
  const grantFind = "grant(e,t){if(this.serverDecides||this.breed.isEgg(e))return;let n=Math.round(t*this.held.expMul(e));";
  for (const name of fs.readdirSync(assetsDir)) {
    if (!name.endsWith(".js") || name.startsWith("world-") || name.startsWith("cave-")) continue;
    const content = fs.readFileSync(path.join(assetsDir, name), "utf8");
    if (content.includes(grantFind)) {
      grantAsset = name;
      break;
    }
  }
  if (!grantAsset) {
    throw new Error("Could not find grant() anchor in any assets/*.js file");
  }

  const helperCode =
    `var legacyBattleHpRoot=document.createElement(\`div\`),legacyBattleHpTags=new Map,legacyPartyWildIds=new Map,legacyPartyWildKey=\`\`,legacyPartyWildAt=0,legacyPartyMemberRegion=\`\`;` +
    `legacyBattleHpRoot.id=\`legacy-battle-hp-tags\`;legacyBattleHpRoot.style.cssText=\`position:fixed;inset:0;z-index:31;pointer-events:none;overflow:hidden\`;document.body.appendChild(legacyBattleHpRoot);` +
    `function updateBattleHpOverlay(){if(!P.get(\`battleHpBars\`)||B.battle<0&&!B.nFoes){legacyBattleHpRoot.hidden=!0;legacyBattleHpTags.clear();legacyBattleHpRoot.replaceChildren();return}legacyBattleHpRoot.hidden=!1;let e=new Set(B.party);for(let t of B.foes.subarray(0,B.nFoes))e.add(t);let t=new Set;for(let n of e){if(n<=0||n>=B.count||!B.alive[n]||B.inBall[n]||B.dying[n]||B.kind[n]<2)continue;let r=legacyBattleHpTags.get(n);if(!r){let e=document.createElement(\`div\`),t=document.createElement(\`i\`);e.style.cssText=\`position:absolute;left:0;top:0;width:48px;height:8px;box-sizing:border-box;border:2px solid #fff;border-radius:4px;background:#17121f;box-shadow:0 1px 3px #000;overflow:hidden;transform:translate(-50%,-100%)\`;t.style.cssText=\`display:block;height:100%;width:100%;background:#50c878;transition:width .12s linear\`;e.appendChild(t);legacyBattleHpRoot.appendChild(e);r={el:e,fill:t};legacyBattleHpTags.set(n,r)}t.add(n);let i=Math.max(0,Math.min(1,B.hp[n]/Math.max(1,B.maxHp[n])));${vecVar}.set(B.px[n],B.py[n]+B.air[n]+.8,B.pz[n]).project(${camVar});r.el.style.display=${vecVar}.z<=1&&Math.abs(${vecVar}.x)<1.05&&Math.abs(${vecVar}.y)<1.05?\`\`:\`none\`;r.el.style.left=\`\${((${vecVar}.x+1)/2*innerWidth).toFixed(0)}px\`;r.el.style.top=\`\${((1-${vecVar}.y)/2*innerHeight).toFixed(0)}px\`;r.fill.style.width=\`\${(i*100).toFixed(0)}%\`;r.fill.style.background=i<=.25?\`#ef5350\`:i<=.5?\`#f5c542\`:\`#50c878\`;r.el.title=\`\${Math.ceil(B.hp[n])}/\${Math.ceil(B.maxHp[n])} HP\`;r.el.setAttribute(\`aria-label\`,r.el.title)}for(let[e,n]of legacyBattleHpTags)if(!t.has(e)){n.el.remove();legacyBattleHpTags.delete(e)}}` +
    `function syncLegacyPartyWilds(e){if(e.group&&e.group.leader!==e.you&&e.inChannel()){legacyPartyWildIds.clear();legacyPartyWildKey=\`\`;if(legacyPartyMemberRegion!==e.region){if(legacyPartyMemberRegion)e.host.wildsOn?.(legacyPartyMemberRegion,!1);e.wilds.begin();e.host.wildsOn?.(e.region,!0);legacyPartyMemberRegion=e.region;e.send({t:\`wild\`,op:\`pull\`})}return}if(legacyPartyMemberRegion){e.wilds.end();e.host.wildsOn?.(legacyPartyMemberRegion,!1);legacyPartyMemberRegion=\`\`}if(!e.group||e.group.leader!==e.you){legacyPartyWildIds.clear();legacyPartyWildKey=\`\`;return}if(!e.inChannel()||${worldStateVar}?.wd?.key!==e.region)return;let now=performance.now();let live=[...(${worldStateVar}?.spawnOf?.keys()??[])].filter(a=>B.alive[a]&&B.kind[a]>=3&&B.owner[a]<0);let changed=legacyPartyWildKey!==\`\${e.you}:\${e.region}:\${e.group.members.length}\`||live.length!==legacyPartyWildIds.size||live.some(a=>!legacyPartyWildIds.has(a));if(changed){let nextIds=new Map;let list=live.map(a=>{let wid=legacyPartyWildIds.get(a)??crypto.randomUUID();nextIds.set(a,wid);return{id:wid,national:B.kind[a]-2,level:B.level[a],x:Math.round(B.px[a]*100)/100,z:Math.round(B.pz[a]*100)/100,facing:B.facing[a],anim:B.anim[a],hp:Math.min(1,B.hp[a]/Math.max(1,B.maxHp[a])),shiny:!!B.shiny[a],size:B.size[a]??1,gender:B.gender[a],nature:B.nature[a],tier:B.tier?B.tier[a]:0,grades:B.grades?[...B.grades.subarray(a*6,a*6+6)]:[0,0,0,0,0,0]}});legacyPartyWildIds=nextIds;legacyPartyWildKey=\`\${e.you}:\${e.region}:\${e.group.members.length}\`;e.send({t:\`wild\`,op:\`sync\`,list})}if(now-legacyPartyWildAt<200)return;legacyPartyWildAt=now;let r=[];for(let[a,wid]of legacyPartyWildIds){if(!B.alive[a]||B.kind[a]<3||B.owner[a]>=0)continue;r.push([wid,Math.round(B.px[a]*100)/100,Math.round(B.pz[a]*100)/100,B.facing[a],B.anim[a],void 0,B.air[a],0,Math.min(1,B.hp[a]/Math.max(1,B.maxHp[a]))])}if(r.length)e.send({t:\`wild\`,op:\`positions\`,list:r})}`;

  const manifest = {
    clientScripts: ["fullscreen.js"],
    patches: [
      {
        asset: "wallstyles.js",
        find: `showFps:{section:\`video\`,label:${labelFn}(\`settings.showFpsPing\`,\`Show FPS and ping\`),kind:\`bool\`,def:!1},cameraShake:`,
        replace: `showFps:{section:\`video\`,label:${labelFn}(\`settings.showFpsPing\`,\`Show FPS and ping\`),kind:\`bool\`,def:!1},battleHpBars:{section:\`interface\`,label:${labelFn}(\`settings.battleHpBars\`,\`Battle Pokémon HP bars\`),kind:\`bool\`,def:!0},cameraShake:`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: `function ${battleFn}(){let e=!!B.formal?.duel;`,
        replace: `${helperCode}function ${battleFn}(){let e=!!B.formal?.duel;`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: renderCall,
        replace: `${renderCall}updateBattleHpOverlay(),`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: `r.el.style.display=${vecVar}.z<=1`,
        replace: `r.el.style.borderColor=B.foes.subarray(0,B.nFoes).includes(n)?\`#ef5350\`:\`#4da3ff\`;r.el.style.display=${vecVar}.z<=1`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: "this.draw(e,t),this.wilds.frame(e),this.fights.frame(e),",
        replace: "this.draw(e,t),this.wilds.frame(e),syncLegacyPartyWilds(this),this.fights.frame(e),",
        expected: 1,
      },
      {
        asset: "game.js",
        find: healFull,
        replace: `function ${healFn}(e=${healEnum}.Game,t=10){if(K.fights.on){if(K.fights.heal(e),e===${healEnum}.Center)for(let e of[0,...B.party])B.inj.clear(e)}else B.healParty()}`,
        expected: 1,
      },
      {
        asset: grantAsset,
        find: grantFind,
        replace: "grant(e,t){if(this.breed.isEgg(e))return;let n=Math.round(t*this.held.expMul(e));",
        expected: 1,
      },
      {
        asset: grantAsset,
        find: "this.grant(e,this.trained(e)?Math.round(a*this.leagueExp(e)):a);",
        replace: "let _s=this.trained(e)?this.trainerOf(e).party.filter(p=>this.alive[p]&&!this.inBall[p]&&!this.dying[p]&&!this.tower.holds(p)&&!this.breed.isEgg(p)):[];let _n=_s.length>1?_s:[e];for(let p of _n)this.grant(p,Math.max(1,Math.round((this.trained(p)?Math.round(a*this.leagueExp(p)):a)/_n.length)));",
        expected: 1,
      },
      {
        asset: grantAsset,
        find: "({grades:[...e.grades],size:e.size,nature:e.nature",
        replace: "({grades:[...e.grades??[]],size:e.size,nature:e.nature",
        expected: 1,
      },
      {
        asset: "wallstyles.js",
        find: ogFull,
        replace: `function ${ogFn}(e,t,n,r=!1){let i=[];if(!n)return i;for(let[a,o]of Object.entries(n.items??{}))${itemValidFn}(a)&&o&&(t.add(a,o),i.push({kind:\`item\`,item:a,n:o}),a===\`pokedex\`&&e.set(\`item.pokedex\`));if(n.money){let t=${clampFn}(n.money,${maxMoneyVar});e.pay(t),i.push({kind:\`money\`,n:t})}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: pickupItemMatch[0],
        replace: pickupItemMatch[0].replace("if(K.meansOnline())", "if(!1)"),
        expected: 1,
      },
      {
        asset: "game.js",
        find: chestItemMatch[0],
        replace: chestItemMatch[0].replace("&&!K.meansOnline()", ""),
        expected: 1,
      },
      {
        asset: "game.js",
        find: catchItemMatch[0],
        replace: catchItemMatch[0].replace("&&!K.meansOnline()", ""),
        expected: 1,
      },
      {
        asset: "game.js",
        find: fetchBallMatch[0],
        replace: fetchBallMatch[0].replace("&&!K.meansOnline()", ""),
        expected: 1,
      },
      {
        asset: "game.js",
        find: useItemMatch[0],
        replace: useItemMatch[0].replace(`if(${useItemMatch[1]}())`, "if(!1)"),
        expected: 1,
      },
      {
        asset: "game.js",
        find: takeHeldMatch[0],
        replace: takeHeldMatch[0].replace("K.meansOnline()||", ""),
        expected: 1,
      },
      {
        asset: "game.js",
        find: giftMonMatch[0],
        replace: giftMonMatch[0].replace("if(K.meansOnline())", "if(!1)"),
        expected: 1,
      },
      {
        asset: "game.js",
        find: catchDropsMatch[0],
        replace: catchDropsMatch[0].replace("&&!K.meansOnline()", ""),
        expected: 1,
      },
      {
        asset: "game.js",
        find: koDropsMatch[0],
        replace: koDropsMatch[0].replace("&&!K.meansOnline()", ""),
        expected: 1,
      },
      {
        asset: "game.js",
        find: coinsPayMatch[0],
        replace: coinsPayMatch[0].replace("&&!K.meansOnline()", ""),
        expected: 1,
      },
      {
        asset: "game.js",
        find: foragePartyMatch[0],
        replace: "B.forageServed=!1,B.partyServed=!1",
        expected: 1,
      },
      {
        asset: "game.js",
        find: campfireWarmMatch[0],
        replace: campfireWarmMatch[0].replace(":K.meansOnline()", ":!1"),
        expected: 1,
      },
      {
        asset: "game.js",
        find: catchOddsMatch[0],
        replace: catchOddsMatch[0].replace("if(K.meansOnline())", "if(!1)"),
        expected: 1,
      },
      {
        asset: "game.js",
        find: evolveWaitMatch[0],
        replace: evolveWaitMatch[0].replace(`&&${evolveWaitMatch[1]}()`, "&&!1"),
        expected: 1,
      },
      {
        asset: "game.js",
        find: myHealMatch[0],
        replace: myHealMatch[0].replace("K.meansOnline()||", ""),
        expected: 1,
      },
      {
        asset: "game.js",
        find: questRestMatch[0],
        replace: questRestMatch[0].replace("K.meansOnline()||", ""),
        expected: 1,
      },
      {
        asset: "game.js",
        find: wardrobeInitMatch[0],
        replace: "if(!t.has(`wardrobe.v2`))",
        expected: 1,
      },
      {
        asset: "game.js",
        find: momSuppliesMatch[0],
        replace: momSuppliesMatch[0].replace(`if(K.meansOnline()||${momSuppliesMatch[2]}())`, "if(!1)"),
        expected: 1,
      },
      {
        asset: "game.js",
        find: moveRemindMatch[0],
        replace: moveRemindMatch[0].replace(`${moveRemindMatch[1]}()`, "!1"),
        expected: 1,
      },
      {
        asset: "game.js",
        find: tradeEvoMatch[0],
        replace: tradeEvoMatch[0].replace(`${tradeEvoMatch[1]}()`, "!1"),
        expected: 1,
      },
      {
        asset: "game.js",
        find: edgesTakeMatch[0],
        replace: edgesTakeMatch[0].replace("K.meansOnline()", "!1"),
        expected: 1,
      },
      {
        asset: "game.js",
        find: serverDecidesMatch[0],
        replace: serverDecidesMatch[0].replace("B.serverDecides=K.playsOnline()", "B.serverDecides=!1"),
        expected: 1,
      },
      {
        asset: "game.js",
        find: supBtnMatch[0],
        replace: supBtnMatch[0].replace("n.hidden=e.supporter()", "n.hidden=!0"),
        expected: 1,
      },
      {
        asset: "game.js",
        find: supTabMatch[0],
        replace: "",
        expected: 1,
      },
    ],
  };

  fs.writeFileSync(modJsonPath, JSON.stringify(manifest, null, "\t") + "\n", "utf8");
  return { patches: manifest.patches.length, grantAsset };
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const result = buildLegacyClientFeaturesMod();
  console.log(`Prepared legacy-client-features mod (${result.patches} patches, grant in ${result.grantAsset}).`);
}
