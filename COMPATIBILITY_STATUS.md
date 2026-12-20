# Compatibility Status

## Implemented

- account registration and login
- scrypt password hashing with legacy SHA-256 login migration
- character management
- save persistence
- SQLite runtime store with legacy JSON fallback and migration utility
- WebSocket welcome, roster, join, state, ping/pong
- PVP actor frame relay between clients
- duel challenge/answer, party invite/answer/state
- trade and battle invite/answer/match notifications
- authenticated two-party Pokémon UID and money trade settlement API, committed atomically in SQLite
- periodic state and mount synchronization
- quest and NPC state
- party and trade state
- battle creation and action engine
- simple battle AI HP and turn state
- friends and guild state
- riding/flying state
- gym badges, league, tower state
- stall/economy state
- world edit persistence
- world events
- public ROM asset discovery
- LAN HTTP listener
- optional HTTPS/WSS listener using `TLS_CERT` and `TLS_KEY`
- `/changelog.json` version and changes endpoint
- `/api/account-box` account-wide Pokémon storage (deposit/withdraw with atomic deltas)
- `/api/grace` tickets and grace period endpoint
- `/api/stalls` and `/api/stall` player market stalls, including listing, opening with escrow, editing, buying items/Pokémon, till collection, closing/refunds, and expiry refunds
- `/api/silph` Ball service and research endpoint (`Silph Co.: a new ball`)
- `/api/friends` friend listing, friend requests, and unfriend
- `/api/blocks` account block lists and `/api/player-report` authenticated player reports; blocked users cannot whisper or send supported social requests
- `/api/letters` and `/api/letter` player postal messaging with live push notifications
- `/api/safety` privacy and social interaction safety rules
- `/api/report` client crash and error reporting
- `/api/leaders` local homepage leaderboards built from this server's saved Pokédex, trainer/title, tower, faction-score, recorded ranked-match, and guild-membership data; unplayed default ratings are excluded, and ranked rows remain empty until local match results are persisted
- `/api/match` Battle Tower and ranked duel matchmaking queue with automatic player pairing
- `/api/cosmetics` and `/api/staff/cosmetics` custom cosmetics endpoints
- WebSocket real-time live trading state machine (`trade` open, offer, lock, confirm, cancel, settled)
- WebSocket live duel state machine (`duel` challenge, answer, start, ready, whistle, action frame `d`, `hp`, end, over)
- WebSocket battle frames and events relay (`pvp`, `aggr`, `fc`, `ct`, `gym`)
- WebSocket real-time chat broadcast and private whisper (`/w`, `/whisper`)
- WebSocket emote broadcast (`emote`)
- WebSocket region crossing room transition (`cross`)
- WebSocket world progress/mark persistence per character (`marks`, `mark`)
- WebSocket door, lift, seat, and world edit synchronization
- WebSocket native array action frame forwarding

- `/api/tale` and `/api/tales` battle tales recording and query
- `/api/board` Hall of Fame and streak leaderboards
- `/api/guild` and `/api/guilds` guild management
- WebSocket party management (`party` invite, answer, state, job, tele, teleok, leave, kick)
- WebSocket party-exclusive chat channel (`ch: "p"`)
- WebSocket secret bases management (`sbase` list, carve, base, decor, close, gone)
- `/api/events` server-wide holiday events and economic perks
- `/api/plaza`, `/api/plaza/card`, `/api/plaza/gift`, `/api/plaza/send` festival plaza card exchange and daily gifts
- Dynamic weather synchronization (`sky` clear, rain, sun, fog) and regional weather commands (`/weather`)
- Synchronized server clock (`clock`)
- Ground loot and dropped items/Pokéballs (`piles`, `loot` drop/claim/settled) with world position tags and pickup settlement
- Static overworld item pickups (`w` `take`/`mine`) validated against map item definitions, with per-character one-time claims, inventory settlement, and saved progress marks
- Ball throwing action frame synchronization in motion frames (`s.b`)
- Roaming Pokémon herds, baits, and call whistle relay (`roamers`, `herds`, `baits`, `call`)
- Cooperative world boss and raid action event relay (`boss`, `raid`)
- Operator and staff moderation tools (`/api/staff/reach` for tp, summon, mute, unmute, kick, heal)
- Moderator account banning (`/api/mod/ban`) with active socket disconnection and login rejection
- Staff Pokémon PC inspector and editor (`/api/staff/mon`)
- Staff cosmetics drafts and persistence (`/api/staff/cosmetics/drafts`, `/api/staff/cosmetics`, `/api/cosmetics`)
- Character rename endpoint (`PATCH /api/characters/:id`)
- Character recovery endpoints (`GET /api/me` deleted list, `POST /api/characters/:id/restore`) with a 30-day recovery window
- Character-select team summaries from saved Pokémon, including `national` IDs and legacy tuple saves
- Email verification and password-reset flows, enabled only when the email delivery webhook is configured
- Staff event creation, entries, stock tracking, prize approval, flags, board posts, server metadata, and admin password resets
- Client translation requests (`tr`) receive an explicit `later` response instead of timing out or relaying to other players
- Client arrival and badge-polish notifications are accepted as local/no-op hooks rather than logged as unknown and broadcast
- Credit, Stripe/Afdian, cash-shop, refund, and renewal endpoints return explicit `503 payments_unavailable` responses until a payment provider is configured
- Mailbox and claim reward systems (`/api/mail`, `/api/claim`)
- Reward Point store and referral tracking (`/api/rp`, `/api/rp/buy`, `/api/rp/referrer`, `/api/rp/told`)
- World map editor drafts and updates (`/api/world/edits`, `/api/edit/draft`, `/api/edit/drafts`)
- Chat GM commands (`/announce`, `/broadcast`, `/kick`, `/ban`, `/mute`, `/unmute`, `/tp`, `/summon`, `/heal`, `/hide`, `/role`, `/weather`)
- Staff role assignment and visual badges (`roles: ["admin", "mod", "gm", "cm", "editor"]`, `st: "admin"|"gm"|"cm"`)
- Anti-spam message rate limiting (60 msg/sec per socket) and brute-force login throttling
- Mute enforcement on chat channels (`mutedUsers`)
- Periodic maintenance timer (cleanup of stale duels, trades, matchmaking queues, muted users, empty rooms)
- Clean shutdown (`SIGINT` and `SIGTERM`) with client notifications

