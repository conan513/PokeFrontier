# Client mods

Upstream client files remain unchanged in `client-source/assets/` with their original hashes. The generated stable aliases are served from `assets/`, while mod replacements live separately under `mods/<mod-id>/assets/`.

To override an asset, copy its stable alias to a mod folder using the same relative path. For example, `mods/my-mod/assets/main.css` overrides `/assets/main.css`. Add the mod ID to `enabled` in `mods/enabled.json`; the first enabled mod containing a requested file wins. Changes to the enabled list and mod files take effect without restarting the server; refresh the browser to reload changed files.

```json
{
	"enabled": ["my-mod"]
}
```

This is a file overlay: it can replace CSS, data, or a stable JavaScript chunk, but it does not currently provide plugin hooks or a separate mod API. Run `npm run update:client` to download the current upstream asset graph and regenerate aliases. Do not edit generated aliases directly: the next build replaces them. Mod files are not changed by that command.

## Private ROM auto-load

The `rom-autoload` mod is enabled in `enabled.json`. It reads supported game files from the local `roms-source/` directory, downloads and imports them into the browser one at a time through the Gate, and keeps the Gate open until every listed game source, including the optional ones, is ready. The browser stores its own local game data; ROM files are not uploaded from the browser.

The `/api/local-roms` list and `/roms-source/` file route are restricted to loopback clients by default. To allow your own devices on a private LAN to use this local server, start it with `ROM_SOURCE_ALLOW_REMOTE=1`. Do not enable that option on a public server or forward the ROM routes to the public internet.

Add `?manual-roms` to the page URL to pause automatic importing for that browser session while testing the Gate or selecting files manually.

Run `npm run update:client` after a client update. This also rebuilds the mod's patched `game.js` overlay from the current stable bundle; the upstream source remains unchanged.