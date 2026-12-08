import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

function mustMatch(source, regex, label) {
  const match = source.match(regex);
  if (!match) {
    throw new Error(`Could not detect ${label} anchor for pokemon-forever mod.`);
  }
  return match;
}

export function buildPokemonForeverMod(projectRoot = process.cwd()) {
  const assetsDir = path.join(projectRoot, "assets");
  const modDir = path.join(projectRoot, "mods", "pokemon-forever");
  const modAssets = path.join(modDir, "assets");
  const modJsonPath = path.join(modDir, "mod.json");
  const existingWikiPatches = fs.existsSync(modJsonPath)
    ? JSON.parse(fs.readFileSync(modJsonPath, "utf8")).wikiPatches
    : undefined;
  const brandSource = path.join(modDir, "src", "brand.js");
  const coreEntry = path.join(assetsDir, "client-entry-core.js");
  const gamePath = path.join(assetsDir, "game.js");
  const landingPath = path.join(assetsDir, "landing-2.js");
  const accountLinkPath = path.join(assetsDir, "account-link.js");
  const authoredWorldPath = path.join(assetsDir, "authoredworld.js");
  const statusBadgePath = path.join(assetsDir, "status-badge.js");
  const manifestPath = path.join(projectRoot, "manifest.webmanifest");

  if (!fs.existsSync(brandSource) || !fs.existsSync(coreEntry) || !fs.existsSync(gamePath) || !fs.existsSync(landingPath)) {
    throw new Error("Build the stable client and keep the Pokemon Forever mod source in place first.");
  }

  const game = fs.existsSync(gamePath) ? fs.readFileSync(gamePath, "utf8") : "";
  const landing = fs.existsSync(landingPath) ? fs.readFileSync(landingPath, "utf8") : "";
  const accountLink = fs.existsSync(accountLinkPath) ? fs.readFileSync(accountLinkPath, "utf8") : "";
  const authoredWorld = fs.existsSync(authoredWorldPath) ? fs.readFileSync(authoredWorldPath, "utf8") : "";
  const statusBadge = fs.existsSync(statusBadgePath) ? fs.readFileSync(statusBadgePath, "utf8") : "";
  const staffUiPath = path.join(assetsDir, "staff-ui.js");
  const staffUi = fs.existsSync(staffUiPath) ? fs.readFileSync(staffUiPath, "utf8") : "";

  const titleDiscord = game.match(/\$\{`<a class="discord" href="\$\{[\w$]+\}" target="_blank" rel="noopener">\$\{[\w$]+\(`title\.joinDiscord`,`Join the Discord`\)\}<\/a>`\}/)?.[0];
  const titleCredits = game.match(/<a href="\$\{[\w$]+\}" data-panel="\$\{[\w$]+\([\w$]+\(`title\.panelCredits`,`Credits`\)\)\}">\$\{[\w$]+\(`title\.credits`,`Credits`\)\}<\/a>/)?.[0];
  const titleSupport = game.match(/<a href="\$\{[\w$]+(?:\(\))?\}" target="_blank" rel="noopener" data-panel="\$\{(?:[\w$]+\()?[\w$]+\(`title\.supportCreator`,`Support the creator`\)\)?\}">\$\{[\w$]+\(`title\.supportCreator`,`Support the creator`\)\}<\/a>/)?.[0];
  const launcherFnHead = game.match(/(async function [\w$]+\(e\)\{)let t=[\w$]+\(navigator\.userAgent,[\w$]+\(\)\);if\(!e\|\|!t\)return;/)?.[1];
  const srvPick = game.match(/<div class="srvpick"><span id="lbl-srv">\$\{[\w$]+\(`game-tab\.server`,`Server`\)\}<\/span><div class="seg" role="radiogroup" aria-labelledby="lbl-srv">\$\{[\w$]+\.map\(e=>`<button type="button" role="radio" aria-checked="false" data-srv="\$\{e\.id\}"><b>\$\{[\w$]+\(e\.id\)\}<\/b><small>…<\/small><\/button>`\)\.join\(``\)\}<\/div><\/div>/)?.[0]
    ?? game.match(/<label class="srvpick">\$\{[\w$]+\(`game-tab\.server`,`Server`\)\}<select data-server><\/select><\/label>/)?.[0];
  const pingUrlFn = game.match(/await fetch\(([\w$]+)\(`\/api\/stats`\),\{signal:AbortSignal\.timeout\(([\w$]+)\)\}\)/)?.[1];
  const measurePingsMatch = game.match(/measurePings\(\)\{return this\.pinging\?\?=Promise\.all\([\w$]+\.map\(async e=>\{let t=1\/0;for\(let n=0;n<3;n\+\+\)\{let n=performance\.now\(\);try\{await fetch\(`\$\{e\.machine\}\/w\/0\/health`,\{mode:`no-cors`,cache:`no-store`,signal:AbortSignal\.timeout\(([\w$]+)\)\}\),t=Math\.min\(t,performance\.now\(\)-n\)\}catch\{\}\}t<1\/0&&this\.pings\.set\(e\.id,Math\.round\(t\)\)\}\)\)\.then\(\(\)=>\{this\.pinging=null\}\)\}/);

  const i18nFn = landing.match(/([\w$]+)\(`landing\.journey`,/)?.[1];
  const trailerId = landing.match(/var [\w$]+=`([A-Za-z0-9_-]{11})`;function [\w$]+\(e\)\{let t=e\.querySelector\(`\.frame`\)/)?.[1];
  const landingCredits = landing.match(/\$\{[\w$]+\([\w$]+,[\w$]+\(`landing\.credits`,`Credits`\)\)\}/)?.[0];
  const landingSupport = landing.match(/<a href="\$\{[\w$]+(?:\(\))?\}" target="_blank" rel="noopener" data-panel="\$\{(?:[\w$]+\()?[\w$]+\(`title\.supportCreator`,`Support the creator`\)\)?\}">\$\{[\w$]+\(`title\.supportCreator`,`Support the creator`\)\}<\/a>/)?.[0];
  const landingDiscord = landing.match(/\$\{`<a href="\$\{[\w$]+\}" target="_blank" rel="noopener">Discord<\/a>`\}/)?.[0];

  if (titleDiscord && titleCredits && titleSupport && launcherFnHead && srvPick && i18nFn && trailerId && landingCredits && landingSupport && landingDiscord) {
    const modManifest = {
    clientScripts: ["brand.js"],
    ...(Array.isArray(existingWikiPatches) ? { wikiPatches: existingWikiPatches } : {}),
    patches: [
      {
        asset: "game.js",
        find: "<span>p</span><i class=\"pokeball\" aria-hidden=\"true\"></i><span>kem</span><span class=\"tld\">.onl</span>",
        replace: "<span>Pokemon</span> <span class=\"tld\">Forever</span>",
        expected: 3,
      },
      {
        asset: "landing-2.js",
        find: "<h1 class=\"mark\" aria-label=\"pokem.onl\"><span>p</span><i class=\"pokeball\" aria-hidden=\"true\"></i><span>kem</span><span class=\"tld\">.onl</span></h1>",
        replace: "<h1 class=\"mark\" aria-label=\"Pokemon Forever\"><span>Pokemon</span> <span class=\"tld\">Forever</span></h1>",
        expected: 1,
      },
      {
        asset: "landing-2.js",
        find: "<span class=\"splash\">p<i class=\"pokeball\"></i>kem<b>.onl</b></span>",
        replace: "<span class=\"splash pokemon-forever-splash\"><span>Pokemon</span><b>Forever</b></span>",
        expected: 1,
      },
      {
        asset: "landing.css",
        find: "#landing .splash{font:800 14cqw/1 var(--dv-font);",
        replace: "#landing .splash{font:800 12cqw/1 var(--dv-font);white-space:normal;",
        expected: 1,
      },
      {
        asset: "landing.css",
        find: "justify-content:center;align-items:baseline;display:flex;position:absolute;top:22%;left:0;right:0",
        replace: "justify-content:center;align-items:center;flex-direction:column;display:flex;position:absolute;top:22%;left:50%;right:auto;transform:translateX(-50%);width:100%;box-sizing:border-box;text-align:center",
        expected: 1,
      },
      {
        asset: "game.js",
        find: "Use only copies of games you own. pokem.onl is an unofficial fan game, not affiliated with Nintendo, The Pokémon Company or GAME FREAK, and supplies no game files.",
        replace: "Use only copies of games you own. Pokemon Forever is an unofficial fan game, not affiliated with Nintendo, The Pokémon Company or GAME FREAK, and supplies no game files.",
        expected: 1,
      },
      {
        asset: "landing-2.js",
        find: "pokem.onl is an unofficial, free fan game. It is not affiliated with or endorsed by Nintendo, The Pokémon Company, GAME FREAK or Creatures, and it supplies no game files: everything from the games is read from copies you provide.",
        replace: "Pokemon Forever is an unofficial, free fan game. It is not affiliated with or endorsed by Nintendo, The Pokémon Company, GAME FREAK or Creatures, and it supplies no game files: everything from the games is read from copies you provide.",
        expected: 1,
      },
      {
        asset: "landing-2.js",
        find: `<section class="files">\n    <div class="side"><h2 data-reveal="left">\${${i18nFn}(\`landing.bringGames\`,\`Bring your own games\`)}</h2><p data-reveal="left">\${${i18nFn}(\`landing.bringGamesText\`,\`pokem.onl draws its world, music and Pokémon from the games themselves, read from copies you own. You choose the files once in each browser; they are read on your device and never uploaded.\`)}</p></div>`,
        replace: `<section class="files" hidden>`,
        expected: 1,
      },
      {
        asset: "landing-2.js",
        find: `\`${trailerId}\``,
        replace: "`aY2aqP_jO_o`",
        expected: 1,
      },
      {
        asset: "landing-2.js",
        find: "</ol>\n  </section>\n  <section class=\"mobile\">",
        replace: `</ol>\n  </section>\n  <section class="content-overview" id="world-content">\n    <header class="co-head">\n      <small data-reveal="left">\${${i18nFn}(\`landing.contentEyebrow\`,\`By the numbers\`)}</small>\n      <h2 data-reveal="left">\${${i18nFn}(\`landing.contentTitle\`,\`A massive world, <em>packed with detail.</em>\`)}</h2>\n      <p data-reveal="left">\${${i18nFn}(\`landing.contentLead\`,\`Every generation, classic region, rare variant and side activity — all live in one persistent world.\`)}</p>\n    </header>\n    <div class="co-stats" data-reveal-stagger>\n      <div data-reveal><b>1,025</b><span>\${${i18nFn}(\`landing.statPokedex\`,\`National Pokédex species (Gen 1–9)\`)}</span></div>\n      <div data-reveal><b>92</b><span>\${${i18nFn}(\`landing.statForms\`,\`Mega & regional forms\`)}</span></div>\n      <div data-reveal><b>228</b><span>\${${i18nFn}(\`landing.statZones\`,\`Maps, caves & 28 Gyms\`)}</span></div>\n      <div data-reveal><b>454</b><span>\${${i18nFn}(\`landing.statItems\`,\`Items & 24+ Pokéball types\`)}</span></div>\n    </div>\n    <div class="co-grid" data-reveal-stagger>\n      <article data-reveal><h3>\${${i18nFn}(\`landing.cardPokemon\`,\`Pokémon & Forms\`)}</h3><p>\${${i18nFn}(\`landing.cardPokemonText\`,\`National Dex 1–1025 with 356 wild zone species plus events and raids. Includes 38 Mega Evolutions, 18 Alola, 16 Hisui, 15 Galar & 4 Paldea forms, 6 stat grades and 0.6×–1.7× size scaling.\`)}</p></article>\n      <article data-reveal><h3>\${${i18nFn}(\`landing.cardVariants\`,\`Variants & Rarities\`)}</h3><p>\${${i18nFn}(\`landing.cardVariantsText\`,\`Hunt Shiny (chain & skill-boosted), Crystal, Titan, Strong, Armor and Shadow Pokémon (catchable with Snag Balls). Four wild rarity tiers: Common, Local, Seasonal and Rare (plus Roamers & Outbreaks).\`)}</p></article>\n      <article data-reveal><h3>\${${i18nFn}(\`landing.cardRegions\`,\`Regions & Exploration\`)}</h3><p>\${${i18nFn}(\`landing.cardRegionsText\`,\`198 connected world nodes across Kanto, Johto, Hoenn, Sinnoh and the Sevii Islands — featuring 43+ towns, 151 caves & dungeons, 28 Gyms, dynamic day/night cycles, weather, mounts and ferries.\`)}</p></article>\n      <article data-reveal><h3>\${${i18nFn}(\`landing.cardSkills\`,\`Skills & Wardrobe\`)}</h3><p>\${${i18nFn}(\`landing.cardSkillsText\`,\`Choose your Origin & Backstory bonuses and master 21 Trainer Skill Trees (Ace, Type Ace, Breeder, Researcher, Medic, Rider and more). Customize with 203 wardrobe pieces, 24 hats, 28 dyes and disguise masks.\`)}</p></article>\n      <article data-reveal><h3>\${${i18nFn}(\`landing.cardActivities\`,\`Gathering & Minigames\`)}</h3><p>\${${i18nFn}(\`landing.cardActivitiesText\`,\`Mine & excavate 4 loot tiers (including 17 Arceus Plates & Tier 1–3 fossils), chop trees, fish, grow berries, cook at campfires, or play Slots, Voltorb Flip and live multiplayer Roulette at the Game Corner.\`)}</p></article>\n      <article data-reveal><h3>\${${i18nFn}(\`landing.cardSocial\`,\`Housing, PvP & Factions\`)}</h3><p>\${${i18nFn}(\`landing.cardSocialText\`,\`Rent houses or carve Secret Bases, breed at the Daycare, trade or run market stalls, climb the Battle Tower & Frontier, fight World Bosses, or join Team Rocket, Silph Co., the League or Police Duty.\`)}</p></article>\n    </div>\n  </section>\n  <section class="mobile">`,
        expected: 1,
      },
      {
        asset: "landing.css",
        find: "#landing .corner .lang-pick select option{color:#1c1f4a}",
        replace: "#landing .corner .lang-pick select option{color:#1c1f4a}#landing .files{display:none!important}#landing .content-overview{padding:clamp(64px,9vw,130px) var(--gutter);background:var(--deep);color:#f4f1e8;border-top:6px solid #2a4f9e}#landing .content-overview .co-head{max-width:780px;margin-bottom:48px}#landing .content-overview .co-head small{font:800 14px/1 var(--dv-font);text-transform:uppercase;letter-spacing:.1em;color:var(--gold);margin-bottom:14px;display:block}#landing .content-overview h2{color:#fff}#landing .content-overview h2 em{color:var(--gold);font-style:normal;display:block;margin-top:.12em}#landing .content-overview .co-head p{color:#b8c7e4;margin-top:20px;font-size:clamp(17px,1.5vw,20px);max-width:52ch}#landing .content-overview .co-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:24px 20px;text-align:center;background:var(--navy);border-radius:20px;padding:32px 24px;margin-bottom:40px;box-shadow:0 12px 32px #070d1a66}#landing .content-overview .co-stats>div{min-width:0;container-type:inline-size}#landing .content-overview .co-stats b{font:800 clamp(28px,16cqi,64px)/1 var(--dv-font);color:var(--gold);font-variant-numeric:tabular-nums;display:block}#landing .content-overview .co-stats span{color:#cfdcf5;margin-top:8px;font-size:15px;display:block}#landing .content-overview .co-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:22px}#landing .content-overview .co-grid article{background:#162344;border:1px solid #2b4270;border-radius:18px;padding:24px;box-shadow:0 6px 18px #070d1a40}#landing .content-overview .co-grid h3{font:800 21px/1.2 var(--dv-font);color:var(--gold);margin:0 0 10px}#landing .content-overview .co-grid p{color:#d7e1f4;font-size:15.5px;line-height:1.55}@media (max-width:960px){#landing .content-overview .co-grid{grid-template-columns:repeat(2,1fr)}}@media (max-width:700px){#landing .content-overview .co-stats{grid-template-columns:repeat(2,1fr)}#landing .content-overview .co-grid{grid-template-columns:1fr}}",
        expected: 1,
      },
      { asset: "game.js", find: titleDiscord, replace: "", expected: 1 },
      { asset: "game.js", find: titleCredits, replace: "", expected: 1 },
      { asset: "game.js", find: titleSupport, replace: "", expected: 1 },
      { asset: "landing-2.js", find: landingCredits, replace: "", expected: 1 },
      { asset: "landing-2.js", find: landingSupport, replace: "", expected: 2 },
      { asset: "landing-2.js", find: landingDiscord, replace: "", expected: 2 },
      { asset: "game.js", find: launcherFnHead, replace: `${launcherFnHead}return;`, expected: 1 },
      { asset: "game.js", find: srvPick, replace: "", expected: 1 },
      ...(pingUrlFn && measurePingsMatch ? [{
        asset: "game.js",
        find: measurePingsMatch[0],
        replace: `measurePings(){return this.pinging??=(async()=>{let t=1/0,n=performance.now();try{await fetch(${pingUrlFn}(\`/api/ping\`),{cache:\`no-store\`,signal:AbortSignal.timeout(${measurePingsMatch[1]})}),t=performance.now()-n}catch{}this.pings.set(this.serverNow,t<1/0?Math.max(1,Math.round(t)):0),this.pinging=null})()}`,
        expected: 1,
      }] : []),
      ...(landing.includes("The connection to pokem.onl dropped") ? [{
        asset: "landing-2.js",
        find: "The connection to pokem.onl dropped",
        replace: "The connection to Pokemon Forever dropped",
        expected: 1,
      }] : []),
      ...(landing.includes("`pokem.onl trailer`") ? [{
        asset: "landing-2.js",
        find: "`pokem.onl trailer`",
        replace: "`Pokemon Forever trailer`",
        expected: 1,
      }] : []),
      ...(accountLink.includes('<h1 class="mark" aria-label="pokem.onl"><span>p</span><i class="pokeball" aria-hidden="true"></i><span>kem</span><span class="tld">.onl</span></h1>') ? [{
        asset: "account-link.js",
        find: '<h1 class="mark" aria-label="pokem.onl"><span>p</span><i class="pokeball" aria-hidden="true"></i><span>kem</span><span class="tld">.onl</span></h1>',
        replace: '<h1 class="mark" aria-label="Pokemon Forever"><span>Pokemon</span> <span class="tld">Forever</span></h1>',
        expected: 1,
      }] : []),
      ...(authoredWorld.includes("trainers are playing pokem.onl right now") ? [{
        asset: "authoredworld.js",
        find: "trainers are playing pokem.onl right now",
        replace: "trainers are playing Pokemon Forever right now",
        expected: 1,
      }] : []),
      ...(statusBadge.includes("pokem.onl is completely free to play.") ? [{
        asset: "status-badge.js",
        find: "pokem.onl is completely free to play.",
        replace: "Pokemon Forever is completely free to play.",
        expected: 1,
      }] : []),
      ...(game.includes("`pokem.onl Staff`") ? [{
        asset: "game.js",
        find: "`pokem.onl Staff`",
        replace: "`Pokemon Forever Staff`",
        expected: 1,
      }] : []),
      ...(game.includes("title:`pokem.onl`") ? [{
        asset: "game.js",
        find: "title:`pokem.onl`",
        replace: "title:`Pokemon Forever`",
        expected: 1,
      }] : []),
      ...(staffUi.includes("reason:`pokem.onl closing`") ? [{
        asset: "staff-ui.js",
        find: "reason:`pokem.onl closing`",
        replace: "reason:`Pokemon Forever closing`",
        expected: 1,
      }] : []),
    ],
  };

    fs.writeFileSync(modJsonPath, JSON.stringify(modManifest, null, 2) + "\n", "utf8");
  } else if (!fs.existsSync(modJsonPath)) {
    throw new Error("Could not detect pokemon-forever anchors in assets/game.js or assets/landing-2.js.");
  }

  fs.mkdirSync(modAssets, { recursive: true });
  for (const name of ["game.js", "rom-autoload.js", "client-entry.js", "brand.js"]) {
    fs.rmSync(path.join(modAssets, name), { force: true });
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  manifest.name = "Pokemon Forever";
  manifest.short_name = "Pokemon Forever";
  fs.writeFileSync(path.join(modAssets, "pokemon-forever.webmanifest"), `${JSON.stringify(manifest, null, 2)}\n`);
  return { files: ["pokemon-forever.webmanifest"], clientScripts: 1 };
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const result = buildPokemonForeverMod();
  console.log(`Prepared Pokemon Forever mod (${result.files.length} asset and ${result.clientScripts} client script).`);
}
