import assert from "node:assert";
import { l as setLang, u as translate, c as translateText, n as supported, r as displayNames, d as initPromise } from "./assets/i18n-CZk-z1vk.js";

console.log("=== Hungarian Locale Verification ===");

// 1. Supported languages list
console.log("1. Checking supported languages...");
assert(supported.includes("hu"), "Supported array must include 'hu'");
assert.strictEqual(displayNames["hu"], "Magyar", "Display name for 'hu' must be 'Magyar'");
console.log("   -> OK! 'hu' is in supported languages list with display name 'Magyar'.");

// 2. Await initialization
console.log("2. Initializing i18n...");
await initPromise;
console.log("   -> OK! i18n initialized.");

// 3. Switch language to 'hu'
console.log("3. Switching language to 'hu'...");
await setLang("hu");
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

  // Transit & Systems
  ["transit.ferryman", "Ferryman", "Révész"],
  ["transit.purser", "Purser", "Hajóbiztos"],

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
  ["+10% experience from trainer battles.", "+10% tapasztalat edzőcsatákból."],
  ["+10% experience from wild battles.", "+10% tapasztalat vad csatákból."],
  ["+10% prize money from trainers.", "+10% pénzdíj edzőktől."],
  ["(+100 for a rich offering)", "(+100 bőséges felajánlásért)"],
  ["@{0}'s messages are full for now.", "@{0} üzenetei pillanatnyilag megteltek."],
];

for (const [en, expected] of saidTests) {
  const actual = translateText(en);
  assert.strictEqual(actual, expected, `Mismatch for said text "${en}": expected "${expected}", got "${actual}"`);
}
console.log(`   -> OK! All ${saidTests.length} dialogue strings translated correctly.`);

console.log("=== ALL HUNGARIAN LOCALIZATION TESTS PASSED! ===");
