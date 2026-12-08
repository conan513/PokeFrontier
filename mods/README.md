# Client mods

Upstream client files remain unchanged in `client-source/assets/` with their original hashes. The generated stable aliases are served from `assets/`, while mod replacements live separately under `mods/<mod-id>/assets/`.

For ordinary assets, copy the stable alias to `mods/<mod-id>/assets/` using the same relative path. For example, `mods/my-mod/assets/main.css` overrides `/assets/main.css`. Among ordinary overlays, the first enabled mod containing a requested file wins.

For shared JavaScript such as `game.js`, do not ship a full-file override. Add exact literal transforms to `mods/<mod-id>/mod.json` instead:

```json
{
	"clientScripts": ["my-mod.js"],
	"patches": [
		{
			"asset": "game.js",
			"find": "exact upstream text",
			"replace": "modified text",
			"expected": 1
		}
	]
}
```

Put each client script at `mods/<mod-id>/src/<name>`. `npm run update:client` applies enabled mods' patches in `enabled.json` order to the newly generated stable client, then writes one combined `game.js` under the ignored `mods/_generated/assets/` directory. Every patch checks its expected match count; if an upstream update removes or changes the anchor, or a previous patch causes a conflict, the build fails and names the mod/patch instead of silently dropping a change. The server serves this composed file ahead of individual mod assets.

For wiki files, use `wikiPatches` with a `path` or `paths` relative to `wiki/`. The same exact-match checks apply, and generated files are served from `mods/_generated/wiki/` before the downloaded wiki copy.

Changes to the enabled list and mod files take effect without restarting the server; refresh the browser to reload changed files.

```json
{
	"enabled": ["my-mod"]
}
```

This is a file overlay plus a literal patch pipeline; it does not provide general runtime plugin hooks. Run `npm run update:client` to download the current upstream asset graph and wiki, regenerate aliases, and compose enabled mods. The wiki uses Hungarian at `/wiki/` as soon as the upstream publishes it, with English as the fallback until then. Do not edit generated aliases or `_generated` outputs directly: the next build replaces them. Mod source files and manifests are not changed by that command.

## Private ROM auto-load

The `rom-autoload` mod is enabled in `enabled.json`. It reads supported game files from the local `roms-source/` directory, downloads and imports them into the browser one at a time through the Gate, and keeps the Gate open until every listed game source, including the optional ones, is ready. The browser stores its own local game data; ROM files are not uploaded from the browser.

The `/api/local-roms` list and `/roms-source/` file route are restricted to loopback clients by default. To allow your own devices on a private LAN to use this local server, start it with `ROM_SOURCE_ALLOW_REMOTE=1`. Do not enable that option on a public server or forward the ROM routes to the public internet.

Add `?manual-roms` to the page URL to pause automatic importing for that browser session while testing the Gate or selecting files manually.

Run `npm run update:client` after a client update. The Gate patch is reapplied to the new stable bundle during composition; the upstream source remains unchanged.

## Pokemon Forever branding

The enabled `pokemon-forever` mod changes the visible app name, logo, page title, PWA title, and visible non-legal text from the upstream name to `Pokemon Forever`. It also patches the downloaded wiki pages and stable wiki bundle to display `Pokémon Forever` branding. It hides Discord links and the creator-support link from navigation. The mod is composed with `rom-autoload`, so both overlays remain active.

The upstream legal/unofficial notices and credits are intentionally preserved. Technical hostnames and service endpoints are not rewritten; changing those could break local client behavior. Run `npm run update:client` to rebuild both enabled mods after updating the client.

## Legacy client features

The enabled `legacy-client-features` mod restores the online XP grant fix, a fullscreen control, and optional battle HP bars. Own Pokémon use blue bars and opponents use red bars. The separate green/yellow/red HP bars above world Pokémon are disabled. Party membership does not move members between channels or regions, and wild encounters remain client-local. All bundle edits are checked literal patches; composition fails if an upstream anchor changes.

## Hungarian locale

The enabled `hungarian-locale` mod restores the previous UI, dialogue and word dictionaries. It registers `Magyar` in the language picker and supports automatic locale selection for Hungarian browsers. PokeAPI has no Hungarian name tables, so the Pokémon data-name loader falls back to English while the UI remains Hungarian. Its words wrapper reapplies the retained NPC dialogue overrides after loading the base words dictionary so translated dialogue is not replaced by untranslated duplicates. Run `npm run test:hu-locale` to verify the locale dictionaries.