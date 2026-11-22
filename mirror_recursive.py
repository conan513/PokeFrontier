import re
import subprocess
from pathlib import Path

BASE = "https://pokem.onl"
ASSETS = Path("assets")
ASSETS.mkdir(exist_ok=True)
queue = []
seen = set()

for js in ASSETS.glob("*.js"):
    queue.append(js.name)

while queue:
    name = queue.pop(0)
    if name in seen:
        continue
    seen.add(name)
    path = ASSETS / name
    if not path.exists():
        result = subprocess.run(["curl", "-fLsS", "-A", "Mozilla/5.0", "-o", str(path), BASE + "/assets/" + name])
        if result.returncode:
            continue
    if not path.suffix == ".js":
        continue
    text = path.read_text("utf-8", errors="replace")
    imports = set(re.findall(r'["\'](?:\./)?([A-Za-z0-9_.-]+\.(?:js|css|json))["\']', text))
    for imp in imports:
        if imp not in seen:
            queue.append(imp)

print(f"mirrored {len(seen)} files")
