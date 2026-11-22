# Kliens visszafejtési állapot

## Megállapított helyzet

A kliens publikus, statikusan kiszolgált JavaScriptből indul. A fő játékmotor a `assets/main-DMtqJSTg.js`. Ehhez több dinamikus import és adatmodul tartozik. A projektben nincs forráskód, source map vagy szerverimplementáció.

Ez nem teljes szerver-visszafejtés: csak a kliens által látható protokolltérkép és a saját MVP szerver kompatibilitási rétege készült el.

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
