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
- live `welcome`, `roster`, `s`, and `pong` WebSocket frames
- two simulated clients in the same world region
- 10 supplied ROM files listed through `/api/local-roms`
- persistent quests, NPC state, parties, battles, trades, friends, guilds, mounts, gyms, economy and world events

## Run

```fish
npm install
npm start
```

Open `http://localhost:8090/`.

For the currently running LAN setup, use `PORT=8090 npm start`; other devices on this LAN can open `http://192.168.0.173:8090/`.

### Local TLS

For HTTPS testing on this machine/LAN:

```fish
npm run make:cert
npm run start:tls
```

The generated certificate is self-signed, so browsers will warn until it is trusted. Do not expose this development certificate or the prototype server directly to the public Internet. For Internet access, use a properly trusted certificate and a hardened reverse proxy.

Run only one server process against `data/local-server.sqlite` at a time. Choose either HTTP on port 8090 or TLS on port 8443; two simultaneous processes can hold stale in-memory snapshots.

The server exposes:

- `POST /api/register`
- `POST /api/login`
- `POST /api/logout`
- `GET /api/me`
- `POST /api/characters`
- `DELETE /api/characters/:id`
- `GET|PUT|DELETE /api/save`
- `GET /api/status`
- `GET /api/channels`
- `GET /api/parties`
- `GET /api/account-box/search`
- `GET /api/leaders`
- `GET|PUT /api/workshop/draft`
- `POST /api/workshop/submit`
- `GET /api/workshop/mine`
- `GET /api/workshop/review`, `GET /api/workshop/review/one`, `POST /api/workshop/decide` (staff)
- `GET /api/edit/drafts`, `PUT /api/edit/draft`
- `POST /api/rp/told`
- staff: `/api/mod/bans`, `/api/staff/players`, `/api/staff/roles`, `/api/staff/give`, `/api/staff/reports`, `/api/staff/log`, `/api/staff/profile`, `/api/staff/economy`, `/api/staff/rp`, `/api/staff/save`, `/api/staff/map-backups`
- `WS /ws?region=<region>&n=<channel>&c=<character-id>`
- `WS /api/presence?c=<character-id>`

The WebSocket subprotocol is `pmp` plus `key.<token>`. The full client-derived URL and message-type inventories are in [protocol-http_paths.txt](protocol-http_paths.txt) and [protocol-manifest.json](protocol-manifest.json); these include candidate URL templates extracted from the minified client.

## Current scope

Working:

- account/session token flow
- character creation/deletion
- save slots
- join/welcome roster flow
- ping/pong
- basic room state and state updates
- static browser asset hosting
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
- some implemented HTTP handlers remain compatibility stubs (including mail/claim/grace, parts of plaza, and staff Pokémon editing)
- relayed WebSocket message types do not necessarily have server-side game semantics
- Patreon linking requires an OAuth integration and intentionally returns `501` until configured; sprite requests use the client-configured external sprite service
- production TLS deployment and account abuse protection

## Browser assets

The public browser bundle can be mirrored for local testing. ROM data must come only from copies you own. This project does not redistribute any ROM or official server implementation.

ROM data is served from `roms-source/`. Use only game copies you own. Pokéfrontier is an independent fan project and is not affiliated with Nintendo, The Pokémon Company, GAME FREAK, or Creatures.
