# Client mods

Upstream client files remain unchanged in `client-source/assets/` with their original hashes. The generated stable aliases are served from `assets/`, while mod replacements live separately under `mods/<mod-id>/assets/`.

To override an asset, copy its stable alias to a mod folder using the same relative path. For example, `mods/my-mod/assets/main.css` overrides `/assets/main.css`. Add the mod ID to `enabled` in `mods/enabled.json`; the first enabled mod containing a requested file wins. Changes to the enabled list and mod files take effect without restarting the server; refresh the browser to reload changed files.

```json
{
	"enabled": ["my-mod"]
}
```

This is a file overlay: it can replace CSS, data, or a stable JavaScript chunk, but it does not currently provide plugin hooks or a separate mod API. Run `npm run update:client` to download the current upstream asset graph and regenerate aliases. Do not edit generated aliases directly: the next build replaces them. Mod files are not changed by that command.