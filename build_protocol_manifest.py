import json
from pathlib import Path

root = Path(".")
manifest = {}
for kind in ("websocket", "http_paths", "sent_types", "recv_cases", "message_checks"):
    path = root / f"protocol-{kind}.txt"
    manifest[kind] = [line for line in path.read_text(errors="replace").splitlines() if line]
(root / "protocol-manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n")
print(json.dumps({key: len(value) for key, value in manifest.items()}, indent=2))