## Roadmap & Implemented Features

### Phase 1: Missing HTTP API Endpoints (Completed)
- [x] `GET /api/ladder` - Ranked duel & Battle Tower ladders (`?char=...` for ratings, `?format=...` for rankings)
- [x] `GET /api/card` - Player Trainer Card profile for inspecting other players (`?user=...`)
- [x] `POST /api/convert` - Conversion of offline guest/browser saves into registered accounts

### Phase 2: Wild Encounters & Overworld Activities (Completed)
- [x] Player Overworld Visibility & Motion Frame Fix (flat `s` packet with root `id`, place matching `message.place`, initial spawn position sync)
- [x] Movement & World Rendering Stability Fix:
  - Eliminated conflicting `welcome` control flags (`ho`, `fights`, `rv`, `sw`, `kept`, `bouts`) that locked player movement controller (`heldAway`), triggered barrier cross locks (`crossing`), or caused world render loop exceptions (`keeps`).
  - Removed client dismount packet (`mv` rejection response) on motion mode updates.
  - Retained client's native zone encounter engine and NPC spawner for Pallet Town and beyond, ensuring full 3D world visibility, wandering NPCs, wild encounters, and free player movement.
  - Hardened client engine in `assets/src-C44daruO.js` against undefined `grades` (`[...e.grades]`) in `spawnPuppet`/`mf` and undefined aura weather tags (`i_[a.family].tags`) in `z_.step`, eliminating all Three.js frame render loop exceptions.
  - Added missing root PWA and icon assets (`manifest.webmanifest`, `favicon-32.png`, `favicon.svg`, `apple-touch-icon.png`).
- [x] WebSocket `wild` - Wild Pokémon calling (`call`), spawning (`spawn`), and combat conclusion (`end`)
- [x] WebSocket fishing line & bites relay (`line`, `hooked`, `bite`, `bob`)
- [x] Overworld Game Corner minigames handler (`corner` & `table`):
  - `pack` -> `packed`: Coin case purchases (50 / 500 coins for ₽1000 / ₽10,000)
  - `prize` -> `prized`: Prize counter trades for Pokémon, TMs, and rare items
  - `spin` -> `spun`: Slot machines reel stops and coin payouts
  - `board` / `turn` / `quit` -> `dealt` / `turned` / `quitted`: Voltorb Flip board generation, card flips, and coin cashing
  - `table`: Live multiplayer roulette betting rounds and synchronized wheel spins

