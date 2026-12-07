import re
from pathlib import Path

src = Path("assets/game.js")
text = src.read_text("utf-8", errors="replace")

patterns = {
    "websocket": r"new WebSocket|wss?://|/ws\\?|/api/presence",
    "http_paths": r"/api/[A-Za-z0-9_.~?&={}`$%/:_-]+",
    "sent_types": r"(?:\bt\s*:\s*|send[A-Za-z]*\s*\([^)]*?\bt\s*:\s*)[`\"']([a-z][A-Za-z0-9_-]*)[`\"']",
    "recv_cases": r"\bcase\s*[`\"']([a-z][A-Za-z0-9_-]*)[`\"']\s*:",
    "message_checks": r"\b(?:[A-Za-z_$][\w$]*\.)?t\s*={2,3}\s*[`\"']([a-z][A-Za-z0-9_-]*)[`\"']",
}

for name, pattern in patterns.items():
    values = sorted(set(re.findall(pattern, text)))
    out = Path("protocol-" + name + ".txt")
    out.write_text("\n".join(map(str, values)) + ("\n" if values else ""))
    print(name, len(values), "->", out)
