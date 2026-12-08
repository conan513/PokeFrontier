import json
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError

from download_wiki import sync_wiki


class WikiDownloadTests(unittest.TestCase):
    def setUp(self):
        self.files = {
            "/wiki/": b"""<!doctype html><html lang="en"><head>
              <link rel="alternate" hreflang="en" href="http://upstream/wiki/">
              <link rel="alternate" hreflang="ja" href="http://upstream/wiki/ja/">
              <script src="./assets/app.js"></script>
              <link rel="stylesheet" href="./assets/app.css">
            </head></html>""",
            "/wiki/ja/": b"""<!doctype html><html lang="ja"><head>
              <link rel="alternate" hreflang="en" href="http://upstream/wiki/">
              <script src="../assets/app.js"></script>
              <link rel="stylesheet" href="../assets/app.css">
            </head></html>""",
            "/wiki/assets/app.js": b"fetch('data.json');",
            "/wiki/assets/app.css": b"@font-face{src:url('./font.woff2')}",
            "/wiki/assets/font.woff2": b"font",
            "/wiki/data.json": b'{"value":"data"}',
            "/wiki/ja/text.json": b'{"value":"translation"}',
        }

        class Handler(BaseHTTPRequestHandler):
            def do_GET(handler):
                content = self.files.get(handler.path)
                if content is None:
                    handler.send_error(404)
                    return
                handler.send_response(200)
                handler.send_header("Content-Length", str(len(content)))
                handler.end_headers()
                handler.wfile.write(content)

            def log_message(handler, format, *args):
                pass

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.thread = threading.Thread(target=self.server.serve_forever)
        self.thread.start()
        self.upstream = f"http://127.0.0.1:{self.server.server_port}/wiki/"
        for path in ("/wiki/", "/wiki/ja/"):
            self.files[path] = self.files[path].replace(
                b"http://upstream/wiki",
                self.upstream.rstrip("/").encode(),
            )
        self.temporary = tempfile.TemporaryDirectory()
        self.destination = Path(self.temporary.name) / "wiki"

    def tearDown(self):
        self.server.shutdown()
        self.thread.join()
        self.server.server_close()
        self.temporary.cleanup()

    def test_downloads_pages_data_locales_and_nested_assets(self):
        self.destination.mkdir()
        (self.destination / "stale.txt").write_text("stale", encoding="utf-8")
        (self.destination / ".download-manifest.json").write_text(
            json.dumps({"files": ["stale.txt"]}),
            encoding="utf-8",
        )

        sync_wiki(self.destination, self.upstream)

        self.assertTrue((self.destination / "index.html").is_file())
        self.assertTrue((self.destination / "ja" / "index.html").is_file())
        self.assertIn(b'<html lang="en">', (self.destination / "index.html").read_bytes())
        hu_fallback = (self.destination / "hu" / "index.html").read_bytes()
        self.assertIn(b'<html lang="en" data-root="../">', hu_fallback)
        self.assertIn(b'src="../assets/wiki.js"', hu_fallback)
        self.assertTrue((self.destination / "hu" / "index.html").is_file())
        self.assertEqual((self.destination / "data.json").read_bytes(), self.files["/wiki/data.json"])
        self.assertEqual((self.destination / "ja" / "text.json").read_bytes(), self.files["/wiki/ja/text.json"])
        self.assertEqual((self.destination / "assets" / "font.woff2").read_bytes(), b"font")
        self.assertIn(b'href="/wiki/ja/"', (self.destination / "index.html").read_bytes())
        self.assertIn(b'src="./assets/wiki.js"', (self.destination / "index.html").read_bytes())
        self.assertIn(b'href="./assets/wiki.css"', (self.destination / "index.html").read_bytes())
        self.assertEqual((self.destination / "assets" / "wiki.js").read_bytes(), self.files["/wiki/assets/app.js"])
        self.assertEqual((self.destination / "assets" / "wiki.css").read_bytes(), self.files["/wiki/assets/app.css"])
        self.assertFalse((self.destination / "assets" / "app.js").exists())
        self.assertFalse((self.destination / "stale.txt").exists())

    def test_uses_hungarian_as_default_when_upstream_publishes_it(self):
        root = self.files["/wiki/"]
        hu_link = (
            f'<link rel="alternate" hreflang="hu" href="{self.upstream}hu/">'
        ).encode()
        self.files["/wiki/"] = root.replace(b"<script", hu_link + b"<script", 1)
        self.files["/wiki/hu/"] = b"""<!doctype html><html lang="hu" data-root="../"><head>
          <link rel="alternate" hreflang="hu" href="http://upstream/wiki/hu/">
          <script src="../assets/app.js"></script>
        </head></html>"""
        self.files["/wiki/hu/"] = self.files["/wiki/hu/"].replace(
            b"http://upstream/wiki",
            self.upstream.rstrip("/").encode(),
        )
        self.files["/wiki/hu/text.json"] = b'{"value":"magyar"}'

        sync_wiki(self.destination, self.upstream)

        default_html = (self.destination / "index.html").read_bytes()
        self.assertIn(b'<html lang="hu">', default_html)
        self.assertNotIn(b'data-root="../"', default_html)
        self.assertIn(b'src="./assets/wiki.js"', default_html)
        self.assertEqual((self.destination / "text.json").read_bytes(), b'{"value":"magyar"}')
        self.assertTrue((self.destination / "hu" / "index.html").is_file())

    def test_failed_download_does_not_replace_existing_wiki_files(self):
        self.destination.mkdir()
        (self.destination / "index.html").write_text("existing", encoding="utf-8")
        del self.files["/wiki/ja/text.json"]

        with self.assertRaises(HTTPError) as raised:
            sync_wiki(self.destination, self.upstream)
        raised.exception.close()

        self.assertEqual((self.destination / "index.html").read_text(encoding="utf-8"), "existing")


if __name__ == "__main__":
    unittest.main()
