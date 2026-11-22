from html import unescape
import re
import urllib.request
from pathlib import Path

BASE = "https://pokem.onl/"
root = Path("assets")
root.mkdir(exist_ok=True)
queue = []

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
            urllib.request.urlretrieve(url, out)
            print("download", name)
        except Exception as exc:
            print("error", url, exc)
            return
    if name.endswith(".js"):
        text = out.read_text("utf-8", errors="replace")
        imports = re.findall(r'["\'`](/assets/[A-Za-z0-9_.-]+\.(?:js|css|json))["\'`]', text)
        imports += re.findall(r'["\'`]((?:\.\.?/)?[A-Za-z0-9_.-]+\.js)["\'`]', text)
        for imp in imports:
            if imp.startswith("./"):
                imp = "/assets/" + imp.removeprefix("./")
            elif imp.startswith("../"):
                continue
            elif not imp.startswith("/assets/"):
                imp = "/assets/" + imp
            if imp not in queue:
                queue.append(imp)

html = urllib.request.urlopen(BASE).read().decode("utf-8", "replace")
for path in re.findall(r'["\'](/assets/[A-Za-z0-9_.-]+\.[A-Za-z]+)["\']', html):
    queue.append(path)

seen = set()
while queue:
    path = queue.pop(0)
    if path in seen:
        continue
    seen.add(path)
    fetch(path)
