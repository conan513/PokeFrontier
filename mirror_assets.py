import re
import subprocess
from pathlib import Path

BASE = "https://pokem.onl"
ROOT = Path("assets")
ROOT.mkdir(exist_ok=True)
queue = []
seen = set()

html = Path("index.html").read_text("utf-8", errors="replace")
queue.extend(re.findall(r'["\'](/assets/[A-Za-z0-9_.-]+\.(?:js|css|json))["\']', html))

while queue:
    path = queue.pop(0)
    if path in seen:
        continue
    seen.add(path)
    name = path.rsplit("/", 1)[-1]
    output = ROOT / name
    if not output.exists():
        try:
            subprocess.run(["curl", "-o", str(output), BASE + path], check=True)
            print("download", path)
        except Exception as exc:
            print("missing", path, exc)
            continue
    if name.endswith(".js"):
        text = output.read_text("utf-8", errors="replace")
        for imp in re.findall(r'["\'](?:\.\/)?([A-Za-z0-9_.-]+\.(?:js|css|json))["\']', text):
            queue.append("/assets/" + imp)

print("mirrored", len(seen), "asset paths")