### Phase 3: In-Game Storage & Economy (Completed)
- [x] WebSocket `pc` & `errand` - Real-time Pokémon Center PC box operations and queue acknowledgment
- [x] WebSocket `mart` & Economy Settlement (`t: "settled"`):
  - Two-stage ledger settlement: server emits `{ t: "settled", delta: { money, items, ... } }` followed by domain response (`mart`, `corner`, `wardrobe`, `tour`, `home`, `table`)
  - `visit` -> `seen` acknowledgment resolving `visitDue` and loading shop stock
  - `buy` -> `bought` with canonical price debit (`delta.money: -totalPrice`, `delta.items: { [item]: qty }`)
  - `sell` -> `sold` with canonical 50% price credit (`delta.money: totalMoney`, `delta.items: { [item]: -qty }`)
  - `cart` -> `paid` multi-item order settlement with line items debit
  - Game Corner coin packs (`op: "pack"` -> 50 coins / ₽1,000 unit debit/credit), prize counter redemption (`op: "prize"` with items / gift Pokémon), slots spins, and Voltorb Flip cashout (`op: "quit"`)
  - Wardrobe piece & dye purchases (`op: "buy"` with item cost debit)
  - Tour bus tickets (`t: "tour"` -> ₽500 ticket debit)
  - Housing leasing and district rent debit (`t: "home"` -> `op: "lease"`)

### Phase 4: Battle Tower & Social Combat (Completed)
- [x] WebSocket `tw` (Battle Tower progress/tiers acknowledgment) and `fa` (Fight Asks peer-to-peer delivery)
- [x] Enhanced World Boss & Raid offering relay (`boss`, `raid`)

### Phase 5: NPC Scripts & Overworld Progression (Completed)
- [x] WebSocket `npc` - NPC dialogues, triggers, and state machine responses:
  - Scripted NPC / Trainer Battle locking engine (`op: "lock"` -> `op: "ok"` / `op: "busy"`).
  - Overworld multiplayer trainer battle status broadcasting (`op: "on"` / `op: "off"`).
  - Trainer dialogue and reaction relay (`op: "say"`, `op: "feel"`).
  - Safe disconnection and 10-minute timeout cleanup for active NPC battle locks.
- [x] Deep story scripts & milestone progression:
  - `visit-oak`: Full sequence at Oak's lab in Pallet Town, awarding Pokédex flag (`hasDex: true`), 5 starter Pokéballs, dialogue sequence, and `title.pokedex_bearer` quest credit.
  - `visit-elm`: Full sequence at Elm's lab in New Bark Town, awarding Pokédex flag (`hasDex: true`), starter Pokéballs, dialogue sequence, and `title.egg_researcher` quest credit.

### Phase 6: Minigames, Housing, Social & Real-Time World Systems (Completed)
- [x] WebSocket `wardrobe` - Wardrobe shop buying, dyeing pieces, berry dye mixing, and persistent appearance storage in SQLite (`char-wardrobes`).
- [x] WebSocket `home` - Comprehensive player housing system:
  - Initial connection synchronization of directory doors, market rates, and player leases.
  - Rental leases (`lease`, `mine`), district rental rates (`market`), and visitor access (`doors`).
  - Home furniture decor layouts (`layout`) and crafting station states (`stations`).
  - House visitor invitations (`invite`).
- [x] WebSocket `duty` - Police / Officer Jenny emergency dispatch, raid alerts, squad calls, answer, and collar/stand down status.
- [x] WebSocket `care` - Pokémon Daycare care walk steps accumulation, keeper responses (`careDue` resolution), and withdrawals.
- [x] WebSocket `table` - Game Corner multiplayer roulette/lucky wheel game tables, seat tracking, round state, and spins.
- [x] WebSocket `tour` - Battle Bus & Safari Tour vendor offers, appraisals, and sales settlements.
- [x] WebSocket `dig` - Underground mining and secret base wall digging relay and persistence.
- [x] WebSocket `fire` & `cook` - Campsite campfire synchronization, multiplayer berry cooking minigame, stirring rounds, score grading, and gourmet snacks distribution.
- [x] WebSocket `snack` - Feeding Pokémon snacks synchronization.
- [x] WebSocket `faction` & `codename` - Team Rocket, Silph, Pokémon League faction membership, rank standing, and secret agent undercover codenames.
- [x] WebSocket `mask` - Disguise salon kits and facial appearance disguise updates.
- [x] WebSocket `work` - Pokémon job commissions and errand assignments.
- [x] WebSocket `snag` - Shadow Pokémon Snag balls, snag attempts, and rescue turning-in.
- [x] WebSocket `bet` - Battle spectator betting and odds payouts.
- [x] WebSocket `collector` - Item collector appraisals and trades.
- [x] WebSocket `loot` & `piles` - Comprehensive Overworld Loot, Dropped Bags & Fallen Stars:
  - Overworld piles synchronization (`t: "piles"`) with 3D tags, item/money quantities, and sparkle effects.
  - Blackout dropped bag mechanism (`t: "loot", op: "drop"` -> `t: "settled"`).
  - 30-second exclusive ownership claim window (`op: "claim"` with priority check and `refused` feedback).
  - Mystery Gift deliveryman system (`/api/plaza` Wonder Cards, `/api/plaza/gift` claims, postal mail dispatch).
