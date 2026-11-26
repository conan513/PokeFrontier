# Kliens visszafejtési állapot

## Megállapított helyzet

A kliens publikus, statikusan kiszolgált JavaScriptből indul. Az upstream fájlok hash-elt nevekkel és több dinamikus importtal érkeznek. A projektben nincs forráskód, source map vagy szerverimplementáció.

Ez nem teljes szerver-visszafejtés: csak a kliens által látható protokolltérkép és a saját MVP szerver kompatibilitási rétege készült el.

## Jelenlegi kliensbuild

- Frissített kliensverzió: `v2026.11.24.16` (`e1df74fcf8de` buildazonosító).
- Az `index.html` mindig a hash nélküli `assets/client-entry.js` fájlt tölti; ez a `main.js` aliasból indítja a klienst, a stílusokat pedig a buildmanifestből tölti be.
- Az upstream hash-elt források változatlanul a `client-source/assets/` könyvtárban maradnak. A kiszolgált `assets/` könyvtárban stabil aliasok vannak; a `build-client-assets.mjs` átírja a kódon belüli assethivatkozásokat.
- A `download_assets.py` a live belépő HTML és függőségi gráf alapján frissíti a `client-build.json` fájlt; az `assets/client-assets.json` a forrás- és aliasnevek megfeleltetése.
- Frissítés: `npm run update:client`. A generált aliasokat ne szerkeszd kézzel; külön mod overlay-ben lehet őket felülírni, lásd `mods/README.md`.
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
- világ: `/api/world/edits`, `/api/channels`, `/api/stats`, `/api/events`
- harc/rangsor: `/api/match`, `/api/ladder`
- guild/plaza: `/api/guild`, `/api/plaza*`
- moderáció/staff: `/api/mod/ban`, `/api/staff/*`
- jelentések: `/api/report`, `/api/safety`
- kliensoldali kiegészítések: `/api/parties`, `/api/account-box/search`, `/api/leaders`, `/api/workshop/*`, `/api/edit/draft`
- staff-panel: `/api/mod/bans`, `/api/staff/players`, `/api/staff/roles`, `/api/staff/give`, `/api/staff/reports`, `/api/staff/log`, `/api/staff/profile`, `/api/staff/economy`, `/api/staff/rp`, `/api/staff/save`, `/api/staff/map-backups`
- Patreon-link: az útvonal explicit `501` választ ad, mert OAuth integráció nincs konfigurálva. A `/api/sprites/*` hívás külön, kliensben konfigurált sprite-szolgáltatáshoz megy, nem ehhez a helyi szerverhez.

## Helyi szerver lefedettség

A helyi szerver azonosított hiányzó HTTP-kérései most route-ot és integrációs tesztet kaptak. A következő, már létező válaszok azonban még nem teljes értékű játékmenetek: a levél-/claim/grace műveletek, egyes plaza műveletek, a staff Pokémon-szerkesztés, valamint több eredeti harc-, NPC-, guild- és piac-szabály. A WebSocketen relézett, de külön handlerrel nem kezelt üzenettípusok továbbítása önmagában nem implementálja azok szemantikáját.

A quest-kezelés megakadályozza ugyanazon stage/part, illetve az Oak/Elm egyszeri jutalmának ismételt jóváírását. A kliens által beküldött quest-azonosítókat és szakaszokat azonban még nem validálja teljes, szerveroldali quest-definíciók alapján.

Oak és Elm quest teljesítésekor a szerver most a kliens settlement protokollján keresztül is jóváírja a `pokeBall: 10`, `potion: 5`, `antidote: 3`, `repel: 2` tárgyakat, és frissíti a felhőmentést. A korábban teljesített, de még nem jutalmazott ilyen questek az új szerverre való következő csatlakozáskor egyszeri visszamenőleges jóváírást kapnak; a régi futó szerverfolyamatot újra kell indítani, mielőtt ez érvénybe lép.

## Hiányzó adatok

A teljes visszafejtéshez még szükséges:

- minden dinamikus JS modul letöltése és verziószinkronja
- a játékindításkor ténylegesen érkezett WebSocket frame-ek rögzítése
- `welcome`, `roster`, `s`, `f`, `hand`, `back`, `wild`, `fights`, `party`, `trade`, `pvp`, `gym`, `npc` üzenetek adattartalmának típusdefiníciója
- hitelesítési és mentési szerverlogika
- battle/encounter/world-transition szerver állapotgépe
- játékfájlok, amikkel a kliens világtartalma és szökősprite-adatok betöltődnek

## Jogi és biztonsági határ

- Saját ROM/ROM-változat fájlokat csak a felhasználó által birtokolt példányból lehet használni.
- A hivatalos szerver hitelesítő adatait, privát kulcsait vagy egyedi szerver titkait nem kell és nem szabad gyűjteni.
- A visszafejtett kliensprotokollt is saját szerveren kell implementálni, nem a hivatalos szerver megkerülésére vagy terhelésére.
