import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export function buildRomAutoloadMod(projectRoot = process.cwd()) {
  const gamePath = path.join(projectRoot, "assets", "game.js");
  const modJsonPath = path.join(projectRoot, "mods", "rom-autoload", "mod.json");
  const modAssets = path.join(projectRoot, "mods", "rom-autoload", "assets");
  const modSource = path.join(projectRoot, "mods", "rom-autoload", "src", "rom-autoload.js");
  if (!fs.existsSync(modSource)) throw new Error("ROM autoload source is missing: mods/rom-autoload/src/rom-autoload.js");
  if (!fs.existsSync(gamePath)) {
    throw new Error("The refreshed client has no assets/game.js stable alias; update its asset mappings before rebuilding mods.");
  }

  const game = fs.readFileSync(gamePath, "utf8");
  const missingMatch = game.match(/missing:([\w$]+)\.filter\(e=>!e\.games\.some\(e=>t\.has\(e\)\)\)/);
  const fullMatch = game.match(/missing:async\(\)=>\{let e=await [\w$]+\(\);return ([\w$]+)\.filter\(t=>!t\.games\.some/);
  const gateMatch = game.match(/let ([\w$]+)=async\(\)=>\{let e=await [\w$]+\(\);[\s\S]{0,260}?(!e\.missing\.length&&!e\.unparsed\.some\(([\w$]+)\)&&!\[\.\.\.([\w$]+)\.keys\(\)\]\.some\(\3\))&&([\w$]+\(\))\};(.{16})/);
  const gatePromoMatch = game.match(/[\w$]+\(\)&&[\w$]+\.after\([\w$]+\(\)\),[\w$]+\([\w$]+\),(?=[\w$]+\)\{let e=document\.createElement\(`p`\);e\.className=`private`)/);
  const dragDropMatch = game.match(/var [\w$]+=\(\)=>\{\};([\w$]+\(e=>[\w$]+\(e\)\);)/);

  if (missingMatch && fullMatch && gateMatch && gatePromoMatch && dragDropMatch) {
    const missingVar = missingMatch[1];
    const fullVar = fullMatch[1];
    const refreshFn = gateMatch[1];
    const gateCond = gateMatch[2];
    const gateResolve = gateMatch[5];
    const gateAfter = gateMatch[6];
    const gatePromo = gatePromoMatch[0];
    const dragDrop = dragDropMatch[1];

    const manifest = {
      clientScripts: ["rom-autoload.js"],
      patches: [
        {
          asset: "game.js",
          find: `missing:${missingVar}.filter(e=>!e.games.some(e=>t.has(e)))`,
          replace: `missing:${fullVar}.filter(e=>!e.games.some(e=>t.has(e)))`,
          expected: 1,
        },
        {
          asset: "game.js",
          find: `${gateCond}&&${gateResolve}`,
          replace: `${gateCond}&&(!window.__pmpRomAutoloadRequired||window.__pmpRomAutoloadDone)&&${gateResolve}`,
          expected: 1,
        },
        {
          asset: "game.js",
          find: `${gateResolve}};${gateAfter}`,
          replace: `${gateResolve}};window.addEventListener("pmp-rom-autoload-done",${refreshFn});${gateAfter}`,
          expected: 1,
        },
        {
          asset: "game.js",
          find: gatePromo,
          replace: "",
          expected: 1,
        },
        {
          asset: "game.js",
          find: dragDrop,
          replace: "void 0;",
          expected: 1,
        },
        {
          asset: "main-2.css",
          find: "#downed button[hidden]{display:none}",
          replace: "#downed button[hidden]{display:none}#gate .actions,#gate .steps,#gate .extras,#gate .notes,#gate .help,#gate .meter,#gate .status,#gate .launcher-offer,#gate .homescreen,#gate .private{display:none!important}#gate .stage{padding:max(16px,env(safe-area-inset-top)) 16px max(24px,env(safe-area-inset-bottom))}#gate .box{width:min(460px,100%);gap:16px}#gate .card{padding:clamp(22px,4.5vw,30px);border-radius:24px;text-align:center;gap:18px}#gate .card header h2{font-size:clamp(21px,5vw,26px);letter-spacing:-.01em}#gate .card header p{font-size:14.5px;line-height:1.5;color:#d6e2fa;margin-top:8px}#gate .pf-gate-loader{display:grid;gap:12px;text-align:left;background:#0a1328b3;border:1px solid #ffffff1f;border-radius:16px;padding:16px 18px}#gate .pf-gate-loader.is-error{border-color:#e56b6f99;background:#26121db3}#gate .pf-gate-top{display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:14px;font-weight:700;color:#f3f6ff}#gate .pf-gate-phase{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#gate .pf-gate-pct{font:800 14px/1 var(--dv-font);color:var(--gold);font-variant-numeric:tabular-nums;flex:none}#gate .pf-gate-bar{height:10px;border-radius:999px;background:#ffffff1a;overflow:hidden;position:relative}#gate .pf-gate-bar i{display:block;height:100%;width:0%;border-radius:999px;background:linear-gradient(90deg,#3a8de0,#5be27f 65%,var(--gold));transition:width .25s ease-out}#gate .pf-gate-sub{font-size:12.5px;color:#b4c5e4;line-height:1.4;margin:0}#gate .pf-gate-retry{justify-self:center;margin-top:4px;min-height:42px;padding:10px 20px;border-radius:999px;background:var(--gold);color:#141d38;font:800 14px/1 var(--dv-font);border:0;cursor:pointer;box-shadow:0 4px 14px #00000040}#gate .legal{text-align:center;font-size:12px;color:#e8f0ffcc;text-shadow:0 1px 4px #0a163099;margin:0}@media (max-width:520px){#gate .mark{font-size:clamp(38px,11vw,54px)}#gate .card{padding:20px 18px;border-radius:20px}#gate .pf-gate-loader{padding:14px}}",
          expected: 1,
        },
      ],
    };

    fs.writeFileSync(modJsonPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");
  } else if (!fs.existsSync(modJsonPath)) {
    throw new Error("Could not detect rom-autoload minified anchors in assets/game.js");
  }
  fs.mkdirSync(modAssets, { recursive: true });
  for (const name of ["game.js", "client-entry.js", "rom-autoload.js"]) {
    fs.rmSync(path.join(modAssets, name), { force: true });
  }
  return { patches: 3, clientScripts: 1 };
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const result = buildRomAutoloadMod();
  console.log(`Prepared ROM autoload mod (${result.patches} game patch, ${result.clientScripts} client script).`);
}
