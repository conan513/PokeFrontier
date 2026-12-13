from html import unescape
import json
import re
import urllib.error
import urllib.request
from pathlib import Path

BASE = "https://pokem.onl/"
HEADERS = {"User-Agent": "Mozilla/5.0"}
root = Path("client-source/assets")
root.mkdir(parents=True, exist_ok=True)
meta_path = Path("client-source/.asset-meta.json")
try:
    asset_meta = json.loads(meta_path.read_text("utf-8"))
except (OSError, json.JSONDecodeError):
    asset_meta = {}
legacy_root = Path("assets")
try:
    known_sources = set(json.loads(Path("client-build.json").read_text("utf-8"))["files"])
except (OSError, KeyError, json.JSONDecodeError):
    known_sources = set()
try:
    known_generated = set(json.loads(Path("assets/client-assets.json").read_text("utf-8"))["generated"])
except (OSError, KeyError, json.JSONDecodeError):
    known_generated = set()

def is_hashed_asset(name):
    if name in known_generated:
        return False
    if name in known_sources:
        return True
    num_match = re.search(r"-([A-Za-z0-9_-]{6,8})-\d+\.[^.]+$", name)
    if num_match and re.search(r"[A-Z0-9_]", num_match.group(1)):
        return True
    if re.search(r"-\d+\.[^.]+$", name):
        return False
    match = re.search(r"-([A-Za-z0-9_-]{8})\.[^.]+$", name)
    return bool(match and re.search(r"[A-Z0-9_]", match.group(1)))

if legacy_root.exists():
    for legacy in legacy_root.iterdir():
        if not legacy.is_file() or not is_hashed_asset(legacy.name):
            continue
        destination = root / legacy.name
        if destination.exists():
            if destination.read_bytes() != legacy.read_bytes():
                raise RuntimeError(f"Conflicting source asset: {legacy.name}")
            legacy.unlink()
        else:
            legacy.rename(destination)
queue = []
completed = []

def fetch(path):
    path = unescape(path)
    path = path.split("?", 1)[0]
    if not path:
        return
    name = path.rsplit("/", 1)[-1]
    out = root / name
    url = path if path.startswith("http") else BASE + path.lstrip("/")
    hashed = bool(
        re.search(r"-([A-Za-z0-9_-]{8})\.[^.]+$", name)
        and re.search(r"[A-Z0-9_]", re.search(r"-([A-Za-z0-9_-]{8})\.[^.]+$", name).group(1))
    )
    if not out.exists():
        try:
            request = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(request) as resp:
                out.write_bytes(resp.read())
                if not hashed:
                    asset_meta[name] = {
                        "etag": resp.headers.get("ETag"),
                        "last_modified": resp.headers.get("Last-Modified"),
                    }
            print("download", name)
        except Exception as exc:
            print("error", url, exc)
            return False
    elif not hashed:
        # Refresh unhashed world/asset files whenever upstream changes (ETag / Last-Modified)
        req_headers = dict(HEADERS)
        prev_meta = asset_meta.get(name, {})
        if prev_meta.get("etag"):
            req_headers["If-None-Match"] = prev_meta["etag"]
        if prev_meta.get("last_modified"):
            req_headers["If-Modified-Since"] = prev_meta["last_modified"]
        try:
            request = urllib.request.Request(url, headers=req_headers)
            with urllib.request.urlopen(request) as resp:
                out.write_bytes(resp.read())
                asset_meta[name] = {
                    "etag": resp.headers.get("ETag"),
                    "last_modified": resp.headers.get("Last-Modified"),
                }
                print("refresh", name)
        except urllib.error.HTTPError as err:
            if err.code != 304:
                print("warn", url, err)
        except Exception as exc:
            print("warn", url, exc)
    if name.endswith(".js"):
        text = out.read_text("utf-8", errors="replace")
        imports = re.findall(r'["\'`](/assets/[A-Za-z0-9_.-]+\.(?:js|css|json|glb))["\'`]', text)
        imports += re.findall(r'["\'`]((?:(?:\.\.?/|assets/))?[A-Za-z0-9_.-]+\.(?:js|css))["\'`]', text)
        for imp in imports:
            if imp.startswith("./"):
                imp = "/assets/" + imp.removeprefix("./")
            elif imp.startswith("assets/"):
                imp = "/" + imp
            elif imp.startswith("../"):
                continue
            elif not imp.startswith("/assets/"):
                imp = "/assets/" + imp
            if imp not in queue:
                queue.append(imp)
    elif name.endswith(".css"):
        text = out.read_text("utf-8", errors="replace")
        imports = re.findall(r'url\(["\']?(/assets/[A-Za-z0-9_.-]+\.[A-Za-z0-9]+)["\']?\)', text)
        for imp in imports:
            if imp not in queue:
                queue.append(imp)
    return out.exists()

