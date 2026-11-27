import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export function buildLegacyClientFeaturesMod(projectRoot = process.cwd()) {
  const assetsDir = path.join(projectRoot, "assets");
  const gamePath = path.join(assetsDir, "game.js");
  const wsPath = path.join(assetsDir, "wallstyles.js");
  const awPath = path.join(assetsDir, "authoredworld.js");
  const namesPath = path.join(assetsDir, "names.js");
  const modJsonPath = path.join(projectRoot, "mods", "legacy-client-features", "mod.json");

  const game = fs.readFileSync(gamePath, "utf8");
  const ws = fs.readFileSync(wsPath, "utf8");
  const aw = fs.readFileSync(awPath, "utf8");
  const names = fs.readFileSync(namesPath, "utf8");

  const showFpsMatch = ws.match(/showFps:\{section:`video`,label:([\w$]+)\(`settings\.showFpsPing`,`Show FPS and ping`\),kind:`bool`,def:!1\},cameraShake:/);
  const ogMatch = ws.match(/function ([\w$]+)\(e,t,n,r=!1\)\{let i=\[\];if\(!n\)return i;for\(let\[a,o\]of Object\.entries\(n\.items\?\?\{\}\)\)([\w$]+)\(a\)&&o&&\(r\|\|t\.add\(a,o\),i\.push\(\{kind:`item`,item:a,n:o\}\),a===`pokedex`&&e\.set\(`item\.pokedex`\)\);if\(n\.money\)\{let t=([\w$]+)\(n\.money,([\w$]+)\);r\|\|e\.pay\(t\),i\.push\(\{kind:`money`,n:t\}\)\}/);
  const questGiveMatch = ws.match(/n\.kind===`pokemon`&&!o&&this\.give\(\{national:n\.national,level:n\.level\}\)/);
  const wsAgainMatch = ws.match(/again\(e,t\)\{let n=this\.byId\.get\(e\)\?\.repeat,r=Math\.floor\(Date\.now\(\)\/864e5\);return!n\|\|n===`once`\|\|t\.real===void 0\?!1:n===`daily`\?t\.real<r:Math\.floor\(\(t\.real\+3\)\/7\)<Math\.floor\(\(r\+3\)\/7\)\}/);
  const wsMarkWhereMatch = ws.match(/for\(let\{d:t\}of this\.offersFor\(e,!0\)\)if\(!([\w$]+)\(t\)\|\|!this\.needs\(t\)\.some\(e=>!e\.ok\)\)return\{kind:`!`,epic:\1\(t\)\};return null/);
  const wsBagAddMatch = ws.match(/add\(e,t=1\)\{t>0&&\(this\.counts\.set\(e,this\.real\(e\)\+t\),([\w$]+)\.note\(\{k:`item`,id:e,d:t,why:`game`\}\)\)\}/);
  const awFacesMatch = aw.match(/faces=\[0,1,2,3\]\.map\(\(\)=>new ([\w$]+)\(512,512\)\)/);
  const awBelowMatch = aw.match(/below=new ([\w$]+)\(768,768\)/);
  const awFilterMatch = aw.match(/for\(let e of\[this\.pane\.texture,this\.below\.texture,\.\.\.this\.faces\.map\(e=>e\.texture\)\]\)e\.magFilter=([\w$]+)/);
  const awSkyMatsMatch = aw.match(/belowMaterial=new ([\w$]+)\(\{map:this\.below\.texture,depthWrite:!1,fog:!1\}\);skyMaterials=this\.faces\.map\(e=>new \1\(\{map:e\.texture,depthWrite:!1,fog:!1\}\)\)/);
  const awJyMatch = aw.match(/function ([\w$]+)\(e,t\)\{let n=new ([\w$]+)\(\{map:e\}\);return n\.onBeforeCompile=/);
  const awBasketRenderMatch = aw.match(/let d=t\?Math\.max\(0,this\.eyeY-r\):0,f=t\?d\*7:0,p=t\?2\*Math\.atan\(1\/[\w$]+\)\*180\/[\w$]+:90;this\.camB\.fov!==p&&\(this\.camB\.fov=p,this\.camB\.updateProjectionMatrix\(\)\),this\.camB\.position\.set\(i\.x,this\.eyeY\+f,i\.z\),this\.camB\.up\.set\(Math\.cos\(this\.eyeA\),0,Math\.sin\(this\.eyeA\)\),this\.camB\.lookAt\(i\.x,this\.eyeY-10,i\.z\),this\.h\.outside\(this\.below,this\.camB,a,i\.x,i\.z,this\.extra\)\}else this\.plan&&this\.throughPanes\(this\.plan,i\.x,l-([\w$]+),i\.z,u,d,a\);if\(this\.flip\+\+,this\.hasDeck\)/);

  const battleMatch = game.match(/function ([\w$]+)\(\)\{let e=!!B\.formal\?\.duel;/);
  const missingPre = Object.entries({
    showFpsMatch,
    ogMatch,
    questGiveMatch,
    wsAgainMatch,
    wsMarkWhereMatch,
    wsBagAddMatch,
    awFacesMatch,
    awBelowMatch,
    awFilterMatch,
    awSkyMatsMatch,
    awJyMatch,
    awBasketRenderMatch,
    battleMatch,
  }).filter(([, v]) => !v).map(([k]) => k);
  if (missingPre.length) {
    throw new Error(`Could not detect wallstyles, authoredworld, or battle anchors for legacy-client-features: ${missingPre.join(", ")}`);
  }

  const labelFn = showFpsMatch[1];
  const [ogFull, ogFn, itemValidFn, clampFn, maxMoneyVar] = ogMatch;
  const battleFn = battleMatch[1];

  const renderCallMatch = game.match(new RegExp(`([\\w$]+\\(\\),${battleFn.replace(/\$/g, "\\$")}\\(\\),[\\w$]+\\(\\),[\\w$]+\\(\\),)`));
  const healMatch = game.match(/:K\.meansOnline\(\)\?[\w$]+>0\?setTimeout\(\(\)=>[\w$]+\([^)]+\),\d+\):([\w$]+)\?\.\(`Not now`\):\(B\.healParty\(\),\1\?\.\(null\)\)/);
  const spawnOfMatch = game.match(/let n=([\w$]+),r=n\?\.spawnOf\.get/);
  const vecCamMatch = game.match(/return ([\w$]+)\.copy\(e\)\.project\(([\w$]+)\),\1\.z>1\?/);
  const pickupItemMatch = game.match(/function [\w$]+\(e,t=0\)\{let n=([\w$]+)\.items\[e\],r=[\w$]+\(n\?\.item\?\?``\)\|\|!!n&&[\w$]+\.has\([\w$]+\(z\.region\?\?``,n\.id\)\);if\([\w$]+\.ask\(\{op:r\?`mine`:`take`,id:\1\.items\[e\]\.id\}\)\)return;if\(K\.meansOnline\(\)\)/);
  const chestItemMatch = game.match(/function [\w$]+\(e,t,n,r\)\{if\(e\.item\)\{if\(([\w$]+)\(e\.item\)&&!K\.meansOnline\(\)\)/);
  const catchItemMatch = game.match(/else if\(e\.type===[\w$]+\.Catch&&e\.item!==void 0&&([\w$]+)\(e\.item\)\)!K\.fights\.live&&!K\.meansOnline\(\)&&U\.add\(e\.item\)/);
  const fetchBallMatch = game.match(/e\.ball&&([\w$]+)\(e\.ball\)\)\{let t=B\.abil\.fetcher\(\);t>=0&&\(!K\.fights\.live&&!K\.meansOnline\(\)&&U\.add\(e\.ball\)/);
  const ballThrowMatch = game.match(/if\(([\w$]+)\(\)&&t\?\.id!==`snagBall`\)return ([\w$]+)\(\),null;/);
  const ballWheelMatch = game.match(/if\(([\w$]+)&&([\w$]+)<0&&!\(e\.ctrlKey\|\|e\.metaKey\)\)\{let n=performance\.now\(\),r=n-([\w$]+)>([\w$]+);if\(\3=n,r\)\{([\w$]+)=0,([\w$]+)\(Math\.sign\(t\)\);return\}for\(\5\+=e\.deltaMode\?t\*33:t;Math\.abs\(\5\)>=([\w$]+);\)\{let e=Math\.sign\(\5\);\5-=e\*\7,\6\(e\)\}return\}/);
  const ballIconMatch = game.match(/\(e\?\.id\?\?``\)!==([\w$]+)\)\{let t=\1=e\?\.id\?\?``,n=e\?k\(e\.id\)\.hg\?\?k\(e\.id\)\.icon:void 0;n\?([\w$]+)\(([\w$]+),n\)\.then\(e=>\{\1===t&&([\w$]+)\(e\)\}\):\4\(null\)\}/);
  const useItemMatch = game.match(/function [\w$]+\(e,t\)\{let n=k\(e\);if\(([\w$]+)\(\)\)([\w$]+)\(\);else if\(!B\.bagUsable\(\)&&n\.teach===void 0\)/);
  const takeHeldMatch = game.match(/:\(K\.meansOnline\(\)\|\|U\.add\(t,1\),null\)/);
  const giftMonMatch = game.match(/function [\w$]+\(e\)\{if\(K\.meansOnline\(\)\)console\.warn\(`gift #/);
  const catchDropsMatch = game.match(/!r&&!K\.meansOnline\(\)&&([\w$]+)\(t,e\.actor===void 0\?0:B\.tier\[e\.actor\]\)/);
  const koDropsMatch = game.match(/e\.actor!==void 0&&(?:![\w$]+&&)*!B\.serverWild\[e\.actor\]&&!K\.meansOnline\(\)&&([\w$]+)\(e\.actor\)/);
  const coinsPayMatch = game.match(/e\.power===([\w$]+)\.Coins&&t&&!K\.meansOnline\(\)&&Z\.progress\.pay/);
  const foragePartyMatch = game.match(/B\.forageServed=[\w$]+\(\),B\.partyServed=K\.fights\.on\|\|K\.meansOnline\(\)/);
  const campfireWarmMatch = game.match(/warm:\(\)=>K\.fights\.on\?\(K\.fights\.heal\(([\w$]+)\.Fire,1\),!0\):K\.meansOnline\(\)/);
  const cookMatch = game.match(/new ([\w$]+)\(\{menus:W,online:([\w$]+),away:([\w$]+),myId:\(\)=>K\.you/);
  const catchOddsMatch = game.match(/if\(K\.meansOnline\(\)\)\{let e=K\.fights\.odds\(r,n\.id\);return e\?[\w$]+\(e,n\.name\):\[M\(`main\.catchOddsWait`/);
  const evolveWaitMatch = game.match(/else if\(!\(t\.t>=5\.5&&([\w$]+)\(\)\)&&t\.t>=5\.5\)/);
  const myHealMatch = healMatch; // same anchor - reuse healMatch (leads with ':')
  const questRestMatch = game.match(/K\.meansOnline\(\)\?([\w$]+)\(\):\(B\.healParty\(\),B\.bond\.rest\(\)\)/);
  const wardrobeInitMatch = game.match(/if\(!\(t\.has\(`wardrobe\.v2`\)\|\|K\.meansOnline\(\)\)\)/);
  const momSuppliesMatch = game.match(/async function [\w$]+\(e,t\)\{let n=Object\.entries\(([\w$]+)\(e\)\);if\(K\.meansOnline\(\)\|\|([\w$]+)\(\)\)/);
  const moveRemindMatch = game.match(/remind:\(e,t,n,r\)=>([\w$]+)\(\)\?`away`:K\.fights\.on\?\(K\.fights\.remind\(e,t,n,r\),!0\):!1/);
  const tradeEvoMatch = game.match(/ask:\(e,t\)=>([\w$]+)\(\)\?`away`:K\.fights\.on\?\(K\.fights\.trade\(e,t\),!0\):!1/);
  const edgesTakeMatch = game.match(/take:\(e,t,n,r,i\)=>K\.meansOnline\(\)\?([\w$]+)\(\)\?\(([\w$]+)\(\),!0\):\(K\.fights\.edge/);
  const serverDecidesMatch = game.match(/B\.serverDecides=K\.playsOnline\(\),([\w$]+\(performance\.now\(\)\),B\.breed\.remote=B\.serverDecides\|\|K\.inChannel\(\))/);
  const supBtnMatch = game.match(/n\.hidden=e\.supporter\(\);let i=document\.getElementById\(`fpsmeter`\)/);
  const supTabMatch = game.match(/,P\.addTab\(`supporter`,\(\)=>M\(`supporter\.title`,`Supporter`\),e=>\{[\w$]+\?\.\(\),[\w$]+=[\w$]+\(e,K,[\w$]+,\(\)=>[\w$]+\([\w$]+,`card`\)\)\},\(\)=>\{[\w$]+\?\.\(\),[\w$]+=null\}\)/);
  const qmarkPalMatch = game.match(/([\w$]+)=\{gold:\{k:`#2b2433`,h:`#fff4b8`,f:`#ffd23c`,s:`#d8901c`\},epic:\{k:`#2a1018`,h:`#ffc08a`,f:`#ff6a2a`,s:`#b02a1a`\}\},([\w$]+)=new Map;function ([\w$]+)\(e,t\)\{let n=`\$\{e\}\$\{t\?`e`:`g`\}`/);
  const qmarkPlaceMatch = game.match(/if\(!a\|\|a\.kind!==t\.kind\|\|a\.epic!==t\.epic\)\{a\?\.el\.remove\(\);let n=document\.createElement\(`div`\);n\.className=`qmark\$\{t\.epic\?` epic`:``\}`,n\.style\.backgroundImage=`url\(\$\{([\w$]+)\(t\.kind,t\.epic\)\}\)\$\{t\.epic\?`, radial-gradient\(closest-side, rgba\(255, 96, 32, 0\.6\), rgba\(255, 96, 32, 0\)\)`:``\}`,n\.style\.width=`\$\{([\w$]+)\[t\.kind\]\[0\]\.length\*([\w$]+)\}px`,n\.style\.height=`\$\{\(\2\[t\.kind\]\.length\+1\)\*\3\}px`,this\.layer\.appendChild\(n\),this\.shown\.set\(e,a=\{el:n,kind:t\.kind,epic:t\.epic,/);
  const o1eMatch = game.match(/function ([\w$]+)\(\)\{([\w$]+\(\),[\w$]+\(\),)([\w$]+)\.ensureFamily\(B\.party\.length>0\)/);
  const npcLookupMatch = game.match(/\(await ([\w$]+)\(\)\)\.get\(n\),i=r\?void 0:\(await ([\w$]+)\(\)\)\.get\(n\),a=r\?\.region\?\?i\?\.region,o=a\?await ([\w$]+)\(a\):null,s=i&&o\?\.buildings\?\.find\(e=>e\.name===i\.house\),c=s&&([\w$]+)\(s\)/);
  const mapObjMatch = game.match(/([\w$]+)\.clearMarkers\(`quest`\)/);
  const noticeFnMatch = game.match(/function ([\w$]+)\(e\)\{if\(([\w$]+)\.active\)\{\2\.after\(\(\)=>\1\(e\)\);return\}let t=document\.getElementById\(`notice`\)/);
  // PC operations offline patches
  const pcMoveMatch = game.match(/ask:e=>K\.inChannel\(\)\?K\.askPc\(\{op:`move`,moves:e\}\):null/);
  const pcRenameBoxMatch = game.match(/K\.meansOnline\(\)\?r\.uid\?([\w$]+)\(r\.uid,a\):M\(`main\.itIsNotThere`,[^)]+\):\(a\?r\.nick=a:delete r\.nick,null\)/);
  const pcHoldBoxMatch = game.match(/if\(K\.meansOnline\(\)\)return a\.uid\?[^;]+;let o=a\.item/);
  const pcRenamePartyMatch = game.match(/return K\.meansOnline\(\)\?([\w$]+)\(([\w$]+)\.of\(e\),r\):\(r\?B\.nick\.set\(e,r\):B\.nick\.delete\(e\),([\w$]+)\(\),([\w$]+)\(\),null\)/);
  // Shop & cart stamp/gift offline patches
  const shopOnlineMatch = game.match(/online:\(\)=>e\.online\?\.\(\)\?\?!1,commit:\(\)=>e\.commit\?\.\(\)\?\?Promise\.resolve\(null\),sendMart:t=>e\.sendMart\?\.\(t\),saveRev:\(\)=>e\.saveRev\?\.\(\)\?\?0/);
  const cartOnlineMatch = game.match(/perks:\(e,t,n\)=>[\w$]+\([\w$]+\([\w$]+\[e\],Z\.progress,U,t,n\),[\w$]+\[e\]\),sound:e=>\{[^}]+\},online:([\w$]+),checkout:\(e,t\)=>[\w$]+\(e,t\)/);
  // Poké Snack: run locally so snacks attract wild Pokémon instead of waiting for server list/snack/gone
  const snackOnlineMatch = game.match(/new [\w$]+\(\{place:\(\)=>z\.key,world:\(\)=>B,online:\(\)=>K\.inChannel\(\)\|\|K\.playsOnline\(\),myId:\(\)=>K\.you,send:e=>K\.sendSnack\(e\)/);
  // Outbreaks: always use locally computed outbreaks instead of filtering by server ob list
  const outbreakMatch = game.match(/function ([\w$]+)\(([\w$]+),([\w$]+),([\w$]+),([\w$]+)\)\{return \2\?\3\?\4\.filter\(e=>\{let n=\5\(e\.area\);return \3\.ob\.some\(\(\[t,r,i\]\)=>t===e\.national&&Math\.hypot\(r-n\.x,i-n\.z\)<=[\w$]+\)\}\):\[\]:\[\.\.\.\4\]\}/);
  // Party sign toggle: immediately save when toggling "Show the sign over my head" as party leader
  const partySignHideMatch = game.match(/case`hide`:return this\.draft\.hide\?delete this\.draft\.hide:this\.draft\.hide=1,!0;/);
  // Manual evolution: disable auto-evolve on level-up/load, notify player, and add Evolve button to Party UI
  const evoOfferMatch = game.match(/function ([\w$]+)\(e\)\{([\w$]+)\?\.a!==e&&!([\w$]+)\.includes\(e\)&&\3\.push\(e\)\}/);
  const evoLoadMatch = game.match(/for\(let e of p\)\{let t=B\.party\[e\];t!==void 0&&B\.evolveTo\[t\]&&!([\w$]+)\.includes\(t\)&&\1\.push\(t\)\}/);
  const evoCaptionMatch = game.match(/([\w$]+)\(M\(`main\.evolutionStopped`,`Huh\? \{name\} stopped evolving!`,\{name:([\w$]+)\(n\)\}\),2500\)/);
  const partyActsMatch = game.match(/<div class="acts">\$\{([\w$]+)\(e,n\)\}/);
  const partyStaysClickMatch = game.match(/else if\(a\.stays\)\{let e=Number\(a\.stays\);this\.host\.stays\?\.\(e,!this\.host\.world\(\)\.stays\[e\]\),this\.render\(\)\}/);
  // Loading screen news: always show the latest changelog entry instead of only once after version bump
  const loadNewsMatch = game.match(/async function ([\w$]+)\(e,t,n\)\{if\(!t\)return;let r=null;try\{r=localStorage\.getItem\(([\w$]+)\),localStorage\.setItem\(\2,t\)\}catch\{return\}if\(r&&r!==t\)try\{let i=await fetch\(`\/changelog\.json`,\{cache:`no-store`,signal:AbortSignal\.timeout\(8e3\)\}\);if\(!i\.ok\)return;let a=([\w$]+)\([\w$]+\(\(await i\.json\(\)\)\.versions\?\?\[\],r,t\),t\);if\(!a\)return;e\.innerHTML=a,n\.classList\.add\(`has-news`\)\}catch\{\}\}/);
  // Auto-follow after order: return Pokémon to follow 3s after finishing spot/obstacle order and becoming idle
  const orderResetMatch = names.match(/this\.ordT\[e\]=-1,this\.ordX\[e\]=NaN,this\.ordZ\[e\]=NaN,this\.ordMode\[e\]=0,this\.ordMove\[e\]=-1,this\.ordG\[e\]=-1,this\.calm\[e\]=0,this\.ordOb\[e\]=-1,/);
  const orderIdleMatch = names.match(/let f=this\.nearestFoe\(this\.px\[e\],this\.pz\[e\],2\.5,e\);if\(f>=0\)\{this\.partnerFight\(e,f,t,n\);return\}d>\.4\?this\.go\(e,s,c,Math\.min\(10,3\+d\*3\),n,t\):this\.steer\(e,0,0,0,r,t\);return\}/);
  // Unified item gain popup toast (#lootfeed)
  const hkItemToastMatch = game.match(/function ([\w$]+)\(e,t\)\{if\(([\w$]+)\(e\)\)\{let t=([\w$]+)\(e\);([\w$]+)\(\{name:t\.name,\.\.\.t\.hg\?\{hg:t\.hg\}:\{\},rank:-1\}\),([\w$]+)\(([\w$]+)\.select\)\|\|([\w$]+)\.blip\(\);return\}/);
  const ballBackMatch = game.match(/([\w$]+)\?U\.lean\(([\w$]+),1\):([\w$]+)\|\|U\.add\(\2\)/);
  const pcSwapMatch = game.match(/o&&([\w$]+)\(o\)&&U\.add\(o,1\)/);
  // Tree/season flicker fixes
  const treeLitIdMatch = names.match(/float litId = seasonHash\(floor\(vLitRoot\.xz \* 0\.5\)\);/);
  const treeVFootMatch = names.match(/seasonHash\(floor\(vFoot\.xz\)\)/);
  const treeBatchCullMatch = names.match(/this\.mesh=new ([\w$]+)\(this\.alloc\(\),n\),this\.mesh\.visible=!1,this\.mesh\.userData\.outline=!1/);
  // Stuck combat VFX & audio fixes
  const clashStepMatch = names.match(/if\(!i\|\|!a\)([\w$]+)\(n\)\?this\.finish\(n,i\?n\.a:a\?n\.b:-1\):!i&&!a&&this\.finish\(n,-1\);/);
  const setWorldSpritesMatch = game.match(/([\w$]+)\.open\(\)\.then\(e=>\{e&&([\w$]+)\.setSprites\(\1\)\}\)/);
  const setWorldLoopClearMatch = game.match(/z\.code&&([\w$]+)\.loopEffect\(z\.code,L\.lowHealth,!1\)/);
  const clashAudioLoopMatch = game.match(/for\(let e of B\.clash\.active\)i\(([\w$]+)\(B,e\)\);e&&i\(e\);for\(let e of K\.clashesShown\(\)\)i\(e\);/);
  const clashQ4eGuardMatch = game.match(/o=r\?null:([\w$]+)\(\),s=o\?([\w$]+)\[o\.family-1\]:void 0;/);
  const kzSynthDistMatch = game.match(/function ([\w$]+)\(e,t,n\)\{let r=n>=2\?L\.superEffective:n<1\?L\.notEffective:L\.effective;([\w$]+)\(e\.move,`hit`,\{\.\.\.t,rate:\.94\+Math\.random\(\)\*\.12\}\),R\(r,t\)\|\|I\.hit\(e\.power\)\}/);
  const puffsNanGuardMatch = game.match(/if\(n\.t\+=t,n\.t<0\)continue;if\(n\.t>=n\.life\)\{this\.puffs\.splice\(e,1\);continue\}/);
  // NPC trainer bout fallback when bout service isn't ready or trainer isn't on channel roster
  const boutNotReadyMatch = game.match(/let n=([\w$]+)\(e\);if\(n!==null\)\{([\w$]+)\(e,n,t\);return\}let r=([\w$]+)\(e\);if\(r&&([\w$]+)\.decides\(r\)&&K\.inChannel\(\)\)\{\4\.ready\?\(([\w$]+)=t,\4\.ask\(e,r,([\w$]+)\.delete\(e\)\)\):\2\(e,([\w$]+)\(`Not ready`,([\w$]+)\[e\]\?\.name\),t\);return\}/);
  const boutLocalStartMatch = game.match(/if\(t===`line`\)\{([\w$]+)\.take\(e\),([\w$]+)\(e,t\);return\}/);
  const boutNotHereMatch = game.match(/([\w$]+)\.delete\(e\),console\.warn\(`bout: \$\{([\w$]+)\(e\)\?\?e\} not on the channel's roster at \$\{z\.key\}`\),([\w$]+)\(e,([\w$]+)\(`Not ready`,([\w$]+)\[e\]\?\.name\),t\)/);
  const boutMayStartMatch = game.match(/if\(K\.playsOnline\(\)&&!([\w$]+)\.mayStart\(e,([\w$]+)\(e\)\)\)\{/);
  // Cap horizon-view draw distance (HZ) to fogFar and cap dense grass tuft radius in jqe
  const hzCapMatch = game.match(/([\w$]+)=([\w$]+)\(([\w$]+),([\w$]+),([\w$]+)\.fov\*Math\.PI\/180,([\w$]+)\/([\w$]+)\)\+8,([\w$]+)&&\(\1=Math\.min\(\1,\3\+([\w$]+)\.fogFar\*([\w$]+)\.haze\+8\)\),/);
  const jqeGrassCapMatch = game.match(/function ([\w$]+)\(e,t,n=0\)\{let r=Math\.max\(([\w$]+)\.drawDistance\(\)\.floraRadius,n\),i=([\w$]+)\.size\?([\w$]+):null;([\w$]+)\.place\(([\w$]+),e,t,Math\.max\(Math\.min\(r,([\w$]+)\),n\),([\w$]+),i\),/);

  const missingGame = Object.entries({
    renderCallMatch, healMatch, spawnOfMatch, vecCamMatch, pickupItemMatch,
    chestItemMatch, catchItemMatch, fetchBallMatch, ballThrowMatch, ballWheelMatch, ballIconMatch, useItemMatch, takeHeldMatch,
    giftMonMatch, catchDropsMatch, koDropsMatch, coinsPayMatch, foragePartyMatch,
    campfireWarmMatch, cookMatch, catchOddsMatch, evolveWaitMatch, questRestMatch,
    wardrobeInitMatch, momSuppliesMatch, moveRemindMatch, tradeEvoMatch, edgesTakeMatch,
    serverDecidesMatch, supBtnMatch, supTabMatch, wsAgainMatch, wsMarkWhereMatch,
    qmarkPalMatch, qmarkPlaceMatch, o1eMatch, npcLookupMatch, mapObjMatch, noticeFnMatch,
    pcMoveMatch, pcRenameBoxMatch, pcHoldBoxMatch, pcRenamePartyMatch,
    shopOnlineMatch, cartOnlineMatch, snackOnlineMatch, outbreakMatch, partySignHideMatch,
    evoOfferMatch, evoLoadMatch, evoCaptionMatch, partyActsMatch, partyStaysClickMatch, loadNewsMatch,
    orderResetMatch, orderIdleMatch, hkItemToastMatch, ballBackMatch, pcSwapMatch,
    treeLitIdMatch, treeVFootMatch, treeBatchCullMatch,
    clashStepMatch, setWorldSpritesMatch, setWorldLoopClearMatch, clashAudioLoopMatch, clashQ4eGuardMatch, kzSynthDistMatch, puffsNanGuardMatch,
    boutNotReadyMatch, boutLocalStartMatch, boutNotHereMatch, boutMayStartMatch,
    hzCapMatch, jqeGrassCapMatch,
  }).filter(([, v]) => !v).map(([k]) => k);
  if (missingGame.length) {
    throw new Error(`Could not detect game.js anchors for legacy-client-features: ${missingGame.join(", ")}`);
  }

  const renderCall = renderCallMatch[1];
  const worldStateVar = spawnOfMatch[1];
  const vecVar = vecCamMatch[1];
  const camVar = vecCamMatch[2];

  // Find whichever stable JS file holds `grant(e,t){if(this.serverDecides||this.breed.isEgg(e))return;`
  let grantAsset = null;
  let grantContent = "";
  const grantFind = "grant(e,t){if(this.serverDecides||this.breed.isEgg(e))return;let n=Math.round(t*this.held.expMul(e));";
  for (const name of fs.readdirSync(assetsDir)) {
    if (!name.endsWith(".js") || name.startsWith("world-") || name.startsWith("cave-")) continue;
    const content = fs.readFileSync(path.join(assetsDir, name), "utf8");
    if (content.includes(grantFind)) {
      grantAsset = name;
      grantContent = content;
      break;
    }
  }
  if (!grantAsset) {
    throw new Error("Could not find grant() anchor in any assets/*.js file");
  }
  const xpGrantMatch = grantContent.match(/this\.grant\(([\w$]+),Math\.round\(([\w$]+)\*([\w$]+)\.league\)\);/);
  if (!xpGrantMatch) {
    throw new Error(`Could not find XP grant anchor in ${grantAsset}`);
  }

  const [, dxFn, fxFn, uxFn, yiFn] = npcLookupMatch;
  const mapObjVar = mapObjMatch[1];
  const [, noticeFn, modalObj] = noticeFnMatch;

  const dailyQuestHelper =
    `var legacyDailyNpcCache=null,legacyDailyLastKey=\`\`,legacyDailyNotifiedDay=-1,legacyDailyBusy=!1;` +
    `function legacyDailyHash(s){let h=2166136261;for(let i=0;i<s.length;i++)h=(h^s.charCodeAt(i))*16777619>>>0;return h}` +
    `async function syncLegacyDailySideQuests(){if(legacyDailyBusy||typeof Z===\`undefined\`||!Z?.book||!Z?.progress||typeof ${mapObjVar}===\`undefined\`)return;let b=Z.book,p=Z.progress,k=\`\${b.day}:\${p.version}\`;if(k===legacyDailyLastKey)return;legacyDailyBusy=!0;try{if(!legacyDailyNpcCache){let[d,f]=await Promise.all([${dxFn}(),${fxFn}()]);legacyDailyNpcCache={d,f}}let{d,f}=legacyDailyNpcCache,byReg=new Map;for(let q of b.defs){if(q.kind!==\`side\`||q.folded||q.board||!q.giver)continue;let st=p.quests.get(q.id);if(!st?.done||(st.at??-1)>=b.day)continue;let npc=d.get(q.giver)??f.get(q.giver),reg=npc?.region;if(!reg)continue;if(!byReg.has(reg))byReg.set(reg,[]);byReg.get(reg).push({q,npc,inHouse:!d.has(q.giver)})}let next=new Set,picks=[];for(let[reg,list]of byReg){list.sort((a,c)=>a.q.id.localeCompare(c.q.id));let idx=(legacyDailyHash(\`\${b.day}:\${reg}\`)>>>0)%list.length;let pick=list[idx];next.add(pick.q.id);picks.push({reg,...pick})}let prev=b.dailyRepeats;let changed=!prev||prev.size!==next.size||[...next].some(x=>!prev.has(x));b.dailyRepeats=next;if(changed)b.freshMarks();${mapObjVar}.clearMarkers(\`duty\`);let regCache=new Map;for(let it of picks){let x=it.npc.at?.[0],z0=it.npc.at?.[1];if(it.inHouse){let wd=regCache.get(it.reg)??await ${uxFn}(it.reg).catch(()=>null);regCache.set(it.reg,wd);let bd=wd?.buildings?.find(e=>e.name===it.npc.house),pt=bd&&${yiFn}(bd);x=pt?pt.x:bd?.x;z0=pt?pt.z:bd?.z}if(typeof x===\`number\`&&typeof z0===\`number\`)${mapObjVar}.addMarker(\`duty\`,x,z0,it.q.title,{region:it.reg,always:!0,rim:!0})}if(picks.length&&legacyDailyNotifiedDay!==b.day&&typeof ${modalObj}!==\`undefined\`&&!${modalObj}.active){legacyDailyNotifiedDay=b.day;let cur=z?.region,local=picks.find(x=>x.reg===cur)??picks[0],hu=M(\`journal.done\`,\`Done\`)===\`Kész\`;${noticeFn}(hu?\`Napi segítségkérés: \${local.q.title} — kék ! jelzi a térképen!\`:\`Daily help request: \${local.q.title} — marked with a blue ! on the map!\`)}legacyDailyLastKey=k}catch{}finally{legacyDailyBusy=!1}}`;

  const helperCode =
    `var legacyBattleHpRoot=document.createElement(\`div\`),legacyBattleHpTags=new Map,legacyPartyWildIds=new Map,legacyPartyWildKey=\`\`,legacyPartyWildAt=0,legacyPartyMemberRegion=\`\`;` +
    `(()=>{let s=document.createElement(\`style\`);s.textContent=\`#btn-ball .pball[data-ball="greatBall"]:not(.ds){background:linear-gradient(#2b7de9 0 44%,#1c1c22 44% 56%,#f4f4f4 56%)}#btn-ball .pball[data-ball="ultraBall"]:not(.ds){background:linear-gradient(#262930 0 44%,#1c1c22 44% 56%,#f4f4f4 56%);border-color:#e8b923}#btn-ball .pball[data-ball="masterBall"]:not(.ds){background:linear-gradient(#7b3fe4 0 44%,#1c1c22 44% 56%,#f4f4f4 56%)}#btn-ball .pball[data-ball="safariBall"]:not(.ds){background:linear-gradient(#4d8f44 0 44%,#1c1c22 44% 56%,#e6dcc0 56%)}#btn-ball .pball[data-ball="premierBall"]:not(.ds){background:linear-gradient(#f4f4f4 0 44%,#d83b3b 44% 56%,#f4f4f4 56%)}#btn-ball .pball[data-ball="healBall"]:not(.ds){background:linear-gradient(#f38eb8 0 44%,#4fa7e8 44% 56%,#fce4ef 56%)}#btn-ball .pball[data-ball="quickBall"]:not(.ds){background:linear-gradient(#3da5e8 0 44%,#f2d03b 44% 56%,#3da5e8 56%)}#btn-ball .pball[data-ball="duskBall"]:not(.ds){background:linear-gradient(#276b3c 0 44%,#16181c 44% 56%,#e0522c 56%)}#btn-ball .pball[data-ball="timerBall"]:not(.ds){background:linear-gradient(#f0f0f0 0 44%,#1c1c22 44% 56%,#d83b3b 56%)}#btn-ball .pball[data-ball="netBall"]:not(.ds){background:linear-gradient(#2c9ab7 0 44%,#1c1c22 44% 56%,#f4f4f4 56%)}#btn-ball .pball[data-ball="nestBall"]:not(.ds){background:linear-gradient(#7bc950 0 44%,#d8b44c 44% 56%,#f4f4f4 56%)}#btn-ball .pball[data-ball="diveBall"]:not(.ds){background:linear-gradient(#4faee8 0 44%,#1b4f8c 44% 56%,#e8f6ff 56%)}#btn-ball .pball[data-ball="repeatBall"]:not(.ds){background:linear-gradient(#e86830 0 44%,#1c1c22 44% 56%,#f4f4f4 56%)}#btn-ball .pball[data-ball="luxuryBall"]:not(.ds){background:linear-gradient(#222228 0 44%,#d8a72c 44% 56%,#222228 56%)}#btn-ball .pball[data-ball="snagBall"]:not(.ds){background:linear-gradient(#4b2c78 0 44%,#1c1c22 44% 56%,#8a6db8 56%)}\`;document.head.appendChild(s)})();` +
    dailyQuestHelper +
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
        find: healMatch[0],
        replace: `:(B.healParty(),${healMatch[1]}?.(null))`,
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
        find: xpGrantMatch[0],
        replace: `let _s=this.trained(${xpGrantMatch[1]})?this.trainerOf(${xpGrantMatch[1]}).party.filter(_p=>this.alive[_p]&&!this.inBall[_p]&&!this.dying[_p]&&!this.tower.holds(_p)&&!this.breed.isEgg(_p)):[];let _n=_s.length>1?_s:[${xpGrantMatch[1]}];for(let _p of _n)this.grant(_p,Math.max(1,Math.round((this.trained(_p)?Math.round(${xpGrantMatch[2]}*this.leagueExp(_p)):${xpGrantMatch[2]})/_n.length)));`,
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
        asset: "wallstyles.js",
        find: questGiveMatch[0],
        replace: "n.kind===`pokemon`&&this.give({national:n.national,level:n.level})",
        expected: 1,
      },
      {
        asset: "wallstyles.js",
        find: wsAgainMatch[0],
        replace: `again(e,t){if(this.dailyRepeats?.has(e)&&(t.at??-1)<this.day)return!0;let n=this.byId.get(e)?.repeat,r=Math.floor(Date.now()/864e5);return!n||n===\`once\`||t.real===void 0?!1:n===\`daily\`?t.real<r:Math.floor((t.real+3)/7)<Math.floor((r+3)/7)}`,
        expected: 1,
      },
      {
        asset: "wallstyles.js",
        find: wsMarkWhereMatch[0],
        replace: `let _dm=null;for(let{d:t}of this.offersFor(e,!0))if(!${wsMarkWhereMatch[1]}(t)||!this.needs(t).some(e=>!e.ok)){let _m={kind:\`!\`,epic:${wsMarkWhereMatch[1]}(t),daily:!!this.dailyRepeats?.has(t.id)};if(!_m.daily)return _m;_dm??=_m}return _dm`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: qmarkPalMatch[0],
        replace: `${qmarkPalMatch[1]}={gold:{k:\`#2b2433\`,h:\`#fff4b8\`,f:\`#ffd23c\`,s:\`#d8901c\`},epic:{k:\`#2a1018\`,h:\`#ffc08a\`,f:\`#ff6a2a\`,s:\`#b02a1a\`},daily:{k:\`#0a1c38\`,h:\`#b8ebff\`,f:\`#38a8ff\`,s:\`#1464b8\`}},${qmarkPalMatch[2]}=new Map;function ${qmarkPalMatch[3]}(e,t,d=!1){let n=\`\${e}\${t?\`e\`:d?\`d\`:\`g\`}\``,
        expected: 1,
      },
      {
        asset: "game.js",
        find: `a=${qmarkPalMatch[1]}[t?\`epic\`:\`gold\`]`,
        replace: `a=${qmarkPalMatch[1]}[t?\`epic\`:d?\`daily\`:\`gold\`]`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: qmarkPlaceMatch[0],
        replace: `if(!a||a.kind!==t.kind||a.epic!==t.epic||a.daily!==!!t.daily){a?.el.remove();let n=document.createElement(\`div\`);n.className=\`qmark\${t.epic?\` epic\`:\`\`}\${t.daily?\` daily\`:\`\`}\`,n.style.backgroundImage=\`url(\${${qmarkPlaceMatch[1]}(t.kind,t.epic,!!t.daily)})\${t.epic?\`, radial-gradient(closest-side, rgba(255, 96, 32, 0.6), rgba(255, 96, 32, 0))\`:t.daily?\`, radial-gradient(closest-side, rgba(56, 168, 255, 0.55), rgba(56, 168, 255, 0))\`:\`\`}\`,n.style.width=\`\${${qmarkPlaceMatch[2]}[t.kind][0].length*${qmarkPlaceMatch[3]}}px\`,n.style.height=\`\${(${qmarkPlaceMatch[2]}[t.kind].length+1)*${qmarkPlaceMatch[3]}}px\`,this.layer.appendChild(n),this.shown.set(e,a={el:n,kind:t.kind,epic:t.epic,daily:!!t.daily,`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: o1eMatch[0],
        replace: `function ${o1eMatch[1]}(){${o1eMatch[2]}syncLegacyDailySideQuests(),${o1eMatch[3]}.ensureFamily(B.party.length>0)`,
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
        find: ballThrowMatch[0],
        replace: `if(!1)return ${ballThrowMatch[2]}(),null;`,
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
        replace: `(e?.id??\`\`)!==${ballIconMatch[1]}){let _el=document.querySelector(\`#btn-ball .pball\`);_el&&(_el.dataset.ball=e?.id??\`\`);let t=${ballIconMatch[1]}=e?.id??\`\`,n=e?k(e.id).hg??k(e.id).icon:void 0;n?${ballIconMatch[2]}(${ballIconMatch[3]},n).then(e=>{${ballIconMatch[1]}===t&&${ballIconMatch[4]}(e)}):${ballIconMatch[4]}(null)}`,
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
        replace: `:((globalThis.__legacySuppressItemPop=(globalThis.__legacySuppressItemPop||0)+1,U.add(t,1),globalThis.__legacySuppressItemPop--),null)`,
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
        find: cookMatch[0],
        replace: `new ${cookMatch[1]}({menus:W,online:()=>!1,away:()=>!1,myId:()=>K.you`,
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
      // NOTE: myHealMatch patch removed - healMatch already covers this (same anchor with leading ':')
      {
        asset: "game.js",
        find: questRestMatch[0],
        replace: questRestMatch[0].replace(`K.meansOnline()?${questRestMatch[1]}():`, ""),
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
      // PC operations: allow offline use
      {
        asset: "game.js",
        // ask:e=>K.inChannel()?K.askPc({op:'move',moves:e}):null
        // -> ask:()=>null  (local move logic already applied, no server sync needed)
        find: pcMoveMatch[0],
        replace: "ask:()=>null",
        expected: 1,
      },
      {
        asset: "game.js",
        // rename box pokemon: K.meansOnline() gate hides offline path
        // -> always use offline path: (a?r.nick=a:delete r.nick,null)
        find: pcRenameBoxMatch[0],
        replace: pcRenameBoxMatch[0].replace(`K.meansOnline()?r.uid?${pcRenameBoxMatch[1]}(r.uid,a):M(\`main.itIsNotThere\`,\`It is not there any more.\`):`, ""),
        expected: 1,
      },
      {
        asset: "game.js",
        // hold item on box pokemon: if(K.meansOnline())return ...; -> if(!1)return...;
        find: pcHoldBoxMatch[0],
        replace: pcHoldBoxMatch[0].replace("if(K.meansOnline())", "if(!1)"),
        expected: 1,
      },
      {
        asset: "game.js",
        // rename party pokemon: K.meansOnline()?fn(...): -> offline path always
        find: pcRenamePartyMatch[0],
        replace: pcRenamePartyMatch[0].replace(`K.meansOnline()?${pcRenamePartyMatch[1]}(${pcRenamePartyMatch[2]}.of(e),r):`, ""),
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
        replace: snackOnlineMatch[0].replace("online:()=>K.inChannel()||K.playsOnline()", "online:()=>!1"),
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
      // Manual evolution: notify instead of auto-evolving on level-up/load
      {
        asset: "game.js",
        find: evoOfferMatch[0],
        replace: `function ${evoOfferMatch[1]}(e){if(!e&&e!==0)return;let _n=${evoCaptionMatch[2]}(e),_hu=M(\`journal.done\`,\`Done\`)===\`Kész\`;${evoCaptionMatch[1]}(_hu?\`✨ \${_n} készen áll a fejlődésre! Nyisd meg a Csapat menüt az Evolve gombhoz!\`:\`✨ \${_n} is ready to evolve! Open your Party menu to evolve it.\`,4500)}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: evoLoadMatch[0],
        replace: "for(let e of p){}",
        expected: 1,
      },
      // Party UI: show prominent Evolve button when a Pokémon is ready to evolve
      {
        asset: "game.js",
        find: partyActsMatch[0],
        replace: `<div class="acts">\${(()=>{let _evo=!e.breed.isEgg(n)?(e.evolveTo[n]||e.dueEvolutionOf?.(n)||0):0;return _evo?\`<button class="primary" data-evolve="\${n}" style="background:linear-gradient(135deg,#f59e0b,#ea580c);color:#fff;border-color:#ffd54f;font-weight:700;box-shadow:0 0 10px rgba(245,158,11,.6)">✨ Evolve → \${N(t.species?.(_evo)??\`\`)}\</button>\`:\`\`})()}\${${partyActsMatch[1]}(e,n)}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: partyStaysClickMatch[0],
        replace: `${partyStaysClickMatch[0]}else if(a.evolve){let _idx=Number(a.evolve),_w=this.host.world(),_to=_w.evolveTo[_idx]||_w.dueEvolutionOf?.(_idx)||0;if(_to){_w.evolveTo[_idx]=_to;${evoOfferMatch[3]}.includes(_idx)||${evoOfferMatch[3]}.push(_idx);this.close?.()}}`,
        expected: 1,
      },
      // Loading screen news: always display the latest changelog entry
      {
        asset: "game.js",
        find: loadNewsMatch[0],
        replace: `async function ${loadNewsMatch[1]}(e,t,n){try{t&&localStorage.setItem(${loadNewsMatch[2]},t)}catch{}try{let i=await fetch(\`/changelog.json\`,{cache:\`no-store\`,signal:AbortSignal.timeout(8e3)});if(!i.ok)return;let o=(await i.json()).versions??[];if(!o.length)return;let l=o[0],a=${loadNewsMatch[3]}((l.changes??[]).map(e=>e.title),l.version||t);if(!a)return;e.innerHTML=a,n.classList.add(\`has-news\`)}catch{}}`,
        expected: 1,
      },
      // Auto-follow after order: return Pokémon to follow 3s after finishing spot/obstacle order and becoming idle
      {
        asset: "names.js",
        find: orderResetMatch[0],
        replace: `${orderResetMatch[0]}(this.ordIdleT??=new Float32Array(this.ordMode.length))[e]=0,`,
        expected: 1,
      },
      {
        asset: "names.js",
        find: orderIdleMatch[0],
        replace: `let f=this.nearestFoe(this.px[e],this.pz[e],2.5,e);if(f>=0){this.ordIdleT&&(this.ordIdleT[e]=0),this.partnerFight(e,f,t,n);return}if(d>.4){this.ordIdleT&&(this.ordIdleT[e]=0),this.go(e,s,c,Math.min(10,3+d*3),n,t)}else{if(!this.formal&&this.battle<0&&this.arena<0){let _it=this.ordIdleT??=new Float32Array(this.ordMode.length);if((_it[e]+=t)>=3){_it[e]=0,this.orderActor(e,{follow:!0},!1);return}}this.steer(e,0,0,0,r,t)}return}`,
        expected: 1,
      },
      // Unified item gain popup toast (#lootfeed) for all obtained/found/crafted/harvested/quest items
      {
        asset: "wallstyles.js",
        find: wsBagAddMatch[0],
        replace: `add(e,t=1){t>0&&(this.counts.set(e,this.real(e)+t),${wsBagAddMatch[1]}.note({k:\`item\`,id:e,d:t,why:\`game\`}),!${wsBagAddMatch[1]}.quietDepth&&globalThis.__legacyOnItemGain?.(e,t))}`,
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
        replace: `${ballBackMatch[1]}?U.lean(${ballBackMatch[2]},1):${ballBackMatch[3]}||(globalThis.__legacySuppressItemPop=(globalThis.__legacySuppressItemPop||0)+1,U.add(${ballBackMatch[2]}),globalThis.__legacySuppressItemPop--)`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: pcSwapMatch[0],
        replace: `o&&${pcSwapMatch[1]}(o)&&(globalThis.__legacySuppressItemPop=(globalThis.__legacySuppressItemPop||0)+1,U.add(o,1),globalThis.__legacySuppressItemPop--)`,
        expected: 1,
      },
      // Tree/season flicker fixes
      {
        asset: "names.js",
        find: treeLitIdMatch[0],
        replace: `float litId = seasonHash(floor(vLitRoot.xz * 0.5 + 0.05));`,
        expected: 1,
      },
      {
        asset: "names.js",
        find: treeVFootMatch[0],
        replace: `seasonHash(floor(vFoot.xz + 0.05))`,
        expected: 1,
      },
      {
        asset: "names.js",
        find: treeBatchCullMatch[0],
        replace: `this.mesh=new ${treeBatchCullMatch[1]}(this.alloc(),n),this.mesh.visible=!1,this.mesh.frustumCulled=!1,this.mesh.userData.outline=!1`,
        expected: 1,
      },
      // Stuck combat VFX & audio fixes
      {
        asset: "names.js",
        find: clashStepMatch[0],
        replace: `if(!i||!a){if(${clashStepMatch[1]}(n))this.finish(n,i?n.a:a?n.b:-1);else if((!i&&!a)||!e.alive[n.a]||!e.alive[n.b]||e.dying[n.a]||e.dying[n.b]||e.inBall[n.a]||e.inBall[n.b])this.finish(n,-1);}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: setWorldLoopClearMatch[0],
        replace: `z.code&&${setWorldLoopClearMatch[1]}.loopEffect(z.code,L.lowHealth,!1),(()=>{for(let _k of[...${setWorldLoopClearMatch[1]}.loops.keys()])${setWorldLoopClearMatch[1]}.loopAt(_k,\`\`,0,null);${setWorldSpritesMatch[1]}.gba.puffs.length=0,${setWorldSpritesMatch[1]}.gba.beamWave.clear(),${setWorldSpritesMatch[1]}.gba.dashTrail.clear(),${setWorldSpritesMatch[1]}.bursts.length=0,${setWorldSpritesMatch[2]}.domes.length=0,${setWorldSpritesMatch[2]}.dolls.clear(),${setWorldSpritesMatch[2]}.keyDolls.clear()})()`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: clashAudioLoopMatch[0],
        replace: `for(let e of B.clash.active)B.alive[e.a]&&!B.dying[e.a]&&!B.inBall[e.a]&&B.alive[e.b]&&!B.dying[e.b]&&!B.inBall[e.b]&&i(${clashAudioLoopMatch[1]}(B,e));e&&i(e);for(let e of K.clashesShown())(e.a===void 0||B.alive[e.a]&&!B.dying[e.a]&&!B.inBall[e.a])&&i(e);`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: clashQ4eGuardMatch[0],
        replace: `o=(()=>{let _o=r?null:${clashQ4eGuardMatch[1]}();return _o&&_o.a>=0&&(!B.alive[_o.a]||B.dying[_o.a]||B.inBall[_o.a])?null:_o})(),s=o?${clashQ4eGuardMatch[2]}[o.family-1]:void 0;`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: kzSynthDistMatch[0],
        replace: `function ${kzSynthDistMatch[1]}(e,t,n){let r=n>=2?L.superEffective:n<1?L.notEffective:L.effective;${kzSynthDistMatch[2]}(e.move,\`hit\`,{...t,rate:.94+Math.random()*.12});let _near=t?.x===void 0||(t.x-B.px[0])**2+(t.z-B.pz[0])**2<900;R(r,t)||(_near&&I.hit(e.power))}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: puffsNanGuardMatch[0],
        replace: `if(n.t+=t,n.t<0)continue;if(!(n.t<n.life)){this.puffs.splice(e,1);continue}`,
        expected: 1,
      },
      // NPC trainer bout fallback when bout service isn't ready or trainer isn't on channel roster
      {
        asset: "game.js",
        find: boutNotReadyMatch[0],
        replace: `let n=${boutNotReadyMatch[1]}(e);if(n!==null){${boutNotReadyMatch[2]}(e,n,t);return}let r=${boutNotReadyMatch[3]}(e);if(r&&${boutNotReadyMatch[4]}.decides(r)&&K.inChannel()){if(${boutNotReadyMatch[4]}.ready){${boutNotReadyMatch[5]}=t,${boutNotReadyMatch[4]}.ask(e,r,${boutNotReadyMatch[6]}.delete(e));return}(globalThis.__legacyLocalBouts??=new Set).add(e)}`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: boutNotHereMatch[0],
        replace: `${boutNotHereMatch[1]}.delete(e),console.warn(\`bout: \${${boutNotHereMatch[2]}(e)??e} not on the channel's roster at \${z.key} (falling back to local)\`),(globalThis.__legacyLocalBouts??=new Set).add(e),t===\`line\`?(${boutLocalStartMatch[1]}.take(e),${boutLocalStartMatch[2]}(e,t)):(()=>{let _w=B;${boutLocalStartMatch[1]}.request(e,()=>{if(B!==_w)return;let _n=${boutNotReadyMatch[1]}(e);_n===null?${boutLocalStartMatch[2]}(e,t):${boutNotReadyMatch[2]}(e,_n,t)},_n=>{B===_w&&${boutNotReadyMatch[2]}(e,_n,t)})})()`,
        expected: 1,
      },
      {
        asset: "game.js",
        find: boutMayStartMatch[0],
        replace: `if(K.playsOnline()&&!${boutMayStartMatch[1]}.mayStart(e,${boutMayStartMatch[2]}(e))&&!(globalThis.__legacyLocalBouts?.delete(e))){`,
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
    ],
  };

  fs.writeFileSync(modJsonPath, JSON.stringify(manifest, null, "\t") + "\n", "utf8");
  return { patches: manifest.patches.length, grantAsset };
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const result = buildLegacyClientFeaturesMod();
  console.log(`Prepared legacy-client-features mod (${result.patches} patches, grant in ${result.grantAsset}).`);
}
