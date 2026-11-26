# Kliens visszafejtési állapot

## Megállapított helyzet

A kliens publikus, statikusan kiszolgált JavaScriptből indul. Az upstream fájlok hash-elt nevekkel és több dinamikus importtal érkeznek. A projektben nincs forráskód, source map vagy szerverimplementáció.

Ez nem teljes szerver-visszafejtés: csak a kliens által látható protokolltérkép és a saját MVP szerver kompatibilitási rétege készült el.

## Jelenlegi kliensbuild

- Frissített kliensverzió: `v2026.11.26.4` (`5e40fc747c0d` buildazonosító).
- Az `index.html` mindig a hash nélküli `assets/client-entry.js` fájlt tölti; ez a `main.js` aliasból indítja a klienst, a stílusokat pedig a buildmanifestből tölti be.
- Az upstream hash-elt források változatlanul a `client-source/assets/` könyvtárban maradnak. A kiszolgált `assets/` könyvtárban stabil aliasok vannak; a `build-client-assets.mjs` átírja a kódon belüli assethivatkozásokat.
- A `download_assets.py` a live belépő HTML és függőségi gráf alapján frissíti a `client-build.json` fájlt; az `assets/client-assets.json` a forrás- és aliasnevek megfeleltetése.
- Frissítés: `./update-client.sh` (vagy `npm run update:client`). A generált aliasokat ne szerkeszd kézzel; külön mod overlay-ben lehet őket felülírni, lásd `mods/README.md`.
- Automatikusan alkalmazkodó mod builderek: a `build-rom-autoload-mod.mjs` és a `build-legacy-client-features-mod.mjs` (33 dinamikus patch: pl. `B.serverDecides = !1`, `e.grades ?? []` fallback, SUP gomb és Supporter beállítások fül elrejtése, folyamatos party wild sync, gyógyítás/XP/elkapás/küldetésjutalmak kliensoldali feloldása) a `build-mod-overlays.mjs`-en keresztül kliensfrissítés után is újraépíthetők.
- Az aktív kliens build a `main.js`/`game.js` stable aliasokat és a hozzájuk tartozó adat-, stílus- és workerfájlokat használja.
- A kliens által használt HTTP útvonaljelöltek nyilvántartása a `protocol-http_paths.txt` fájlban található; a kivonat a minifikált kliensből származik, ezért URL-sablonokat és nem feltétlenül önálló végpontokat is tartalmaz.
- A helyi szerver implementálja a kliens party-lista, Account Box keresés, workshop draft/beküldés/review, RP-jelölés és szerkesztési draft kéréseit. Az API-kód a `server/routes/` alatt, a party WebSocket-művelet a `server/ws/social.js` fájlban található.
- Az implementált útvonal nem jelent teljes eredeti játékszabály-kompatibilitást: több meglévő handler továbbra is részleges választ vagy leegyszerűsített állapotkezelést használ.

## Transport

- WebSocket fő csatorna: `${server}/ws?region=<region>&n=<channel>&c=<character-id>`
- Presence csatorna: `${server}/api/presence?c=<character-id>`
- WebSocket subprotocolok: `pmp`, `key.<session-token>`
- JSON üzenetek: `{ t: "<type>", ...fields }`
- Egyszerű szöveges ping/pong: `ping`, `pong`
- Fő csatlakozási üzenet: `join`
- Fő állapotüzenet: `state`
- Szerver üdvözlő üzenete: `welcome`
- Roster frissítés: `roster`

## A kivont manifestum

Lásd `protocol-manifest.json`:

- 117 küldött üzenettípusjelölt
- 285 fogadott/kezelési üzenettípusjelölt
- 53 HTTP API útvonaljelölt
- 139 további üzenettípus ellenőrzés

## HTTP API csoportok

- fiók: `/api/login`, `/api/register`, `/api/logout`, `/api/me`
- karakterek: `/api/characters`, `/api/characters/:id`
- mentés: `/api/save`
- társaság: `/api/friends`, `/api/mail`, `/api/letter(s)`, `/api/party?` műveletek
- világ: `/api/world/edits`, `/api/channels`, `/api/stats`, `/api/events`, `/api/ping`, `/api/map/players`, `/changelog.json`
- harc/rangsor/esemény: `/api/match`, `/api/ladder`, `/api/tourneys`, `/api/tourney`
- RP és posta: `/api/mail`, `/api/claim`, `/api/rp`, `/api/rp/buy`, `/api/rp/referrer`, `/api/rp/told`
- guild/plaza: `/api/guild`, `/api/plaza*`
- moderáció/staff: `/api/mod/ban`, `/api/staff/*`
- kliensoldali kiegészítések: `/api/parties`, `/api/account-box/search`, `/api/leaders`, `/api/workshop/*`, `/api/edit/draft`
- staff-panel: `/api/mod/bans`, `/api/staff/players`, `/api/staff/roles`, `/api/staff/give`, `/api/staff/reports`, `/api/staff/log`, `/api/staff/profile`, `/api/staff/economy`, `/api/staff/rp`, `/api/staff/save`, `/api/staff/map-backups`
- sprite és térkép proxy/cache: `/api/sprites/:id(/shiny)` (`server/routes/world.js`, `download-sprites.mjs`) és `/maps/*` (`server/assets.js`, `download-maps.mjs`) helyi fájl-cache-sel.
- Patreon-link: az útvonal explicit `501` választ ad, mert OAuth integráció nincs konfigurálva.

## Helyi szerver lefedettség

