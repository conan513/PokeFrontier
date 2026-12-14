from html import unescape
import json
import os
import re
import shutil
import tempfile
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
    num_match = re.search(r"-([A-Za-z0-9_-]{6,12})-\d+\.[^.]+$", name)
    if num_match and re.search(r"[A-Z0-9_]", num_match.group(1)):
        return True
    if re.search(r"-\d+\.[^.]+$", name):
        return False
    bare_match = re.fullmatch(r"([A-Za-z0-9_-]{8,12})\.[^.]+", name)
    if bare_match and re.search(r"[A-Z0-9_]", bare_match.group(1)):
        return True
    match = re.search(r"-([A-Za-z0-9_-]{8,12})\.[^.]+$", name)
    return bool(match and re.search(r"[A-Z0-9_]", match.group(1)))


def atomic_write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    descriptor, temporary_name = tempfile.mkstemp(prefix=f".{path.name}.", dir=path.parent)
    try:
        with os.fdopen(descriptor, "wb") as temporary:
            temporary.write(data)
        os.replace(temporary_name, path)
    finally:
        Path(temporary_name).unlink(missing_ok=True)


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
    hashed = is_hashed_asset(name)
    if not out.exists():
        try:
            request = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(request) as resp:
                atomic_write(out, resp.read())
                if not hashed:
                    asset_meta[name] = {
                        "etag": resp.headers.get("ETag"),
                        "last_modified": resp.headers.get("Last-Modified"),
                    }
            print("download", name)
        except Exception as exc:
            raise RuntimeError(f"Could not download required asset {url}: {exc}") from exc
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
                atomic_write(out, resp.read())
                asset_meta[name] = {
                    "etag": resp.headers.get("ETag"),
                    "last_modified": resp.headers.get("Last-Modified"),
                }
                print("refresh", name)
        except urllib.error.HTTPError as err:
            if err.code != 304:
                raise RuntimeError(f"Could not refresh required asset {url}: {err}") from err
        except Exception as exc:
            raise RuntimeError(f"Could not refresh required asset {url}: {exc}") from exc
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
    if not fetch(path):
        raise RuntimeError(f"Required client asset was not downloaded: {path}")
    completed.append(path.rsplit("/", 1)[-1])

entry = next((name for name in root_assets if name.rsplit("/", 1)[-1].startswith("main-") and name.endswith(".js")), None)
if not entry:
    raise RuntimeError("Could not find the live client entry module in the page HTML")
manifest = {
    "entry": entry.rsplit("/", 1)[-1],
    "styles": [name.rsplit("/", 1)[-1] for name in root_assets if name.endswith(".css")],
    "files": completed,
}
atomic_write(Path("client-build.json"), (json.dumps(manifest, indent=2) + "\n").encode("utf-8"))
atomic_write(meta_path, (json.dumps(asset_meta, indent=2) + "\n").encode("utf-8"))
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

def fetch_static_file(rel_path):
    req = urllib.request.Request(f"{BASE}{rel_path}", headers=HEADERS)
    with urllib.request.urlopen(req, timeout=30) as resp:
        if resp.status == 200:
            return resp.read()
    return None


def download_static_file(rel_path):
    data = fetch_static_file(rel_path)
    if data is not None:
        atomic_write(Path(rel_path), data)
        print(f"Downloaded {rel_path}")
    return data


for static_path in ("changelog.json", "grounds/rules.json", "media/launcher/launcher.json"):
    try:
        download_static_file(static_path)
    except Exception as exc:
        print(f"Warning: could not download {static_path}: {exc}")

try:
    chunks_dir = Path("chunks")
    chunks_dir.mkdir(parents=True, exist_ok=True)
    index_bytes = fetch_static_file("chunks/index.v1.json")
    if index_bytes is None:
        raise RuntimeError("Could not download chunks/index.v1.json")
    chunk_index = json.loads(index_bytes.decode("utf-8"))
    if not isinstance(chunk_index, dict):
        raise RuntimeError("Invalid chunks/index.v1.json")
    hashes_path = Path("client-source/.chunk-hashes.json")
    try:
        previous_hashes = json.loads(hashes_path.read_text("utf-8"))
        if not isinstance(previous_hashes, dict):
            previous_hashes = {}
    except (OSError, json.JSONDecodeError):
        previous_hashes = {}

    active_chunks = {"index.v1.json"}
    current_hashes = {}
    downloaded_chunks = 0
    migrated_chunks = 0
    stage_dir = Path(tempfile.mkdtemp(prefix=".chunk-update-", dir=chunks_dir))
    try:
        for region, entry in chunk_index.items():
            if not isinstance(entry, dict) or not entry.get("h"):
                continue
            chunk_hash = entry["h"]
            if (
                not isinstance(region, str)
                or not re.fullmatch(r"[A-Za-z0-9_-]+", region)
                or not isinstance(chunk_hash, str)
                or not re.fullmatch(r"[0-9a-f]{8,}", chunk_hash)
            ):
                raise RuntimeError(f"Invalid chunk index entry: {region}")

            stable_name = f"{region}.pk"
            remote_name = f"{region}.{chunk_hash}.pk"
            active_chunks.add(stable_name)
            current_hashes[region] = chunk_hash
            stable_path = chunks_dir / stable_name
            staged_path = stage_dir / stable_name
            if stable_path.is_file() and previous_hashes.get(region) == chunk_hash:
                continue

            legacy_path = chunks_dir / remote_name
            if legacy_path.is_file():
                try:
                    os.link(legacy_path, staged_path)
                except OSError:
                    shutil.copyfile(legacy_path, staged_path)
                migrated_chunks += 1
                continue

            data = fetch_static_file(f"chunks/{remote_name}")
            if data is None:
                raise RuntimeError(f"Could not download required chunk chunks/{remote_name}")
            atomic_write(staged_path, data)
            downloaded_chunks += 1

        for staged_path in stage_dir.iterdir():
            os.replace(staged_path, chunks_dir / staged_path.name)
        atomic_write(chunks_dir / "index.v1.json", index_bytes)
        atomic_write(hashes_path, (json.dumps(current_hashes, indent=2) + "\n").encode("utf-8"))

        pruned_chunks = 0
        for stale_chunk in chunks_dir.iterdir():
            if stale_chunk.is_file() and stale_chunk.suffix == ".pk" and stale_chunk.name not in active_chunks:
                stale_chunk.unlink(missing_ok=True)
                pruned_chunks += 1
        print(
            f"Synced chunks ({len(current_hashes)} indexed, {downloaded_chunks} downloaded, "
            f"{migrated_chunks} renamed, {pruned_chunks} pruned)"
        )
    finally:
        shutil.rmtree(stage_dir, ignore_errors=True)
except Exception as exc:
    print(f"Error: could not sync chunks: {exc}")
    raise
