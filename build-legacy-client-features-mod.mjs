import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { buildTerrainHealsAsset } from "./build-terrain-heals.mjs";

export async function buildLegacyClientFeaturesMod(projectRoot = process.cwd()) {
  const assetsDir = path.join(projectRoot, "assets");
  const gamePath = path.join(assetsDir, "game.js");
  const questsPath = path.join(assetsDir, "quests.js");
  const awPath = path.join(assetsDir, "authoredworld.js");
  const namesPath = path.join(assetsDir, "names.js");
  const serverUrlPath = path.join(assetsDir, "server-url.js");
  const clientSourceDir = path.join(projectRoot, "client-source", "assets");
  const sheetWorkerPath = path.join(assetsDir, "sheet.worker.js");
  const buildWorkerPath = path.join(assetsDir, "build.worker.js");
  const statusBadgePath = path.join(assetsDir, "status-badge.js");
  const modJsonPath = path.join(projectRoot, "mods", "legacy-client-features", "mod.json");

  const clientAssetManifest = JSON.parse(fs.readFileSync(path.join(assetsDir, "client-assets.json"), "utf8"));
  const aliasSourceByName = new Map(Object.entries(clientAssetManifest.aliases ?? {})
    .map(([source, alias]) => [alias, source]));
  const candidateAssets = new Set([
    ...aliasSourceByName.keys(),
    ...fs.readdirSync(assetsDir).filter((name) => name.endsWith(".js")),
  ]);
  function readClientAsset(asset) {
    const outputPath = path.join(assetsDir, asset);
    if (fs.existsSync(outputPath) && fs.statSync(outputPath).isFile()) {
      return fs.readFileSync(outputPath, "utf8");
    }
    const source = aliasSourceByName.get(asset);
    const sourcePath = source === asset ? path.join(clientSourceDir, source) : null;
    if (sourcePath && fs.existsSync(sourcePath) && fs.statSync(sourcePath).isFile()) {
      return fs.readFileSync(sourcePath, "utf8");
    }
    return null;
  }
  const treeShaderCandidates = [...candidateAssets].filter((asset) => {
    const content = readClientAsset(asset);
    return content
      && content.includes("float litId = seasonHash(floor(vLitRoot.xz * 0.5));")
      && content.includes("seasonHash(floor(vFoot.xz))")
      && /this\.mesh=new [\w$]+\(this\.alloc\(\),n\),this\.mesh\.visible=!1,this\.mesh\.userData\.outline=!1/.test(content);
  });
  if (treeShaderCandidates.length !== 1) {
    throw new Error(`Could not detect a unique tree shader asset in the refreshed client bundle (found ${treeShaderCandidates.length}).`);
  }
  const treeShaderAsset = treeShaderCandidates[0];
  const serverRegionsPattern = /var e=\[\{id:`am`,name:`North America`,short:`NA`,base:0,hint:`wnam`,machine:`https:\/\/world-na\.pokem\.onl`\},\{id:`eu`,name:`Europe`,short:`EU`,base:100,hint:`weur`,machine:`https:\/\/world-eu\.pokem\.onl`\},\{id:`ap`,name:`Asia`,short:`Asia`,base:200,hint:`apac`,machine:`https:\/\/world-asia\.pokem\.onl`\}\],t=t=>e\.some\(e=>e\.id===t\),n=t=>e\.find\(e=>e\.id===t\),r=t=>e\.find\(e=>t>e\.base&&t<=e\.base\+32\)\?\.id\?\?`am`/;
  const serverRegionsCandidates = [...candidateAssets].filter((asset) => serverRegionsPattern.test(readClientAsset(asset) ?? ""));
  if (serverRegionsCandidates.length !== 1) {
    throw new Error(`Could not detect a unique server-region selector in the refreshed client bundle (found ${serverRegionsCandidates.length}).`);
  }
  const serverRegionsAsset = serverRegionsCandidates[0];
  const serverRegionsMatch = readClientAsset(serverRegionsAsset).match(serverRegionsPattern);

  const game = fs.readFileSync(gamePath, "utf8");
  const quests = fs.readFileSync(questsPath, "utf8");
  const aw = fs.readFileSync(awPath, "utf8");
  const names = fs.readFileSync(namesPath, "utf8");
  const serverUrl = fs.readFileSync(serverUrlPath, "utf8");
  const src2 = readClientAsset(treeShaderAsset);
  const sheetWorker = fs.existsSync(sheetWorkerPath) ? fs.readFileSync(sheetWorkerPath, "utf8") : "";
  const buildWorker = fs.existsSync(buildWorkerPath) ? fs.readFileSync(buildWorkerPath, "utf8") : "";
  const statusBadge = fs.existsSync(statusBadgePath) ? fs.readFileSync(statusBadgePath, "utf8") : "";
  const serverApiOrigin = "https://91.146.159.189:8090";

  const ogMatch = quests.match(/function ([\w$]+)\(e,t,n,r=!1\)\{let i=\[\];if\(!n\)return i;for\(let\[a,o\]of Object\.entries\(n\.items\?\?\{\}\)\)([\w$]+)\(a\)&&o&&\(r\|\|t\.add\(a,o\),i\.push\(\{kind:`item`,item:a,n:o\}\),a===`pokedex`&&e\.set\(`item\.pokedex`\)\);if\(n\.money\)\{let t=([\w$]+)\(n\.money,([\w$]+)\);r\|\|e\.pay\(t\),i\.push\(\{kind:`money`,n:t\}\)\}/);
  const questGiveMatch = quests.match(/n\.kind===`pokemon`&&!o&&this\.give\(\{national:n\.national,level:n\.level\}\)/);
  const wsMarkWhereMatch = quests.match(/for\(let\{d:t\}of this\.offersFor\(e,!0\)\)if\(!([\w$]+)\(t\)\|\|!this\.needs\(t\)\.some\(e=>!e\.ok\)\)return\{kind:`!`,epic:\1\(t\)\};return null/);
  const wsBagAddMatch = quests.match(/add\(e,t=1\)\{t>0&&\(this\.counts\.set\(e,this\.real\(e\)\+t\),([\w$]+)\.note\(\{k:`item`,id:e,d:t,why:`game`\}\)\)\}/)
    ?? quests.match(/add\(e,t=1\)\{t>0&&this\.counts\.set\(e,this\.real\(e\)\+t\)\}/);
  const wsBagAddReplacement = wsBagAddMatch?.[1]
    ? `add(e,t=1){t>0&&(this.counts.set(e,this.real(e)+t),${wsBagAddMatch[1]}.note({k:\`item\`,id:e,d:t,why:\`game\`}),!${wsBagAddMatch[1]}.quietDepth&&globalThis.__legacyOnItemGain?.(e,t))}`
    : wsBagAddMatch?.[0].replace(
      "this.counts.set(e,this.real(e)+t)",
      "this.counts.set(e,this.real(e)+t),globalThis.__legacyOnItemGain?.(e,t)",
    );
  const epicReportMatch = quests.match(/this\.onEpic\(\{op:`step`,quest:e\.id,stage:t\.id\}\)/);
  const epicTakeMatch = quests.match(/return ([\w$]+)\(n\)\?\(this\.onEpic\?this\.onEpic\(\{op:`take`,quest:e\}\):r\.lines\.push\(([\w$]+)\(`quests\.epicsNeedServer`,/);
  const epicDropClickMatch = game.match(/let ([\w$]+)=e\.dataset\.drop;if\(\1\)return this\.arming===\1\?\(this\.arming=``,this\.h\.quests\(\)\.drop\(\1\),!0\):\(this\.arming=\1,this\.h\.progress\(\)\.version\+\+,!0\);let ([\w$]+)=e\.dataset\.track;/);
  const serverUrlApiMatch = serverUrl.match(/var ([\w$]+)=`https:\/\/api\.pokem\.onl`/);
  const serverUrlHostMatch = serverUrl.match(/\/\^https:\\\/\\\/\(www\\\.\)\?\(pokem\\\.onl\|pokemonl\\\.pages\\\.dev\)\$\/\.test\(([\w$]+)\)/);
  const shardUrlPatches = [
    ["sheet.worker.js", sheetWorker],
    ["build.worker.js", buildWorker],
  ].flatMap(([asset, content]) => ["https://world-na.pokem.onl", "https://world-eu.pokem.onl", "https://world-asia.pokem.onl"]
    .filter((url) => content.includes(url))
    .map((url) => ({ asset, find: url, replace: serverApiOrigin, expected: 1 })));
  const channelMenuAt = game.indexOf("channel-ui.title");
  const channelReadAt = game.indexOf("async read()", channelMenuAt);
  const channelRenderAt = game.indexOf("render(){", channelReadAt);
  const channelListReadAnchor = channelMenuAt >= 0 && channelReadAt >= 0 && channelRenderAt > channelReadAt
    ? game.slice(channelReadAt, channelRenderAt)
    : "";
  const joinFunctionMatch = game.match(/function ([\w$]+)\(e,t,n\)\{let ([\w$]+)=null,([\w$]+)=!1,([\w$]+)=`blob`,([\w$]+)=\{get readyState\(\)\{return \2\?\2\.readyState:\3\?WebSocket\.CLOSED:WebSocket\.CONNECTING\}[\s\S]{0,900}?\}\)\(\),\5\}/);
  const joinBlock = joinFunctionMatch?.[0] ?? "";
  const joinFunctionHeadMatch = joinBlock.match(/^function [\w$]+\(e,t,n\)\{let [\w$]+=null/);
  const joinFetchMatch = joinBlock.match(/try\{([\w$]+)=await fetch\(e,\{headers:\{authorization:`Bearer \$\{t\}`\},cache:`no-store`\}\),([\w$]+)=await \1\.json\(\)\.catch\(\(\)=>\(\{\}\)\)\}catch\{\1=new Response\(null,\{status:502\}\),\2=\{\}\}/);
  const joinErrorCheckMatch = joinBlock.match(/if\(([\w$]+)\)return;if\(!([\w$]+)\.ok&&([\w$]+)\.error/);
  const joinLifecycleMatch = joinBlock.match(/let ([\w$]+)=!([\w$]+)&&([\w$]+)\.ok&&!!([\w$]+)\.at&&!!\4\.ticket,([\w$]+);try\{\5=\1\?new WebSocket[\s\S]*?([\w$]+)\(([\w$]+)\.onclose,([\w$]+)\)\}/);
  const joinFetchAnchor = joinFetchMatch?.[0] ?? "";
  const joinErrorCheckAnchor = joinErrorCheckMatch?.[0] ?? "";
  const joinLifecycleAnchor = joinLifecycleMatch?.[0] ?? "";
  const wireWrapperJsonMatch = game.match(/([\w$]+)\.onmessage=([\w$]+)=>\{if\(typeof \2\.data==`string`\)\{([\w$]+)\.onmessage\?\.\(\2\.data\);return\}/);
  const serverDefaultMatch = game.match(/savedPick=([\w$]+\(\));serverNow=this\.savedPick\?\?`am`;/);
  const wsDisconnectMatch = game.match(/disconnect\(e\)\{e!==`connecting`&&this\.leaveLine\(\);let t=this\.ws;this\.ws=null,this\.joined=!1,this\.connecting=null,this\.clearRemotes\(\),t&&\(t\.onclose=null,t\.onmessage=null,t\.close\(\)\),this\.status=e,this\.ui\.refresh\(\)\}/);
  if (!channelListReadAnchor.includes("this.h.list()")
    || !joinFunctionHeadMatch
    || !joinFetchMatch
    || !joinErrorCheckMatch
    || !joinLifecycleMatch
    || !wireWrapperJsonMatch
    || !serverDefaultMatch
    || !wsDisconnectMatch) {
    throw new Error("Could not detect the Channels picker or WebSocket join anchors in the refreshed client bundle.");
  }
  const joinRespVar = joinFetchMatch[1];
  const joinJsonVar = joinFetchMatch[2];
  const joinUseTicketVar = joinLifecycleMatch[1];
  const joinWrapperVar = joinLifecycleMatch[7];
  const joinLifecycleReplacement = joinLifecycleAnchor
    .replace(/(let ([\w$]+)=![\w$]+&&[\w$]+\.ok&&!![\w$]+\.at&&!![\w$]+\.ticket,[\w$]+;)/,
      "$1console.info(`[PokeFrontier WS] transport selected`,{kind:$2?`ticket`:`direct-fallback`,target:__pfJoinDebugTarget()});")
    .replace(/catch\{([\w$]+)=!0,([\w$]+)=!1,([\w$]+)=[\w$]+\(\)\}/,
      "catch(err){console.error(`[PokeFrontier WS] ticket socket construction failed`,{target:__pfJoinDebugTarget(),error:err?.message??String(err)});$1=!0,$2=!1,$3=n()}")
    .replace(new RegExp(`([\\w$]+)\\.onopen=([\\w$]+)=>\\{([\\w$]+)=!0,([\\w$]+)\\(${joinWrapperVar}\\.onopen,\\2\\)\\}`),
      `$1.onopen=$2=>{$3=!0,console.info(\`[PokeFrontier WS] socket opened\`,{kind:${joinUseTicketVar}?\`ticket\`:\`direct-fallback\`,target:__pfJoinDebugTarget()}),$4(${joinWrapperVar}.onopen,$2)}`)
    .replace(/([\w$]+)\.onmessage=/,
      "$1.onerror=e=>console.error(`[PokeFrontier WS] socket error`,{target:__pfJoinDebugTarget(),event:e}),$1.onmessage=")
    .replace(new RegExp(`([\\w$]+)\\.onclose=([\\w$]+)=>\\{([\\w$]+)&&!([\\w$]+)&&\\2\\.code===1006&&\\(([\\w$]+)=!0\\),([\\w$]+)\\(${joinWrapperVar}\\.onclose,\\2\\)\\}`),
      `$1.onclose=$2=>{let __pfFallback=$3&&!$4&&$2.code===1006;__pfFallback&&($5=!0),console.warn(\`[PokeFrontier WS] socket closed\`,{target:__pfJoinDebugTarget(),code:$2.code,reason:$2.reason,beforeOpen:!$4}),__pfFallback&&console.warn(\`[PokeFrontier WS] switching to direct fallback\`),$6(${joinWrapperVar}.onclose,$2)}`);
  const epicCardMatch = game.match(/<\/p><h3>\$\{[\w$]+\(t\.title\)\}<\/h3>\$\{([\w$]+)\?/);
  const epicWhereMatch = game.match(/(\$\{([\w$]+)\?`<p class="qwhere">\$\{([\w$]+)\(`journal\.withCast`,`With \{cast\}`,\{cast:\2\}\)\}<\/p>`:``\})/);
  const awFacesMatch = aw.match(/faces=\[0,1,2,3\]\.map\(\(\)=>new ([\w$]+)\(512,512\)\)/);
  const awBelowMatch = aw.match(/below=new ([\w$]+)\(768,768\)/);
  const awFilterMatch = aw.match(/for\(let e of\[this\.pane\.texture,this\.below\.texture,\.\.\.this\.faces\.map\(e=>e\.texture\)\]\)e\.magFilter=([\w$]+)/);
  const awSkyMatsMatch = aw.match(/belowMaterial=new ([\w$]+)\(\{map:this\.below\.texture,depthWrite:!1,fog:!1\}\);skyMaterials=this\.faces\.map\(e=>new \1\(\{map:e\.texture,depthWrite:!1,fog:!1\}\)\)/);
  const awJyMatch = aw.match(/function ([\w$]+)\(e,t\)\{let n=new ([\w$]+)\(\{map:e\}\);return n\.onBeforeCompile=/);
  const awBasketRenderMatch = aw.match(/let d=t\?Math\.max\(0,this\.eyeY-r\):0,f=t\?d\*7:0,p=t\?2\*Math\.atan\(1\/[\w$]+\)\*180\/[\w$]+:90;this\.camB\.fov!==p&&\(this\.camB\.fov=p,this\.camB\.updateProjectionMatrix\(\)\),this\.camB\.position\.set\(i\.x,this\.eyeY\+f,i\.z\),this\.camB\.up\.set\(Math\.cos\(this\.eyeA\),0,Math\.sin\(this\.eyeA\)\),this\.camB\.lookAt\(i\.x,this\.eyeY-10,i\.z\),this\.h\.outside\(this\.below,this\.camB,a,i\.x,i\.z,this\.extra\)\}else this\.plan&&this\.throughPanes\(this\.plan,i\.x,l-([\w$]+),i\.z,u,d,a\);if\(this\.flip\+\+,this\.hasDeck\)/);

  const battleMatch = game.match(/function ([\w$]+)\(\)\{let e=!!([\w$]+)\.formal\?\.duel;/);
  const duelReadyMatch = game.match(/ready:\(e,t\)=>([\w$]+)\.sendDuel\(\{op:`ready`,id:e,team:t\}\)/);
  const duelClassMatch = game.match(/([\w$]+)=class\{host;d=null;w=null;trainer=-1;char=``;mons=new Map/);
  const duelWhistleMatch = game.match(/let t=this\.host\.world\(\),n=this\.d,r=\(e\.team\?\?\[\]\)/);
  const duelTrainerSetupMatch = game.match(/this\.char=i\.char\),this\.put\(this\.trainer,a\.a\[0\],a\.a\[1\],a\.a\[3\],a\.vx,a\.vz,e\)/);
  const duelClearMatch = game.match(/this\.trainer>=0&&e\.playerOf\(this\.trainer\)===this\.char&&e\.despawn\(this\.trainer\);for\(let t of this\.mons\.values\(\)\)e\.playerOf\(t\.i\)===t\.char&&e\.despawn\(t\.i\)\}this\.trainer=-1,this\.mons\.clear\(\)/);
  const duelBeginMatch = game.match(/this\.reset\(n\),this\.d=\{id:e\.id,foe:/);
  const showFpsMatch = aw.match(/showFps:\{section:`video`,label:([\w$]+)\(`settings\.showFpsPing`,`Show FPS and ping`\),kind:`bool`,def:!1\},cameraShake:/);
  const missingPre = Object.entries({
    ogMatch,
    questGiveMatch,
    wsMarkWhereMatch,
    wsBagAddMatch,
    epicReportMatch,
    epicTakeMatch, epicCardMatch,
    epicDropClickMatch,
    serverUrlApiMatch,
    awFacesMatch,
    awBelowMatch,
    awFilterMatch,
    awSkyMatsMatch,
    awJyMatch,
    awBasketRenderMatch,
    battleMatch,
    showFpsMatch,
  }).filter(([, v]) => !v).map(([k]) => k);
  if (missingPre.length) {
    throw new Error(`Could not detect quests, authoredworld, or battle anchors for legacy-client-features: ${missingPre.join(", ")}`);
  }

  const [ogFull, ogFn, itemValidFn, clampFn, maxMoneyVar] = ogMatch;
  const battleFn = battleMatch[1];
  const battleStateVar = battleMatch[2];
  const labelFn = showFpsMatch[1];
  const renderCallMatch = game.match(new RegExp(`([\\w$]+\\(\\),${battleFn.replace(/\$/g, "\\$")}\\(\\),[\\w$]+\\(\\),[\\w$]+\\(\\),)`));
  const hpOverUpdateMatch = game.match(/([\w$]+)\.update\(([\w$]+),(?:[\w$]+\.size\?\[\]:)?\[0,\.\.\.\2\.party\],e=>e===0\?[\w$]+\.[\w$]+\*\.95:[\w$]+\.drawnHeight\(\2\.kind\[e\]-2\),([\w$]+)\.get\(`hpBars`\)/);
  const hpBarsSettingMatch = aw.match(/hpBars:\{section:\`interface\`,label:[\w$]+\(\`settings\.hpBars\`,\`HP bars over heads\`\),kind:\`choice\`,def:\`[^\`]+\`,options:\[\[\`hurt\`,[\w$]+\(\`settings\.hpBars\.hurt\`,\`When hurt\`\)\],\[\`always\`,[\w$]+\(\`settings\.hpBars\.always\`,\`Always\`\)\],\[\`off\`,[\w$]+\(\`settings\.off\`,\`Off\`\)\]\],note:[\w$]+\(\`settings\.hpBars\.note\`,\`[^\`]*\`\)\},/);
  const foeHpBarSettingMatch = aw.match(/foeHpBar:\{section:\`interface\`,label:[\w$]+\(\`settings\.foeHpBar\`,\`HP bar over the foe\`\),kind:\`bool\`,def:!0,note:[\w$]+\(\`settings\.foeHpBar\.note\`,\`[^`]*\`\)\},/);
  const foeHpBarRenderMatch = game.match(/([\w$]+)\.get\(`foeHpBar`\)&&([\w$]+)\?([\w$]+):-1/);
  const memoTimestampMatch = game.match(/typeof t\.metOn==`number`&&Number\.isFinite\(t\.metOn\)&&t\.metOn>0&&\(n\.metOn=Math\.floor\(t\.metOn\)\),/);
  const memoEvolutionEventMatch = game.match(/([\w$]+)\.party\.includes\(([\w$]+)\.actor\)&&([\w$]+)\.note\(\{k:`evolve`,uid:([\w$]+)\.of\(\2\.actor\),to:([\w$]+)\}\),/);
  const memoHatchEventMatch = game.match(/e\.power===1&&e\.actor!==void 0&&([\w$]+)\.note\(\{k:`level`,uid:([\w$]+)\.of\(e\.actor\),to:([\w$]+)\.level\[e\.actor\]\}\)/);
  const memoEvolutionLocalMatch = game.match(/else ([\w$]+)\.evolve\(([\w$]+)(?:,[\w$]+)?\);/);
  const memoEvolutionFightMatch = game.match(/[\w$]+\.fights\.evolve\(([\w$]+),!0,([\w$]+)=>\{\2!==null&&\(/);
  const memoHatchCurrentMatch = game.match(/hatched:\(([\w$]+),([\w$]+),([\w$]+),([\w$]+)\)=>([\w$]+)\.push\(\{a:\1,dex:\2,shiny:\3,done:\4\}\)/);
  const memoManagerVarMatch = game.match(/([\w$]+)\.came\([\w$.]+,`starter`/);
  const memoDateMatch = game.match(/e\.metOn\?new Date\(e\.metOn\)\.toLocaleDateString\(([\w$]+),\{year:`numeric`,month:`short`,day:`numeric`\}\):``/);
  const memoDateRowMatch = game.match(/\$\{([\w$]+)\?`<dt>\$\{([\w$]+)\(`menus\.date`,`Date`\)\}<\/dt><dd>\$\{\1\}<\/dd>`:``\}/);
  const memoTimestampRows = "${e.hatchedOn?`<dt>${MEMO_I18N(`menus.hatchedOn`,`Hatched`)}</dt><dd>${new Date(e.hatchedOn).toLocaleString(MEMO_LOCALE,{year:`numeric`,month:`short`,day:`numeric`,hour:`numeric`,minute:`2-digit`})}</dd>`:``}${e.evolvedOn?`<dt>${MEMO_I18N(`menus.evolvedOn`,`Evolved`)}</dt><dd>${new Date(e.evolvedOn).toLocaleString(MEMO_LOCALE,{year:`numeric`,month:`short`,day:`numeric`,hour:`numeric`,minute:`2-digit`})}</dd>`:``}"
    .replaceAll("MEMO_LOCALE", memoDateMatch?.[1] ?? "undefined")
    .replaceAll("MEMO_I18N", memoDateRowMatch?.[2] ?? "A");

  const onlineGateMatch = game.match(/playsOnline\(\)\{return this\.cloud&&!this\.touring\}touring=!1;soloTour\(e\)\{e!==this\.touring&&\(this\.touring=e,e\?this\.disconnect\(`offline`\):\(this\.retryAt=0(?:,this\.ui\.refresh\(\))?\)\)\}get onTour\(\)\{return this\.touring\}meansOnline\(e=!1\)\{return this\.shared&&!!this\.session&&this\.retryAt!==1\/0&&\(e\|\|!this\.touring\)\}wildsDue\(e\)\{return this\.touring\?!0:this\.playsOnline\(\)\}/);
  const realCareMatch = game.match(/this\.playsOnline\(\)\?Promise\.resolve\(\{why:`away`,text:this\.meansOnline\(\)\?[\w$]+\(`main\.reconnecting`/);
  const realPartiesMatch = game.match(/parties:\(\)=>([\w$]+)\.meansOnline\(\)\?([\w$]+)\?\?=new ([\w$]+)\(([\w$]+)\(\)\):null/);
  const realUnreachableMatch = game.match(/([\w$]+)=\(\)=>!([\w$]+)\.meansOnline\(\)\|\|\2\.inChannel\(\)\?!1:\(([\w$]+)\(\),!0\)/);
  const realErrandsWaitMatch = game.match(/errandsWait:\(\)=>!([\w$]+)\.inChannel\(\)&&\1\.meansOnline\(\)/);
  const realCounterMatch = game.match(/[\w$]+=\(\)=>[\w$]+\(\)\?([\w$]+)\.meansOnline\(\)\?[\w$]+\(`main\.reconnecting`,[\s\S]{0,160}?[\w$]+\(`main\.counterOffline`/);
  const supBtnMatch = game.match(/n\.className=`menu-sup`/);
  const shopOnlineMatch = game.match(/online:\(\)=>e\.online\?\.\(\)\?\?!1,commit:\(\)=>e\.commit\?\.\(\)\?\?Promise\.resolve\(null\),sendMart:\(t,n\)=>e\.sendMart\?\.\(t,n\)/);
  const spawnOfMatch = game.match(/let n=([\w$]+),r=n\?\.spawnOf\.get/);
  const vecCamMatch = game.match(/([\w$]+)\.copy\(e\)\.project\(([\w$]+)\),\1\.z>1\?/);
  const ballThrowMatch = game.match(/if\(([\w$]+)\(\)&&([\w$]+)\?\.id!==`snagBall`\)return ([\w$]+)\(\),null;/);
  const ballWheelMatch = game.match(/if\(([\w$]+)&&([\w$]+)<0&&!\(e\.ctrlKey\|\|e\.metaKey\)\)\{let n=performance\.now\(\),r=n-([\w$]+)>([\w$]+);if\(\3=n,r\)\{([\w$]+)=0,([\w$]+)\(Math\.sign\(t\)\);return\}for\(\5\+=e\.deltaMode\?t\*33:t;Math\.abs\(\5\)>=([\w$]+);\)\{let e=Math\.sign\(\5\);\5-=e\*\7,\6\(e\)\}return\}/);
  const ballIconMatch = game.match(/\(e\?\.id\?\?``\)!==([\w$]+)\)\{let t=\1=e\?\.id\?\?``,n=e\?([\w$]+)\(e\.id\)\.hg\?\?\2\(e\.id\)\.icon:void 0;n\?([\w$]+)\(([\w$]+),n\)\.then\(e=>\{\1===t&&([\w$]+)\(e\)\}\):\5\(null\)\}/);
  const useItemMatch = game.match(/function [\w$]+\(e,t\)\{let n=[\w$]+\(e\);if\(([\w$]+)\(\)\)/);
  const reviveUseGateMatch = game.match(/function [\w$]+\(e,t\)\{return![\w$]+\(e\)\|\|![\w$]+\(\)\?!1:!([\w$]+)\.fights\.on\|\|/);
  const takeHeldMatch = game.match(/:\(([\w$]+)\.meansOnline\(\)\|\|([\w$]+)\.add\(t,1\),null\)/);
  const foragePartyMatch = game.match(/([\w$]+)\.forageServed=([\w$]+)\(\),\1\.partyServed=([\w$]+)\.fights\.on\|\|\3\.meansOnline\(\)/);
  const cookMatch = game.match(/new ([\w$]+)\(\{menus:([\w$]+),online:([\w$]+),away:([\w$]+),myId:\(\)=>([\w$]+)\.you/);
  const evolveWaitMatch = game.match(/else if\(!\(t\.t>=5\.5&&([\w$]+)\(\)\)&&t\.t>=5\.5\)/);
  const momSuppliesMatch = game.match(/async function [\w$]+\(e,t\)\{let n=Object\.entries\(([\w$]+)\(e\)\);if\(([\w$]+)\.meansOnline\(\)\|\|([\w$]+)\(\)\)/)
    ?? game.match(/async function [\w$]+\(e,t\)\{if\(!([\w$]+)\(\)\)for\(let\[t,n\]of Object\.entries\(([\w$]+)\(e\)\)\)/);
  const moveRemindMatch = game.match(/remind:\(e,t,n,r\)=>([\w$]+)\(\)\?`away`:([\w$]+)\.fights\.on\?\(\2\.fights\.remind\(e,t,n,r\),!0\):!1/);
  const tradeEvoMatch = game.match(/ask:\(e,t(?:,n)?\)=>([\w$]+)\(\)\?`away`:([\w$]+)\.fights\.on\?\(\2\.fights\.trade\(e,t(?:,e=>\{e!==null&&n\(e\)\})?\),!0\):!1/);
  const supTabMatch = game.match(/,([\w$]+)\.addTab\(`supporter`,\(\)=>[\w$]+\(`supporter\.title`,`Supporter`\),e=>\{[\w$]+\?\.\(\),[\w$]+=[\w$]+\(e,[\w$]+,[\w$]+,\(\)=>[\w$]+\([\w$]+,`card`\)\)\},\(\)=>\{[\w$]+\?\.\(\),[\w$]+=null\}\)/);
  const noticeFnMatch = game.match(/function ([\w$]+)\(e\)\{if\(([\w$]+)\.active\)\{\2\.after\(\(\)=>\1\(e\)\);return\}let t=document\.getElementById\(`notice`\)/);
  const pcMoveMatch = game.match(/ask:e=>([\w$]+)\.inChannel\(\)\?([\w$]+)\.askPc\(\{op:`move`,moves:e\}\):null/);
  const heldAskMatch = game.match(/,ask:\(e,t\)=>\{let n=[\w$]+\(\)\[[\w$]+\.party\.indexOf\(e\)\]\?\.uid;return [\s\S]*?\}(?=,popup:)/);
  const pcHoldBoxMatch = game.match(/(let a=[\w$]+\[t\];if\(!a\|\|a\.egg!==void 0\)return r;if\(\(a\.item\?\?``\)===n\)return null;)if\([\w$]+\(\)\)return a\.uid\?[\w$]+\(\)\|\|[\w$]+\.pcBusy\(\)\?[\w$]+\(\)\?\?[\w$]+\(`main\.moveOnItsWay`,`The last move is still settling: one moment\.`\):\([\w$]+\.sendPc\(\{op:`hold`,uid:a\.uid,item:n\}\),null\):[\w$]+\(`main\.heldWait`,`One moment: that Pokémon is still being saved\. Try again shortly\.`\);/);
  const pcMarkMatch = game.match(/(function [\w$]+\(e,t\)\{)if\([\w$]+\(\)\)return [\w$]+\(\)\|\|[\w$]+\.pcBusy\(\)\?[\w$]+\(\)\?\?[\w$]+\(`main\.moveOnItsWay`,`The last move is still settling: one moment\.`\):\([\w$]+\.sendPc\(\{op:`mark`,uid:e,marks:t\}\),null\);/);
  const pcLockMatch = game.match(/(function [\w$]+\(e,t\)\{)if\([\w$]+\(\)\)return [\w$]+\(\)\|\|[\w$]+\.pcBusy\(\)\?[\w$]+\(\)\?\?[\w$]+\(`main\.moveOnItsWay`,`The last move is still settling: one moment\.`\):\([\w$]+\.sendPc\(\{op:`lock`,uid:e,on:t\}\),null\);/);
  const partyRenameMatch = game.match(/return [\w$]+\(\)\?[\w$]+\([\w$]+\.of\(e\),r\):\((r\?[\w$]+\.nick\.set\(e,r\):[\w$]+\.nick\.delete\(e\),[\w$]+\(\),[\w$]+\(\),null)\)/);
  const pcBankInMatch = game.match(/if\(([\w$]+)\.inChannel\(\)\)return \1\.pcBusy\(\)\?\(t\?\.\([\w$]+\(`main\.moveOnItsWay`,`The last move is still settling: one moment\.`\),0\),0\):\(\1\.sendPc\(\{op:`bank`,n:r\},e=>t\?\.\(e,e\?0:r\)\),r\);(let a=n\.bankIn\(r\))/);
  const pcBankOutMatch = game.match(/if\(([\w$]+)\.inChannel\(\)\)return \1\.pcBusy\(\)\?\(t\?\.\([\w$]+\(`main\.moveOnItsWay`,`The last move is still settling: one moment\.`\),0\),0\):\(\1\.sendPc\(\{op:`unbank`,n:r\},e=>t\?\.\(e,e\?0:r\)\),r\);(let a=n\.bankOut\(r\))/);
  const memoI18nFn = memoDateRowMatch?.[2] ?? "A";
  const pcBankInReplacement = pcBankInMatch?.[0].replace(
    `${pcBankInMatch[1]}.sendPc({op:\`bank\`,n:r},e=>t?.(e,e?0:r))`,
    `${pcBankInMatch[1]}.commit().then(o=>o===null?t?.(${memoI18nFn}(\`works.noSave\`,\`Your game could not save just now: try again.\`),0):${pcBankInMatch[1]}.sendPc({op:\`bank\`,n:r,rev:o},e=>t?.(e,e?0:r)))`,
  );
  const pcBankOutReplacement = pcBankOutMatch?.[0].replace(
    `${pcBankOutMatch[1]}.sendPc({op:\`unbank\`,n:r},e=>t?.(e,e?0:r))`,
    `${pcBankOutMatch[1]}.commit().then(o=>o===null?t?.(${memoI18nFn}(\`works.noSave\`,\`Your game could not save just now: try again.\`),0):${pcBankOutMatch[1]}.sendPc({op:\`unbank\`,n:r,rev:o},e=>t?.(e,e?0:r)))`,
  );
  const pcStowMatch = game.match(/([\w$]+\(\)\?!1:)n>0&&([\w$]+)\.inChannel\(\)\?!\2\.pcBusy\(\)&&\(\2\.sendPc\(\{op:`stow`,item:e,n\}\),!0\):(n<=0\|\|![\w$]+\.stow\(e,n\)\?!1:)/);
  const pcUnstowMatch = game.match(/([\w$]+\(\)\?!1:)([\w$]+)\.inChannel\(\)\?!\2\.pcBusy\(\)&&\(\2\.sendPc\(\{op:`unstow`,item:e,n:r\}\),!0\):/);
  const cartOnlineMatch = game.match(/perks:\(e,t,n\)=>[\w$]+\([\w$]+\([\w$]+\[e\],[\w$]+\.progress,[\w$]+,t,n\),[\w$]+\[e\]\),sound:e=>\{[^}]+\},online:([\w$]+),checkout:\(e,t\)=>[\w$]+\(e,t\)/);
  const snackOnlineMatch = game.match(/new [\w$]+\(\{place:\(\)=>([\w$]+)\.key,world:\(\)=>([\w$]+),online:\(\)=>([\w$]+)\.inChannel\(\)\|\|\3\.playsOnline\(\),myId:\(\)=>\3\.you,send:e=>\3\.sendSnack\(e\)/);
  const outbreakMatch = game.match(/function ([\w$]+)\(([\w$]+),([\w$]+),([\w$]+),([\w$]+)\)\{return \2\?\3\?\4\.filter\(e=>\{let n=\5\(e\.area\);return \3\.ob\.some\(\(\[t,r,i\]\)=>t===e\.national&&Math\.hypot\(r-n\.x,i-n\.z\)<=[\w$]+\)\}\):\[\]:\[\.\.\.\4\]\}/);
  const partySignHideMatch = game.match(/case`hide`:return this\.draft\.hide\?delete this\.draft\.hide:this\.draft\.hide=1,!0;/);
  const evoOfferMatch = game.match(/function ([\w$]+)\(e\)\{([\w$]+)\?\.a!==e&&!([\w$]+)\.includes\(e\)&&\3\.push\(e\)\}/);
  const evoLoadMatch = game.match(/for\(let e of ([\w$]+)\)\{let t=([\w$]+)\.party\[e\];t!==void 0&&\(\2\.evolveTo\[t\]\|\|[\w$]+\.has\(t\)\)&&!([\w$]+)\.includes\(t\)&&\3\.push\(t\)\}/)
    ?? game.match(/for\(let e of ([\w$]+)\)\{let t=([\w$]+)\.party\[e\];t!==void 0&&\2\.evolveTo\[t\]&&!([\w$]+)\.includes\(t\)&&\3\.push\(t\)\}/);
  const evoCaptionMatch = game.match(/([\w$]+)\(([\w$]+)\(`main\.evolutionStopped`,`Huh\? \{name\} stopped evolving!`,\{name:([\w$]+)\(n\)\}\),2500\)/);
  const partyActsMatch = game.match(/<div class="acts">\$\{([\w$]+)\(e,n\)\}/);
  const partyEvolveClickMatch = game.match(/else if\(a\.evolve\)this\.host\.evolveAgain\?\.\(Number\(a\.evolve\)\),this\.render\(\);/);
  const loadNewsMatch = game.match(/async function ([\w$]+)\(e,t,n\)\{if\(!t\)return;let [ir]=null;try\{[ir]=(?:localStorage\.getItem\([\w$]+\)|[\w$]+\.get\([\w$]+\)),([\w$]+\.(?:setItem|set)\([\w$]+,t\))\}catch\{return\}if\([ir]&&[ir]!==t\)try\{let r=([\w$]+)\([\w$]+\(\(await ([\w$]+)\(\{signal:AbortSignal\.timeout\(8e3\)\}\)\)\.versions\?\?\[\],[ir],t\),t\);if\(!r\)return;e\.innerHTML=r,n\.classList\.add\(`has-news`\)\}catch\{\}\}/)
    ?? game.match(/async function ([\w$]+)\(e,t,n\)\{if\(!t\)return;let [ir]=null;try\{[ir]=(?:localStorage\.getItem\([\w$]+\)|[\w$]+\.get\([\w$]+\)),([\w$]+\.(?:setItem|set)\([\w$]+,t\))\}catch\{return\}if\([ir]&&[ir]!==t\)try\{let [ir]=await fetch\(`\/changelog\.json`,\{cache:`no-store`,signal:AbortSignal\.timeout\(8e3\)\}\);if\(!\3\.ok\)return;let a=([\w$]+)\([\w$]+\(\(await \3\.json\(\)\)\.versions\?\?\[\],[ir],t\),t\);if\(!a\)return;e\.innerHTML=a,n\.classList\.add\(`has-news`\)\}catch\{\}\}/);
  const orderResetMatch = names.match(/this\.ordT\[e\]=-1,this\.ordX\[e\]=NaN,this\.ordZ\[e\]=NaN,this\.ordMode\[e\]=0,this\.ordMove\[e\]=-1,this\.ordG\[e\]=-1,this\.calm\[e\]=0,this\.ordOb\[e\]=-1,/);
  const orderIdleMatch = names.match(/let f=this\.nearestFoe\(this\.px\[e\],this\.pz\[e\],2\.5,e\);if\(f>=0\)\{this\.partnerFight\(e,f,t,n\);return\}d>\.4\?this\.go\(e,s,c,Math\.min\(10,3\+d\*3\),n,t\):this\.steer\(e,0,0,0,r,t\);return\}/);
  const hkItemToastMatch = game.match(/function ([\w$]+)\(e,t\)\{if\(([\w$]+)\(e\)\)\{let t=([\w$]+)\(e\);([\w$]+)\(\{name:t\.name,\.\.\.t\.hg\?\{hg:t\.hg\}:\{\},rank:-1\}\),([\w$]+)\(([\w$]+)\.select\)\|\|([\w$]+)\.blip\(\);return\}/);
  const ballBackMatch = game.match(/([\w$]+)\?([\w$]+)\.lean\(([\w$]+),1\):([\w$]+)\|\|\2\.add\(\3\)/);
  const pcSwapMatch = game.match(/o&&([\w$]+)\(o\)&&([\w$]+)\.add\(o,1\)/);
  const treeLitIdMatch = src2.match(/float litId = seasonHash\(floor\(vLitRoot\.xz \* 0\.5\)\);/);
  const treeVFootMatch = src2.match(/seasonHash\(floor\(vFoot\.xz\)\)/);
  const treeBatchCullMatch = src2.match(/this\.mesh=new ([\w$]+)\(this\.alloc\(\),n\),this\.mesh\.visible=!1,this\.mesh\.userData\.outline=!1/);
  const clashStepMatch = names.match(/if\(!i\|\|!a\)([\w$]+)\.host\|\|!\1\.remote\?this\.finish\(n,i\?n\.a:a\?n\.b:-1\):!i&&!a&&this\.finish\(n,-1\);/);
  const setWorldSpritesMatch = game.match(/([\w$]+)\.open\(\)\.then\(e=>\{e&&([\w$]+)\.setSprites\(\1\)\}\)/);
  const setWorldLoopClearMatch = game.match(/([\w$]+)\.code&&([\w$]+)\.loopEffect\(\1\.code,([\w$]+)\.lowHealth,!1\)/);
  const clashAudioLoopMatch = game.match(/for\(let e of ([\w$]+)\.clash\.active\)i\(([\w$]+)\(\1,e\)\);e&&i\(e\);for\(let e of ([\w$]+)\.clashesShown\(\)\)i\(e\);/);
  const clashQ4eGuardMatch = game.match(/o=r\?null:([\w$]+)\(\),s=o\?([\w$]+)\[o\.family-1\]:void 0;/);
  const kzSynthDistMatch = game.match(/function ([\w$]+)\(e,t,n\)\{let r=n>=2\?([\w$]+)\.superEffective:n<1\?\2\.notEffective:\2\.effective;([\w$]+)\(e\.move,`hit`,\{\.\.\.t,rate:\.94\+Math\.random\(\)\*\.12\}(?:,([\w$]+\(e\)))?\),([\w$]+)\(r,t\)\|\|([\w$]+)\.hit\(e\.power\)/);
  const puffsNanGuardMatch = game.match(/if\(n\.t\+=t,n\.t<0\)continue;if\(n\.t>=n\.life\)\{this\.puffs\.splice\(e,1\);continue\}/);
  const hzCapMatch = game.match(/([\w$]+)=([\w$]+)\(([\w$]+),([\w$]+),([\w$]+)\.fov\*Math\.PI\/180,([\w$]+)\/([\w$]+)\)\+8,([\w$]+)&&\(\1=Math\.min\(\1,\3\+([\w$]+)\.fogFar\*([\w$]+)\.haze\+8\)\),/);
  const jqeGrassCapMatch = game.match(/function ([\w$]+)\(e,t,n=0\)\{let r=Math\.max\(([\w$]+)\.drawDistance\(\)\.floraRadius,n\),i=([\w$]+)\.size\?([\w$]+):null;([\w$]+)\.place\(([\w$]+),e,t,Math\.max\(Math\.min\(r,([\w$]+)\),n\),([\w$]+),i\),/);
  const escFnMatch = game.match(/data-panel="\$\{([\w$]+)\(/);
  const frameWriteMatch = names.match(/let o=e\.moveFx\.dome\(t\);o>=0&&([\w$]+)\(n,([\w$]+)\.MShield,e\.moveFx\.field\.move\[o\]\);let s=e\.moveFx\.rideOf\(t\);s&&\1\(n,\2\.MSurf,s\)/);
  const frameReadMatch = game.match(/return r&&\(e\.hr\.counterUntil\[t\]=([\w$]+)\(([\w$]+)\.MFlags\)&([\w$]+)\.Counter\?e\.tick\+1:0\),!\(\1\(\2\.MFlags\)&\3\.Burrowed\)\}/);
  const peekedMatch = game.match(/peeked:e=>\{e\.rec\?([\w$]+)\.show\(\{\.\.\.e\.rec,national:Number\(e\.rec\.national\),level:Number\(e\.rec\.level\)\},([\s\S]*?)\):([\w$]+)\(null\)\}/);
  const phoneMapSpotMatch = game.match(/([\w$]+)\.clearMarkers\(`phone`\),\1\.addMarker\(`phone`,e\.x,e\.z,e\.label,\{region:e\.region,always:!0,rim:!0\}\),t&&\(\1\.setWaypoint\(e\.region,e\.x,e\.z\),([\w$]+)\.show\(`map`\)\)/);
  const campfireHealMatch = game.match(/for\(let ([\w$]+) of\[0,\.\.\.([\w$]+)\.party\]\)!\2\.alive\[\1\]\|\|\2\.inBall\[\1\]\|\|\2\.dying\[\1\]\|\|\2\.hp\[\1\]<=0\|\|\2\.hp\[\1\]>=\2\.maxHp\[\1\]\|\|!([\w$]+)\(\1\)\|\|\(\2\.hp\[\1\]=Math\.min\(\2\.maxHp\[\1\],\2\.hp\[\1\]\+([\w$]+)\(\2\.maxHp\[\1\]\)\)\)/);
  // Revive bar: fix downHelp returning -1 when >800ms stale (causes bar to jump to 0 between server ticks)
  const downHelpMatch = game.match(/downHelp\(e,t=performance\.now\(\)\)\{let n=this\.downs\.get\(e\);return n&&t-n\.helpAt<=800\?Math\.min\(1,\(n\.helped\+\(t-n\.helpAt\)\)\/([\w$]+)\):-1\}/);
  const audioListenersMatch = game.match(/for\(let e of\[`pointerdown`,`pointerup`,`touchend`,`click`,`keydown`,`focus`\]\)addEventListener\(e,\(\)=>\{([\w$]+)\.unlock\(\),([\w$]+)\.unlock\(\1\.context(,[\w$]+\.[\w$]+)?\)\},\{capture:!0,passive:!0\}\);document\.addEventListener\(`visibilitychange`,\(\)=>\{document\.hidden\|\|\(\1\.unlock\(\),\2\.unlock\(\1\.context\3\)(,[\w$]+\.[\w$]+\(\))?\)\}\);/);
  const audioVisMatch = game.match(/([\w$]+)\(\)&&document\.addEventListener\(`visibilitychange`,\(\)=>void\(document\.hidden\?e\.suspend\(\):e\.resume\(\)\)\.catch\(\(\)=>\{\}\)\)/);
  const awCanvasMatch = aw.match(/c=document\.createElement\(`canvas`\)\.getContext\(`2d`\),l=new Map,u=e=>\{let t=l\.get\(e\);if\(!t\)\{c\.clearRect\(0,0,1,1\),c\.fillStyle=e,c\.fillRect\(0,0,1,1\);let n=c\.getImageData\(0,0,1,1\)\.data;/);
  const awCrowdAtlasHeightMatch = aw.match(/var ([\w$]+)=([\w$]+)\?1024:512,/);
  const awJ9Match = aw.match(/async function ([\w$]+)\(e,t,n,r,i,a,o=null,s=o\?\.head\.trainers\)\{([\s\S]*?)console\.info\(`authored \$\{e\}: \$\{m\}² cells, \$\{p\.flora\.length\} trees and props, \$\{p\.houses\.length\} buildings, \$\{p\.wild\.length\} wilds in \$\{\(performance\.now\(\)-f\)\.toFixed\(0\)\}ms`\);let _=o\?o\.head\.into:await Promise\.all\(([\s\S]*?)\),y=await ([\w$]+)\(\),b=([\w$]+\(p\)),x=([\w$]+\(p\)),S=([\w$]+\(p\.bridges\)),C=\(e,t\)=>\{([\s\S]*?)\},w=(o\?o\.canopy\([\w$]+\(c\.places\)\):c\.underground\?null:[\w$]+\(p\.flora,c\.places,m,p\.cell,[\w$]+\(p\.bridges,m\)\)),T=([\w$]+\(c\)),E=\{\.\.\.T\?\{wallBase:T,wall:([\w$]+\(c,m,T\))\}:\{\},([\s\S]*?)npcs:(d\?([\w$]+)\(d,p\.houses,e,o\?o\.same\(\):([\w$]+\(m,p\.cell,p\.height\)),([\w$]+\(p\.wild\)),s\):\[\]),([\s\S]*?)areas:[\w$]+\(c\.places\)\};return h\|\|\(await ([\w$]+)\(e,E,o\),E\.npcs\.push\(\.\.\.await ([\w$]+)\(e,E\.walkable,o\?e=>o\.ready\(e\[0\],e\[1\],1\):void 0\)\)\),h&&g\?([\w$]+)\(E,h,g\):E\}/);
  const aheadZoneMatch = game.match(/var ([\w$]+)=new Map,([\w$]+)=new ([\w$]+),([\w$]+)=new Map,([\w$]+)=\{near:400,far:600\};/);
  const fltEditsMatch = game.match(/async function ([\w$]+)\(e\)\{let t=([\w$]+)\(e\);if\(!t\|\|!e\.cell\|\|!e\.walk\)return;if\(e\.stream\)\{await ([\w$]+)\(e\);return\}let n=await ([\w$]+)\.load\(t\)\.catch\(\(\)=>null\);n\?\.size&&!([\w$]+)\(e,n\)&&\(([\w$]+)\(e,n,\[\.\.\.n\.rows\.values\(\)\]\),([\w$]+)\.set\(e,\{e:n,n:n\.rows\.size\}\)\)\}/);
  const gameMjMatch = game.match(/([\w$]+)=async\(e,t,n\)=>\{let r=await ([\w$]+)\(e,!!n&&\[\.\.\.n\]\.every\(e=>`sfr`\.includes\(e\)\)\);return r&&([\w$]+)\.fileText\(r,t,n\),r!==null\}/);
  const namesJpMatch = names.match(/function ([\w$]+)\(e,t,n,r=4096\)\{let i=([\w$]+)\(e,t\+1\),a=i,o=0;if\(e\.charCodeAt\(i\)!==93\)for\(;;\)\{i=\2\(e,([\w$]+)\(e,i\)\),o\+\+;let t=e\.charCodeAt\(i\);if\(t!==44&&t!==93\)throw SyntaxError\(`not a JSON array at \$\{i\}`\);if\(\(o===r\|\|t===93\)\&\&\(n\(JSON\.parse\(`\[\$\{e\.slice\(a,i\)\}\]\`\)\),o=0\),t===93\)return;i=\2\(e,i\+1\),o\|\|\(a=i\)\}\}/);
  const namesFileTextMatch = names.match(/static fileText\(e,t,n\)\{let r=([\w$]+)\(e\),i=r\.get\(`at`\),a=([\w$]+)\(i\?JSON\.parse\(e\.slice\(i\[0\],i\[1\]\)\):0\);for\(let\[i,o,s\]of ([\w$]+)\)\{let c=r\.get\(i\);if\(!c\|\|e\.charCodeAt\(c\[0\]\)!==91\|\|n&&!n\.includes\(o\)\)continue;let l=0;([\w$]+)\(e,c\[0\],e=>\{let n=\[\];for\(let t of e\)\{let e=s\(t,l\+\+,a\);e&&n\.push\(e\)\}n\.length&&t\(n\)\}\)\}\}/);
  const tcSkillsDetMatch = game.match(/let ([\w$]+)=([\w$]+)\(\);([\w$]+)\.replaceChildren\(\.\.\.\1\?\[([\w$]+)\]:\[\],\.\.\.r\.map\(([\s\S]*?)\)(?:,([\w$]+\.quit))?\),document\.body\.classList\.toggle\(`tc-skilled`,r\.length>0\|\|\1(?:\|\|!\6\.hidden)?\)/);
  const telemetryIntervalMatch = game.match(/setInterval\(\(\)=>\{([\w$]+)\(\),([\w$]+)\(\)\},1e4\),typeof PerformanceObserver/);
  const musicPrefetchMatch = game.match(/ahead=Promise\.resolve\(\);prefetch\(e,t\)\{if\(!([\w$]+)\)for\(let n of t\)this\.cache\(e,n\)\}/)
    ?? game.match(/ahead=Promise\.resolve\(\);prefetch\(e,t\)\{([\w$]+)\|\|\(this\.ahead=this\.ahead\.then\(async\(\)=>\{for\(let n of t\)\{let t=`\$\{e\}\/\$\{n\}`;!this\.buffers\.has\(t\)&&this\.songRetry\.wait\(t\)===0&&await this\.ensure\(e,n\)\.catch\(\(\)=>\{\}\)\}\}\)\)\}/);
  const epicRoomPinMatch = game.match(/p=u\?\{region:([\w$]+)\(c\.place\),at:u\.at\}:f\?\{region:\1\(c\.place\),at:f\}:d\?\.at&&!d\.building\?\{region:\1\(d\.place\),at:d\.at\}:d\?\.near&&!d\.building\?await ([\w$]+)\(d\.place,d\.near,n\):await ([\w$]+)\(s\.do,e\)(\?\?\(c&&!c\.building&&![\w$]+\.met\([\s\S]{0,120}?\)\?await [\w$]+\([\s\S]{0,80}?\):null\))?,m=!p&&l\?await ([\w$]+)\(l,n,r\):null;m&&\(a=([\w$]+)\(i,m\)\);let h=p\?\?m\?\?\(c\?\.at&&!c\.building\?await ([\w$]+)\(c\.place,c\.at\):/);
  const epicRoomPinTailMatch = game.match(/return h\?([\w$]+)\(h\.region,h\.at,a,g\?\?\(p\?null:m\)\):null/);
  const uxIndoorMatch = game.match(/if\(a\)return ([\w$]+)\(t\.key,\[a\.x,a\.z\]\);/);
  const noteIndoorMatch = game.match(/([\w$]+)=e=>e\.within&&!e\.indoors\?([\w$]+)\(`questpin\.noteWithin`,`The mark is the door of \{building\}: go inside\.`,\{building:e\.within\}\):/);
  const v0eBeaconsMatch = game.match(/beacons\(\)\{let e=this\.h\.place\(\),t=\[\];for\(let n of this\.gathers\.values\(\)\)if\(n\.on&&n\.place===e\)for\(let e of this\.units\(n\)\)e\.kind===`spot`&&e\.at&&!n\.done\.includes\(e\.id\)&&t\.push\(e\.at\);for\(let e of this\.cluesLeft\(([\w$]+)\)\)t\.push\(e\.at\);return t\}/);
  const v0eStepGlintMatch = game.match(/if\(this\.glintT-=e,this\.glintT<=0\)\{this\.glintT=1\.2;for\(let e of this\.cluesLeft\(([\w$]+)\)\)this\.h\.glint\(e\.at\[0\],e\.at\[1\]\)\}/);
  const npcArrMatch = game.match(/for\(let t=1;t<([\w$]+)\.count;t\+\+\)\{if\(([\w$]+)\[t\]\?\.id!==e\)continue;/);
  const daFnMatch = game.match(/classFoe\(e\)\{return this\.classTalk\(e\)===null&&\[\.\.\.this\.book\(\)\.epics\]\.some\(\(\[t,n\]\)=>\{let r=this\.def\(t\)\?\.steps\.find\(e=>e\.id===n\.stage\)\?\.do;return r\?\.type===`class`&&\[r\.teacher,\.\.\.r\.classmates\]\.some\(n=>([\w$]+)\(t,n\)===e\)\}\)\}/);
  const epicPartRetryMatch = game.match(/case`part`:([\w$]+)\.book\.epicPart\(e\.quest,e\.stage,e\.part\),e\.by!==([\w$]+)\(\)&&([\w$]+)\.ui\.system\(`\$\{e\.by\} found a clue\.`\);return;/);
  const towerMirrorMatch = game.match(/mirror:\(\)=>([\w$]+)\.inChannel\(\)\?([\w$]+):null,(mateHere:\(\)=>\1\.mateHere\(\),)?playsOnline:\(\)=>\1\.playsOnline\(\)/);
  const towerWonMatch = game.match(/case ([\w$]+)\.Won:\{let r=e\.mult\?\?0,i=this\.mirrored\?([\w$]+)\(r\):([\w$]+)\(this\.h\.progress\(\),this\.at,r\),a=this\.species\(t\);([\w$]+)\(this\.h\.progress\(\),this\.at,r,a\),this\.keep\(t\),this\.h\.save\(\);/);
  const bossJoinMatch = game.match(/join\(e\)\{this\.leave\(\),this\.joined=e;let t=this\.host\.uids\(\);this\.host\.send\(\{op:`join`,id:e,\.\.\.t\.length\?\{u:t\}:\{\}\}\)/);
  const vleMatch = game.match(/this\.st\?\?\{x:([\w$]+)\(e\.spec\)\[0\],z:\1\(e\.spec\)\[1\]\}/);
  const updaterSpreadMatch = game.match(/,([\w$]+)=6e4,([\w$]+)=8e3,([\w$]+)=class\{build;host;files;spreadMs;/);
  const updaterSiteNewerMatch = game.match(/updater=new ([\w$]+)\(([\w$]+),\{siteNewer:\(\)=>([\w$]+)\(\),held:/);
  // Gym Leader level cap & origLevel anchors
  const namesI18nVarMatch = names.match(/from"\.\/src\.js";import\{[^}]*\bu as ([\w$]+)[^}]*\}from"\.\/i18n\.js"/)
    ?? names.match(/import\{[^}]*u as ([\w$]+)\}from"\.\/i18n\.js"/)
    ?? names.match(/import\{[^}]*u as ([\w$]+)\}from"\.\/Dz[\w-]+\.js"/);
  const worldLevelFieldMatch = names.match(/maxHp=new Float32Array\(([\w$]+)\)\.fill\(100\);level=new Uint8Array\(\1\)\.fill\(5\);/);
  const spawnResetOrigMatch = names.match(/this\.edges\.clear\(([\w$]+)\),this\.ownLevel\.delete\(\1\),/);
  const towerLevelOfMatch = names.match(/levelOf\(e\)\{return this\.levels\.get\(e\)\?\?this\.w\.ownLevel\.get\(e\)\?\?this\.w\.level\[e\]\}/);
  const wildCatchPushMatch = names.match(/this\.lies\[n\]=0,this\.owner\[n\]=r\.actor,this\.ai\[n\]=5,r\.party\.push\(n\),this\.hp\[n\]=this\.maxHp\[n\],this\.stun\[n\]=0,this\.cure\(n\),/);
  const candyFnMatch = names.match(/candy\(e\)\{return!this\.alive\[e\]\|\|this\.dying\[e\]\|\|this\.breed\.isEgg\(e\)\?!1:this\.level\[e\]>=100\?this\.evolveTo\[e\](&&!this\.levelOffered\(e\))?\|\|!this\.evolutionNow\(e,!0\)\?!1:\(this\.serverDecides\|\|\(this\.evoStop\[e\]=0,this\.settleEvolution\(e\)\),!0\):\(this\.grant\(e,Math\.max\(1,([\w$]+)\(this\.level\[e\]\+1,this\.rateOf\(e\)\)-this\.exp\[e\]\)\),!0\)\}/);
  const rareCandyMsgMatch = names.match(/if\(n===`rareCandy`\)return e\.candy\(t\)\?null:e\.fainted\(t\)\?([\w$]+)\.down:e\.level\[t\]>=100\?\1\.maxLevel:\1\.nothing;/);
  const grantLoopMatch = names.match(/let r=this\.rateOf\(e\),i=this\.level\[e\],a=!1;for\(;this\.level\[e\]<100&&this\.exp\[e\]>=([\w$]+)\(this\.level\[e\]\+1,r\);/);
  const grantEndMatch = names.match(/a\?this\.afterLevels\(e,i\):this\.level\[e\]>=100&&\(this\.evoStop\[e\]=0,this\.settleEvolution\(e\)\)/);
  const moveSerializeLevelMatch = game.match(/national:([\w$]+)\.keptKind\(e\)-2,level:\1\.level\[e\],exp:\1\.exp\[e\],/);
  const moveRestoreCondMatch = game.match(/([\w$]+)\.setCondition\(o,e\.cond\)\}\),([\w$]+\.bike\.owned=)/);
  const loadRestoreMatch = game.match(/t\(\[`progress`\],\(\)=>([\w$]+)\.load\(e\.progress\)\)/);
  const loadFinishK7Match = game.match(/await ([\w$]+)\(\),([\w$]+)\(\),([\w$]+)=([\w$]+)\(\)\}setInterval\(/);
  const d6AttachMatch = game.match(/([\w$]+)\.owner\[n\]=0,\1\.inBall\[n\]=1,\1\.party\.splice\(Math\.min\(t,\1\.party\.length\),0,n\),([\w$]+)\.set\(n,e\.uid,e\.how,e\),/);
  const wxAttachMatch = game.match(/([\w$]+)\.owner\[o\]=0,\1\.party\.push\(o\),\1\.inBall\[o\]=1,([\w$]+)\.set\(o,a\.uid,a\.how,a\),/);
  const catchCameMatch = game.match(/([\w$]+)\.came\(e\.actor,`caught`,([\w$]+)\(([\w$]+)\.level\[e\.actor\],e\.ball\)\)/);
  const tickBadgesMatch = game.match(/([\w$]+)\.me\.tid=([\w$]+)\(\),\1\.me\.badges=([\w$]+)\.progress\.badges\.length;/)
    ?? game.match(/([\w$]+\.stand\(([\w$]+),[\w$]+\.key,\{flags:([\w$]+)\.progress\.flags,version:\3\.progress\.version,tid:([\w$]+)\(\),eventExp:[^}]+\},!0\)),(?=\3\.progress\.hereLeague=\2\.league)/);
  const partyExpFracMatch = game.match(/\[o,s\]=e\.expRange\(n\),c=s>o\?\(e\.exp\[n\]-o\)\/\(s-o\):1,/);
  const partySummaryLvMatch = game.match(/\$\{([\w$]+)\(`menus\.lv`,`Lv \{n\}`,\{n:e\.level\[n\]\}\)\}/);
  const partySummaryExpMatch = game.match(/\$\{e\.level\[n\]>=100\?([\w$]+)\(`menus\.max`,`max`\):\1\(`menus\.toNext`,`\{n\} to next`,\{n:Math\.ceil\(s-e\.exp\[n\]\)\}\)\}/);
  const pokeboxClassHeadMatch = game.match(/statsOf\(e\)\{return this\.h\.stats\(e\.national,e\.level,([\w$]+)\(e\),([\w$]+)\(e\),([\w$]+)\(e\),([\w$]+)\(e\)\)\}/);
  const pokeboxAvgLvMatch = game.match(/partyBanner\(e\)\{let t=e\.length\?Math\.round\(e\.reduce\(\(e,t\)=>e\+t\.level,0\)\/e\.length\):0,/);
  const pokeboxCardLvMatch = game.match(/<span class="lv">\$\{[\w$]+\([\w$]+\(`pokebox\.levelShort`,`Lv\. \{n\}`,\{n:e\.level\}\)\)\}<\/span>\s*<span class="pkb-hp">/);
  const pokeboxGridLvMatch = game.match(/<span class="lv">\$\{[\w$]+\([\w$]+\(`pokebox\.levelShort`,`Lv\. \{n\}`,\{n:e\.level\}\)\)\}<\/span>\s*<\/button>/);
  const pokeboxDetailLvMatch = game.match(/<span class="pkb-ty" style="background:#e4e2dc;color:#1b1c18">\$\{[\w$]+\([\w$]+\(`pokebox\.levelShort`,`Lv\. \{n\}`,\{n:e\.level\}\)\)\}<\/span>/);
  const pokeboxSpecialPicMatch = game.match(/pic\(e,t=``,n=!0\)\{return ([\w$]+)\(e\)\?`<div class="pkb-pic\$\{t\}">\$\{([\w$]+)\(\)\}<\/div>`:`<div class="pkb-pic\$\{t\}"><canvas data-icon="\$\{e\.national\}"\$\{([\w$]+)\(e\)\}><\/canvas>\$\{n&&e\.shiny\?`<span class="lv shiny" title="\$\{([\w$]+)\(([\w$]+)\(`pokebox\.shiny`,`Shiny`\)\)\}">✦<\/span>`:``\}<\/div>`\}name\(e\)\{/);
  const pokeboxPartyTagsMatch = game.match(/<div class="pkb-tags">\$\{\[\.\.\.new Set\(this\.h\.types\(e\.national\)\)\]\.map\(e=>this\.typePill\(e\)\)\.join\(``\)\}/);
  const pokeboxInspectorSubMatch = game.match(/<\/span> · \$\{\[\.\.\.new Set\(this\.h\.types\(e\.national\)\)\]\.map\(e=>[\w$]+\(this\.h\.typeName\(e\)\)\)\.join\(` \/ `\)\}<\/div>/);
  const pokeboxCellDotMatch = game.match(/\$\{e\.shiny\?`<span class="dot shiny"><\/span>`:typeof e\.item==`string`&&e\.item\?`<span class="dot"><\/span>`:``\}/);
  const crystalBenefitEn = "Rare crystalline form. Purely visual — does not boost stats.";
  const shinyBenefitEn = "Rare alternate colouration. Purely visual — does not boost stats.";
  const strongBenefitEn = "Strong tier grants +15% Max HP and tends to roll higher base stat grades than normal.";
  const titanBenefitEn = "Titan tier grants +60% Max HP, larger size (1.5× weight), and tends to roll higher base stat grades.";
  const pokeboxSpecialPicReplacement = (() => {
    if (!pokeboxSpecialPicMatch || !pokeboxClassHeadMatch) return null;
    const [, eggFn, eggSvgFn, dataAttrFn, escFn, trFn] = pokeboxSpecialPicMatch;
    const tierFn = pokeboxClassHeadMatch[3];
    const mkTip = (headKey, headDef, bodyKey, bodyDef) =>
      `title="\${${escFn}(${trFn}(\`${bodyKey}\`,\`${bodyDef}\`))}" data-tip-head="\${${escFn}(${trFn}(\`${headKey}\`,\`${headDef}\`))}" data-tip-kind="\${${escFn}(${trFn}(\`pokebox.markKind\`,\`Special Trait\`))}" data-tip-body="\${${escFn}(${trFn}(\`${bodyKey}\`,\`${bodyDef}\`))}"`;
    const shinyBadge = `<span class="lv shiny" ${mkTip("pokebox.shiny", "Shiny", "pokebox.shinyBenefit", shinyBenefitEn)}>✦</span>`;
    const marksMethod = `specialMarks(e){if(!e||${eggFn}(e))return\`\`;let t=${tierFn}(e),m=[];return e.shiny&&m.push(\`<span class="pkb-mark shiny" ${mkTip("pokebox.shiny", "Shiny", "pokebox.shinyBenefit", shinyBenefitEn)}>✦ \${${escFn}(${trFn}(\`pokebox.shiny\`,\`Shiny\`))}</span>\`),e.crystal&&m.push(\`<span class="pkb-mark crystal" ${mkTip("pokebox.crystal", "Crystal", "pokebox.crystalBenefit", crystalBenefitEn)}>❖ \${${escFn}(${trFn}(\`pokebox.crystal\`,\`Crystal\`))}</span>\`),t===1&&m.push(\`<span class="pkb-mark strong" ${mkTip("pokebox.strong", "Strong", "pokebox.strongBenefit", strongBenefitEn)}>\${${escFn}(${trFn}(\`pokebox.strong\`,\`Strong\`))}</span>\`),t===2&&m.push(\`<span class="pkb-mark titan" ${mkTip("pokebox.titan", "Titan", "pokebox.titanBenefit", titanBenefitEn)}>\${${escFn}(${trFn}(\`pokebox.titan\`,\`Titan\`))}</span>\`),m.join(\`\`)}`;
    return `pic(e,t=\`\`,n=!0){if(${eggFn}(e))return\`<div class="pkb-pic\${t}">\${${eggSvgFn}()}</div>\`;let _tr=${tierFn}(e),_cls=t+(e.crystal?\` is-crystal\`:\`\`)+(_tr===2?\` is-titan\`:_tr===1?\` is-strong\`:\`\`);return\`<div class="pkb-pic\${_cls}"><canvas data-icon="\${e.national}"\${${dataAttrFn}(e)}></canvas>\${n&&e.shiny?\`${shinyBadge}\`:\`\`}</div>\`}${marksMethod}name(e){`;
  })();
  const pokeboxCellDotReplacement = (() => {
    if (!pokeboxSpecialPicMatch || !pokeboxClassHeadMatch || !pokeboxCellDotMatch) return null;
    const [, , , , escFn, trFn] = pokeboxSpecialPicMatch;
    const tierFn = pokeboxClassHeadMatch[3];
    const mkTip = (headKey, headDef, bodyKey, bodyDef) =>
      `title="\${${escFn}(${trFn}(\`${bodyKey}\`,\`${bodyDef}\`))}" data-tip-head="\${${escFn}(${trFn}(\`${headKey}\`,\`${headDef}\`))}" data-tip-kind="\${${escFn}(${trFn}(\`pokebox.markKind\`,\`Special Trait\`))}" data-tip-body="\${${escFn}(${trFn}(\`${bodyKey}\`,\`${bodyDef}\`))}"`;
    return `\${(()=>{let t=${tierFn}(e),d=[];return e.crystal&&d.push(\`<span class="dot crystal" ${mkTip("pokebox.crystal", "Crystal", "pokebox.crystalBenefit", crystalBenefitEn)}></span>\`),t===1&&d.push(\`<span class="dot strong" ${mkTip("pokebox.strong", "Strong", "pokebox.strongBenefit", strongBenefitEn)}></span>\`),t===2&&d.push(\`<span class="dot titan" ${mkTip("pokebox.titan", "Titan", "pokebox.titanBenefit", titanBenefitEn)}></span>\`),d.length?\`<span class="pkb-cdots">\${d.join(\`\`)}</span>\`:\`\`})()}${pokeboxCellDotMatch[0]}`;
  })();
  const pokeboxSlotLvMatch = game.match(/[\w$]+\(`pokebox\.slotLevel`,`Slot \{n\} · Lv\. \{level\}`,\{n:[\w$]+\+1,level:[\w$]+\.level\}\)/);
  const pokeboxSwapLvMatch = game.match(/<small>\$\{[\w$]+\([\w$]+\(`pokebox\.levelShort`,`Lv\. \{n\}`,\{n:e\.level\}\)\)\}\$\{typeof e\.item/);
  const pokeboxHostIctMatch = game.match(/var ([\w$]+)=\{species:e=>([\w$]+)\(e\),types:e=>([\w$]+)\.types\.get\(e\)\?\?\[\],eggGroups:/);
  const pokeboxViewerQctMatch = game.match(/([\w$]+)=new ([\w$]+)\(\{\.\.\.([\w$]+),menus:([\w$]+),/);
  const awHudLvMatch = aw.match(/<span class="lv"><small>\$\{([\w$]+)\(`hud\.lv`,`Lv`\)\}<\/small>\$\{t\.level\[n\]\}<\/span>/);
  const awCardL8Match = aw.match(/function ([\w$]+)\(e,t\)\{let n=e\.world\(\),r=n\.kind\[t\]-2;return\{dex:r,name:e\.name\(t\),species:e\.species\?\.\(r\)\?\?e\.name\(t\),level:n\.level\[t\],/);
  const awCardKreMatch = aw.match(/function ([\w$]+)\(e,t,n,r\)\{let i=e\.world\(\),a=e\.species\?\.\(t\)\?\?``;return\{dex:t,name:r\.nick\|\|a,species:a,level:n,shiny:!!r\.shiny,\.\.\.r\.crystal\?\{crystal:!0\}:\{\},gender:r\.gender\?\?0,nature:([\w$]+)\[r\.nature\]\?\.name\?\?``,ability:i\.abil\.idFor\(t,r\.abil\?\?-1,r\.nature\),types:\[\.\.\.new Set\(i\.speciesTypes\.get\(t\)\?\?\[\]\)\],stats:([\w$]+)\(i,i\.speciesStats\(t\),n,/);
  const awCardHeaderZ8Match = aw.match(/<span class="lv"><small>\$\{([\w$]+)\(`hud\.lv`,`Lv`\)\}<\/small>\$\{t\.level\}<\/span>/);
  const awPopExpMatch = aw.match(/\[u,d\]=n\.expRange\(t\),f=d>u\?\(n\.exp\[t\]-u\)\/\(d-u\):1;/);
  const awPopExpTextMatch = aw.match(/\$\{i>=100\?([\w$]+)\(`hud\.max`,`max`\):\1\(`hud\.toNext`,`\{n\} to next`,\{n:Math\.ceil\(d-n\.exp\[t\]\)\}\)\}/);
  const awTipFnMatch = aw.match(/<span class="ab" \$\{([\w$]+)\(a,[\w$]+\(`hud\.ability`,`Ability`\),[\w$]+\(t\.ability\)\)\}>/);
  const awTierMarkMatch = aw.match(/var ([\w$]+)=e=>e===([\w$]+)\.Titan\?` <em class="mark titan">\$\{([\w$]+)\(`hud\.titan`,`Titan`\)\}<\/em>`:e===\2\.Strong\?` <em class="mark strong">\$\{\3\(`hud\.strong`,`Strong`\)\}<\/em>`:``,([\w$]+)=\(\)=>` <em class="mark shiny" title="\$\{\3\(`hud\.shiny`,`Shiny`\)\}">★<\/em>`;function ([\w$]+)\(e,t,n=([\w$]+)\(t\.gender\)\+\1\(t\.tier\?\?0\)\+\(t\.shiny\?\4\(\):``\)/);
  const awTierMarkReplacement = (() => {
    if (!awTierMarkMatch || !awTipFnMatch) return null;
    const [, r8Var, prVar, lblFn, wreVar, z8Var, h8Var] = awTierMarkMatch;
    const tipFn = awTipFnMatch[1];
    const mkAttr = (headExpr, bodyKey, bodyDef) =>
      `title="\${${lblFn}(\`${bodyKey}\`,\`${bodyDef}\`)}" \${${tipFn}(${headExpr},${lblFn}(\`pokebox.markKind\`,\`Special Trait\`),${lblFn}(\`${bodyKey}\`,\`${bodyDef}\`))}`;
    return `var ${r8Var}=e=>e===${prVar}.Titan?\` <em class="mark titan" ${mkAttr(`${lblFn}(\`hud.titan\`,\`Titan\`)`, "pokebox.titanBenefit", titanBenefitEn)}>\${${lblFn}(\`hud.titan\`,\`Titan\`)}</em>\`:e===${prVar}.Strong?\` <em class="mark strong" ${mkAttr(`${lblFn}(\`hud.strong\`,\`Strong\`)`, "pokebox.strongBenefit", strongBenefitEn)}>\${${lblFn}(\`hud.strong\`,\`Strong\`)}</em>\`:\`\`,${wreVar}=()=>\` <em class="mark shiny" ${mkAttr(`${lblFn}(\`pokebox.shiny\`,\`Shiny\`)`, "pokebox.shinyBenefit", shinyBenefitEn)}>★</em>\`,__pfCrystalMark=()=>\` <em class="mark crystal" ${mkAttr(`${lblFn}(\`pokebox.crystal\`,\`Crystal\`)`, "pokebox.crystalBenefit", crystalBenefitEn)}>❖</em>\`;function ${z8Var}(e,t,n=${h8Var}(t.gender)+${r8Var}(t.tier??0)+(t.shiny?${wreVar}():\`\`)+(t.crystal?__pfCrystalMark():\`\`)`;
  })();
  const partyCrownNoteMatch = game.match(/\$\{([\w$]+)\(e\.kind\[n\]-2\)&&!e\.breed\.isEgg\(n\)\?\`<p class="crownnote">\$\{([\w$]+)\(([\w$]+)\(\)\)\}<\/p>\`:``\}/);
  const pokeboxHeldMatch = game.match(/<div class="held"><i class="pki">backpack<\/i>\$\{([\w$]+)\(i\?([\w$]+)\(`pokebox\.held`,`Held: \{item\}`,\{item:i\}\):\2\(`pokebox\.nothingHeld`,`Nothing held`\)\)\}<\/div>/);
  const awGradesMatch = aw.match(/\s*<dl class="grades">\$\{([\w$]+)\(c\.stats,c\.focus\)\}<\/dl>/);
  const artClearPortalMatch = game.match(/let ([ir])=([\w$]+)\((?:e,t|t,n)\);if\(!\1\)\{([\w$]+)=!0,([\w$]+)=null;return\}/);
  const artLiftBlockMatch = game.match(/if\(!\(([\w$]+)\(([ir])\)\?!([\w$]+)\(([\w$]+)\(\),\2,(?:e,t|t,n),([\w$]+)\.moveX,\5\.moveY,([\w$]+)\)\|\|!\6&&([\w$]+):!\6&&!([os])\)\)\{if\(\2\.kind===`lift`\)\{if\(([\w$]+)\|\|!\2\.lifts\?\.length\)\{\6=!1;return\}let e=\2\.stop===void 0\?([\w$]+)\.key:\2\.toMap,t=([\w$]+)\(e,([\w$]+)\(\)\),n=\2\.stop\?\?t\.stop,r=\2\.lifts\[n\];if\(n>=0&&([\w$]+)\(t,n\)&&\(\6\|\|\8\)\)\{let t=\2\.stop===void 0\?r\?\{\.\.\.\2,toMap:r\.toMap,toX:r\.toX,toZ:r\.toZ\}:null:\2;t&&([\w$]+)\(\{\.\.\.t,kind:`stairs`\}\)\.then\(\(\)=>\{\2\.stop!==void 0&&\10\.key===e&&([\w$]+)\(e\)\}\);return\}if\(!\6\)return;if\(\6=!1,\2\.stop===void 0\)\{\15\(e\);return\}([\w$]+)\(e,\2\.stop\)/)
    ?? game.match(/if\(!\(([\w$]+)\(([ir])\)\?!([\w$]+)\(([\w$]+)\(\),\2,(?:e,t|t,n),([\w$]+)\.moveX,\5\.moveY,([\w$]+)\)\|\|!\6&&([\w$]+):!\6&&!([os])\)\)\{if\(\2\.kind===`lift`\)\{if\(([\w$]+)\|\|!\2\.lifts\?\.length\)\{\6=!1;return\}let e=\2\.stop===void 0\?([\w$]+)\.key:\2\.toMap,t=([\w$]+)\(e,([\w$]+)\(\)\),n=\2\.stop\?\?t\.stop,i=\2\.lifts\[n\];if\(n>=0&&([\w$]+)\(t,n\)&&\(\6\|\|\8\)\)\{let t=\2\.stop===void 0\?i\?\{\.\.\.\2,toMap:i\.toMap,toX:i\.toX,toZ:i\.toZ\}:null:\2;t&&([\w$]+)\(\{\.\.\.t,kind:`stairs`\}\)\.then\(\(\)=>\{\2\.stop!==void 0&&\10\.key===e&&([\w$]+)\(e\)\}\);return\}if\(!\6\)return;if\(\6=!1,\2\.stop===void 0\)\{\15\(e\);return\}([\w$]+)\(e,\2\.stop\)/);
  const saveCadenceMatch = game.match(/([\w$]+)=9e5,([\w$]+)=6e5,([\w$]+)=6e5,([\w$]+)=3e4,([\w$]+)=15e3,/);
  const flushIntervalMatch = game.match(/\(`pagehide`,\(\)=>\{for\(let e of this\.dirty\)this\.keepLast\(e\),this\.push\(e,!0,!0\)\}\),setInterval\(\(\)=>this\.flushSaves\(!1\),3e4\)\)/);
  const saveSyncFlushMatch = game.match(/([\w$]+)\.progress=a,\1\.pos=s,\1\.region=o\.region,\1\.posAt=c,await ([\w$]+)\(([\w$]+),u\),([\w$]+)\.saveChanged\(([\w$]+),u,a\)\}/);
  const pagehideSaveMatch = game.match(/addEventListener\(`pagehide`,\(\)=>void ([\w$]+)\(\)\),document\.addEventListener\(`visibilitychange`,\(\)=>\{document\.hidden&&\1\(\)\.then\(\(\)=>([\w$]+)\.flushSaves\(!0\)\)\}\)/);
  const liftSpeedMatch = names.match(/var ([\w$]+)=\{from:0,t0:0,stops:\[\]\},([\w$]+)=2400,([\w$]+)=4e3,([\w$]+)=400;/);
  const liftStateAckMatch = game.match(/([\w$]+)=new Map,([\w$]+)=\(e,t\)=>\{\1\.set\(e,t\)\},([\w$]+)=\(e,t,n\)=>\{\1\.set\(e,([\w$]+)\(\1\.get\(e\)\?\?([\w$]+),t,n\)\)\}/);
  const liftCallZ1Match = game.match(/function ([\w$]+)\(e,t\)\{([\w$]+)\.liftCall\(e,t\)\|\|([\w$]+)\(e,t,([\w$]+)\(\)\)\}/);
  const liftWaitBannerMatch = game.match(/r\.stop!==void 0\)\{let e=a\.stop===r\.stop\?a\.doors:0;this\.nearest\(r\)\?\.set\(e\),o&&e>0&&!\(o\.stop===r\.stop&&o\.doors>0\)&&\(this\.host\.play\(([\w$]+)\.chime,\{x:r\.x,z:r\.z\}\),this\.host\.play\(\1\.doors,\{x:r\.x,z:r\.z\}\)\);continue\}/);
  const battlePickSendMatch = game.match(/e>=0&&([\w$]+)\.inBall\[e\]&&([\w$]+)\(\)&&\1\.party\.some\(([\w$]+)\)\?\(\(!([\w$]+)\.fight\|\|\4\.fight\.allowed\(e\)\)&&\(([\w$]+)=e\),([\w$]+)\(e\)\):e>=0&&\1\.inBall\[e\]\?t&&!\(([\w$]+)&&([\w$]+)===e\)\?([\w$]+)\(!0,e\):!t&&\7&&\9\(!1\):\7&&\8>=0&&\9\(!1\)/);
  const battleDuelDeniedMatch = game.match(/if\(([\w$]+)\.fight&&!\1\.fight\.allowed\(e\)\)\{([\w$]+)\(null\),([\w$]+)\(([\w$]+)\(`main\.notInYourTeam`,`Not in your team for this duel`\),([\w$]+)\.px\[0\],\5\.py\[0\]\+\5\.air\[0\]\+1\.8,\5\.pz\[0\],`weak`\);return\}/);
  const battleSelectedMatch = game.match(/,([\w$]+)=\[\.\.\.[\w$]+\.selected\]\[0\],[\w$]+=[\w$]+>=0&&[\w$]+\([\w$]+\)/);
  const battleRecallFallbackMatch = game.match(/let ([\w$]+)=([\w$]+)&&([\w$]+)\(\2\.a\)&&([\w$]+)\.inBall\[\2\.a\]\?\2:null,([\w$]+)=\2\?\{x:\2\.x,z:\2\.z\}:void 0;([\w$]+)\(\),([\w$]+)>=0\?([\w$]+)\(\7,\5\):\1\?\8\(\1\.a,\1\):\8\(([\w$]+)\)/);
  const phoneBoatsGoMatch = game.match(/\(\(e===`bank`\|\|e===`daycare`\|\|e===`rent`\|\|e===`settings`\|\|e===`wallpaper`\|\|e===`worldchat`\|\|e===`weather`\)&&\(this\.screen=e,/);
  const worldLetterCaseMatch = game.match(/case`mail`:this\.claim\(e\.n\);return;/);
  const fetchLettersReadyMatch = game.match(/async fetchLetters\(\)\{if\(!this\.session\)return;/);
  const phoneLetterDedupMatch = game.match(/else this\.write\(\{who:c,t:this\.h\.time\(\),irl:o,text:n,k:`chat`,\.\.\.s&&!r\?\{tr:s\}:\{\},\.\.\.i\?\.length&&!r\?\{from:t\|\|`@\$\{e\}`,fu:e\}:\{\},\.\.\.r\?\{me:!0,read:!0\}:\{\}\},!r&&!l\.muted&&!this\.h\.dnd\(`social`\)\)/);

  // Detect any quest pickup items buried/cliffed by an older baked `world-<region>.json` overlay
  const staleWorldBoxes = { "world-mt-silver": [[682, 735, 679, 730]] };
  try {
    const pip = (poly, x, z) => {
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, zi] = poly[i], [xj, zj] = poly[j];
        if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) inside = !inside;
      }
      return inside;
    };
    const plateauH = (raw, x, z) => {
      let h = raw.base ?? 0;
      for (const p of raw.plateaus || []) if (p.poly && pip(p.poly, x, z)) h = p.height;
      return h;
    };
    const questPickups = new Set([...aw.matchAll(/type:`pickup`,item:`([^`]+)`/g)].map((m) => m[1]));
    for (const file of fs.readdirSync(assetsDir)) {
      if (!file.startsWith("world-") || !file.endsWith(".json") || file.endsWith(".spec.json")) continue;
      const base = file.slice("world-".length);
      const rawPath = path.join(assetsDir, base);
      const bakedPath = path.join(assetsDir, file);
      if (!fs.existsSync(rawPath)) continue;
      if (fs.statSync(rawPath).mtimeMs - fs.statSync(bakedPath).mtimeMs <= 3600_000) continue;
      const raw = JSON.parse(fs.readFileSync(rawPath, "utf8"));
      const candidateItems = (raw.items || []).filter((it) => questPickups.has(it.id));
      if (!candidateItems.length || !raw.size) continue;
      const baked = JSON.parse(fs.readFileSync(bakedPath, "utf8"));
      if (!Array.isArray(baked.h)) continue;
      const sz = raw.size + 1;
      const mapH = new Map(baked.h);
      const worldKey = file.replace(/\.json$/, "");
      for (const it of candidateItems) {
        const rx = Math.round(it.x), rz = Math.round(it.z);
        const bh = mapH.get(rz * sz + rx);
        if (bh === undefined) continue;
        const ph = plateauH(raw, it.x, it.z);
        if (bh - ph < 4) continue;
        let maxStep = 0;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
          const nh = mapH.get((rz + dz) * sz + (rx + dx));
          if (nh !== undefined) maxStep = Math.max(maxStep, Math.abs(nh - bh));
        }
        if (maxStep >= 4) {
          const boxes = (staleWorldBoxes[worldKey] = staleWorldBoxes[worldKey] || []);
          if (!boxes.some(([x0, x1, z0, z1]) => it.x >= x0 && it.x <= x1 && it.z >= z0 && it.z <= z1)) {
            boxes.push([Math.max(0, Math.round(it.x - 24)), Math.min(raw.size, Math.round(it.x + 24)), Math.max(0, Math.round(it.z - 24)), Math.min(raw.size, Math.round(it.z + 24))]);
          }
        }
      }
    }
  } catch {
    // Keep baseline Silver Cirque box if dynamic scan fails
  }
  const staleWorldFilterJson = JSON.stringify(staleWorldBoxes);
  const terrainHeals = await buildTerrainHealsAsset(projectRoot);
  const terrainHealsExpr = terrainHeals.regions > 0
    ? `(globalThis.__pfTH??=fetch(\`/assets/world-terrain-heals.json?v=${terrainHeals.hash}\`).then(r=>r.ok?r.json():null).catch(()=>null))`
    : "null";

  const realCareMatchFixed = realCareMatch?.[0]?.replace("this.meansOnline()", "this.realOnline()") ?? null;
  const realPartiesMatchFixed = realPartiesMatch?.[0]?.replace(`${realPartiesMatch[1]}.meansOnline()`, `${realPartiesMatch[1]}.realOnline()`) ?? null;
  const realUnreachableMatchFixed = realUnreachableMatch?.[0]?.replace(`${realUnreachableMatch[2]}.meansOnline()`, `${realUnreachableMatch[2]}.realOnline()`) ?? null;
  const realErrandsWaitMatchFixed = realErrandsWaitMatch?.[0]?.replace(`${realErrandsWaitMatch[1]}.meansOnline()`, `${realErrandsWaitMatch[1]}.realOnline()`) ?? null;
  const realCounterMatchFixed = realCounterMatch?.[0]?.replace(`${realCounterMatch[1]}.meansOnline()`, `${realCounterMatch[1]}.realOnline()`) ?? null;

  const missingGame = Object.entries({
    renderCallMatch, hpOverUpdateMatch, hpBarsSettingMatch, foeHpBarSettingMatch, foeHpBarRenderMatch, memoTimestampMatch,
    memoEvolutionEventMatch: memoEvolutionEventMatch || (memoEvolutionLocalMatch && memoEvolutionFightMatch),
    memoHatchEventMatch: memoHatchEventMatch || memoHatchCurrentMatch,
    memoManagerVarMatch, memoDateMatch,
    onlineGateMatch, realCareMatch, realPartiesMatch, realUnreachableMatch, realErrandsWaitMatch, realCounterMatch,
    duelReadyMatch, duelClassMatch, duelWhistleMatch, duelTrainerSetupMatch, duelClearMatch, duelBeginMatch,
    spawnOfMatch, vecCamMatch, ballThrowMatch, ballWheelMatch, ballIconMatch, useItemMatch, reviveUseGateMatch, takeHeldMatch,
    foragePartyMatch, cookMatch, evolveWaitMatch, momSuppliesMatch, moveRemindMatch, tradeEvoMatch,
    supBtnMatch, wsMarkWhereMatch, noticeFnMatch,
    pcMoveMatch, heldAskMatch, pcHoldBoxMatch, pcMarkMatch, pcLockMatch, partyRenameMatch, pcBankInMatch, pcBankOutMatch,
    pcBankInReplacement: pcBankInReplacement && pcBankInReplacement !== pcBankInMatch?.[0],
    pcBankOutReplacement: pcBankOutReplacement && pcBankOutReplacement !== pcBankOutMatch?.[0],
    pcStowMatch, pcUnstowMatch,
    shopOnlineMatch, cartOnlineMatch, snackOnlineMatch, outbreakMatch, partySignHideMatch,
    evoOfferMatch, evoLoadMatch, evoCaptionMatch, partyActsMatch, partyEvolveClickMatch,
    orderResetMatch, orderIdleMatch, hkItemToastMatch, ballBackMatch, pcSwapMatch,
    treeLitIdMatch, treeVFootMatch, treeBatchCullMatch,
    clashStepMatch, setWorldSpritesMatch, setWorldLoopClearMatch, clashAudioLoopMatch, clashQ4eGuardMatch, puffsNanGuardMatch,
    hzCapMatch, escFnMatch, frameWriteMatch, frameReadMatch, peekedMatch, phoneMapSpotMatch, campfireHealMatch, downHelpMatch,
    loadNewsMatch,
    awCrowdAtlasHeightMatch, awJ9Match, aheadZoneMatch, fltEditsMatch, gameMjMatch, namesJpMatch, namesFileTextMatch, tcSkillsDetMatch, telemetryIntervalMatch, musicPrefetchMatch, epicWhereMatch, epicRoomPinMatch, epicRoomPinTailMatch, uxIndoorMatch, noteIndoorMatch, v0eBeaconsMatch, v0eStepGlintMatch, npcArrMatch, daFnMatch, epicPartRetryMatch, towerMirrorMatch, towerWonMatch, bossJoinMatch, vleMatch, updaterSpreadMatch, updaterSiteNewerMatch,
    namesI18nVarMatch, worldLevelFieldMatch, spawnResetOrigMatch, towerLevelOfMatch, wildCatchPushMatch, candyFnMatch, rareCandyMsgMatch, grantLoopMatch, grantEndMatch,
    moveSerializeLevelMatch, moveRestoreCondMatch, loadRestoreMatch, loadFinishK7Match, d6AttachMatch, wxAttachMatch, catchCameMatch, tickBadgesMatch,
    partyExpFracMatch, partySummaryLvMatch, partySummaryExpMatch, pokeboxClassHeadMatch, pokeboxAvgLvMatch, pokeboxCardLvMatch, pokeboxGridLvMatch, pokeboxDetailLvMatch, pokeboxSlotLvMatch, pokeboxSwapLvMatch, pokeboxHostIctMatch, pokeboxViewerQctMatch,
    pokeboxSpecialPicMatch: pokeboxSpecialPicReplacement && pokeboxSpecialPicReplacement !== pokeboxSpecialPicMatch?.[0],
    pokeboxPartyTagsMatch, pokeboxInspectorSubMatch, pokeboxCellDotReplacement,
    awHudLvMatch, awCardL8Match, awCardKreMatch, awCardHeaderZ8Match, awPopExpMatch, awPopExpTextMatch, awTipFnMatch, awTierMarkReplacement: awTierMarkReplacement && awTierMarkReplacement !== awTierMarkMatch?.[0], partyCrownNoteMatch, pokeboxHeldMatch, awGradesMatch,
    artClearPortalMatch, artLiftBlockMatch,
    saveCadenceMatch, flushIntervalMatch, saveSyncFlushMatch, pagehideSaveMatch,
    liftSpeedMatch, liftStateAckMatch, liftCallZ1Match, liftWaitBannerMatch,
    battlePickSendMatch, battleDuelDeniedMatch, battleSelectedMatch, battleRecallFallbackMatch, phoneBoatsGoMatch, worldLetterCaseMatch, fetchLettersReadyMatch, phoneLetterDedupMatch,
  }).filter(([, v]) => !v).map(([k]) => k);
  if (missingGame.length) {
    throw new Error(`Could not detect game.js anchors for legacy-client-features: ${missingGame.join(", ")}`);
  }
  if (!memoDateRowMatch) {
    throw new Error("Could not detect Trainer Memo timestamp anchors for legacy-client-features");
  }

  const worldStateVar = spawnOfMatch[1];
  const renderCall = renderCallMatch[1];
  const vecVar = vecCamMatch[1];
  const camVar = vecCamMatch[2];
  const netVar = realPartiesMatch[1];
  const bagVar = takeHeldMatch[2];
  const menusVar = cookMatch[2];
  const settingsVar = supTabMatch?.[1] ?? hpOverUpdateMatch[3];
  const placeVar = snackOnlineMatch[1];
  const sfxEnumVar = setWorldLoopClearMatch[3];
  const escFn = escFnMatch[1];
  const questHubVar = game.match(/([\w$]+)\.book\.byId\.values\(\)/)?.[1] ?? "Z";
  const orderCtlVar = game.match(/([\w$]+)\.who\(\)\.every\(/)?.[1] ?? "W";

  // Find whichever stable JS file holds `grant(e,t){if(this.serverDecides||this.breed.isEgg(e))return;`
  let grantAsset = null;
  let grantContent = "";
  let grantFind = null;
  const grantPattern = /grant\(e,t\)\{if\(this\.serverDecides\|\|this\.breed\.isEgg\(e\)\)return;let n=Math\.round\(t(?:\*this\.held\.expMul\(e\))?\);/;
  for (const name of fs.readdirSync(assetsDir)) {
    if (!name.endsWith(".js") || name.startsWith("world-") || name.startsWith("cave-")) continue;
    const content = fs.readFileSync(path.join(assetsDir, name), "utf8");
    const match = content.match(grantPattern);
    if (match) {
      grantAsset = name;
      grantContent = content;
      grantFind = match[0];
      break;
    }
  }
  if (!grantAsset || !grantFind) {
    throw new Error("Could not find grant() anchor in any assets/*.js file");
  }
  const xpGrantMatch = grantContent.match(/this\.grant\(([\w$]+),Math\.round\(([\w$]+)\*([\w$]+)\.league\)\)/);
  if (!xpGrantMatch) {
    throw new Error(`Could not find XP grant anchor in ${grantAsset}`);
  }

  const [, noticeFn] = noticeFnMatch;
  const i18nFn = evoCaptionMatch[2];

  const helperCode =
    `(()=>{let s=document.createElement("style");s.textContent=
      \`#btn-ball .pball[data-ball="greatBall"]:not(.ds){background:linear-gradient(#2b7de9 0 44%,#1c1c22 44% 56%,#f4f4f4 56%)}
#btn-ball .pball[data-ball="ultraBall"]:not(.ds){background:linear-gradient(#262930 0 44%,#1c1c22 44% 56%,#f4f4f4 56%);border-color:#e8b923}
#btn-ball .pball[data-ball="masterBall"]:not(.ds){background:linear-gradient(#7b3fe4 0 44%,#1c1c22 44% 56%,#f4f4f4 56%)}
#btn-ball .pball[data-ball="safariBall"]:not(.ds){background:linear-gradient(#4d8f44 0 44%,#1c1c22 44% 56%,#e6dcc0 56%)}
#btn-ball .pball[data-ball="premierBall"]:not(.ds){background:linear-gradient(#f4f4f4 0 44%,#d83b3b 44% 56%,#f4f4f4 56%)}
#btn-ball .pball[data-ball="healBall"]:not(.ds){background:linear-gradient(#f38eb8 0 44%,#4fa7e8 44% 56%,#fce4ef 56%)}
#btn-ball .pball[data-ball="quickBall"]:not(.ds){background:linear-gradient(#3da5e8 0 44%,#f2d03b 44% 56%,#3da5e8 56%)}
#btn-ball .pball[data-ball="duskBall"]:not(.ds){background:linear-gradient(#276b3c 0 44%,#16181c 44% 56%,#e0522c 56%)}
#btn-ball .pball[data-ball="timerBall"]:not(.ds){background:linear-gradient(#f0f0f0 0 44%,#1c1c22 44% 56%,#d83b3b 56%)}
#btn-ball .pball[data-ball="netBall"]:not(.ds){background:linear-gradient(#2c9ab7 0 44%,#1c1c22 44% 56%,#f4f4f4 56%)}
#btn-ball .pball[data-ball="nestBall"]:not(.ds){background:linear-gradient(#7bc950 0 44%,#d8b44c 44% 56%,#f4f4f4 56%)}
#btn-ball .pball[data-ball="diveBall"]:not(.ds){background:linear-gradient(#4faee8 0 44%,#1b4f8c 44% 56%,#e8f6ff 56%)}
#btn-ball .pball[data-ball="repeatBall"]:not(.ds){background:linear-gradient(#e86830 0 44%,#1c1c22 44% 56%,#f4f4f4 56%)}
#btn-ball .pball[data-ball="luxuryBall"]:not(.ds){background:linear-gradient(#222228 0 44%,#d8a72c 44% 56%,#222228 56%)}
#btn-ball .pball[data-ball="snagBall"]:not(.ds){background:linear-gradient(#4b2c78 0 44%,#1c1c22 44% 56%,#8a6db8 56%)}
#tc #tc-skills button[data-auto]{padding:0 8px;display:inline-flex;align-items:center;gap:4px}
#tc #tc-skills button[data-auto].on{background:linear-gradient(#56c26e,#278a42 60%);color:#fff;box-shadow:inset 0 2px 0 #fff9,0 var(--dv-lip) 0 var(--dv-edge),0 0 8px #38d66480}
@keyframes pf-stale-in{from{opacity:0;transform:translate(-50%,-18px)}to{opacity:1;transform:translate(-50%,0)}}
#stale{top:max(12px,env(safe-area-inset-top));left:50%;right:auto;bottom:auto;transform:translateX(-50%);animation:pf-stale-in .28s ease-out}
.pkb-mark{display:inline-flex;align-items:center;gap:3px;padding:1px 7px;border-radius:9999px;font:700 9px/14px Space Grotesk,system-ui,sans-serif;letter-spacing:.05em;text-transform:uppercase;cursor:help;white-space:nowrap}
.pkb-mark.shiny{background:#fdf3c7;color:#785800;box-shadow:inset 0 0 0 1px #e5be3b}
.pkb-mark.crystal{background:linear-gradient(135deg,#e4f5ff,#d0ebff);color:#155a85;box-shadow:inset 0 0 0 1px #8bc8ee}
.pkb-mark.strong{background:#faece5;color:#9a3619;box-shadow:inset 0 0 0 1px #e2a48c}
.pkb-mark.titan{background:linear-gradient(135deg,#d89614,#b9710b);color:#fff;box-shadow:0 1px 2px #0000001f}
.pkb-pic.is-crystal{box-shadow:inset 0 0 0 1.5px #7ec3ee,0 0 0 1px #bde4fa}
.pkb-pic.is-strong{box-shadow:inset 0 0 0 1.5px #d4896a}
.pkb-pic.is-titan{box-shadow:inset 0 0 0 1.5px #d89614,0 0 0 1px #f3d285}
.pkb-pic .lv.shiny{cursor:help}
.pk .pkb-cell .pkb-cdots{position:absolute;top:5px;left:5px;display:flex;gap:3px;z-index:2}
.pk .pkb-cell .pkb-cdots .dot{position:static;width:5px;height:5px;border-radius:9999px}
.pk .pkb-cell .dot.crystal{background:#39a0d8;box-shadow:0 0 0 1.5px #dcf2ff}
.pk .pkb-cell .dot.strong{background:#c45c38;box-shadow:0 0 0 1.5px #fdeae2}
.pk .pkb-cell .dot.titan{background:#d89614;box-shadow:0 0 0 1.5px #fff3cf}
em.mark.crystal{color:#2f8fcc;font-style:normal}
em.mark[data-tip-head]{cursor:help}\`;document.head.appendChild(s)})();` +
    `var __pfAutoBattle=!1,__pfAutoLast=0,__pfAutoPtr=-1,__pfAutoSlot=new Map,__pfAutoAt=new Map;` +
    `var legacyAutoBattleBtn=Object.assign(document.createElement(\`button\`),{type:\`button\`});` +
    `legacyAutoBattleBtn.dataset.auto=\`1\`;` +
    `function __pfSyncAutoBtn(){let hu=typeof ${i18nFn}===\`function\`&&${i18nFn}(\`journal.done\`,\`Done\`)===\`Kész\`;legacyAutoBattleBtn.textContent=__pfAutoBattle?(hu?\`⚡ Auto: BE\`:\`⚡ Auto: ON\`):\`⚡ Auto\`;legacyAutoBattleBtn.classList.toggle(\`on\`,__pfAutoBattle);legacyAutoBattleBtn.setAttribute(\`aria-pressed\`,String(__pfAutoBattle));legacyAutoBattleBtn.dataset.tipHead=hu?\`Automata harc\`:\`Auto Battle\`;legacyAutoBattleBtn.dataset.tipKind=hu?\`Harci mód\`:\`Combat mode\`;legacyAutoBattleBtn.dataset.tipBody=hu?\`Bekapcsolva automatikusan használja a Pokémonjaid elérhető képességeit harc közben, és cooldownon tartja őket.\`:\`When enabled, automatically casts your Pokémon's ready moves in combat to keep all skills on cooldown.\`}` +
    `__pfSyncAutoBtn();` +
    `legacyAutoBattleBtn.addEventListener(\`pointerdown\`,e=>{e.preventDefault();e.stopPropagation();__pfAutoPtr=e.pointerId;legacyAutoBattleBtn.setPointerCapture?.(e.pointerId)});` +
    `legacyAutoBattleBtn.addEventListener(\`pointerup\`,e=>{if(e.pointerId!==__pfAutoPtr)return;__pfAutoPtr=-1;e.preventDefault();e.stopPropagation();__pfAutoBattle=!__pfAutoBattle;__pfSyncAutoBtn()});` +
    `legacyAutoBattleBtn.addEventListener(\`pointercancel\`,()=>{__pfAutoPtr=-1});` +
    `function updateLegacyAutoBattle(){if(!__pfAutoBattle)return;let now=performance.now();if(now-__pfAutoLast<110)return;__pfAutoLast=now;let _w=${battleStateVar};if(!_w||_w.staging||_w.formal?.done||document.querySelector(\`#dialog.open\`)||_w.ride?.on||_w.ride?.behind)return;let _isEngaged=a=>_w.inRealFight||_w.formal!==null||_w.battle>=0||_w.arena>=0||_w.nFoes>0||_w.beset(a)>=0||_w.chaser(a)>=0,_inFight=a=>_isEngaged(a)||(_w.ordT[a]>=0&&${orderCtlVar}.hostile(_w.ordT[a])),_canDamage=(m,intent,def)=>intent===0||(def?.power??0)>0;let _pickTarget=a=>{let f=_w.beset(a);if(f>=0&&${orderCtlVar}.hostile(f))return f;f=_w.chaser(a);if(f>=0&&${orderCtlVar}.hostile(f))return f;if(_w.ordT[a]>=0&&${orderCtlVar}.hostile(_w.ordT[a]))return _w.ordT[a];f=_w.nearestFoe(_w.px[a],_w.pz[a],_w.formal?60:20,a);if(f>=0)return f;for(let k=0;k<_w.nFoes;k++){let x=_w.foes[k];if(x>0&&_w.alive[x]&&!_w.inBall[x]&&!_w.dying[x])return x}return -1};if(_w.controlled>0){let a=_w.controlled;if(!_inFight(a))return;let _engaged=_isEngaged(a),t=_pickTarget(a);if(t<0&&_w.formal===null&&_w.battle<0&&_w.arena<0&&!_w.nFoes)return;if(_w.action[a]===1&&!_w.inRecovery(a))return;if(_w.stun[a]||_w.ceasefire(a))return;for(let c=0;c<4;c++){let m=_w.moves[a*4+c];if(!m||_w.cooldown[a*4+c]>0||!_w.canUse(a,c)||_w.tricks.blocked(a,c))continue;let intent=_w.intentOf(m),def=_w.moveDef(m);if(!_engaged&&!_canDamage(m,intent,def))continue;let ang=t>=0?Math.atan2(_w.pz[t]-_w.pz[a],_w.px[t]-_w.px[a]):_w.facing[a];if(!_w.fireNow(a,c,ang))return}return}let actors=${orderCtlVar}.who();if(!actors.length)actors=_w.party.filter(a=>_w.alive[a]&&!_w.inBall[a]&&!_w.dying[a]);for(let a of actors){if(!_w.alive[a]||_w.inBall[a]||_w.dying[a]||_w.stun[a]||_w.ceasefire(a)||_w.ride?.mount===a)continue;if(_w.action[a]===1&&!_w.inRecovery(a))continue;let _engaged=_isEngaged(a),pend=_w.ordMove[a];if(pend>=0&&_w.moves[a*4+pend]&&_w.cooldown[a*4+pend]<=0&&_w.canUse(a,pend)&&(_w.ordT[a]<0||_w.alive[_w.ordT[a]]&&!_w.inBall[_w.ordT[a]]&&!_w.dying[_w.ordT[a]])&&(now-(__pfAutoAt.get(a)??0)<2200||!_engaged&&_canDamage(_w.moves[a*4+pend],_w.intentOf(_w.moves[a*4+pend]),_w.moveDef(_w.moves[a*4+pend]))))continue;let t=_pickTarget(a);if(!_inFight(a)||t<0&&!_w.nFoes&&_w.formal===null&&_w.battle<0&&_w.arena<0)continue;let dist=t>=0?Math.hypot(_w.px[t]-_w.px[a],_w.pz[t]-_w.pz[a]):0,last=__pfAutoSlot.get(a)??-1,cands=[];for(let c=0;c<4;c++){let m=_w.moves[a*4+c];if(!m||_w.cooldown[a*4+c]>0||!_w.canUse(a,c)||_w.tricks.blocked(a,c))continue;let intent=_w.intentOf(m),def=_w.moveDef(m);if(!_engaged&&!_canDamage(m,intent,def))continue;if(intent===3&&_w.hp[a]>=_w.maxHp[a]*.85)continue;let base=intent===3?(_w.hp[a]<_w.maxHp[a]*.65?1600:900):def?.power>0?1e3+def.power:intent===2||intent===4?550:350,inR=t<0||intent===2||intent===3||intent===4||_w.inReach(a,t,dist,_w.reachOf(m,a));cands.push({c,score:base+(inR?300:0),rr:(c-last+3)%4})}cands.sort((x,y)=>y.score-x.score||x.rr-y.rr);for(let{c}of cands){_w.calls.clear(a);let tgt=t>=0?{foe:t,x:_w.px[t],z:_w.pz[t]}:{foe:-1,x:_w.px[a],z:_w.pz[a]},res=_w.command(a,c,tgt);if(res&&res.did!==\`none\`&&res.did!==\`prime\`){__pfAutoSlot.set(a,c);__pfAutoAt.set(a,now);res.did===\`attack\`&&res.target>=0&&${orderCtlVar}.confirmAt(res.target,[a]);break}}}}`;

  const battleHpOverlayCode =
    `var legacyBattleHpRoot=document.createElement(\`div\`),legacyBattleHpTags=new Map;legacyBattleHpRoot.id=\`legacy-battle-hp-tags\`;legacyBattleHpRoot.style.cssText=\`position:fixed;inset:0;z-index:31;pointer-events:none;overflow:hidden\`;document.body.appendChild(legacyBattleHpRoot);` +
    `function updateBattleHpOverlay(){if(!${settingsVar}.get(\`battleHpBars\`)||B.battle<0&&!B.nFoes){legacyBattleHpRoot.hidden=!0;legacyBattleHpTags.clear();legacyBattleHpRoot.replaceChildren();return}legacyBattleHpRoot.hidden=!1;let e=new Set(B.party);for(let t of B.foes.subarray(0,B.nFoes))e.add(t);let t=new Set;for(let n of e){if(n<=0||n>=B.count||!B.alive[n]||B.inBall[n]||B.dying[n]||B.kind[n]<2)continue;let r=legacyBattleHpTags.get(n);if(!r){let e=document.createElement(\`div\`),t=document.createElement(\`i\`);e.style.cssText=\`position:absolute;left:0;top:0;width:48px;height:8px;box-sizing:border-box;border:2px solid #fff;border-radius:4px;background:#17121f;box-shadow:0 1px 3px #000;overflow:hidden;transform:translate(-50%,-100%)\`;t.style.cssText=\`display:block;height:100%;width:100%;transition:width .12s linear\`;e.appendChild(t);legacyBattleHpRoot.appendChild(e);r={el:e,fill:t};legacyBattleHpTags.set(n,r)}let i=B.foes.subarray(0,B.nFoes).includes(n),a=i?\`#ef5350\`:\`#4da3ff\`,o=Math.max(0,Math.min(1,B.hp[n]/Math.max(1,B.maxHp[n])));t.add(n);r.el.style.borderColor=a;${vecVar}.set(B.px[n],B.py[n]+B.air[n]+.8,B.pz[n]).project(${camVar});r.el.style.display=${vecVar}.z<=1&&Math.abs(${vecVar}.x)<1.05&&Math.abs(${vecVar}.y)<1.05?\`\`:\`none\`;r.el.style.left=\`\${((${vecVar}.x+1)/2*innerWidth).toFixed(0)}px\`;r.el.style.top=\`\${((1-${vecVar}.y)/2*innerHeight).toFixed(0)}px\`;r.fill.style.width=\`\${(o*100).toFixed(0)}%\`;r.fill.style.background=a;r.el.title=\`\${Math.ceil(B.hp[n])}/\${Math.ceil(B.maxHp[n])} HP\`;r.el.setAttribute(\`aria-label\`,r.el.title)}for(let[e,n]of legacyBattleHpTags)if(!t.has(e)){n.el.remove();legacyBattleHpTags.delete(e)}}`;
  const battleOverlayHelperCode = `${battleHpOverlayCode}${helperCode}`;

  const manifest = {
    clientScripts: ["fullscreen.js"],
    patches: [
      {
        asset: serverRegionsAsset,
        find: serverRegionsMatch[0],
        replace: "var e=[{id:`eu`,name:`Europe`,short:`EU`,base:0,hint:`weur`,machine:`https://91.146.159.189:8090`}],t=t=>e.some(e=>e.id===t)||t===`am`||t===`ap`,n=t=>e.find(e=>e.id===t)??e[0],r=t=>e.find(e=>t>e.base&&t<=e.base+32)?.id??`eu`",
        expected: 1,
      },
      {
        asset: "game.js",
        find: wireWrapperJsonMatch[0],
        replace: `${wireWrapperJsonMatch[1]}.onmessage=${wireWrapperJsonMatch[2]}=>{if(typeof ${wireWrapperJsonMatch[2]}.data==\`string\`){let _m=${wireWrapperJsonMatch[2]}.data;if(_m.startsWith(\`{\`)||_m.startsWith(\`[\`))try{_m=JSON.parse(_m)}catch(_e){console.warn(\`wire: json message not read\`,_e);return}${wireWrapperJsonMatch[3]}.onmessage?.(_m);return}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: serverDefaultMatch[0],
        replace: `savedPick=${serverDefaultMatch[1]};serverNow=this.savedPick===\`am\`||this.savedPick===\`ap\`?\`eu\`:this.savedPick??\`eu\`;`,
        expected: 1,
      },
      {
        asset: "server-url.js",
        find: serverUrlApiMatch[0],
        replace: `var ${serverUrlApiMatch[1]}=\`${serverApiOrigin}\``,
        expected: 1,
      },
      ...(serverUrlHostMatch ? [{
        asset: "server-url.js",
        find: serverUrlHostMatch[0],
        replace: "!1",
        expected: 1,
      }] : []),
      ...shardUrlPatches,
      {
        asset: "game.js",
        find: channelListReadAnchor,
        replace: "async read(){let e=++this.asked,t,n;try{t=await this.h.list(),console.info(`[PokeFrontier CHANNELS] list received`,{count:Array.isArray(t)?t.length:0,channels:Array.isArray(t)?t.map(e=>e.n):[]})}catch(r){n=r,console.error(`[PokeFrontier CHANNELS] list request failed`,r)}e===this.asked&&(t&&t.length?this.list=t:(console.warn(`Channel list unavailable; using Europe channel 1`,n),this.list=[{n:1,count:0,fights:!1}]),this.state=`ready`,this.h.menus.openWin===`channels`&&this.h.menus.refresh())}",
        expected: 1,
      },
      {
        asset: "game.js",
        find: joinFunctionHeadMatch[0],
        replace: joinFunctionHeadMatch[0].replace(
          "{let ",
          "{let __pfJoinDebugTarget=()=>{try{let u=new URL(e,location.href);return{endpoint:u.origin+u.pathname,region:u.searchParams.get(`region`),channel:u.searchParams.get(`n`),event:u.searchParams.get(`ev`)}}catch{return{endpoint:String(e).split(`?`)[0]}}};console.info(`[PokeFrontier WS] opening`,__pfJoinDebugTarget());let ",
        ),
        expected: 1,
      },
      {
        asset: "game.js",
        find: joinFetchAnchor,
        replace: `console.info(\`[PokeFrontier WS] join request\`,__pfJoinDebugTarget());${joinFetchAnchor.replace(/\}catch\{/, "}catch(err){console.error(`[PokeFrontier WS] join request failed`,{target:__pfJoinDebugTarget(),error:err?.message??String(err)});")}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: joinErrorCheckAnchor,
        replace: joinErrorCheckAnchor.replace("return;", `return;console.info(\`[PokeFrontier WS] join response\`,{status:${joinRespVar}.status,ok:${joinRespVar}.ok,error:${joinJsonVar}.error??null});`),
        expected: 1,
      },
      {
        asset: "game.js",
        find: joinLifecycleAnchor,
        replace: joinLifecycleReplacement,
        expected: 1,
      },
      {
        asset: "game.js",
        find: wsDisconnectMatch[0],
        replace: wsDisconnectMatch[0].replace(
          "disconnect(e){",
          "disconnect(e){console.warn(`[PokeFrontier WS] disconnect requested`,{reason:e,region:this.region,channel:this.channel,joined:this.joined,status:this.status});console.trace(`[PokeFrontier WS] disconnect callsite`);",
        ),
        expected: 1,
      },
      ...(quests.includes("https://pokem.onl/api/party-card/") ? [{
        asset: "quests.js",
        find: "https://pokem.onl/api/party-card/",
        replace: `${serverApiOrigin}/api/party-card/`,
        expected: 1,
      }] : []),
      ...(statusBadge.includes("https://pokem.onl/?ref=") ? [{
        asset: "status-badge.js",
        find: "https://pokem.onl/?ref=",
        replace: `${serverApiOrigin}/?ref=`,
        expected: 1,
      }] : []),
      {
        asset: "authoredworld.js",
        find: hpBarsSettingMatch[0],
        replace: "",
        expected: 1,
      },
      {
        asset: "authoredworld.js",
        find: foeHpBarSettingMatch[0],
        replace: "",
        expected: 1,
      },
      {
        asset: "authoredworld.js",
        find: showFpsMatch[0],
        replace: `showFps:{section:\`video\`,label:${labelFn}(\`settings.showFpsPing\`,\`Show FPS and ping\`),kind:\`bool\`,def:!1},battleHpBars:{section:\`interface\`,label:${labelFn}(\`settings.battleHpBars\`,\`Battle Pokémon HP bars\`),kind:\`bool\`,def:!0},cameraShake:`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: `function ${battleFn}(){let e=!!${battleStateVar}.formal?.duel;`,
        replace: `${battleOverlayHelperCode.replace(/\bB\b/g, battleStateVar)}function ${battleFn}(){let e=!!${battleStateVar}.formal?.duel;`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: renderCall,
        replace: `${renderCall}updateBattleHpOverlay(),updateLegacyAutoBattle(),`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: duelReadyMatch[0],
        replace: duelReadyMatch[0].replace("team:t", `team:t,mods:${worldStateVar}.skills.mods??{}`),
        expected: 1,
      },
      {
        asset: "game.js",
        find: duelClassMatch[0],
        replace: duelClassMatch[0].replace("char=``;", "char=``;foeMods=null;modsApplied=-1;"),
        expected: 1,
      },
      {
        asset: "game.js",
        find: duelWhistleMatch[0],
        replace: duelWhistleMatch[0].replace(
          "let t=this.host.world(),n=this.d,r=",
          "let t=this.host.world(),n=this.d;this.foeMods=e.mods??null,this.modsApplied=-1;let r=",
        ),
        expected: 1,
      },
      {
        asset: "game.js",
        find: duelTrainerSetupMatch[0],
        replace: duelTrainerSetupMatch[0].replace(
          "this.char=i.char),this.put(",
          "this.char=i.char),this.trainer>=0&&this.modsApplied!==this.trainer&&(r.skills.setOwnerMods(this.trainer,this.foeMods),this.modsApplied=this.trainer),this.put(",
        ),
        expected: 1,
      },
      {
        asset: "game.js",
        find: duelClearMatch[0],
        replace: duelClearMatch[0]
          .replace(
            "this.trainer>=0&&e.playerOf(",
            "this.trainer>=0&&(e.skills.setOwnerMods(this.trainer,null),e.playerOf(",
          )
          .replace("e.despawn(this.trainer);for", "e.despawn(this.trainer));for")
          .replace("this.trainer=-1,this.mons.clear()", "this.trainer=-1,this.modsApplied=-1,this.mons.clear()"),
        expected: 1,
      },
      {
        asset: "game.js",
        find: duelBeginMatch[0],
        replace: duelBeginMatch[0].replace("this.reset(n),this.d=", "this.foeMods=null,this.modsApplied=-1,this.reset(n),this.d="),
        expected: 1,
      },
      {
        asset: "game.js",
        find: hpOverUpdateMatch[0],
        replace: hpOverUpdateMatch[0].replace(`${hpOverUpdateMatch[3]}.get(\`hpBars\`)`, "`off`"),
        expected: 1,
      },
      {
        asset: "game.js",
        find: foeHpBarRenderMatch[0],
        replace: "-1",
        expected: 1,
      },
      {
        asset: "game.js",
        find: memoTimestampMatch[0],
        replace: `${memoTimestampMatch[0]}typeof t.hatchedOn==\`number\`&&Number.isFinite(t.hatchedOn)&&t.hatchedOn>0&&(n.hatchedOn=Math.floor(t.hatchedOn)),typeof t.evolvedOn==\`number\`&&Number.isFinite(t.evolvedOn)&&t.evolvedOn>0&&(n.evolvedOn=Math.floor(t.evolvedOn)),`,
        expected: 1,
      },
      ...(memoEvolutionEventMatch ? [{
        asset: "game.js",
        find: memoEvolutionEventMatch[0],
        replace: `${memoEvolutionEventMatch[1]}.party.includes(${memoEvolutionEventMatch[2]}.actor)&&(${memoEvolutionEventMatch[4]}.memos.set(${memoEvolutionEventMatch[2]}.actor,{...${memoEvolutionEventMatch[4]}.memo(${memoEvolutionEventMatch[2]}.actor),evolvedOn:Date.now()}),${memoEvolutionEventMatch[3]}.note({k:\`evolve\`,uid:${memoEvolutionEventMatch[4]}.of(${memoEvolutionEventMatch[2]}.actor),to:${memoEvolutionEventMatch[5]}})),`,
        expected: 1,
      }] : [
        {
          asset: "game.js",
          find: memoEvolutionLocalMatch[0],
          replace: `else(${memoEvolutionLocalMatch[1]}.evolve(${memoEvolutionLocalMatch[2]}),${memoManagerVarMatch[1]}.memos.set(${memoEvolutionLocalMatch[2]},{...${memoManagerVarMatch[1]}.memo(${memoEvolutionLocalMatch[2]}),evolvedOn:Date.now()}));`,
          expected: 1,
        },
        {
          asset: "game.js",
          find: memoEvolutionFightMatch[0],
          replace: `${memoEvolutionFightMatch[0]}${memoManagerVarMatch[1]}.memos.set(${memoEvolutionFightMatch[1]},{...${memoManagerVarMatch[1]}.memo(${memoEvolutionFightMatch[1]}),evolvedOn:Date.now()}),`,
          expected: 1,
        },
      ]),
      ...(memoHatchEventMatch ? [{
        asset: "game.js",
        find: memoHatchEventMatch[0],
        replace: `e.power===1&&e.actor!==void 0&&(${memoHatchEventMatch[3]}.party.includes(e.actor)&&${memoHatchEventMatch[2]}.memos.set(e.actor,{...${memoHatchEventMatch[2]}.memo(e.actor),hatchedOn:Date.now()}),${memoHatchEventMatch[1]}.note({k:\`level\`,uid:${memoHatchEventMatch[2]}.of(e.actor),to:${memoHatchEventMatch[3]}.level[e.actor]}))`,
        expected: 1,
      }] : [{
        asset: "game.js",
        find: memoHatchCurrentMatch[0],
        replace: `hatched:(${memoHatchCurrentMatch[1]},${memoHatchCurrentMatch[2]},${memoHatchCurrentMatch[3]},${memoHatchCurrentMatch[4]})=>(${memoManagerVarMatch[1]}.memos.set(${memoHatchCurrentMatch[1]},{...${memoManagerVarMatch[1]}.memo(${memoHatchCurrentMatch[1]}),hatchedOn:Date.now()}),${memoHatchCurrentMatch[5]}.push({a:${memoHatchCurrentMatch[1]},dex:${memoHatchCurrentMatch[2]},shiny:${memoHatchCurrentMatch[3]},done:${memoHatchCurrentMatch[4]}}))`,
        expected: 1,
      }]),
      {
        asset: "game.js",
        find: memoDateMatch[0],
        replace: `e.metOn?new Date(e.metOn).toLocaleString(${memoDateMatch[1]},{year:\`numeric\`,month:\`short\`,day:\`numeric\`,hour:\`numeric\`,minute:\`2-digit\`}):\`\``,
        expected: 1,
      },
      {
        asset: "game.js",
        find: memoDateRowMatch[0],
        replace: `${memoDateRowMatch[0]}${memoTimestampRows}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: reviveUseGateMatch[0],
        replace: reviveUseGateMatch[0].replace(`?!1:!${reviveUseGateMatch[1]}.fights.on||`, `||!${reviveUseGateMatch[1]}.fights.on?!1:`),
        expected: 1,
      },
      {
        asset: "game.js",
        find: "sendHeld(e){this.inChannel()&&this.send({t:`held`,on:e})}",
        replace: "sendHeld(e){this.inChannel()&&this.send({t:`held-state`,on:e})}",
        expected: 1,
      },
      // Keep local wild spawns active whenever no channel can provide remote wild data.
      {
        asset: "game.js",
        find: onlineGateMatch[0],
        replace: "playsOnline(){return this.cloud&&!this.touring}realPlaysOnline(){return this.playsOnline()}touring=!1;soloTour(e){e!==this.touring&&(this.touring=e,e?this.disconnect(`offline`):this.retryAt=0)}get onTour(){return this.touring}meansOnline(e=!1){return this.shared&&!!this.session&&this.retryAt!==1/0&&(e||!this.touring)}realOnline(e=!1){return this.meansOnline(e)}wildsDue(e){return this.touring?!0:this.realPlaysOnline()&&this.inChannel()?this.region!==e:!1}",
        expected: 1,
      },
      {
        asset: "game.js",
        find: realCareMatch[0],
        replace: realCareMatchFixed,
        expected: 1,
      },
      {
        asset: "game.js",
        find: realPartiesMatch[0],
        replace: realPartiesMatchFixed,
        expected: 1,
      },
      {
        asset: "game.js",
        find: realUnreachableMatch[0],
        replace: realUnreachableMatchFixed,
        expected: 1,
      },
      {
        asset: "game.js",
        find: realErrandsWaitMatch[0],
        replace: realErrandsWaitMatchFixed,
        expected: 1,
      },
      {
        asset: "game.js",
        find: realCounterMatch[0],
        replace: realCounterMatchFixed,
        expected: 1,
      },
      {
        asset: grantAsset,
        find: grantFind,
        // Remove serverDecides gate so offline XP always flows and enforce Gym Leader level cap.
        replace: `grant(e,t){if(this.breed.isEgg(e))return;let _cap=this.capForActor(e),_rt=this.rateOf(e);if(_cap<100){let _mx=Math.max(${candyFnMatch[2]}(_cap,_rt),${candyFnMatch[2]}(_cap+1,_rt)-1);if(this.origLevel[e]>_cap)return;if(this.level[e]>=_cap&&this.exp[e]>=_mx){this.exp[e]=_mx;return}}let n=Math.round(t*this.held.expMul(e));if(_cap<100&&!this.origLevel[e]){let _mx=Math.max(${candyFnMatch[2]}(_cap,_rt),${candyFnMatch[2]}(_cap+1,_rt)-1);if(this.exp[e]+n>_mx)n=Math.max(0,_mx-this.exp[e]);if(n<=0&&this.level[e]>=_cap)return}`,
        expected: 1,
      },
      // Gym Leader level cap & original level tracking in World (names.js)
      {
        asset: "names.js",
        find: worldLevelFieldMatch[0],
        replace: `maxHp=new Float32Array(${worldLevelFieldMatch[1]}).fill(100);level=new Uint8Array(${worldLevelFieldMatch[1]}).fill(5);origLevel=new Uint8Array(${worldLevelFieldMatch[1]});gymCap(e=this.me?.badges??0){let t=Math.max(0,e|0);return t>=8?100:[10,15,28,34,40,47,53,59][t]}capForActor(e){return !this.me||e<0||this.owner[e]!==this.me.actor||!this.me.party.includes(e)||this.ownLevel.has(e)||this.me.dueling||this.tower?.holds?.(e)?100:this.gymCap(this.me.badges)}trueLevel(e){return this.origLevel[e]>0?this.origLevel[e]:(this.ownLevel.get(e)??this.level[e])}applyCap(e,t=this.gymCap(this.me?.badges??0)){if(e<0||!this.alive[e]||this.breed?.isEgg(e)||this.ownLevel.has(e)||this.me?.dueling||this.tower?.holds?.(e))return!1;let n=this.origLevel[e]>0?this.origLevel[e]:this.level[e];this.origLevel[e]=n>t?n:0;let r=Math.min(n,t);if(this.level[e]===r)return!1;let i=this.maxHp[e]>0?this.hp[e]/this.maxHp[e]:1;return this.level[e]=r,this.maxHp[e]=this.hpFor(e),this.hp[e]=this.fainted(e)?0:Math.max(1,Math.min(this.maxHp[e],Math.round(this.maxHp[e]*i))),!0}syncCap(e=this.me){if(!e||e!==this.me||e.dueling)return[];let t=this.gymCap(e.badges),n=[];for(let r of e.party)this.applyCap(r,t)&&n.push(r);return n}`,
        expected: 1,
      },
      {
        asset: "names.js",
        find: spawnResetOrigMatch[0],
        replace: `${spawnResetOrigMatch[0]}this.origLevel[${spawnResetOrigMatch[1]}]=0,`,
        expected: 1,
      },
      {
        asset: "names.js",
        find: towerLevelOfMatch[0],
        replace: `levelOf(e){return this.w.origLevel[e]>0?this.w.origLevel[e]:(this.levels.get(e)??this.w.ownLevel.get(e)??this.w.level[e])}`,
        expected: 1,
      },
      {
        asset: "names.js",
        find: wildCatchPushMatch[0],
        replace: `${wildCatchPushMatch[0]}r===this.me&&this.applyCap(n),`,
        expected: 1,
      },
      {
        asset: "names.js",
        find: candyFnMatch[0],
        replace: `candy(e){let _c=this.capForActor(e);return!this.alive[e]||this.dying[e]||this.breed.isEgg(e)?!1:this.level[e]>=100?this.evolveTo[e]${candyFnMatch[1] ?? ""}||!this.evolutionNow(e,!0)?!1:(this.serverDecides||(this.evoStop[e]=0,this.settleEvolution(e)),!0):this.level[e]>=_c?!1:(this.grant(e,Math.max(1,${candyFnMatch[2]}(this.level[e]+1,this.rateOf(e))-this.exp[e])),!0)}`,
        expected: 1,
      },
      {
        asset: "names.js",
        find: rareCandyMsgMatch[0],
        replace: `if(n===\`rareCandy\`)return e.candy(t)?null:e.fainted(t)?${rareCandyMsgMatch[1]}.down:e.level[t]>=100?${rareCandyMsgMatch[1]}.maxLevel:e.capForActor&&e.level[t]>=e.capForActor(t)?${namesI18nVarMatch[1]}(\`bag.gymCapReached\`,\`Can’t raise level above the Gym Leader cap (Lv {cap}).\`,{cap:e.capForActor(t)}):${rareCandyMsgMatch[1]}.nothing;`,
        expected: 1,
      },
      {
        asset: "names.js",
        find: grantLoopMatch[0],
        replace: `let r=this.rateOf(e),i=this.level[e],a=!1,_gCap=this.capForActor(e);for(;this.level[e]<_gCap&&this.exp[e]>=${grantLoopMatch[1]}(this.level[e]+1,r);`,
        expected: 1,
      },
      {
        asset: "names.js",
        find: grantEndMatch[0],
        replace: `_gCap<100&&this.level[e]>=_gCap&&!this.origLevel[e]&&(this.exp[e]=Math.min(this.exp[e],Math.max(${grantLoopMatch[1]}(_gCap,r),${grantLoopMatch[1]}(_gCap+1,r)-1))),a?this.afterLevels(e,i):this.level[e]>=100&&(this.evoStop[e]=0,this.settleEvolution(e))`,
        expected: 1,
      },
      {
        asset: grantAsset,
        find: xpGrantMatch[0],
        replace: `(()=>{let _s=this.trained(${xpGrantMatch[1]})?this.trainerOf(${xpGrantMatch[1]}).party.filter(_p=>this.alive[_p]&&!this.inBall[_p]&&!this.dying[_p]&&!this.tower.holds(_p)&&!this.breed.isEgg(_p)):[];let _n=_s.length>1?_s:[${xpGrantMatch[1]}];for(let _p of _n)this.grant(_p,Math.max(1,Math.round((this.trained(_p)?Math.round(${xpGrantMatch[2]}*this.leagueExp(_p)):${xpGrantMatch[2]})/_n.length)))})()`,
        expected: 1,
      },
      {
        asset: grantAsset,
        find: "({grades:[...e.grades],size:e.size,nature:e.nature",
        replace: "({grades:[...e.grades??[]],size:e.size,nature:e.nature",
        expected: 1,
      },
      {
        asset: "quests.js",
        find: ogFull,
        replace: `function ${ogFn}(e,t,n,r=!1){let i=[];if(!n)return i;for(let[a,o]of Object.entries(n.items??{}))${itemValidFn}(a)&&o&&(t.add(a,o),i.push(\{kind:\`item\`,item:a,n:o\}),a===\`pokedex\`&&e.set(\`item.pokedex\`));if(n.money){let t=${clampFn}(n.money,${maxMoneyVar});e.pay(t),i.push(\{kind:\`money\`,n:t\})}`,
        expected: 1,
      },
      {
        asset: "quests.js",
        find: questGiveMatch[0],
        replace: "n.kind===`pokemon`&&this.give({national:n.national,level:n.level})",
        expected: 1,
      },
      {
        asset: "authoredworld.js",
        find: awFacesMatch[0],
        replace: `faces=[0,1,2,3].map(()=>new ${awFacesMatch[1]}(1024,1024))`,
        expected: 1,
      },
      {
        asset: "authoredworld.js",
        find: awBelowMatch[0],
        replace: `below=new ${awBelowMatch[1]}(1024,1024)`,
        expected: 1,
      },
      {
        asset: "authoredworld.js",
        find: awFilterMatch[0],
        replace: `for(let e of[this.below.texture,...this.faces.map(e=>e.texture)])e.magFilter=${awFilterMatch[1]}`,
        expected: 1,
      },
      {
        asset: "authoredworld.js",
        find: awJyMatch[0],
        replace: `function legacyAirBlurMat(e,s){let t=new ${awJyMatch[2]}({map:e,depthWrite:!1,fog:!1});return t.onBeforeCompile=e=>{e.uniforms.paneSize=s,e.fragmentShader=\`uniform vec2 paneSize;\\n\${e.fragmentShader.replace(\`#include <map_fragment>\`,\`#ifdef USE_MAP\\nvec2 _uv=clamp(gl_FragCoord.xy/paneSize,0.001,0.999);\\nvec2 _b=vec2(2.6)/paneSize;\\nvec4 sampledDiffuseColor=texture2D(map,_uv)*0.227027+(texture2D(map,clamp(_uv+vec2(_b.x,0.0),0.001,0.999))+texture2D(map,clamp(_uv-vec2(_b.x,0.0),0.001,0.999))+texture2D(map,clamp(_uv+vec2(0.0,_b.y),0.001,0.999))+texture2D(map,clamp(_uv-vec2(0.0,_b.y),0.001,0.999)))*0.121622+(texture2D(map,clamp(_uv+vec2(_b.x,_b.y),0.001,0.999))+texture2D(map,clamp(_uv+vec2(-_b.x,_b.y),0.001,0.999))+texture2D(map,clamp(_uv+vec2(_b.x,-_b.y),0.001,0.999))+texture2D(map,clamp(_uv+vec2(-_b.x,-_b.y),0.001,0.999)))*0.071621;\\n#ifdef DECODE_VIDEO_TEXTURE\\nsampledDiffuseColor=sRGBTransferEOTF(sampledDiffuseColor);\\n#endif\\ndiffuseColor*=sampledDiffuseColor;\\n#endif\`)}\`},t.customProgramCacheKey=()=>\`pidgeot-air-blur-v2\`,t}${awJyMatch[0]}`,
        expected: 1,
      },
      {
        asset: "authoredworld.js",
        find: awSkyMatsMatch[0],
        replace: `belowMaterial=legacyAirBlurMat(this.pane.texture,this.paneSize);skyMaterials=this.faces.map(()=>legacyAirBlurMat(this.pane.texture,this.paneSize))`,
        expected: 1,
      },
      {
        asset: "authoredworld.js",
        find: awBasketRenderMatch[0],
        replace: `let _buf=this.h.renderer.getDrawingBufferSize(this.buffer),_w=Math.max(1,Math.floor(_buf.x)),_h=Math.max(1,Math.floor(_buf.y)),_rw=Math.max(1,Math.floor(_w*.5)),_rh=Math.max(1,Math.floor(_h*.5));(this.pane.width!==_rw||this.pane.height!==_rh)&&this.pane.setSize(_rw,_rh),this.pane.scissorTest=!1,this.paneSize.value.set(_w,_h);let _cam=this.h.camera,_cx=(this.plan.x0+this.plan.x1)/2,_cz=(this.plan.z0+this.plan.z1)/2,_ci=Math.cos(this.eyeA),_si=Math.sin(this.eyeA);this.cabinToWorld.set(_ci,0,-_si,i.x-(_ci*_cx-_si*_cz),0,1,0,this.eyeY-1.3,_si,0,_ci,i.z-(_si*_cx+_ci*_cz),0,0,0,1),_cam.updateMatrixWorld();let _p=this.camP;this.at.multiplyMatrices(this.cabinToWorld,_cam.matrixWorld).decompose(_p.position,_p.quaternion,_p.scale),_p.near=_cam.near,_p.far=_cam.far,_p.updateMatrixWorld(),_p.projectionMatrix.copy(_cam.projectionMatrix),_p.projectionMatrixInverse.copy(_cam.projectionMatrixInverse),this.h.outside(this.pane,_p,a,i.x,i.z,this.extra)}else this.plan&&this.throughPanes(this.plan,i.x,l-${awBasketRenderMatch[1]},i.z,u,d,a);if(this.flip++,!f&&this.hasDeck)`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: ballThrowMatch[0],
        replace: `if(!1)return ${ballThrowMatch[3]}(),null;`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: ballWheelMatch[0],
        replace: `if(${ballWheelMatch[1]}&&${ballWheelMatch[2]}<0&&!(e.ctrlKey||e.metaKey)){let n=performance.now();if(n-${ballWheelMatch[3]}>=160){${ballWheelMatch[3]}=n,${ballWheelMatch[6]}(Math.sign(t))}return}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: ballIconMatch[0],
        replace: `(e?.id??\`\`)!==${ballIconMatch[1]}){let _el=document.querySelector(\`#btn-ball .pball\`);_el&&(_el.dataset.ball=e?.id??\`\`);let t=${ballIconMatch[1]}=e?.id??\`\`,n=e?${ballIconMatch[2]}(e.id).hg??${ballIconMatch[2]}(e.id).icon:void 0;n?${ballIconMatch[3]}(${ballIconMatch[4]},n).then(e=>{${ballIconMatch[1]}===t&&${ballIconMatch[5]}(e)}):${ballIconMatch[5]}(null)}`,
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
        replace: `:((globalThis.__legacySuppressItemPop=(globalThis.__legacySuppressItemPop||0)+1,${bagVar}.add(t,1),globalThis.__legacySuppressItemPop--),null)`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: foragePartyMatch[0],
        replace: `${battleStateVar}.forageServed=!1,${battleStateVar}.partyServed=!1`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: cookMatch[0],
        replace: `new ${cookMatch[1]}({menus:${menusVar},online:()=>!1,away:()=>!1,myId:()=>${netVar}.you`,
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
        find: momSuppliesMatch[0],
        replace: momSuppliesMatch[0].replace(
          momSuppliesMatch[0].includes(".meansOnline()")
            ? `if(${momSuppliesMatch[2]}.meansOnline()||${momSuppliesMatch[3]}())`
            : `if(!${momSuppliesMatch[1]}())`,
          "if(!1)",
        ),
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
        find: supBtnMatch[0],
        replace: supBtnMatch[0].replace("n.className=`menu-sup`", "n.className=`menu-sup`,n.hidden=!0"),
        expected: 1,
      },
      ...(supTabMatch ? [{
        asset: "game.js",
        find: supTabMatch[0],
        replace: "",
        expected: 1,
      }] : []),
      // PC move: allow offline use without server sync
      {
        asset: "game.js",
        // ask:e=>K.inChannel()?K.askPc({op:'move',moves:e}):null
        // -> ask:()=>null  (local move logic already applied, no server sync needed)
        find: pcMoveMatch[0],
        replace: "ask:()=>null",
        expected: 1,
      },
      // Held items, PC box held items, marks, locks, party rename, and item storage:
      // force local execution instead of stubbed server pc ops.
      {
        asset: "game.js",
        find: heldAskMatch[0],
        replace: ",ask:()=>!1",
        expected: 1,
      },
      {
        asset: "game.js",
        find: pcHoldBoxMatch[0],
        replace: pcHoldBoxMatch[1],
        expected: 1,
      },
      {
        asset: "game.js",
        find: pcMarkMatch[0],
        replace: pcMarkMatch[1],
        expected: 1,
      },
      {
        asset: "game.js",
        find: pcLockMatch[0],
        replace: pcLockMatch[1],
        expected: 1,
      },
      {
        asset: "game.js",
        find: partyRenameMatch[0],
        replace: `return ${partyRenameMatch[1]}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: pcBankInMatch[0],
        replace: pcBankInReplacement,
        expected: 1,
      },
      {
        asset: "game.js",
        find: pcBankOutMatch[0],
        replace: pcBankOutReplacement,
        expected: 1,
      },
      {
        asset: "game.js",
        find: pcStowMatch[0],
        replace: `${pcStowMatch[1]}${pcStowMatch[3]}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: pcUnstowMatch[0],
        replace: pcUnstowMatch[1],
        expected: 1,
      },
      // Shop & cart: run locally so stamps, gifts, and bonus items work without server mart logic
      {
        asset: "game.js",
        find: shopOnlineMatch[0],
        replace: shopOnlineMatch[0].replace("online:()=>e.online?.()??!1", "online:()=>!1"),
        expected: 1,
      },
      {
        asset: "game.js",
        find: cartOnlineMatch[0],
        replace: cartOnlineMatch[0].replace(`,online:${cartOnlineMatch[1]},`, ",online:()=>!1,"),
        expected: 1,
      },
      // Poké Snack: run locally so snacks attract wild Pokémon instead of waiting for server list/snack/gone
      {
        asset: "game.js",
        find: snackOnlineMatch[0],
        replace: snackOnlineMatch[0].replace(`online:()=>${netVar}.inChannel()||${netVar}.playsOnline()`, "online:()=>!1"),
        expected: 1,
      },
      // Outbreaks: always return locally computed outbreaks so phone/NPC outbreak spawns work online
      {
        asset: "game.js",
        find: outbreakMatch[0],
        replace: `function ${outbreakMatch[1]}(${outbreakMatch[2]},${outbreakMatch[3]},${outbreakMatch[4]},${outbreakMatch[5]}){return[...${outbreakMatch[4]}]}`,
        expected: 1,
      },
      // Party sign: save immediately when toggling "Show the sign over my head" as party leader
      {
        asset: "game.js",
        find: partySignHideMatch[0],
        replace: "case`hide`:return this.draft.hide?delete this.draft.hide:this.draft.hide=1,this.h.mine()&&!this.h.off()&&!this.notLead()&&this.save(),!0;",
        expected: 1,
      },
      // Phone outbreak/special spawn button: center the map on the marker instead of only setting a waypoint
      {
        asset: "game.js",
        find: phoneMapSpotMatch[0],
        replace: `${phoneMapSpotMatch[1]}.clearMarkers(\`phone\`),${phoneMapSpotMatch[1]}.addMarker(\`phone\`,e.x,e.z,e.label,{region:e.region,always:!0,rim:!0}),t&&(${phoneMapSpotMatch[2]}.show(\`map\`),${phoneMapSpotMatch[1]}.pointAt(e.region,e.x,e.z))`,
        expected: 1,
      },
      // Campfire heal: heal all living party Pokemon (including those in Poke Balls) when the player stands near a lit campfire
      {
        asset: "game.js",
        find: campfireHealMatch[0],
        replace: `for(let ${campfireHealMatch[1]} of[0,...${campfireHealMatch[2]}.party])!${campfireHealMatch[2]}.alive[${campfireHealMatch[1]}]||${campfireHealMatch[2]}.dying[${campfireHealMatch[1]}]||${campfireHealMatch[2]}.hp[${campfireHealMatch[1]}]<=0||${campfireHealMatch[2]}.hp[${campfireHealMatch[1]}]>=${campfireHealMatch[2]}.maxHp[${campfireHealMatch[1]}]||(!${campfireHealMatch[3]}(0)&&(!${campfireHealMatch[3]}(${campfireHealMatch[1]})||${campfireHealMatch[2]}.inBall[${campfireHealMatch[1]}]))||(${campfireHealMatch[2]}.hp[${campfireHealMatch[1]}]=Math.min(${campfireHealMatch[2]}.maxHp[${campfireHealMatch[1]}],${campfireHealMatch[2]}.hp[${campfireHealMatch[1]}]+${campfireHealMatch[4]}(${campfireHealMatch[2]}.maxHp[${campfireHealMatch[1]}])))`,
        expected: 1,
      },
      // Revive bar: fix downHelp returning -1 when server echo is >800ms stale, causing the bar to jump to 0
      // Now returns last known progress instead of -1 when stale (smooth bar between server ticks)
      {
        asset: "game.js",
        find: downHelpMatch[0],
        replace: `downHelp(e,t=performance.now()){let n=this.downs.get(e);if(!n)return -1;let d=t-n.helpAt;if(d<=800)return Math.min(1,(n.helped+d)/${downHelpMatch[1]});return n.helped>0?Math.min(1,n.helped/${downHelpMatch[1]}):-1}`,
        expected: 1,
      },
      // Manual evolution: notify instead of auto-evolving on level-up/load
      {
        asset: "game.js",
        find: evoOfferMatch[0],
        replace: `function ${evoOfferMatch[1]}(e){if(!e&&e!==0)return;let _n=${evoCaptionMatch[3]}(e),_hu=${i18nFn}(\`journal.done\`,\`Done\`)===\`Kész\`;${evoCaptionMatch[1]}(_hu?\`✨ \${_n} készen áll a fejlődésre! Nyisd meg a Csapat menüt az Evolve gombhoz!\`:\`✨ \${_n} is ready to evolve! Open your Party menu to evolve it.\`,4500)}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: evoLoadMatch[0],
        replace: `for(let e of ${evoLoadMatch[1]}){}`,
        expected: 1,
      },
      // Party UI: show prominent Evolve button when ready, or disabled button if species can evolve later
      {
        asset: "game.js",
        find: partyActsMatch[0],
        replace: `<div class="acts">\${(()=>{if(e.breed.isEgg(n))return\`\`;let _evo=e.evolveTo[n]||e.dueEvolutionOf?.(n)||0;if(_evo)return\`<button class="primary" data-evolve="\${n}" style="background:linear-gradient(135deg,#f59e0b,#ea580c);color:#fff;border-color:#ffd54f;font-weight:700;box-shadow:0 0 10px rgba(245,158,11,.6)">✨ Evolve → \${${escFn}(t.species?.(_evo)??\`\`)}\</button>\`;let _nat=e.kind[n]-2,_can=!!e.evolutions?.get(_nat)?.length||!!e.bond?.evolutions?.get(_nat)?.length;if(!_can&&e.preEvo){for(let _p of e.preEvo.values()){if(_p.from===_nat){_can=!0;break}}}return _can?\`<button disabled style="opacity:.45;cursor:not-allowed">✨ Evolve</button>\`:\`\`})()}\${${partyActsMatch[1]}(e,n)}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: partyEvolveClickMatch[0],
        replace: `else if(a.evolve){let _idx=Number(a.evolve),_w=this.host.world(),_to=_w.evolveTo[_idx]||_w.dueEvolutionOf?.(_idx)||0;if(_to){_w.evolveTo[_idx]=_to;${evoOfferMatch[3]}.includes(_idx)||${evoOfferMatch[3]}.push(_idx);this.close?.()}}`,
        expected: 1,
      },
      // Loading screen news: always display the latest changelog entry
      {
        asset: "game.js",
        find: loadNewsMatch[0],
        replace: loadNewsMatch[0].includes("fetch(`/changelog.json`")
          ? `async function ${loadNewsMatch[1]}(e,t,n){try{t&&${loadNewsMatch[2]}}catch{}try{let i=await fetch(\`/changelog.json\`,{cache:\`no-store\`,signal:AbortSignal.timeout(8e3)});if(!i.ok)return;let o=(await i.json()).versions??[];if(!o.length)return;let l=o[0],a=${loadNewsMatch[4]}((l.changes??[]).map(e=>e.title),l.version||t);if(!a)return;e.innerHTML=a,n.classList.add(\`has-news\`)}catch{}}`
          : `async function ${loadNewsMatch[1]}(e,t,n){try{t&&${loadNewsMatch[2]}}catch{}try{let d=await ${loadNewsMatch[4]}({signal:AbortSignal.timeout(3e3)}).catch(async()=>{let r=await fetch(\`/changelog.json\`,{cache:\`no-store\`});return r.ok?await r.json():null}),i=(d?.versions??[])[0];if(!i)return;let a=${loadNewsMatch[3]}((i.changes??[]).map(e=>e.title),i.version||t);if(!a)return;e.innerHTML=a,n.classList.add(\`has-news\`)}catch{}}`,
        expected: 1,
      },
      // Auto-follow after order: return Pokémon to follow 3s after finishing spot/obstacle order and becoming idle
      {
        asset: "names.js",
        find: orderResetMatch[0],
        replace: orderResetMatch[0],
        expected: 1,
      },
      {
        asset: "names.js",
        find: orderIdleMatch[0],
        replace: `let f=this.nearestFoe\(this\.px\[e\],this\.pz\[e\],2\.5,e\);if\(f>=0\){this.ordIdleT&&(this.ordIdleT\[e\]=0),this\.partnerFight\(e,f,t,n\);return}if\(d>\.4\){this.ordIdleT&&(this.ordIdleT\[e\]=0),this\.go\(e,s,c,Math\.min\(10,3+d\*3\),n,t\)}else{if(!this\.formal&&this\.battle<0&&this\.arena<0){let _it=this\.ordIdleT??=new Float32Array\(this\.ordMode\.length\);if((_it\[e\]+=\(t\))>=3){_it\[e\]=0,this\.orderActor\(e,\{follow:!0\},!1);return}}this\.steer\(e,0,0,0,r,t\)}return}`,
        expected: 1,
      },
      // Unified item gain popup toast (#lootfeed) for all obtained/found/crafted/harvested/quest items
      {
        asset: "quests.js",
        find: wsBagAddMatch[0],
        replace: wsBagAddReplacement,
        expected: 1,
      },
      {
        asset: "game.js",
        find: hkItemToastMatch[0],
        replace: `var __legacyItemPopAt=new Map;globalThis.__legacyOnItemGain=(e,n=1)=>{if(globalThis.__legacySuppressItemPop>0||!${hkItemToastMatch[2]}(e))return;let t=${hkItemToastMatch[3]}(e);if(!t)return;__legacyItemPopAt.set(e,performance.now()),${hkItemToastMatch[4]}({name:n>1?\`\${t.name} ×\${n}\`:t.name,...t.hg?{hg:t.hg}:{},rank:-1}),${hkItemToastMatch[5]}(${hkItemToastMatch[6]}.select)||${hkItemToastMatch[7]}.blip()};function ${hkItemToastMatch[1]}(e,t){if(${hkItemToastMatch[2]}(e)){if(performance.now()-(__legacyItemPopAt.get(e)??-1e9)<150)return;let t=${hkItemToastMatch[3]}(e);__legacyItemPopAt.set(e,performance.now()),${hkItemToastMatch[4]}({name:t.name,...t.hg?{hg:t.hg}:{},rank:-1}),${hkItemToastMatch[5]}(${hkItemToastMatch[6]}.select)||${hkItemToastMatch[7]}.blip();return}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: ballBackMatch[0],
        replace: `${ballBackMatch[1]}?${ballBackMatch[2]}.lean(${ballBackMatch[3]},1):${ballBackMatch[4]}||(globalThis.__legacySuppressItemPop=(globalThis.__legacySuppressItemPop||0)+1,${ballBackMatch[2]}.add(${ballBackMatch[3]}),globalThis.__legacySuppressItemPop--)`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: pcSwapMatch[0],
        replace: `o&&${pcSwapMatch[1]}(o)&&(globalThis.__legacySuppressItemPop=(globalThis.__legacySuppressItemPop||0)+1,${pcSwapMatch[2]}.add(o,1),globalThis.__legacySuppressItemPop--)`,
        expected: 1,
      },
      // Tree/season flicker fixes
      {
        asset: treeShaderAsset,
        find: treeLitIdMatch[0],
        replace: `float litId = seasonHash(floor(vLitRoot.xz * 0.5 + 0.05));`,
        expected: 1,
      },
      {
        asset: treeShaderAsset,
        find: treeVFootMatch[0],
        replace: `seasonHash(floor(vFoot.xz + 0.05))`,
        expected: 1,
      },
      {
        asset: treeShaderAsset,
        find: treeBatchCullMatch[0],
        replace: `this.mesh=new ${treeBatchCullMatch[1]}(this.alloc(),n),this.mesh.visible=!1,this.mesh.frustumCulled=!1,this.mesh.userData.outline=!1`,
        expected: 1,
      },
      // Stuck combat VFX & audio fixes
      {
        asset: "names.js",
        find: clashStepMatch[0],
        replace: `if(!i||!a){if(${clashStepMatch[1]}.host||!${clashStepMatch[1]}.remote)this.finish(n,i?n.a:a?n.b:-1);else if((!i&&!a)||!e.alive[n.a]||!e.alive[n.b]||e.dying[n.a]||e.dying[n.b]||e.inBall[n.a]||e.inBall[n.b])this.finish(n,-1);}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: setWorldLoopClearMatch[0],
        replace: `${setWorldLoopClearMatch[1]}.code&&${setWorldLoopClearMatch[2]}.loopEffect(${setWorldLoopClearMatch[1]}.code,${setWorldLoopClearMatch[3]}.lowHealth,!1),(()=>{for(let _k of[...${setWorldLoopClearMatch[2]}.loops.keys()])${setWorldLoopClearMatch[2]}.loopAt(_k,\`\`,0,null);${setWorldSpritesMatch[1]}.gba.puffs.length=0,${setWorldSpritesMatch[1]}.gba.beamWave.clear(),${setWorldSpritesMatch[1]}.gba.dashTrail.clear(),${setWorldSpritesMatch[2]}.domes.length=0,${setWorldSpritesMatch[2]}.dolls.clear(),${setWorldSpritesMatch[2]}.keyDolls.clear()})()`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: clashAudioLoopMatch[0],
        replace: `for(let e of ${clashAudioLoopMatch[1]}.clash.active)${clashAudioLoopMatch[1]}.alive[e.a]&&!${clashAudioLoopMatch[1]}.dying[e.a]&&!${clashAudioLoopMatch[1]}.inBall[e.a]&&${clashAudioLoopMatch[1]}.alive[e.b]&&!${clashAudioLoopMatch[1]}.dying[e.b]&&!${clashAudioLoopMatch[1]}.inBall[e.b]&&i(${clashAudioLoopMatch[2]}(${clashAudioLoopMatch[1]},e));e&&i(e);for(let e of ${clashAudioLoopMatch[3]}.clashesShown())(e.a===void 0||${clashAudioLoopMatch[1]}.alive[e.a]&&!${clashAudioLoopMatch[1]}.dying[e.a]&&!${clashAudioLoopMatch[1]}.inBall[e.a])&&i(e);`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: clashQ4eGuardMatch[0],
        replace: `o=(()=>{let _o=r?null:${clashQ4eGuardMatch[1]}();return _o&&_o.a>=0&&(!${battleStateVar}.alive[_o.a]||${battleStateVar}.dying[_o.a]||${battleStateVar}.inBall[_o.a])?null:_o})(),s=o?${clashQ4eGuardMatch[2]}[o.family-1]:void 0;`,
        expected: 1,
      },
      ...(kzSynthDistMatch ? [{
        asset: "game.js",
        find: kzSynthDistMatch[0],
        replace: `function ${kzSynthDistMatch[1]}(e,t,n){let r=n>=2?${kzSynthDistMatch[2]}.superEffective:n<1?${kzSynthDistMatch[2]}.notEffective:${kzSynthDistMatch[2]}.effective;${kzSynthDistMatch[3]}(e.move,\`hit\`,{...t,rate:.94+Math.random()*.12}${kzSynthDistMatch[4] ? `,${kzSynthDistMatch[4]}` : ""});let _near=t?.x===void 0||(t.x-${battleStateVar}.px[0])**2+(t.z-${battleStateVar}.pz[0])**2<900;${kzSynthDistMatch[5]}(r,t)||(_near&&${kzSynthDistMatch[6]}.hit(e.power))`,
        expected: 1,
      }] : []),
      {
        asset: "game.js",
        find: puffsNanGuardMatch[0],
        replace: `if(n.t+=t,n.t<0)continue;if(!(n.t<n.life)){this.puffs.splice(e,1);continue}`,
        expected: 1,
      },
      // Cap horizon-view draw distance (HZ) to fogFar and cap dense grass tuft radius in jqe
      {
        asset: "game.js",
        find: hzCapMatch[0],
        replace: `${hzCapMatch[1]}=Math.min(${hzCapMatch[2]}(${hzCapMatch[3]},${hzCapMatch[4]},${hzCapMatch[5]}.fov*Math.PI/180,${hzCapMatch[6]}/${hzCapMatch[7]})+8,${hzCapMatch[3]}+${hzCapMatch[9]}.fogFar+8),${hzCapMatch[8]}&&(${hzCapMatch[1]}=Math.min(${hzCapMatch[1]},${hzCapMatch[3]}+${hzCapMatch[9]}.fogFar*${hzCapMatch[10]}.haze+8)),`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: jqeGrassCapMatch[0],
        replace: `function ${jqeGrassCapMatch[1]}(e,t,n=0){let r=Math.max(${jqeGrassCapMatch[2]}.drawDistance().floraRadius,n),i=${jqeGrassCapMatch[3]}.size?${jqeGrassCapMatch[4]}:null;${jqeGrassCapMatch[5]}.place(${jqeGrassCapMatch[6]},e,t,Math.min(Math.max(Math.min(r,${jqeGrassCapMatch[7]}),n),${jqeGrassCapMatch[7]}+24),${jqeGrassCapMatch[8]},i),`,
        expected: 1,
      },
      // Sync size and tier for remote players' Pokémon in world frames and examine/party-wild views
      {
        asset: "names.js",
        find: frameWriteMatch[0],
        replace: `let o=e\.moveFx\.dome\(t\);o>=0&&${frameWriteMatch[1]}(n,${frameWriteMatch[2]}.MShield,e\.moveFx\.field\.move\[o\]);let s=e\.moveFx\.rideOf\(t\);s&&${frameWriteMatch[1]}(n,${frameWriteMatch[2]}.MSurf,s);let _sz=Math.round((e.size[t]??1)*100);_sz!==100&&${frameWriteMatch[1]}(n,33,_sz),e.tier[t]&&${frameWriteMatch[1]}(n,34,e.tier[t])`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: frameReadMatch[0],
        replace: `return e.size[t]=${frameReadMatch[1]}(33)?${frameReadMatch[1]}(33)/100:1,e.tier[t]=${frameReadMatch[1]}(34),r&&(e.hr.counterUntil[t]=${frameReadMatch[1]}(${frameReadMatch[2]}.MFlags)&${frameReadMatch[3]}.Counter?e.tick+1:0),!(${frameReadMatch[1]}(${frameReadMatch[2]}.MFlags)&${frameReadMatch[3]}.Burrowed)}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: peekedMatch[0],
        replace: `peeked:e=>{e.rec?${peekedMatch[1]}.show({...e.rec,national:Number(e.rec.national),level:Number(e.rec.level),tier:Number(e.rec.tier??0),size:Number(e.rec.size??1)},${peekedMatch[2]}):${peekedMatch[3]}(null)}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: "if(!n.wire.res||o<0||!r.alive[o])continue;",
        replace: "if(!n.wire.res&&!n.wire.national||o<0||!r.alive[o])continue;",
        expected: 1,
      },
      {
        asset: "game.js",
        find: "residentAt(e){let t=this.byActor.get(e),n=t===void 0?void 0:this.wilds.get(t);return n?.wire.res?{...n.wire.res,national:n.wire.national,level:n.wire.level,shiny:!!n.wire.shiny}:null}",
        replace: "residentAt(e){let t=this.byActor.get(e),n=t===void 0?void 0:this.wilds.get(t);return n?.wire.res?{...n.wire.res,national:n.wire.national,level:n.wire.level,shiny:!!n.wire.shiny}:n?.wire.national?{rec:{national:n.wire.national,level:n.wire.level,shiny:!!n.wire.shiny,tier:Number(n.wire.tier??0),size:Number(n.wire.size??1)},owner:n.wire.owner??`Trainer`,uid:n.wire.id,national:n.wire.national,level:n.wire.level,shiny:!!n.wire.shiny}:null}",
        expected: 1,
      },
      {
        asset: "quests.js",
        find: "epicState(e,t,n){",
        replace: `epicDrop(e){let t=this.byId.get(e);if(!t||!${wsMarkWhereMatch[1]}(t))return!1;this.epics.delete(e),this.epicLv.delete(e),this.p.quests.delete(e),this.p.set(\`quest.\${e}.active\`,!1),this.p.set(\`quest.\${e}.done\`,!1);for(let n of t.steps)n.id&&this.p.set(\`quest.\${e}.\${n.id}\`,!1);for(let n of this.epicAsked)n.startsWith(\`\${e}:\`)&&this.epicAsked.delete(n);for(let n of this.epicSaid)n.startsWith(\`\${e}:\`)&&this.epicSaid.delete(n);for(let n of this.epicRefused.keys())n.startsWith(\`\${e}:\`)&&this.epicRefused.delete(n);return this.p.tracked===e&&(this.p.tracked=this.active()[0]?.id??\`\`),this.p.version++,!0}epicState(e,t,n){`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: epicCardMatch[0],
        replace: epicCardMatch[0].replace(
          `</h3>\${${epicCardMatch[1]}?`,
          `</h3>\${s?\`<button data-epic-drop="\${t.id}" class="drop\${globalThis.__legacyEpicDropArming===\`epic:\${t.id}\`?\` arming\`:\`\`}">\${globalThis.__legacyEpicDropArming===\`epic:\${t.id}\`?\`Reset?\`:\`Reset\`}</button>\`:\`\`}\${${epicCardMatch[1]}?`,
        ),
        expected: 1,
      },
      {
        asset: "game.js",
        find: epicWhereMatch[0],
        replace: `\${${epicWhereMatch[2]}||t.where?\`<p class="qwhere">\${[${epicWhereMatch[2]}?${epicWhereMatch[3]}(\`journal.withCast\`,\`With {cast}\`,{cast:${epicWhereMatch[2]}}):\`\`,t.where?${escFn}(t.where):\`\`].filter(Boolean).join(\` · \`)}</p>\`:\`\`} `,
        expected: 1,
      },
      {
        asset: "game.js",
        find: epicDropClickMatch[0],
        replace: `let epicDrop=e.dataset.epicDrop;if(epicDrop)return globalThis.__legacyEpicDropArming===\`epic:\${epicDrop}\`?(globalThis.__legacyEpicDropArming=\`\`,${questHubVar}.book.epicDrop(epicDrop),${netVar}.inChannel()&&${questHubVar}.book.onEpic?.({op:\`drop\`,quest:epicDrop}),this.h.progress().version++,!0):(globalThis.__legacyEpicDropArming=\`epic:\${epicDrop}\`,this.h.progress().version++,!0);${epicDropClickMatch[0]}`,
        expected: 1,
      },
      {
        asset: "quests.js",
        find: epicTakeMatch[0],
        replace: `return ${epicTakeMatch[1]}(n)?(this.onEpic?this.onEpic({op:\`take\`,quest:e,stage:n.steps?.[0]?.id??\`step_1\`}):r.lines.push(${epicTakeMatch[2]}(\`quests.epicsNeedServer\`,`,
        expected: 1,
      },
      {
        asset: "quests.js",
        find: epicReportMatch[0],
        replace: "this.onEpic({op:`step`,quest:e.id,stage:t.id,next:t.next!==void 0?t.next:(e.steps[e.steps.indexOf(t)+1]?.id??null)})",
        expected: 1,
      },
      ...(awCanvasMatch ? [{
        asset: "authoredworld.js",
        find: awCanvasMatch[0],
        replace: awCanvasMatch[0].replace(
          "document.createElement(`canvas`).getContext(`2d`)",
          "document.createElement(`canvas`).getContext(`2d`,{willReadFrequently:!0})",
        ),
        expected: 1,
      }] : []),
      {
        asset: "authoredworld.js",
        find: awCrowdAtlasHeightMatch[0],
        replace: `var ${awCrowdAtlasHeightMatch[1]}=1024,`,
        expected: 1,
      },
      {
        asset: "authoredworld.js",
        find: awJ9Match[0],
        replace: awJ9Match[0]
          .replace(
            `async function ${awJ9Match[1]}(e,t,n,r,i,a,o=null,s=o?.head.trainers){`,
            `async function ${awJ9Match[1]}(e,t,n,r,i,a,o=null,s=o?.head.trainers){let _pfY=()=>new Promise(e=>setTimeout(e,0));`,
          )
          .replace(
            "ms`);let _=o?o.head.into:",
            "ms`);await _pfY();let _=o?o.head.into:",
          )
          .replace(
            `,y=await ${awJ9Match[4]}(),b=${awJ9Match[5]},x=${awJ9Match[6]},S=${awJ9Match[7]},C=`,
            `,y=await ${awJ9Match[4]}();await _pfY();let b=${awJ9Match[5]},x=${awJ9Match[6]},S=${awJ9Match[7]},C=`,
          )
          .replace(
            `,w=${awJ9Match[9]},T=${awJ9Match[10]},E={...T?{wallBase:T,wall:${awJ9Match[11]}}:{},`,
            `;await _pfY();let w=${awJ9Match[9]},T=${awJ9Match[10]},_pfWl=T?(await _pfY(),${awJ9Match[11]}):null,_pfSame=d?o?o.same():(await _pfY(),${awJ9Match[15]}):null,_pfNpcs=d?(await _pfY(),${awJ9Match[14]}(d,p.houses,e,_pfSame,${awJ9Match[16]},s)):[];let E={...T?{wallBase:T,wall:_pfWl}:{},`,
          )
          .replace(
            `npcs:${awJ9Match[13]},`,
            "npcs:_pfNpcs,",
          )
          .replace(
            `return h||(await ${awJ9Match[18]}(e,E,o),E.npcs.push(...await ${awJ9Match[19]}(e,E.walkable,o?e=>o.ready(e[0],e[1],1):void 0))),h&&g?${awJ9Match[20]}(E,h,g):E}`,
            `return h||(await _pfY(),await ${awJ9Match[18]}(e,E,o),await _pfY(),E.npcs.push(...await ${awJ9Match[19]}(e,E.walkable,o?e=>o.ready(e[0],e[1],1):void 0))),h&&g?(await _pfY(),${awJ9Match[20]}(E,h,g)):E}`,
          ),
        expected: 1,
      },
      {
        asset: "game.js",
        find: aheadZoneMatch[0],
        replace: `var ${aheadZoneMatch[1]}=new Map,${aheadZoneMatch[2]}=new ${aheadZoneMatch[3]},${aheadZoneMatch[4]}=new Map,${aheadZoneMatch[5]}={near:320,far:520};`,
        expected: 1,
      },
      {
        asset: "names.js",
        find: namesJpMatch[0],
        replace: `${namesJpMatch[0]}async function _pfJpAsync(e,t,n,r=4096){let i=${namesJpMatch[2]}(e,t+1),a=i,o=0,_pt=performance.now();if(e.charCodeAt(i)!==93)for(;;){i=${namesJpMatch[2]}(e,${namesJpMatch[3]}(e,i)),o++;let t=e.charCodeAt(i);if(t!==44&&t!==93)throw SyntaxError(\`not a JSON array at \${i}\`);if((o===r||t===93)&&(n(JSON.parse(\`[\${e.slice(a,i)}]\`)),o=0,t!==93&&performance.now()-_pt>14&&(await new Promise(e=>setTimeout(e,0)),_pt=performance.now())),t===93)return;i=${namesJpMatch[2]}(e,i+1),o||(a=i)}}`,
        expected: 1,
      },
      {
        asset: "names.js",
        find: namesFileTextMatch[0],
        replace: `${namesFileTextMatch[0]}static async fileTextAsync(e,t,n){let r=${namesFileTextMatch[1]}(e),i=r.get(\`at\`),a=${namesFileTextMatch[2]}(i?JSON.parse(e.slice(i[0],i[1])):0);for(let[i,o,s]of ${namesFileTextMatch[3]}){let c=r.get(i);if(!c||e.charCodeAt(c[0])!==91||n&&!n.includes(o))continue;let l=0;await _pfJpAsync(e,c[0],e=>{let n=[];for(let t of e){let e=s(t,l++,a);e&&n.push(e)}n.length&&t(n)})}}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: gameMjMatch[0],
        replace: `${gameMjMatch[1]}=async(e,t,n)=>{let _sfr=!!n&&[...n].every(c=>\`sfr\`.includes(c)),_needH=!_sfr,[r,_td]=await Promise.all([${gameMjMatch[2]}(e,_sfr),_needH?${terrainHealsExpr}:null]),_zb=(${staleWorldFilterJson})[e],_ta=_needH&&_td?.[e],_hm=null;if(_ta?.length){_hm=new Map;for(let i=0;i<_ta.length;i+=2)_hm.set(_ta[i],_ta[i+1])}let _t=(_zb||_hm)?rows=>{let o=_zb?rows.filter(([k,i])=>{if(typeof i!==\`number\`)return!0;let s=k===\`h\`?1025:1024,x=i%s,z=(i-x)/s;return!_zb.some(([x0,x1,z0,z1])=>x>=x0&&x<=x1&&z>=z0&&z<=z1)}):rows;if(_hm)for(let q of o)if(q[0]===\`h\`&&_hm.has(q[1]))q[2]=_hm.get(q[1]);o.length&&t(o)}:t;return r&&(${gameMjMatch[3]}.fileTextAsync?await ${gameMjMatch[3]}.fileTextAsync(r,_t,n):${gameMjMatch[3]}.fileText(r,_t,n)),r!==null}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: tcSkillsDetMatch[0],
        replace: tcSkillsDetMatch[6]
          ? `let ${tcSkillsDetMatch[1]}=${tcSkillsDetMatch[2]}();${tcSkillsDetMatch[3]}.replaceChildren(...${tcSkillsDetMatch[1]}?[${tcSkillsDetMatch[4]}]:[],...r.map(${tcSkillsDetMatch[5]}),...${battleStateVar}.party.length>0?[legacyAutoBattleBtn]:[],${tcSkillsDetMatch[6]}),document.body.classList.toggle(\`tc-skilled\`,r.length>0||${tcSkillsDetMatch[1]}||!${tcSkillsDetMatch[6]}.hidden||${battleStateVar}.party.length>0)`
          : `let ${tcSkillsDetMatch[1]}=${tcSkillsDetMatch[2]}();${tcSkillsDetMatch[3]}.replaceChildren(...${tcSkillsDetMatch[1]}?[${tcSkillsDetMatch[4]}]:[],...r.map(${tcSkillsDetMatch[5]}),...${battleStateVar}.party.length>0?[legacyAutoBattleBtn]:[]),document.body.classList.toggle(\`tc-skilled\`,r.length>0||${tcSkillsDetMatch[1]}||${battleStateVar}.party.length>0)`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: fltEditsMatch[0],
        replace: `async function ${fltEditsMatch[1]}(e){let t=${fltEditsMatch[2]}(e);if(!t||!e.cell||!e.walk)return;if(e.stream){await ${fltEditsMatch[3]}(e);return}let n=await ${fltEditsMatch[4]}.load(t).catch(()=>null);if(n?.size&&!${fltEditsMatch[5]}(e,n)){let _rows=[...n.rows.values()];await new Promise(e=>setTimeout(e,0));!${fltEditsMatch[5]}(e,n)&&(${fltEditsMatch[6]}(e,n,_rows),${fltEditsMatch[7]}.set(e,{e:n,n:n.rows.size}))}}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: telemetryIntervalMatch[0],
        replace: `setInterval(()=>{${telemetryIntervalMatch[1]}(),${telemetryIntervalMatch[2]}()},6e4),typeof PerformanceObserver`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: musicPrefetchMatch[0],
        replace: musicPrefetchMatch[0].includes("this.ahead=this.ahead.then")
          ? `ahead=Promise.resolve();prefetch(e,t){${musicPrefetchMatch[1]}||(this.ahead=this.ahead.then(async()=>{for(let n of t){let t=\`\${e}/\${n}\`;!this.buffers.has(t)&&this.songRetry.wait(t)===0&&(await this.ensure(e,n).catch(()=>{}),await new Promise(e=>setTimeout(e,250)))}}))}`
          : `ahead=Promise.resolve();prefetch(e,t){if(!${musicPrefetchMatch[1]})this.ahead=this.ahead.then(async()=>{for(let n of t){let t=\`\${e}/\${n}\`;!this.buffers.has(t)&&this.songRetry.wait(t)===0&&(this.cache(e,n),await new Promise(e=>setTimeout(e,250)))}})}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: uxIndoorMatch[0],
        replace: `if(a){let _b=await ${uxIndoorMatch[1]}(t.key,[a.x,a.z]);return _b&&t.key.startsWith(\`room:\`)?{..._b,indoorAt:[a.x,a.z],name:a.name}:_b}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: noteIndoorMatch[0],
        replace: `${noteIndoorMatch[1]}=e=>e.indoorAt?(e.name?\`\${e.name} is inside this room.\`:\`Inside this room.\`):e.within&&!e.indoors?${noteIndoorMatch[2]}(\`questpin.noteWithin\`,\`The mark is the door of {building}: go inside.\`,{building:e.within}):`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: epicRoomPinMatch[0],
        replace: `p=u?c.place?.startsWith(\`room:\`)&&n.key!==c.place?await ${epicRoomPinMatch[7]}(c.place,u.at):{region:${epicRoomPinMatch[1]}(c.place),at:u.at}:f?c.place?.startsWith(\`room:\`)&&n.key!==c.place?await ${epicRoomPinMatch[7]}(c.place,f):{region:${epicRoomPinMatch[1]}(c.place),at:f}:d?.at&&!d.building?d.place?.startsWith(\`room:\`)&&n.key!==d.place?await ${epicRoomPinMatch[7]}(d.place,d.at):{region:${epicRoomPinMatch[1]}(d.place),at:d.at}:d?.near&&!d\.building?await ${epicRoomPinMatch[2]}(d.place,d.near,n):await ${epicRoomPinMatch[3]}(s.do,e)${epicRoomPinMatch[4] ?? ""},m=!p&&l?await ${epicRoomPinMatch[5]}(l,n,r):null;m&&(a=${epicRoomPinMatch[6]}(i,m));let h=p??m??(c?.at&&!c.building?await ${epicRoomPinMatch[7]}(c.place,c.at):`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: epicRoomPinTailMatch[0],
        replace: `let _rn=c?.place?.startsWith(\`room:\`)&&h?(n.key!==c.place?(!m&&!g&&t.where?{...h,within:c?.building||t.where}:g):(m?.indoorAt?m:{indoorAt:p?.at||c.at,name:d?.name||m?.name||(s.do.type===\`class\`?\`Your opponent\`:void 0)})):(g??(p?null:m));return h?${epicRoomPinTailMatch[1]}(h.region,h.at,a,_rn):null`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: v0eBeaconsMatch[0],
        replace: `roomTarget(_forBeacon=!1){let e=this.h.place();if(!e.startsWith(\`room:\`))return null;let b=this.book(),tk=b.p?.tracked,q=(tk&&b.state(tk)!==\`done\`?tk:b.tracker?.()?.id)??\`\`,ep=q?this.def(q):void 0,ids=[],fb=null;if(ep){let st=b.epics.get(q),sp=st?.stage?ep.steps.find(x=>x.id===st.stage):void 0;if(_forBeacon&&!(sp?.do?.type===\`class\`||sp?.do?.type===\`battle\`))return null;if(sp?.do?.type===\`class\`){let f=this.cls?.quest===q&&this.cls.stage===sp.id?this.foeOf(this.cls):void 0,tid=f===void 0||f===null?sp.do.teacher:!f.startsWith(\`@\`)?f:null;if(tid){ids.push(${daFnMatch[1]}(q,tid),tid);let tr=ep.trainers?.find(x=>x.id===tid);if(tr?.at&&tr.place===e)fb=tr.at}}else if(sp?.do?.type===\`battle\`){let tid=sp.do.trainer;ids.push(${daFnMatch[1]}(q,tid),tid);let tr=ep.trainers?.find(x=>x.id===tid);if(tr?.at&&tr.place===e)fb=tr.at}else if(sp?.do&&\`to\`in sp.do&&sp.do.to)ids.push(sp.do.to)}else if(q){if(_forBeacon)return null;let qp=b.p?.quests?.get(q),d=b.byId.get(q),sp=qp&&!qp.done?d?.steps?.[qp.step]:void 0,to=sp?.do&&\`to\`in sp.do?sp.do.to:null;if(to)ids.push(to)}if(!ids.length)return null;if(_forBeacon&&ids.some(x=>b.mark(x)))return null;for(let i=1;i<${battleStateVar}.count;i++)if(${battleStateVar}.alive[i]&&ids.includes(${npcArrMatch[2]}[i]?.id))return[${battleStateVar}.px[i],${battleStateVar}.pz[i]];if(fb)return fb;let np=${placeVar}?.npcs?.find(x=>ids.includes(x.id));return np?[np.x,np.z]:null}beacons(){let e=this.h.place(),t=[];for(let n of this.gathers.values())if(n.on&&n.place===e)for(let e of this.units(n))e.kind===\`spot\`&&e.at&&!n.done.includes(e.id)&&t.push(e.at);for(let e of this.cluesLeft(${v0eBeaconsMatch[1]}))t.push(e.at);let _rt=this.roomTarget(!0);return _rt&&t.push(_rt),t}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: v0eStepGlintMatch[0],
        replace: `if(this.glintT-=e,this.glintT<=0){this.glintT=1.2;for(let e of this.cluesLeft(${v0eStepGlintMatch[1]}))this.h.glint(e.at[0],e.at[1]);let _rt=this.roomTarget();_rt&&this.h.glint(_rt[0],_rt[1])}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: epicPartRetryMatch[0],
        replace: `case\`part\`:${epicPartRetryMatch[1]}.book.epicPart(e.quest,e.stage,e.part),${epicPartRetryMatch[1]}.book.epicRetry?.(),e.by!==${epicPartRetryMatch[2]}()&&${epicPartRetryMatch[3]}.ui.system(\`\${e.by} found a clue.\`);return;`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: towerMirrorMatch[0],
        replace: `mirror:()=>null,${towerMirrorMatch[3] ?? ""}playsOnline:()=>!1`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: towerWonMatch[0],
        replace: `case ${towerWonMatch[1]}.Won:{let r=e.mult??0,i=this.mirrored?${towerWonMatch[2]}(r):${towerWonMatch[3]}(this.h.progress(),this.at,r),a=this.species(t);${towerWonMatch[4]}(this.h.progress(),this.at,r,a),this.keep(t),this.h.save(),r>=3&&${questHubVar}.book.epics.get(\`kanto-tower-rival\`)?.stage===\`streak\`&&${questHubVar}.book.onEpic?.({op:\`step\`,quest:\`kanto-tower-rival\`,stage:\`streak\`});`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: bossJoinMatch[0],
        replace: `join(e){this.leave(),this.joined=e;let t=this.host.uids(),_xy=this.d?.spec?${vleMatch[1]}(this.d.spec):null;this.host.send({op:\`join\`,id:e,..._xy?{x:_xy[0],z:_xy[1]}:{},...t.length?{u:t}:{}})`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: updaterSpreadMatch[0],
        replace: `,${updaterSpreadMatch[1]}=1500,${updaterSpreadMatch[2]}=${updaterSpreadMatch[2] === "bOe" ? "8e3" : "8e3"},${updaterSpreadMatch[3]}=class{build;host;files;spreadMs;`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: updaterSiteNewerMatch[0],
        replace: `updater=new ${updaterSiteNewerMatch[1]}(${updaterSiteNewerMatch[2]},{siteNewer:()=>fetch(\`/api/stats?fresh=\${Date.now()}\`,{cache:\`no-store\`}).then(r=>r.ok?r.json():null).then(d=>Boolean(d?.version&&d.version!==${updaterSiteNewerMatch[2]})).catch(()=>!1),held:`,
        expected: 1,
      },
      ...(audioListenersMatch ? [{
        asset: "game.js",
        find: audioListenersMatch[0],
        replace: `for(let e of[\`pointerdown\`,\`pointerup\`,\`touchend\`,\`click\`,\`keydown\`])addEventListener(e,()=>{(!navigator.userActivation||navigator.userActivation.isActive||navigator.userActivation.hasBeenActive)&&(${audioListenersMatch[1]}.unlock(),${audioListenersMatch[2]}.unlock(${audioListenersMatch[1]}.context${audioListenersMatch[3] ?? ""}))},{capture:!0,passive:!0});document.addEventListener(\`visibilitychange\`,()=>{!document.hidden&&(${audioListenersMatch[1]}.context&&(!navigator.userActivation||navigator.userActivation.hasBeenActive)&&(${audioListenersMatch[1]}.unlock(),${audioListenersMatch[2]}.unlock(${audioListenersMatch[1]}.context${audioListenersMatch[3] ?? ""}))${audioListenersMatch[4] ?? ""})});`,
        expected: 1,
      }] : []),
      ...(audioVisMatch ? [{
        asset: "game.js",
        find: audioVisMatch[0],
        replace: `${audioVisMatch[1]}()&&document.addEventListener(\`visibilitychange\`,()=>void(document.hidden?e.suspend():(!navigator.userActivation||navigator.userActivation.hasBeenActive)&&e.resume()).catch(()=>{}))`,
        expected: 1,
      }] : []),
      // Gym cap persistence, badge-unlock restoration, and UI "(origLevel)" display
      {
        asset: "game.js",
        find: moveSerializeLevelMatch[0],
        replace: `national:${moveSerializeLevelMatch[1]}.keptKind(e)-2,level:${moveSerializeLevelMatch[1]}.trueLevel(e),exp:${moveSerializeLevelMatch[1]}.exp[e],`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: moveRestoreCondMatch[0],
        replace: `${moveRestoreCondMatch[1]}.setCondition(o,e.cond)}),${moveRestoreCondMatch[1]}.syncCap(),${moveRestoreCondMatch[2]}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: loadRestoreMatch[0],
        replace: `t([\`progress\`],()=>{${loadRestoreMatch[1]}.load(e.progress),${battleStateVar}?.me&&${battleStateVar}.syncCap()})`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: loadFinishK7Match[0],
        replace: `${battleStateVar}?.me&&${battleStateVar}.syncCap(),await ${loadFinishK7Match[1]}(),${loadFinishK7Match[2]}(),${loadFinishK7Match[3]}=${loadFinishK7Match[4]}()}setInterval(`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: d6AttachMatch[0],
        replace: `${d6AttachMatch[1]}.owner[n]=0,${d6AttachMatch[1]}.inBall[n]=1,${d6AttachMatch[1]}.party.splice(Math.min(t,${d6AttachMatch[1]}.party.length),0,n),${d6AttachMatch[1]}.applyCap(n),${d6AttachMatch[2]}.set(n,e.uid,e.how,e),`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: wxAttachMatch[0],
        replace: `${wxAttachMatch[1]}.owner[o]=0,${wxAttachMatch[1]}.party.push(o),${wxAttachMatch[1]}.inBall[o]=1,${wxAttachMatch[1]}.applyCap(o),${wxAttachMatch[2]}.set(o,a.uid,a.how,a),`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: catchCameMatch[0],
        replace: `${catchCameMatch[1]}.came(e.actor,\`caught\`,${catchCameMatch[2]}(${catchCameMatch[3]}.trueLevel(e.actor),e.ball))`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: tickBadgesMatch[0],
        replace: tickBadgesMatch[0].includes("progress.badges.length")
          ? `${tickBadgesMatch[1]}.me.tid=${tickBadgesMatch[2]}(),(()=>{let _b=${tickBadgesMatch[3]}.progress.badges.length;${tickBadgesMatch[1]}.me.badges=_b;if(globalThis.__pfCapBadges===void 0)globalThis.__pfCapBadges=_b;let _c=${tickBadgesMatch[1]}.syncCap();if(_b!==globalThis.__pfCapBadges){let _p=globalThis.__pfCapBadges;globalThis.__pfCapBadges=_b;let _cap=${tickBadgesMatch[1]}.gymCap(_b);if(_b>_p){${loadFinishK7Match[2]}(),${menusVar}.which&&${menusVar}.refresh(),${noticeFn}(${i18nFn}(_cap>=100?\`main.gymCapMax\`:\`main.gymCapUp\`,_cap>=100?\`All Gym caps cleared! Pokémon can now level up to Lv 100.\`:\`Gym cap raised to Lv {cap}! Party levels restored up to Lv {cap}.\`,{cap:_cap}))}else _c.length&&${loadFinishK7Match[2]}()}else _c.length&&${loadFinishK7Match[2]}()})();`
          : `${tickBadgesMatch[1]},(()=>{let _w=${tickBadgesMatch[2]},_b=_w.me.badges,_lg=_w.league??\`\`,_m=globalThis.__pfCapBadges&&typeof globalThis.__pfCapBadges===\`object\`?globalThis.__pfCapBadges:(globalThis.__pfCapBadges={});if(_m[_lg]===void 0)_m[_lg]=_b;let _c=_w.syncCap();if(_b!==_m[_lg]){let _p=_m[_lg];_m[_lg]=_b;let _cap=_w.gymCap(_b);if(_b>_p){${loadFinishK7Match[2]}(),${menusVar}.which&&${menusVar}.refresh(),${noticeFn}(${i18nFn}(_cap>=100?\`main.gymCapMax\`:\`main.gymCapUp\`,_cap>=100?\`All Gym caps cleared! Pokémon can now level up to Lv 100.\`:\`Gym cap raised to Lv {cap}! Party levels restored up to Lv {cap}.\`,{cap:_cap}))}else _c.length&&${loadFinishK7Match[2]}()}else _c.length&&${loadFinishK7Match[2]}()})();`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: partyExpFracMatch[0],
        replace: `[o,s]=e.expRange(n),c=s>o?Math.min(1,Math.max(0,(e.exp[n]-o)/(s-o))):1,`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: partySummaryLvMatch[0],
        replace: `\${${partySummaryLvMatch[1]}(\`menus.lv\`,\`Lv {n}\`,{n:e.origLevel?.[n]>e.level[n]?\`\${e.level[n]} (\${e.origLevel[n]})\`:e.level[n]})}`,
        expected: 2,
      },
      {
        asset: "game.js",
        find: partySummaryExpMatch[0],
        replace: `\${e.level[n]>=100?${partySummaryExpMatch[1]}(\`menus.max\`,\`max\`):e.origLevel?.[n]>e.level[n]||e.capForActor?.(n)<100&&e.level[n]>=e.capForActor(n)&&Math.ceil(s-e.exp[n])<=1?${partySummaryExpMatch[1]}(\`menus.cap\`,\`cap (Lv {n})\`,{n:e.capForActor(n)}):${partySummaryExpMatch[1]}(\`menus.toNext\`,\`{n} to next\`,{n:Math.ceil(s-e.exp[n])})}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: pokeboxClassHeadMatch[0],
        replace: `gymCap(){return this.h.gymCap?.()??100}effLv(e){return e&&e.egg===void 0?Math.min(e.level,this.gymCap()):e?.level??1}lvStr(e){let t=this.effLv(e);return e&&e.egg===void 0&&e.level>t?\`\${t} (\${e.level})\`:\`\${t}\`}statsOf(e){return this.h.stats(e.national,this.effLv(e),${pokeboxClassHeadMatch[1]}(e),${pokeboxClassHeadMatch[2]}(e),${pokeboxClassHeadMatch[3]}(e),${pokeboxClassHeadMatch[4]}(e))}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: pokeboxAvgLvMatch[0],
        replace: `partyBanner(e){let t=e.length?Math.round(e.reduce((e,t)=>e+this.effLv(t),0)/e.length):0,`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: pokeboxCardLvMatch[0],
        replace: pokeboxCardLvMatch[0].replace("{n:e.level}", "{n:this.lvStr(e)}"),
        expected: 1,
      },
      {
        asset: "game.js",
        find: pokeboxGridLvMatch[0],
        replace: pokeboxGridLvMatch[0].replace("{n:e.level}", "{n:this.lvStr(e)}"),
        expected: 1,
      },
      {
        asset: "game.js",
        find: pokeboxDetailLvMatch[0],
        replace: pokeboxDetailLvMatch[0].replace("{n:e.level}", "{n:this.lvStr(e)}"),
        expected: 1,
      },
      {
        asset: "game.js",
        find: pokeboxSpecialPicMatch[0],
        replace: pokeboxSpecialPicReplacement,
        expected: 1,
      },
      {
        asset: "game.js",
        find: pokeboxPartyTagsMatch[0],
        replace: pokeboxPartyTagsMatch[0] + '${this.specialMarks(e)}',
        expected: 1,
      },
      {
        asset: "game.js",
        find: pokeboxInspectorSubMatch[0],
        replace: pokeboxInspectorSubMatch[0] + '${(()=>{let _m=this.specialMarks(e);return _m?`<div class="pkb-tags" style="margin-top:3px">${_m}</div>`:``})()}',
        expected: 1,
      },
      {
        asset: "game.js",
        find: pokeboxCellDotMatch[0],
        replace: pokeboxCellDotReplacement,
        expected: 1,
      },
      {
        asset: "game.js",
        find: pokeboxSlotLvMatch[0],
        replace: pokeboxSlotLvMatch[0].replace(/level:([\w$]+)\.level/, "level:this.lvStr($1)"),
        expected: 1,
      },
      {
        asset: "game.js",
        find: pokeboxSwapLvMatch[0],
        replace: pokeboxSwapLvMatch[0].replace("{n:e.level}", "{n:this.lvStr(e)}"),
        expected: 1,
      },
      {
        asset: "game.js",
        find: pokeboxHostIctMatch[0],
        replace: `var ${pokeboxHostIctMatch[1]}={gymCap:()=>${battleStateVar}.gymCap(${questHubVar}.progress.badges.length),nextGymCap:()=>${battleStateVar}.gymCap(${questHubVar}.progress.badges.length+1),species:e=>${pokeboxHostIctMatch[2]}(e),types:e=>${pokeboxHostIctMatch[3]}.types.get(e)??[],eggGroups:`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: pokeboxViewerQctMatch[0],
        replace: `${pokeboxViewerQctMatch[0]}gymCap:()=>100,nextGymCap:()=>100,`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: partyCrownNoteMatch[0],
        replace: `\${!e.breed.isEgg(n)&&e.capForActor&&(e.origLevel?.[n]>e.level[n]||(e.capForActor(n)<100&&e.level[n]>=e.capForActor(n)))?\`<p class="crownnote">\${${partyCrownNoteMatch[2]}((()=>{let _c=e.capForActor(n),_nx=e.gymCap?.((e.me?.badges??0)+1)??100;return e.origLevel?.[n]>e.level[n]?${partySummaryExpMatch[1]}(\`menus.capOverNote\`,\`Level capped at Lv {cap} (true: Lv {orig}) by your Gym badge limit. Defeat 1 more Gym Leader to unlock Lv {next} and restore its level.\`,{cap:_c,orig:e.origLevel[n],next:_nx}):${partySummaryExpMatch[1]}(\`menus.capAtNote\`,\`Reached your current Gym Leader level cap (Lv {cap}). Defeat 1 more Gym Leader to raise the cap to Lv {next}.\`,{cap:_c,next:_nx})})())}</p>\`:\`\`}${partyCrownNoteMatch[0]}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: pokeboxHeldMatch[0],
        replace: `${pokeboxHeldMatch[0]}\${e.egg===void 0&&this.gymCap()<100&&e.level>=this.gymCap()?\`<div style="margin-top:6px;padding:5px 9px;border-radius:9px;background:#efe6cf;color:#4a3912;font-size:11.5px;line-height:1.35">\${${pokeboxHeldMatch[1]}((()=>{let _c=this.gymCap(),_nx=this.h.nextGymCap?.()??100;return e.level>this.effLv(e)?${pokeboxHeldMatch[2]}(\`menus.capOverNote\`,\`Level capped at Lv {cap} (true: Lv {orig}) by your Gym badge limit. Defeat 1 more Gym Leader to unlock Lv {next} and restore its level.\`,{cap:_c,orig:e.level,next:_nx}):${pokeboxHeldMatch[2]}(\`menus.capAtNote\`,\`Reached your current Gym Leader level cap (Lv {cap}). Defeat 1 more Gym Leader to raise the cap to Lv {next}.\`,{cap:_c,next:_nx})})())}</div>\`:\`\`}`,
        expected: 1,
      },
      {
        asset: "authoredworld.js",
        find: awHudLvMatch[0],
        replace: `<span class="lv"><small>\${${awHudLvMatch[1]}(\`hud.lv\`,\`Lv\`)}</small>\${t.level[n]}\${t.origLevel?.[n]>t.level[n]?\` (\${t.origLevel[n]})\`:\`\`}</span>`,
        expected: 1,
      },
      {
        asset: "authoredworld.js",
        find: awCardL8Match[0],
        replace: `${awCardL8Match[0]}...n.origLevel?.[t]>n.level[t]?{origLevel:n.origLevel[t]}:{},`,
        expected: 1,
      },
      {
        asset: "authoredworld.js",
        find: awCardKreMatch[0],
        replace: `function ${awCardKreMatch[1]}(e,t,n,r){let i=e.world(),a=e.species?.(t)??\`\`,_c=i?.gymCap?Math.min(n,i.gymCap(i.me?.badges??0)):n;return{dex:t,name:r.nick||a,species:a,level:_c,...n>_c?{origLevel:n}:{},shiny:!!r.shiny,...r.crystal?{crystal:!0}:{},gender:r.gender??0,nature:${awCardKreMatch[2]}[r.nature]?.name??\`\`,ability:i.abil.idFor(t,r.abil??-1,r.nature),types:[...new Set(i.speciesTypes.get(t)??[])],stats:${awCardKreMatch[3]}(i,i.speciesStats(t),_c,`,
        expected: 1,
      },
      {
        asset: "authoredworld.js",
        find: awCardHeaderZ8Match[0],
        replace: `<span class="lv"><small>\${${awCardHeaderZ8Match[1]}(\`hud.lv\`,\`Lv\`)}</small>\${t.level}\${t.origLevel>t.level?\` (\${t.origLevel})\`:\`\`}</span>`,
        expected: 1,
      },
      {
        asset: "authoredworld.js",
        find: awPopExpMatch[0],
        replace: `[u,d]=n.expRange(t),f=d>u?Math.min(1,Math.max(0,(n.exp[t]-u)/(d-u))):1;`,
        expected: 1,
      },
      {
        asset: "authoredworld.js",
        find: awPopExpTextMatch[0],
        replace: `\${i>=100?${awPopExpTextMatch[1]}(\`hud.max\`,\`max\`):n.origLevel?.[t]>i||n.capForActor?.(t)<100&&i>=n.capForActor(t)&&Math.ceil(d-n.exp[t])<=1?${awPopExpTextMatch[1]}(\`hud.cap\`,\`cap\`):${awPopExpTextMatch[1]}(\`hud.toNext\`,\`{n} to next\`,{n:Math.ceil(d-n.exp[t])})}`,
        expected: 1,
      },
      {
        asset: "authoredworld.js",
        find: awTierMarkMatch[0],
        replace: awTierMarkReplacement,
        expected: 1,
      },
      {
        asset: "authoredworld.js",
        find: awGradesMatch[0],
        replace: `\${!n.breed?.isEgg(t)&&n.capForActor&&(n.origLevel?.[t]>i||(n.capForActor(t)<100&&i>=n.capForActor(t)))?\`<div class="pf-cap-hint" style="grid-column:1/-1;margin:5px 0 2px;padding:6px 10px;border-radius:8px;background:rgba(217,165,32,.14);border:1px solid rgba(217,165,32,.32);font-size:11.5px;line-height:1.35">\${(()=>{let _c=n.capForActor(t),_nx=n.gymCap?.((n.me?.badges??0)+1)??100;return n.origLevel?.[t]>i?${awPopExpTextMatch[1]}(\`hud.capOverNote\`,\`Gym badge cap: Lv {cap} (true Lv {orig}) · Beat 1 Gym Leader → Lv {next}\`,{cap:_c,orig:n.origLevel[t],next:_nx}):${awPopExpTextMatch[1]}(\`hud.capAtNote\`,\`At Gym cap (Lv {cap}) · Beat 1 Gym Leader to unlock Lv {next}\`,{cap:_c,next:_nx})})()}</div>\`:\`\`}${awGradesMatch[0]}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: artClearPortalMatch[0],
        replace: `let ${artClearPortalMatch[1]}=${artClearPortalMatch[2]}(${artClearPortalMatch[0].includes("(e,t)") ? "e,t" : "t,n"});if(!${artClearPortalMatch[1]}){${artClearPortalMatch[3]}=!0,${artClearPortalMatch[4]}=null,globalThis.__pfLiftWait=null;return}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: artLiftBlockMatch[0],
        replace: (() => {
          const [, b0V, rV, ileV, S0V, moveV, h0V, underV, oV, qV, placeV, agV, wvV, bieV, pitV, ertV, trtV] = artLiftBlockMatch;
          const xyArgs = artLiftBlockMatch[0].includes(",e,t,") ? "e,t" : "t,n";
          const iProp = artLiftBlockMatch[0].includes(",r=r.lifts") || artLiftBlockMatch[0].includes(",r=i.lifts") ? "r" : "i";
          return `let _lw=${rV}.kind===\`lift\`&&!${qV}&&globalThis.__pfLiftWait===${rV};if(${rV}.kind===\`lift\`&&!${qV}&&${rV}.lifts?.length){let _lc=${rV}.stop===void 0?${placeV}.key:${rV}.toMap,_ls=${agV}(_lc,${wvV}()),_ln=${rV}.stop??_ls.stop;(_ln<0||!${bieV}(_ls,_ln))&&(globalThis.__pfLiftWait=${rV},_lw=!0)}if(!(${b0V}(${rV})?!${ileV}(${S0V}(),${rV},${xyArgs},${moveV}.moveX,${moveV}.moveY,${h0V})||!${h0V}&&${underV}:!${h0V}&&!${oV}&&!_lw)){if(${rV}.kind===\`lift\`){if(${qV}||!${rV}.lifts?.length){${h0V}=!1,globalThis.__pfLiftWait=null;return}let e=${rV}.stop===void 0?${placeV}.key:${rV}.toMap,t=${agV}(e,${wvV}()),n=${rV}.stop??t.stop,${iProp}=${rV}.lifts[n];if(n>=0&&${bieV}(t,n)&&(${h0V}||${oV}||globalThis.__pfLiftWait===${rV})){globalThis.__pfLiftWait=null;let t=${rV}.stop===void 0?${iProp}?{...${rV},toMap:${iProp}.toMap,toX:${iProp}.toX,toZ:${iProp}.toZ}:null:${rV};t&&${pitV}({...t,kind:\`stairs\`}).then(()=>{${rV}.stop!==void 0&&${placeV}.key===e&&${ertV}(e)});return}if(!${h0V})return;if(${h0V}=!1,${rV}.stop===void 0){${ertV}(e);return}globalThis.__pfLiftWait=${rV},${trtV}(e,${rV}.stop)`;
        })(),
        expected: 1,
      },
      // 1-minute local cloud-save cadence + synchronous pagehide keepLast flush
      {
        asset: "game.js",
        find: saveCadenceMatch[0],
        replace: `${saveCadenceMatch[1]}=9e5,${saveCadenceMatch[2]}=6e4,${saveCadenceMatch[3]}=6e4,${saveCadenceMatch[4]}=3e4,${saveCadenceMatch[5]}=15e3,`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: flushIntervalMatch[0],
        replace: `(\`pagehide\`,()=>{}),setInterval(()=>this.flushSaves(!1),3e4))`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: saveSyncFlushMatch[0],
        replace: `${saveSyncFlushMatch[1]}.progress=a,${saveSyncFlushMatch[1]}.pos=s,${saveSyncFlushMatch[1]}.region=o.region,${saveSyncFlushMatch[1]}.posAt=c,${saveSyncFlushMatch[4]}.saveChanged(${saveSyncFlushMatch[5]},u,a),await ${saveSyncFlushMatch[2]}(${saveSyncFlushMatch[3]},u)}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: pagehideSaveMatch[0],
        replace: `addEventListener(\`pagehide\`,()=>{${pagehideSaveMatch[1]}(\`full\`);for(let _e of ${pagehideSaveMatch[2]}.dirty)${pagehideSaveMatch[2]}.keepLast(_e),${pagehideSaveMatch[2]}.push(_e,!0,!0)}),document.addEventListener(\`visibilitychange\`,()=>{document.hidden&&${pagehideSaveMatch[1]}().then(()=>${pagehideSaveMatch[2]}.flushSaves(!0))})`,
        expected: 1,
      },
      // Faster elevator travel (800ms/floor matching server), server-ack fallback, and live floor readout while waiting
      {
        asset: "names.js",
        find: liftSpeedMatch[0],
        replace: `var ${liftSpeedMatch[1]}={from:0,t0:0,stops:[]},${liftSpeedMatch[2]}=800,${liftSpeedMatch[3]}=4e3,${liftSpeedMatch[4]}=400;`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: liftStateAckMatch[0],
        replace: `${liftStateAckMatch[1]}=new Map,${liftStateAckMatch[2]}=(e,t)=>{${liftStateAckMatch[1]}.set(e,t),(globalThis.__pfLiftAckAt??=new Map).set(e,Date.now())},${liftStateAckMatch[3]}=(e,t,n)=>{${liftStateAckMatch[1]}.set(e,${liftStateAckMatch[4]}(${liftStateAckMatch[1]}.get(e)??${liftStateAckMatch[5]},t,n))}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: liftCallZ1Match[0],
        replace: `function ${liftCallZ1Match[1]}(e,t){let _r=Date.now();if(${liftCallZ1Match[2]}.liftCall(e,t)){setTimeout(()=>{(globalThis.__pfLiftAckAt?.get(e)??0)<_r&&${liftCallZ1Match[3]}(e,t,${liftCallZ1Match[4]}())},500)}else ${liftCallZ1Match[3]}(e,t,${liftCallZ1Match[4]}())}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: liftWaitBannerMatch[0],
        replace: `r.stop!==void 0){let e=a.stop===r.stop?a.doors:0;this.nearest(r)?.set(e),o&&e>0&&!(o.stop===r.stop&&o.doors>0)&&(this.host.play(${liftWaitBannerMatch[1]}.chime,{x:r.x,z:r.z}),this.host.play(${liftWaitBannerMatch[1]}.doors,{x:r.x,z:r.z}));if(globalThis.__pfLiftWait===r&&a.moving){let s=Math.max(0,Math.min(r.lifts.length-1,Math.round(a.pos)));n=\`Elevator · \${r.lifts[s].label.split(\` \`)[0]}\${a.dir>0?\` ▲\`:\` ▼\`} → \${r.lifts[r.stop]?.label.split(\` \`)[0]??\`\`}\`}continue}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: battlePickSendMatch[0],
        replace: (() => {
          const [, wVar, xwFn, jwFn, netVar, pwVar, tetFn, cuVar, fuVar, buFn] = battlePickSendMatch;
          const [, , djFn, jFn, aFn] = battleDuelDeniedMatch;
          return `e>=0&&${wVar}.inBall[e]&&${xwFn}()&&!${wVar}.staging?(${wVar}.party.some(${jwFn})?((!${netVar}.fight||${netVar}.fight.allowed(e))&&(${pwVar}=e),${tetFn}(e)):${netVar}.fight&&!${netVar}.fight.allowed(e)?(${djFn}(null),${jFn}(${aFn}(\`main.notInYourTeam\`,\`Not in your team for this duel\`),${wVar}.px[0],${wVar}.py[0]+${wVar}.air[0]+1.8,${wVar}.pz[0],\`weak\`)):(${pwVar}=e,${cuVar}&&${buFn}(!1))):e>=0&&${wVar}.inBall[e]?t&&!(${cuVar}&&${fuVar}===e)?${buFn}(!0,e):!t&&${cuVar}&&${buFn}(!1):${cuVar}&&${fuVar}>=0&&${buFn}(!1)`;
        })(),
        expected: 1,
      },
      {
        asset: "game.js",
        find: battleRecallFallbackMatch[0],
        replace: (() => {
          const [, sV, tqV, validFn, wV, cV, clearFn, iV, sendFn, aV] = battleRecallFallbackMatch;
          const selV = battleSelectedMatch[1];
          return `let ${sV}=${tqV}&&${validFn}(${tqV}.a)&&${wV}.inBall[${tqV}.a]?${tqV}:null,${cV}=${tqV}?{x:${tqV}.x,z:${tqV}.z}:void 0;${clearFn}(),${iV}>=0?${sendFn}(${iV},${cV}):${selV}!==void 0&&${validFn}(${selV})&&${wV}.inBall[${selV}]?${sendFn}(${selV},${cV}):${sV}?${sendFn}(${sV}.a,${sV}):${sendFn}(${aV})`;
        })(),
        expected: 1,
      },
      {
        asset: "game.js",
        find: phoneBoatsGoMatch[0],
        replace: `((e===\`bank\`||e===\`daycare\`||e===\`rent\`||e===\`settings\`||e===\`wallpaper\`||e===\`worldchat\`||e===\`weather\`||e===\`boats\`)&&(this.screen=e,`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: worldLetterCaseMatch[0],
        replace: `case\`mail\`:this.claim(e.n);return;case\`letter\`:e.tr?this.host.translated?.(e.tr):this.fetchLetters();return;`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: fetchLettersReadyMatch[0],
        replace: `async fetchLetters(){if(!this.session||!this.host.ready())return;`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: phoneLetterDedupMatch[0],
        replace: phoneLetterDedupMatch[0].replace("else this.write(", "else if(r||!this.log.some(x=>!x.me&&x.who===c&&x.text===n&&x.irl===o))this.write("),
        expected: 1,
      },
    ],
  };

  manifest.patches = manifest.patches.filter((patch) => patch.find.length > 0 && (!patch.find.includes("quests.epicsNeedServer") || quests.includes(patch.find)));
  fs.writeFileSync(modJsonPath, JSON.stringify(manifest, null, "\t") + "\n", "utf8");
  return { patches: manifest.patches.length, grantAsset };
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const result = await buildLegacyClientFeaturesMod();
  console.log(`Prepared legacy-client-features mod (${result.patches} patches, grant in ${result.grantAsset}).`);
}
