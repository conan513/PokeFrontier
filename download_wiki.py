import json
import os
import re
import tempfile
from html.parser import HTMLParser
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urljoin, urlsplit, urlunsplit
from urllib.request import Request, urlopen


UPSTREAM = "https://pokem.onl/wiki/"
HEADERS = {"User-Agent": "Mozilla/5.0"}
MANIFEST_NAME = ".download-manifest.json"
CSS_URL = re.compile(r"url\(\s*[\"']?([^\"')]+)[\"']?\s*\)", re.IGNORECASE)
CSS_IMPORT = re.compile(r"@import\s+[\"']([^\"']+)[\"']", re.IGNORECASE)


class WikiHtmlParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.resources = []
        self.languages = []

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag == "script" and values.get("src"):
            self.resources.append(values["src"])
        elif tag == "link" and values.get("href"):
            rel = set(values.get("rel", "").lower().split())
            if "stylesheet" in rel:
                self.resources.append(values["href"])
            if "alternate" in rel and values.get("hreflang"):
                self.languages.append((values["hreflang"], values["href"]))


def _request(url, opener=urlopen):
    request = Request(url, headers=HEADERS)
    try:
        with opener(request, timeout=60) as response:
            if response.status != 200:
                raise RuntimeError(f"Wiki download failed: {url} returned HTTP {response.status}")
            return response.read()
    except HTTPError as error:
        error.close()
        raise


def _local_path(url, upstream):
    parsed = urlsplit(url)
    base = urlsplit(upstream)
    if parsed.scheme not in ("http", "https") or parsed.netloc != base.netloc:
        return None
    prefix = base.path.rstrip("/") + "/"
    if not parsed.path.startswith(prefix):
        return None
    relative = parsed.path[len(prefix):]
    if not relative:
        relative = "index.html"
    elif relative.endswith("/"):
        relative += "index.html"
    parts = relative.split("/")
    if any(part in ("", ".", "..") for part in parts):
        raise RuntimeError(f"Unsafe wiki path from upstream: {parsed.path}")
    return Path(*parts)


def _write_atomic(path, content):
    path.parent.mkdir(parents=True, exist_ok=True)
    descriptor, temporary = tempfile.mkstemp(prefix=".wiki-", dir=path.parent)
    try:
        with os.fdopen(descriptor, "wb") as output:
            output.write(content)
        os.replace(temporary, path)
    except Exception:
        try:
            os.unlink(temporary)
        except FileNotFoundError:
            pass
        raise


def sync_wiki(destination=Path("wiki"), upstream=UPSTREAM, opener=urlopen):
    destination = Path(destination)
    upstream = upstream.rstrip("/") + "/"
    old_manifest_path = destination / MANIFEST_NAME
    try:
        old_manifest = json.loads(old_manifest_path.read_text("utf-8"))
    except FileNotFoundError:
        old_manifest = {}
    except json.JSONDecodeError as error:
        raise RuntimeError(f"Invalid wiki download manifest: {old_manifest_path}") from error

    downloaded = {}

    def fetch(url):
        local = _local_path(url, upstream)
        if local is None:
            return None
        if local not in downloaded:
            content = _request(url, opener)
            downloaded[local] = content
            print(f"Downloaded wiki/{local.as_posix()} ({len(content)} bytes)")
        return downloaded[local]

    index_url = urljoin(upstream, "")
    index_content = fetch(index_url)
    parser = WikiHtmlParser()
    parser.feed(index_content.decode("utf-8"))
    page_urls = [(index_url, index_content)]
    locales = set()
    for language, href in parser.languages:
        if language.lower() in ("en", "x-default"):
            continue
        page_url = urljoin(index_url, href)
        local = _local_path(page_url, upstream)
        if local is None:
            continue
        locale = local.parts[0] if local.parts else ""
        if not locale or locale in locales:
            continue
        locales.add(locale)
        page_content = fetch(page_url)
        page_urls.append((page_url, page_content))

    for page_url, content in page_urls:
        page_parser = WikiHtmlParser()
        page_parser.feed(content.decode("utf-8"))
        for resource in page_parser.resources:
            fetch(urljoin(page_url, resource))

    stable_assets = {}
    for resource in parser.resources:
        asset_url = urljoin(index_url, resource)
        local = _local_path(asset_url, upstream)
        if local and local.suffix.lower() in (".js", ".css"):
            stable_assets[local] = Path("assets") / f"wiki{local.suffix.lower()}"

    data_url = urljoin(upstream, "data.json")
    fetch(data_url)
    for locale in sorted(locales):
        fetch(urljoin(upstream, f"{locale}/text.json"))

    for local, content in list(downloaded.items()):
        if local.suffix.lower() == ".css":
            css = content.decode("utf-8", "replace")
            refs = CSS_URL.findall(css) + CSS_IMPORT.findall(css)
            css_url = urljoin(upstream, local.as_posix())
            for reference in refs:
                fetch(urljoin(css_url, reference.strip()))

    for source, alias in stable_assets.items():
        downloaded[alias] = downloaded.pop(source)

    use_hungarian_default = "hu" in locales
    if use_hungarian_default:
        downloaded[Path("index.html")] = downloaded[Path("hu/index.html")]
        downloaded[Path("text.json")] = downloaded[Path("hu/text.json")]
    else:
        english_fallback = downloaded[Path("index.html")].decode("utf-8")
        english_fallback = english_fallback.replace(
            '<html lang="en"',
            '<html lang="en" data-root="../"',
            1,
        )
        english_fallback = english_fallback.replace("./assets/", "../assets/")
        downloaded[Path("hu/index.html")] = english_fallback.encode("utf-8")

    upstream_prefix = urlsplit(upstream)._replace(query="", fragment="")
    replace_from = urlunsplit(upstream_prefix)
    for local, content in downloaded.items():
        if local.name == "index.html":
            html = content.decode("utf-8")
            html = html.replace(replace_from, "/wiki/")
            for source, alias in stable_assets.items():
                html = html.replace(source.name, alias.name)
            if local == Path("index.html") and use_hungarian_default:
                html = html.replace(' data-root="../"', "")
                html = html.replace("../assets/", "./assets/")
            content = html.encode("utf-8")
        _write_atomic(destination / local, content)

    current_files = sorted(local.as_posix() for local in downloaded)
    previous_files = old_manifest.get("files", [])
    if not isinstance(previous_files, list) or any(not isinstance(item, str) for item in previous_files):
        raise RuntimeError(f"Invalid files list in wiki download manifest: {old_manifest_path}")
    for stale in previous_files:
        stale_path = Path(stale)
        if stale_path.is_absolute() or any(part in ("", ".", "..") for part in stale_path.parts):
            raise RuntimeError(f"Invalid path in wiki download manifest: {stale}")
        if stale not in current_files:
            (destination / stale_path).unlink(missing_ok=True)

    _write_atomic(
        old_manifest_path,
        (json.dumps({"files": current_files}, indent=2) + "\n").encode("utf-8"),
    )
    print(f"Synced {len(current_files)} wiki files into {destination}")


if __name__ == "__main__":
    try:
        sync_wiki()
    except (HTTPError, URLError, OSError, RuntimeError) as error:
        raise SystemExit(f"Wiki update failed: {error}") from error