request = urllib.request.Request(BASE, headers=HEADERS)
html = urllib.request.urlopen(request).read().decode("utf-8", "replace")
root_assets = re.findall(r'["\'](/assets/[A-Za-z0-9_.-]+\.[A-Za-z]+)["\']', html)
for path in root_assets:
    queue.append(path)

seen = set()
while queue:
    path = queue.pop(0)
    if path in seen:
        continue
    seen.add(path)
    if fetch(path):
        completed.append(path.rsplit("/", 1)[-1])

entry = next((name for name in root_assets if name.rsplit("/", 1)[-1].startswith("main-") and name.endswith(".js")), None)
if not entry:
    raise RuntimeError("Could not find the live client entry module in the page HTML")
manifest = {
    "entry": entry.rsplit("/", 1)[-1],
    "styles": [name.rsplit("/", 1)[-1] for name in root_assets if name.endswith(".css")],
    "files": completed,
}
Path("client-build.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
meta_path.write_text(json.dumps(asset_meta, indent=2) + "\n", encoding="utf-8")
active_set = set(completed)
pruned = 0
for stale in root.iterdir():
    if stale.is_file() and stale.name not in active_set:
        stale.unlink(missing_ok=True)
        pruned += 1
if pruned:
    print(f"Pruned {pruned} outdated source assets from client-source/assets/")
print(f"Wrote client-build.json with {len(completed)} assets")

def sync_index_html(upstream_html):
    existing = Path("index.html").read_text("utf-8") if Path("index.html").exists() else ""
    uuid_match = re.search(r"<script>\s*\(function\(\)\s*\{[\s\S]*?randomUUID[\s\S]*?</script>", existing)
    uuid_block = f"\n  {uuid_match.group(0)}" if uuid_match else ""

    out = upstream_html
    out = re.sub(r"<title>[^<]*</title>", "<title>Pokemon Forever</title>", out, count=1)
    out = re.sub(r'(<meta\s+name="apple-mobile-web-app-title"\s+content=")[^"]*(")', r'\1Pokemon Forever\2', out)
    out = re.sub(r'(<meta\s+property="og:title"\s+content=")[^"]*(")', r'\1Pokemon Forever\2', out)
    out = out.replace("https://pokem.onl/", "https://91.146.159.189:8090/")
    if uuid_block and "randomUUID" not in out:
        out = re.sub(r'(<meta\s+name="viewport"[^>]*>)', r'\1' + uuid_block, out, count=1)
    out = re.sub(r'\s*<script[^>]+src="/assets/[^"]+"[^>]*>\s*</script>', "", out)
    out = re.sub(r'\s*<link[^>]+href="/assets/[^"]+\.(?:css|js|woff2?)"[^>]*>', "", out)
    out = re.sub(r'\s*</head>', '\n  <script type="module" crossorigin src="/assets/client-entry.js"></script>\n</head>', out, count=1)
    Path("index.html").write_text(out, encoding="utf-8")
    print("Synced index.html from upstream")


try:
    sync_index_html(html)
except Exception as exc:
    print(f"Warning: could not sync index.html: {exc}")

def download_static_file(rel_path):
    target = Path(rel_path)
    target.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(f"{BASE}{rel_path}", headers=HEADERS)
    with urllib.request.urlopen(req, timeout=30) as resp:
        if resp.status == 200:
            data = resp.read()
            target.write_bytes(data)
            print(f"Downloaded {rel_path}")
            return data
    return None


for static_path in ("changelog.json", "grounds/rules.json", "media/launcher/launcher.json"):
    try:
        download_static_file(static_path)
    except Exception as exc:
        print(f"Warning: could not download {static_path}: {exc}")

try:
    index_bytes = download_static_file("chunks/index.v1.json")
    if index_bytes:
        chunks_dir = Path("chunks")
        chunk_index = json.loads(index_bytes.decode("utf-8"))
        active_chunks = {"index.v1.json"}
        downloaded_chunks = 0
        for region, entry in chunk_index.items():
            if not isinstance(entry, dict) or not entry.get("h"):
                continue
            chunk_name = f"{region}.{entry['h']}.pk"
            active_chunks.add(chunk_name)
            chunk_file = chunks_dir / chunk_name
            if chunk_file.exists():
                continue
            try:
                if download_static_file(f"chunks/{chunk_name}"):
                    downloaded_chunks += 1
            except Exception as exc:
                print(f"Warning: could not download chunks/{chunk_name}: {exc}")
        pruned_chunks = 0
        for stale_chunk in chunks_dir.iterdir():
            if stale_chunk.is_file() and stale_chunk.suffix == ".pk" and stale_chunk.name not in active_chunks:
                stale_chunk.unlink(missing_ok=True)
                pruned_chunks += 1
        print(f"Synced chunks ({len(active_chunks) - 1} indexed, {downloaded_chunks} downloaded, {pruned_chunks} pruned)")
except Exception as exc:
    print(f"Warning: could not sync chunks: {exc}")
