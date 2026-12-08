# Pokéfrontier

## Tested local server

The current server runs on port 8090:

```fish
PORT=8090 npm start
```

Open `http://127.0.0.1:8090/`.

LAN address: `http://192.168.0.173:8090/` (other devices must be on the same network).

Verified:

- SQLite runtime store in `data/local-server.sqlite`; legacy JSON files are read as fallback/import sources
- account tokens and characters persist in SQLite, allowing connected clients to rejoin after a server restart; keep `data/local-server.sqlite` on durable storage
- automatic SQLite snapshots at startup and every hour, retained in `data/backups/` (up to 30 days/120 files)
- live `welcome`, `roster`, `f`, `s`, and `pong` WebSocket frames
- two simulated clients in the same world region (including indoor `place` visibility and `peek` inspect)
- 10 supplied ROM files listed through `/api/local-roms`
- persistent quests, NPC state, parties, battles, trades, friends, guilds, mounts, gyms, economy, loot piles, dig sites, berry farms, and world events
- automated checks: `npm run test:client-api`, `npm run test:client-assets`, and `npm run test:hu-locale`

## Run

```fish
npm install
npm start
```

`npm start` rebuilds enabled mod asset overlays before starting the server.

Open `http://localhost:8090/`.

For the currently running LAN setup, use `PORT=8090 npm start`; other devices on this LAN can open `http://192.168.0.173:8090/`.

### Local TLS

For HTTPS testing on this machine/LAN:

```fish
npm run make:cert
npm run start:tls
```

The generated certificate is self-signed, so browsers will warn until it is trusted. Do not expose this development certificate or the prototype server directly to the public Internet. For Internet access, use a properly trusted certificate and a hardened reverse proxy.

### Production certificate renewal

When Certbot renews the production certificate, the Node server must be restarted to load it. Install the deploy hook once from the project directory:

```bash
sudo ./install-certbot-renew-hook.sh
```

The hook restarts the server as the owner of the project directory and enables `certbot.timer` when that systemd timer is available. If Certbot uses a different renewal scheduler, keep that scheduler enabled; the deploy hook still handles the restart after a successful renewal.

Run only one server process against `data/local-server.sqlite` at a time. Choose either HTTP on port 8090 or TLS on port 8443; two simultaneous processes can hold stale in-memory snapshots.

The server creates a SQLite online-backup snapshot at startup and every hour in `data/backups/`. It keeps up to 120 snapshots and removes files older than 30 days. At the hourly interval, the file-count limit keeps roughly the latest five days of snapshots. The snapshots are permission-restricted and can be restored with the server stopped; keep an additional copy elsewhere if you need protection from host or disk failure.

The server exposes:

- `POST /api/register`
- `POST /api/login`
- `POST /api/logout`
- `GET /api/me`
- `POST /api/characters`
- `DELETE /api/characters/:id`
- `GET|PUT|DELETE /api/save`
- `GET /api/status`
- `GET /api/ping`
- `GET /api/channels`
- `POST /api/seat` (authenticated local admission check; the single-server instance does not queue seats)
- `GET /api/parties`
- `GET /api/map/players`
- `GET /api/events`
- `GET /api/tourneys`, `GET /api/tourney`
- `GET /api/join?to=chat|line|presence` (authenticated, single-use WebSocket tickets)
- `POST /api/match`
- `GET /api/mail`, `POST /api/claim`
- `GET /api/rp`, `POST /api/rp/buy`, `POST /api/rp/referrer`, `POST /api/rp/told`
- `GET /api/sprites/:id` and `GET /api/sprites/:id/shiny` (cached local sprite proxy)
- `GET /maps/*` (cached local map proxy) and `GET /changelog.json`
- `GET /api/account-box/search`
- `GET /api/leaders`
- `GET|PUT /api/workshop/draft`
- `POST /api/workshop/submit`
- `GET /api/workshop/mine`
- `GET /api/workshop/review`, `GET /api/workshop/review/one`, `POST /api/workshop/decide` (staff)
- `GET /api/edit/drafts`, `PUT /api/edit/draft`
- staff: `/api/mod/bans`, `/api/staff/players`, `/api/staff/roles`, `/api/staff/give`, `/api/staff/reports`, `/api/staff/log`, `/api/staff/profile`, `/api/staff/economy`, `/api/staff/rp`, `/api/staff/save`, `/api/staff/map-backups`
- `WS /ws?region=<region>&n=<channel>&c=<character-id>`
- `WS /api/presence?c=<character-id>`
- `WS /api/chat/socket?langs=<comma-separated-channels>`

Direct WebSocket connections use the `pmp` plus `key.<token>` subprotocol. `/api/join` provides short-lived, single-use tickets for chat, line, and presence connections. The full client-derived URL and message-type inventories are in [protocol-http_paths.txt](protocol-http_paths.txt) and [protocol-manifest.json](protocol-manifest.json); these include candidate URL templates extracted from the minified client.

## Current scope

Working:

- account/session token flow and enriched character select payloads
- character creation/deletion
- save slots
- join/welcome roster flow, smooth `f` movement frames, `cross` region transitions, and indoor `place` player/Pokémon visibility
- ping/pong (`/api/ping` and WS `ping`/`pong`)
- party creation/joining (`party` + `tok`), party wild encounter sync, and remote Pokémon inspect (`peek`)
- knockout & player revive flow (`down`: `fell`, `help`, `heal` -> `up`, `out` -> `gone`, `list`)
- loot drops & claims (`loot`: `drop`/`claim`, `piles` timer pruning, `fell` bag marker, `of: "loot"` refusals)
- gathering & berry farming (`dig` sites sync + value-based rarity tiers in `server/dig.js`; `farm` `plant`/`pick`/`crops`/`got` with client-matched 6h/8h/72h timers)
- matchmaking (`/api/match`), Harvest Drive, tourneys, mail queue (`/api/mail`, `/api/claim`), RP shop (`/api/rp/*`), and side-quest `errand` steps
- static browser asset hosting, local sprite/map proxy caching, and auto-adapting mod builders (`build-rom-autoload-mod.mjs`, `build-legacy-client-features-mod.mjs`, `build-mod-overlays.mjs`)
- version-pinned PokeAPI CSV proxy/cache and authenticated `/api/chat/socket` chat rooms
- client workshop drafts and submission review
- account-box search and party-board listing
- Oak/Elm quest items are settled into the inventory and cloud save; legacy completions are backfilled once after server restart and reconnect

Still incomplete compared with the original backend:

- original battle formula, move effects, and complete combat protocol
- full NPC scripts, quests, gyms, league, and tower state machines
- complete party/trade/friends/guild workflows
- complete world edit merge/version protocol
- full market and event rules
- exact original account/save semantics
- some implemented HTTP handlers remain compatibility stubs (parts of plaza and staff Pokémon editing)
- relayed WebSocket message types do not necessarily have server-side game semantics
- Patreon linking requires an OAuth integration and intentionally returns `501` until configured
- production TLS deployment and account abuse protection

## Browser assets

The public browser bundle can be mirrored for local testing. ROM data must come only from copies you own. This project does not redistribute any ROM or official server implementation.

ROM data is served from `roms-source/`. Use only game copies you own. Pokéfrontier is an independent fan project and is not affiliated with Nintendo, The Pokémon Company, GAME FREAK, or Creatures.
