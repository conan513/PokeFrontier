import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { applyModPatches } from "./build-mod-overlays.mjs";
import { resolveModOverride } from "./server/mods.js";

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "pokefrontier-hu-locale-"));
const tempAssets = path.join(tempRoot, "assets");
fs.mkdirSync(tempAssets, { recursive: true });
const projectRoot = path.dirname(fileURLToPath(import.meta.url));
const previousWindow = globalThis.window;
globalThis.window = { dispatchEvent: () => false };
assert.equal(
  resolveModOverride("/assets/hu-memo.js", projectRoot),
  path.join(projectRoot, "mods", "hungarian-locale", "assets", "hu-memo.js"),
);
const modManifest = JSON.parse(fs.readFileSync(new URL("./mods/hungarian-locale/mod.json", import.meta.url), "utf8"));
const namesSource = fs.readFileSync(new URL("./assets/names.js", import.meta.url), "utf8");
const localizedNamesSource = applyModPatches(namesSource, modManifest.patches, "hungarian-locale", "names.js");
assert.ok(localizedNamesSource.includes('hu:[`9`]'), "Hungarian Pokémon names should fall back to PokeAPI's English names");
const assetsDir = path.join(projectRoot, "assets");
const i18nPatches = modManifest.patches.filter((patch) => patch.asset === "i18n.js");
const i18nSource = fs.readFileSync(path.join(assetsDir, "i18n.js"), "utf8");
assert.ok(i18nPatches.every((patch) => i18nSource.includes(patch.find)), "Expected assets/i18n.js to own the i18n patch anchors");
const localizedI18nSource = applyModPatches(i18nSource, i18nPatches, "hungarian-locale", "i18n.js");
const traditionalChineseImport = i18nPatches[0].find.match(/"\.\/locales\/zh-hant\.json":\(\)=>m\(\(\)=>import\(`[^`]+`\),\[\]\)/)?.[0];
assert.ok(traditionalChineseImport && localizedI18nSource.includes(traditionalChineseImport), "Adding Hungarian must preserve the current Traditional Chinese import");
for (const file of fs.readdirSync(assetsDir)) {
  if (file !== "i18n.js") fs.symlinkSync(path.join(assetsDir, file), path.join(tempAssets, file));
}
fs.writeFileSync(path.join(tempAssets, "i18n.js"), localizedI18nSource);
for (const file of fs.readdirSync(new URL("./mods/hungarian-locale/assets", import.meta.url))) {
  fs.copyFileSync(new URL(`./mods/hungarian-locale/assets/${file}`, import.meta.url), path.join(tempAssets, file));
}
const {
  l: setLang,
  u: translate,
  c: translateText,
  m: supported,
  h: displayNames,
} = await import(pathToFileURL(path.join(tempAssets, "i18n.js")).href);

console.log("=== Hungarian Locale Verification ===");

// 1. Supported languages list
console.log("1. Checking supported languages...");
assert(supported.includes("hu"), "Supported array must include 'hu'");
assert.strictEqual(displayNames["hu"], "Magyar", "Display name for 'hu' must be 'Magyar'");
console.log("   -> OK! 'hu' is in supported languages list with display name 'Magyar'.");

// 2. Await initialization
console.log("2. Initializing i18n...");
await new Promise((resolve) => setTimeout(resolve, 150));
console.log("   -> OK! i18n initialized.");

// 3. Switch language to 'hu'
console.log("3. Switching language to 'hu'...");
await setLang("hu");
// Wait for async words/ background loader to populate
await new Promise(r => setTimeout(r, 150));
console.log("   -> OK! Active language set to 'hu'.");

// 4. Test UI translations across all key areas
console.log("4. Testing UI translations (O)...");
const uiTests = [
  // Landing page
  ["landing.latest", "Latest", "Legújabb"],
  ["landing.oneOnline", "1 trainer online now", "1 edző online most"],
  ["landing.featWorld", "One world for everyone", "Mindenki egyetlen világban"],
  ["landing.openIt", "Open it", "Megnyitás"],

  // Title / Login screen
  ["title.logIn", "Log in", "Bejelentkezés"],
  ["title.welcomeBack", "Welcome back!", "Üdv újra itt!"],
  ["title.playOffServer", "Play without server (offline)", "Játék offline (szerver nélkül)"],
  ["title.connecting", "Connecting…", "Csatlakozás…"],
  ["net.connectionLost", "Connection to the server was lost. Trying to reconnect…", "Megszakadt a kapcsolat a szerverrel. Újracsatlakozás..."],
  ["net.connectionRestored", "Connection restored. You are back online.", "Helyreállt a kapcsolat. Újra online vagy!"],

  // Loading tips
  ["loading-tips.noJump", "No jump", "Nincs ugrás gomb: menj a perem vagy szakadék felé, és az edződ magától leugrik vagy felmászik."],
  ["loading-tips.friendship", "Friendship", "A gyógyító tárgyak növelik a barátságot; a barátsággal fejlődő Pokémonok akkor fejlődnek, ha már teljesen elkötelezettek melletted."],
  ["loading-tips.fullParty", "Full party", "Ha a csapatod tele van, az új fogások a PC-be kerülnek: használd a Pokémon Központ számítógépét a dobozok rendezéséhez."],

  // Game tab
  ["game-tab.reportBug", "Report a bug", "Hiba bejelentése"],
  ["game-tab.startNewGame", "Start a new game", "Új játék indítása"],
  ["game-tab.yourTrainer", "Your trainer", "Edződ"],
  ["game-tab.status", "Status", "Állapot"],

  // Settings
  ["settings.title", "Settings", "Beállítások"],
  ["settings.language", "Language", "Nyelv"],
  ["settings.customCursors", "Game cursors", "Egyedi kurzorok"],
  ["settings.clock24", "24-hour clock", "24 órás óraformátum"],
  ["settings.minimap", "Minimap", "Kistérkép"],
  ["settings.speechBubbles", "Speech bubbles", "Szövegbuborékok"],

  // Combat conditions
  ["conditions.frozenSolid", "Frozen solid!", "Csonttá fagyott!"],
  ["conditions.paralyzed", "Paralyzed!", "Megbénult!"],
  ["conditions.electricTerrain", "Electric terrain!", "Elektromos terep!"],
  ["conditions.wentBerserk", "Went berserk!", "Megvadult!"],
  ["conditions.mustRecharge", "It must recharge!", "Újra kell töltődnie!"],
  ["conditions.crashed", "Crashed!", "Tovább robogott és becsapódott!"],
  ["conditions.brokeFree", "Broke free!", "Kiszabadult!"],

  // Battle log & Controls
  ["battle-log.fellHarshly", "{stat} fell harshly", "{stat} meredeken esett"],
  ["settings.controls.everyoneBack", "Everyone come back", "Mindenki, gyere vissza"],
  ["keymap.aim.does", "Hold: aim", "Nyomva tartva: a kurzor a legközelebbi ellenfélre céloz a kattintáshoz, támadás gombhoz és dobáshoz"],

  // Transit & Systems
  ["transit.ferryman", "Ferryman", "Révész"],
  ["transit.purser", "Purser", "Hajóbiztos"],
  ["transit.ticketsHead", "Tickets", "Jegyek"],
  ["transit.departuresHead", "Departures", "Indulások"],

  // Bag & Items
  ["bag.pokeBallName", "Poké Ball", "Poké-labda"],
  ["bag.greatBallName", "Great Ball", "Szuperlabda"],
  ["bag.ultraBallName", "Ultra Ball", "Ultralabda"],
  ["bag.potionName", "Potion", "Gyógyital"],
  ["bag.reviveName", "Revive", "Élesztő"],
  ["bag.bikeVoucherName", "Bike Voucher", "Bicikli utalvány"],
  ["bag.rootFossilOf", "a plant root", "egy növényi gyökér"],

  // General UI
  ["uitext.menu", "Menu", "Menü"],
  ["uitext.party", "Party", "Csapat"],
  ["uitext.bag", "Bag", "Táska"],
  ["hud.exp", "EXP", "XP"],
  ["menus.exp", "EXP", "XP"],
  ["menus.date", "Date", "Dátum"],
  ["menus.hatchedOn", "Hatched", "Kikelt"],
  ["menus.evolvedOn", "Evolved", "Fejlődött"],
  ["pokebox.markKind", "Special Trait", "Különlegesség"],
  ["pokebox.crystal", "Crystal", "Crystal"],
  ["pokebox.shiny", "Shiny", "Shiny"],
  ["pokebox.strong", "Strong", "Erős"],
  ["pokebox.titan", "Titan", "Titan"],
  ["pokebox.crystalBenefit", "Rare crystalline form. Purely visual — does not boost stats.", "Ritka kristályos változat. Csak látványbeli különlegesség, a statokat nem növeli."],
  ["pokebox.shinyBenefit", "Rare alternate colouration. Purely visual — does not boost stats.", "Ritka színváltozat. Csak látványbeli különlegesség, a statokat nem növeli."],
  ["pokebox.strongBenefit", "Strong tier grants +15% Max HP and tends to roll higher base stat grades than normal.", "Az Erős fokozat +15% max HP-t ad, és gyakrabban ad magasabb alap stat-grade értékeket."],
  ["pokebox.titanBenefit", "Titan tier grants +60% Max HP, larger size (1.5× weight), and tends to roll higher base stat grades.", "A Titan fokozat +60% max HP-t, nagyobb termetet (1,5× súlyt) és magasabb alap stat-grade értékeket ad."],
  ["uitext.orders", "Orders", "Parancsok"],
  ["uitext.dodge", "Dodge", "Kitérés"],
  ["uitext.ride", "Ride", "Lovaglás"],
  ["boot.fly", "Fly", "Repülés"],
  ["boot.teleport", "Teleport", "Teleportálás"],
  ["worldmap.townMap", "Map", "Térkép"],
  ["appearance.appearance", "Appearance", "Kinézet"],
  ["daycare.egg", "Egg", "Tojás"],
  ["stall-ui.title", "Stall", "Piaci stand"],
  ["duel-ui.victory", "Victory!", "Győzelem!"],
];

for (const [key, fallback, expected] of uiTests) {
  const actual = translate(key, fallback);
  assert.strictEqual(actual, expected, `Mismatch for key ${key}: expected "${expected}", got "${actual}"`);
}
console.log(`   -> OK! All ${uiTests.length} sample UI keys translated correctly.`);

// 5. Test Dialogue/Said translations
console.log("5. Testing dialogue text translations (R)...");
const saidTests = [
  ["[happy] Oh, hello there! You've caught me between field trips. I'm Birch! You don't happen to have seen my bag, have you?", "[happy] Szervusz! Épp két terepmunka között kaptál el. Birch vagyok! Nem láttad véletlenül a táskámat?"],
  ["[sweat] Looking for the professor? Join the club. He's out. He's always out.", "[sweat] A professzort keresed? Állj be a sorba. Nincs itt. Soha sincs itt."],
  ["[...] Can I tell you a secret? I'm not that into Pokémon. I just wanted to travel, and you need a license for that.", "[...] Elárulhatok egy titkot? Nem is érdekelnek annyira a Pokémonok. Csak utazni akartam, ahhoz pedig engedély kell."],
  ["Watch out for the Poochyena on Route 101. They chase you if you run. So don't run, okay? Just walk really fast.", "Vigyázz a Poochyenákkal a 101-es úton. Ha futsz, üldözőbe vesznek. Szóval ne fuss, jó? Csak sétálj nagyon gyorsan."],
  ["Going through Granite Cave? It runs under the hill from the beach to town. The upper floor's easy, but bring a light for the lower one. Dark as the inside of a boot.", "A Gránit-barlangon mész át? A hegy alatt vezet a parttól a városig. A felső szint könnyű, de az alsóra hozz lámpát. Olyan sötét van, mint egy csizmában."],
  ["Have you heard this week's? \"Ride the wave.\" Brawly said it once and now the whole island says it about everything. Even soup!", "Hallottad már az e heti szólást? „Lovagold meg a hullámot.” Brawly egyszer mondta, most meg az egész sziget mindenre ezt mondja. Még a levesre is!"],
  ["[happy] My favourite's from my mother's day: 'Don't wake a Wailmer.' Nobody knows what it meant. I still say it every morning.", "[happy] A kedvencem anyám idejéből való: „Ne ébressz fel egy Wailmert.” Senki sem tudja, mit jelentett. Én mégis minden reggel elmondom."],
  ["Isn't this view something? Dewford's peak, the shoals, the reef! Stand still and the Wingull ride the updraft right past your nose.", "Ugye milyen csodás ez a kilátás? Dewford csúcsa, a zátonyok, a korallpad! Maradj mozdulatlan, és a Wingullök az orrod előtt lovagolják meg a felszálló légáramlatot."],
  ["+10% experience from trainer battles.", "+10% tapasztalat edzőcsatákból."],
  ["+10% experience from wild battles.", "+10% tapasztalat vad csatákból."],
  ["+10% prize money from trainers.", "+10% pénzdíj edzőktől."],
  ["(+100 for a rich offering)", "(+100 bőséges felajánlásért)"],
  ["@{0}'s messages are full for now.", "@{0} üzenetei pillanatnyilag megteltek."],
  ["...Hm? I'm awake. It's quiet out, isn't it? Wake me if it gets loud.", "...Hm? Ébren vagyok. Olyan csend van odakint, nem? Ébressz fel, ha zajos lesz."],
  ["...If the Jigglypuff starts singing, run for the door. Quick...", "...Ha Jigglypuff énekelni kezd, rohanj az ajtóhoz. Gyorsan..."],
  ["...Mm? Oh. Hello, stranger. Nao and I have been here forty years, or so. We never counted. Counting's for people who plan to leave.", "...Hm? Ó. Üdv, idegen. Naóval úgy negyven éve vagyunk itt. Soha nem számoltuk. Az számolgat, aki el akar menni."],
  ["...You noticed me. That is unfortunate. International Police. You may call me Looker. Everyone does. I do not know why.", "...Észrevettél. Ez sajnálatos. A Nemzetközi Rendőrségtől vagyok. Hívj Lookernek. Mindenki így tesz. Nem tudom, miért."],
  ["A Poochyena barked at you every day on the walk home, until the day you barked back.", "Poochyena minden nap rád ugatott hazafelé menet, míg egy nap vissza nem ugattál neki."],
  ["A Togepi hatched in your hands, and you were the first thing it ever saw.", "Togepi a kezedben kelt ki, és téged látott meg először."],
  ["A barred gate. Something nearby must work it.", "Elzárt kapu. Valaminek a közelben ki kell nyitnia."],
  ["A berry it eats comes back up four seconds later and works again.", "Az elfogyasztott bogyó négy másodperc múlva visszajön, és újra használható."],
  ["A Boulder Badge! Now that's a story. Slow start, hard middle, satisfying rock. Mind if I steal it?", "Szikla-jelvény! Na, ez aztán a történet. Lassú kezdés, kemény közép, ütős befejezés. Kölcsönvehetem?"],
  ["A Cascade Badge! I'm putting that in my research under \"empirical results\". Please don't let your Pokémon read it.", "Csobogójelvény! Ezt beírom a kutatásomba a „tapasztalati eredmények” cím alá. Kérlek, ne hagyd, hogy a Pokémonod elolvassa."],
  ["A Charmander waits on a shore rock for a trainer who abandoned it. Rei wants someone to give it a real home.", "Charmander egy parti sziklán várja az edzőt, aki magára hagyta. Rei azt szeretné, ha valaki igazi otthont adna neki."],
  ["A Bagon headbutted the cliff behind your house every day, trying to fly, and you could not help cheering it on.", "Bagon minden nap a házad mögötti sziklát öklelte a fejével, repülni próbálva, te pedig nem bírtad ki, hogy ne szurkolj neki."],
  ["A Bulbasaur used to sleep in the sun outside your back door, and one morning it simply came in.", "Bulbasaur a hátsó ajtód előtt sütkérezett a napon, aztán egy reggel egyszerűen besétált hozzád."],
];

for (const [en, expected] of saidTests) {
  const actual = translateText(en);
  assert.strictEqual(actual, expected, `Mismatch for said text "${en}": expected "${expected}", got "${actual}"`);
}
console.log(`   -> OK! All ${saidTests.length} dialogue strings translated correctly.`);

// 6. Test Quest & NPC dialogue strings
console.log("6. Testing Quest titles and NPC dialogue translations...");
const questTests = [
  ["The Bird Census", "A madárszámlálás"],
  ["Lost on the Quarry Road", "Eltévedve a kőfejtő úton"],
  ["Bug Season", "Bogárszezon"],
  ["The Burrow Study", "A járat-tanulmány"],
  ["Oh, you've got a Pokédex now! Then you can help with my bird census.", "Ó, most már van Pokédexed! Akkor tudsz segíteni a madárszámlálásomban."],
  ["Petrel: Hats on. Smile. You're salesmen, tourists, men waiting for a bus. Nobody looks twice at a man waiting for a bus.", "Petrel: Kalapokat fel. Mosolyogjatok. Kereskedők vagytok, turisták, buszra váró emberek. Senki sem néz meg kétszer egy férfit, aki a buszra vár."],
  ["Giovanni: Quiet. All of you. The League thinks we're finished. They're wrong.", "Giovanni: Csendet! Mindannyian! A Liga azt hiszi, végeztünk. Ténykedésük téves."],
];

for (const [en, expected] of questTests) {
  const actual = translateText(en);
  assert.strictEqual(actual, expected, `Mismatch for quest text "${en}": expected "${expected}", got "${actual}"`);
}
console.log(`   -> OK! All ${questTests.length} sample quest and dialogue lines translated correctly.`);

// 7. Test NPC UI Dialogues
console.log("7. Testing NPC UI dialogue keys...");
const npcUiTests = [
  ["rooms.nurseWelcome", "Welcome to the Pokémon Center!", "[happy] Üdvözlünk a Pokémon Központban! Hadd lássam el a Pokémonjaidat egy pillanatra."],
  ["rooms.nurseDone", "All done!", "[heart] …Készen is vagyunk! A Pokémonjaid újra makkegészségesek. Gyere vissza bármikor!"],
  ["opening.aweEmber", "Look at that flame!", "[!] Hű, nézd azt a lángot! Igazi harcos, az biztos."],
  ["phone.bragHi1", "Lucky you", "Á, te vagy az! Mázlista vagy, épp két győzelem között kaptál el."],
  ["riding.cardRide", "{key}: ride", "{key}: lovaglás"],
  ["cruise.promenadeDeck", "Promenade Deck", "Sétálófedélzet"],
];

for (const [key, fallback, expected] of npcUiTests) {
  const actual = translate(key, fallback);
  assert.strictEqual(actual, expected, `Mismatch for NPC UI key "${key}": expected "${expected}", got "${actual}"`);
}
console.log(`   -> OK! All ${npcUiTests.length} NPC UI keys translated correctly.`);

console.log("=== ALL HUNGARIAN LOCALIZATION TESTS PASSED! ===");
fs.rmSync(tempRoot, { recursive: true, force: true });
if (previousWindow === undefined) delete globalThis.window;
else globalThis.window = previousWindow;
