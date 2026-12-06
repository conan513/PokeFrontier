from html import unescape
import json
import re
import urllib.request
from pathlib import Path

BASE = "https://pokem.onl/"
HEADERS = {"User-Agent": "Mozilla/5.0"}
root = Path("client-source/assets")
root.mkdir(parents=True, exist_ok=True)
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
    if not out.exists():
        try:
            request = urllib.request.Request(url, headers=HEADERS)
            out.write_bytes(urllib.request.urlopen(request).read())
            print("download", name)
        except Exception as exc:
            print("error", url, exc)
            return False
    if name.endswith(".js"):
        text = out.read_text("utf-8", errors="replace")
        imports = re.findall(r'["\'`](/assets/[A-Za-z0-9_.-]+\.(?:js|css|json))["\'`]', text)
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

try:
    cl_req = urllib.request.Request(f"{BASE}/changelog.json", headers=HEADERS)
    with urllib.request.urlopen(cl_req, timeout=20) as cl_resp:
        if cl_resp.status == 200:
            Path("changelog.json").write_bytes(cl_resp.read())
            print("Downloaded changelog.json")
except Exception as exc:
    print(f"Warning: could not download changelog.json: {exc}")