A helyi szerver azonosított hiányzó HTTP-kérései most route-ot és integrációs tesztet kaptak. A következő, már létező válaszok azonban még nem teljes értékű játékmenetek: a levél-/claim/grace műveletek, egyes plaza műveletek, a staff Pokémon-szerkesztés, valamint több eredeti harc-, NPC-, guild- és piac-szabály. A WebSocketen relézett, de külön handlerrel nem kezelt üzenettípusok továbbítása önmagában nem implementálja azok szemantikáját.

A quest-kezelés megakadályozza ugyanazon stage/part, illetve az Oak/Elm egyszeri jutalmának ismételt jóváírását. A kliens által beküldött quest-azonosítókat és szakaszokat azonban még nem validálja teljes, szerveroldali quest-definíciók alapján.

Oak és Elm quest teljesítésekor a szerver most a kliens settlement protokollján keresztül is jóváírja a `pokeBall: 10`, `potion: 5`, `antidote: 3`, `repel: 2` tárgyakat, és frissíti a felhőmentést. A korábban teljesített, de még nem jutalmazott ilyen questek az új szerverre való következő csatlakozáskor egyszeri visszamenőleges jóváírást kapnak; a régi futó szerverfolyamatot újra kell indítani, mielőtt ez érvénybe lép.

### Újonnan visszafejtett és implementált WS protokollok

- **Mozgás és beltéri láthatóság (`f`, `s`, `mv`, `cross`, `place`):** a `s` üzenetnél eltávolítva a duplikált `f` + `s` szórás (ami remegést okozott); `cross` zónaváltáskor megmarad a játékos állapota; beltéri `place` váltáskor `roster` + `f` póz frissül.
- **Party és Party Sync (`party`, `tok`, `wild`):** a `sign`/`join` műveletek szinkronizálják a `tok` mezőt; a kliensoldali `syncLegacyPartyWilds` mod biztosítja, hogy a party tagok ugyanazokat a vad Pokémonokat lássák (`tier` és `grades` mezőkkel).
- **Kiütés és felélesztés (`down`):** `fell` (időkorlátos kiütés), `help` (felélesztés megkezdése), `heal` (`up` felkelés), `out` (`gone` eltűnés), valamint belépéskori `list` szinkron.
- **Távoli Pokémon inspect (`peek`):** a kliens `E` billentyűre `{ t: "peek", id, slot, dex }` üzenetet küld a szobabeli kapcsolat `id`-jával; a szerver `saves` (`MAIN` mentés) vagy szobabeli `party` alapján `{ t: "peek", id, ok, rec, owner }` választ ad a `ranchmon` kártyához (`rec` hiányában a kliens `Iq(null)` hiba-hangjelzést ad).
- **Loot rendszer (`loot`, `piles`, `fell`, `settled`, `refused`):** a kliens (`Jxe`/`Kxe`) számolja ki az elejtett pénzt/tárgyakat; a szerver `of: "loot"` mezővel küldi a `refused` választ (enélkül a kliens `claiming` zára 15 mp-re beragad), `fell` üzenettel jelzi a saját elejtett zsák helyét (`{ place, x, z, left }`), és belépéskor/szóráskor takarítja a lejárt kupacokat.
- **Kitermelés és Bogyófarm (`dig`, `farm`):**
  - `dig` (`start`, `hit`, `stop`, `smash` -> `site`, `hit`, `found`, `settled`, `no`): belépéskor/zónaváltáskor `sites` szinkron, kimerült pont védelem, és a kliens `names.js` ártáblája alapján érték szerinti `common` / `uncommon` / `rare` / `very_rare` drop-kategóriák (`server/dig.js`).
  - `farm` (`plant`, `pick` -> `crops`, `got`, `no`, `settled`): a kliens `names.js` `T4` függvényének eredeti időzítéseivel (6ó érés, 8ó tulajdonosi védelem, 72ó hervadás, max 4 aktív bokor).
- **Mellékküldetés (`errand`):** `op: "step"` válasza visszaadja az `of: message.op`, `quest` és `step` mezőket.

## Hátralévő / részlegesen lefedett területek

A korábban hiányzónak jelölt elemek (dinamikus JS modulok és verziószinkron, indító WebSocket frame-ek a `live_capture.json`-ban, a fő WS-üzenetek szerveroldali kezelői, hitelesítés és SQLite mentés, battle/encounter/world-transition állapotgépek, valamint a `roms-source/`, `maps/` és sprite-adatok) már megvannak. A teljes eredeti szerverrel való egyezéshez jelenleg még az alábbiak részlegesek vagy hiányoznak:

- formális típusdefiníciók (`.d.ts` / JSON Schema) generálása a `protocol-manifest.json` és a `server/ws/` üzenetsémák alapján
- a kliens által küldött quest-azonosítók és szakaszok teljes, szerveroldali definíciók alapján történő validációja
- egyes egyszerűsített szerveroldali játékszabályok finomítása (pl. egyes plaza-, levél/claim/grace-, staff Pokémon-szerkesztő, guild-, NPC- és piac-műveletek)
- `/api/patreon/link` OAuth integráció (jelenleg szándékosan `501`-et ad)

## Jogi és biztonsági határ

- Saját ROM/ROM-változat fájlokat csak a felhasználó által birtokolt példányból lehet használni.
- A hivatalos szerver hitelesítő adatait, privát kulcsait vagy egyedi szerver titkait nem kell és nem szabad gyűjteni.
- A visszafejtett kliensprotokollt is saját szerveren kell implementálni, nem a hivatalos szerver megkerülésére vagy terhelésére.