- [x] WebSocket `w` & `hallwant` - World queries, weather/environment sync, and Hall of Fame inquiries.
- [x] WebSocket `nf`, `peek`, `aboard` - Next fight bout matchmaking, player profile inspection, and transport ferry boarding.
- [x] WebSocket `road` & `exhibit` - Battle Road and Tower mirror position, hits, and blows relay.
- [x] WebSocket `mate` & `friendat` - Real-time party member and online friend world coordinate synchronization during player movement.
- [x] WebSocket `quest` - Full quest engine state machine (`wear`, `gather`, `step`, `class`, `join`, `start`, `leave`, `credit`, `worn`, `up`, `with`, `close`).
- [x] Protocol Refinements & Gameplay Polish:
  - Fixed online item usage (Potion, Super Potion, Revive, etc.) by aligning client channel check (`fq = () => G.meansOnline() && !G.inChannel()`), unblocking party healing and items in overworld and battles.
  - WebSocket `place` zone & interior transition packet with peer relay and `met` encounter notification synchronization.
  - WebSocket `active` window focus state tracking.
  - WebSocket `claim` online mail, letters, and reward claiming with `settled` confirmation.
  - WebSocket `boss` and `raid` world boss events and raid den offering relay with `ok` acknowledgments.
  - WebSocket `staff` in-game operator commands and reach relays.
  - Postal live push notification (`mail` and `letter` push on letter dispatch).
  - Telemetry and safety packets (`pf`, `fr`, `safety`, `reload`).
  - Dynamic weather cycle engine (`sky`: clear, rain, sun, fog) running on periodic maintenance timer.
  - Overworld obstacle clearing & marks synchronization (`t: "mark"`, `t: "marks"`): Corrected client protocol tuple schema (`[[flag, regrowMs]]` pairs) for obstacle clearing (`Cut`, `Rock Smash`, cracked rocks, bushes, switches) so obstacles open properly on all clients, sync with region state, and update on join (`in.marks`).
  - Full Overworld Digging, Quarrying & Chopping engine (`t: "dig"`): Complete state machine for `op: "start"`, `op: "hit"`, `op: "found"`, `op: "site"`, `op: "stop"`, and `op: "smash"` supporting rock breaking (`[E] Break`), boulder excavation, tree chopping, hit counters, and site crumble respawn timers.
  - Category-Specific Loot Drop Tables (`pickDigLoot` in [server.js](server.js)): Balanced, lore-accurate drops aligned with `data/item-sale.json` and client crafting systems:
    - **Chop (Trees / Wood):** `log` (1-2x, core furniture crafting), `stick` (1-3x), berries (`oranBerry`, `pechaBerry`, `cheriBerry`, `rawstBerry`, `aspearBerry`, `leppaBerry`, `sitrusBerry`, `lumBerry`), forest fungi (`tinyMushroom`, `bigMushroom`), and rare nature finds (`miracleSeed`, `silverPowder`).
    - **Quarry (Rocks):** `stone` (1-2x, core base crafting), `hardStone`, `softSand`, underground elemental shards (`redShard`, `blueShard`, `yellowShard`, `greenShard`), evolution stones (`fireStone`, `waterStone`, `thunderStone`, `leafStone`, `moonStone`, `sunStone`), weather rocks (`dampRock`, `heatRock`, `smoothRock`, `icyRock`), `stardust`, `starPiece`, `revive`, and rare fossils (`helixFossil_1`, `domeFossil_1`, `oldAmber_1`).
    - **Excavate (Deep Boulders):** Prehistoric fossils Tier 1 & 2 (`helixFossil_1/2`, `domeFossil_1/2`, `oldAmber_1/2`, `rootFossil_1/2`, `clawFossil_1/2`, `skullFossil_1/2`, `armorFossil_1/2`), Ancient & Primeval fossils Tier 3 (`_3`), all 17 Arceus Elemental Plates (`dracoPlate`, `flamePlate`, `splashPlate`, `earthPlate`, `zapPlate`, etc.), `rareBone`, `nugget`, `starPiece`, and heavy stone deposits.
    - **Smash (Cracked Rocks):** `stone`, `hardStone`, `softSand`, `stardust`, `starPiece`, `revive`, evolution stones (`duskStone`, `dawnStone`, `ovalStone`, `everstone`), and Tier 1 fossils.
    - **Dig (Ground Mounds):** `softSand`, `stardust`, `stone`, `heartScale`, `pearl`, `bigPearl`, `starPiece`, `revive`, `rareBone`, `nugget`.

## Current State

Client compatibility is tracked by the contract tests rather than a blanket coverage claim. The focused HTTP contract test covers character team summaries and recovery, representative staff workflows, provider-gated payment responses, and the WebSocket translation fallback. Email and payment functions still require their external providers; without configuration, the server reports that limitation explicitly rather than returning a success-shaped response.
