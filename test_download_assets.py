import json
import os
import runpy
import tempfile
import unittest
import urllib.error
import urllib.request
from pathlib import Path
from unittest.mock import patch


SCRIPT = Path(__file__).with_name("download_assets.py")
BASE = "https://pokem.onl/"


class FakeResponse:
    status = 200
    headers = {}

    def __init__(self, content):
        self.content = content

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False

    def read(self):
        return self.content


class DownloadAssetsTests(unittest.TestCase):
    def run_update(self, root, handler):
        original_directory = Path.cwd()
        try:
            os.chdir(root)
            with patch("urllib.request.urlopen", side_effect=handler):
                runpy.run_path(str(SCRIPT))
        finally:
            os.chdir(original_directory)

    def test_downloads_new_hash_shapes_without_etag_metadata(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            responses = {
                BASE: b'<script type="module" src="/assets/main-ABCDEFGH.js"></script>',
                BASE + "assets/main-ABCDEFGH.js": (
                    b'import("/assets/longname-QRSTUVWXYZ12.js");'
                    b'import("/assets/C51AiKIh5.json");'
                ),
                BASE + "assets/longname-QRSTUVWXYZ12.js": b"export const chunk = true;",
                BASE + "assets/C51AiKIh5.json": b'{"ok":true}',
                BASE + "chunks/index.v1.json": b'{"demo":{"h":"abcdef123456","b":10}}',
                BASE + "chunks/demo.abcdef123456.pk": b"chunk-payload",
            }

            def handler(request, **_kwargs):
                url = request.full_url
                if url not in responses:
                    return FakeResponse(b"{}")
                return FakeResponse(responses[url])

            self.run_update(root, handler)
            manifest = json.loads((root / "client-build.json").read_text("utf-8"))
            self.assertEqual(manifest["entry"], "main-ABCDEFGH.js")
            self.assertEqual(
                set(manifest["files"]),
                {"main-ABCDEFGH.js", "longname-QRSTUVWXYZ12.js", "C51AiKIh5.json"},
            )
            self.assertEqual(
                json.loads((root / "client-source/.asset-meta.json").read_text("utf-8")),
                {},
            )
            self.assertEqual(
                (root / "client-source/assets/longname-QRSTUVWXYZ12.js").read_bytes(),
                b"export const chunk = true;",
            )
            chunks = root / "chunks"
            self.assertEqual((chunks / "demo.pk").read_bytes(), b"chunk-payload")
            self.assertFalse((chunks / "demo.abcdef123456.pk").exists())
            self.assertEqual(
                json.loads((chunks / "index.v1.json").read_text("utf-8"))["demo"]["h"],
                "abcdef123456",
            )
            self.assertEqual(
                json.loads((root / "client-source/.chunk-hashes.json").read_text("utf-8")),
                {"demo": "abcdef123456"},
            )

    def test_renames_existing_hash_named_chunk_to_stable_name(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            chunks = root / "chunks"
            chunks.mkdir()
            legacy_chunk = chunks / "demo.abcdef123456.pk"
            legacy_chunk.write_bytes(b"existing-chunk")
            responses = {
                BASE: b'<script type="module" src="/assets/main-ABCDEFGH.js"></script>',
                BASE + "assets/main-ABCDEFGH.js": b"// no imports",
                BASE + "chunks/index.v1.json": b'{"demo":{"h":"abcdef123456","b":10}}',
            }

            def handler(request, **_kwargs):
                url = request.full_url
                if url.endswith("/chunks/demo.abcdef123456.pk"):
                    raise AssertionError("An existing matching chunk should be migrated, not downloaded")
                return FakeResponse(responses.get(url, b"{}"))

            self.run_update(root, handler)
            self.assertEqual((chunks / "demo.pk").read_bytes(), b"existing-chunk")
            self.assertFalse(legacy_chunk.exists())

    def test_failed_required_download_preserves_previous_manifest_and_assets(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source_assets = root / "client-source/assets"
            source_assets.mkdir(parents=True)
            previous_manifest = '{"entry":"old.js","styles":[],"files":["old.js"]}\n'
            (root / "client-build.json").write_text(previous_manifest, encoding="utf-8")
            previous_asset = source_assets / "old-ABCDEFGH.js"
            previous_asset.write_bytes(b"previous-good-asset")
            responses = {
                BASE: b'<script type="module" src="/assets/main-ABCDEFGH.js"></script>',
                BASE + "assets/main-ABCDEFGH.js": b'import("/assets/missing-ABCDEFGH.js");',
            }

            def handler(request, **_kwargs):
                url = request.full_url
                if url.endswith("/assets/missing-ABCDEFGH.js"):
                    error = urllib.error.HTTPError(url, 404, "Not found", {}, None)
                    error.close()
                    raise error
                return FakeResponse(responses[url])

            with self.assertRaisesRegex(RuntimeError, "Could not download required asset"):
                self.run_update(root, handler)
            self.assertEqual((root / "client-build.json").read_text("utf-8"), previous_manifest)
            self.assertEqual(previous_asset.read_bytes(), b"previous-good-asset")

    def test_failed_chunk_update_preserves_previous_chunk_files_and_index(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            chunks = root / "chunks"
            chunks.mkdir()
            client_source = root / "client-source"
            client_source.mkdir()
            previous_index = '{"demo":{"h":"abcdef000000","b":10}}\n'
            previous_hashes = '{"demo":"abcdef000000"}\n'
            (chunks / "index.v1.json").write_text(previous_index, encoding="utf-8")
            (client_source / ".chunk-hashes.json").write_text(previous_hashes, encoding="utf-8")
            (chunks / "demo.pk").write_bytes(b"previous-chunk")
            responses = {
                BASE: b'<script type="module" src="/assets/main-ABCDEFGH.js"></script>',
                BASE + "assets/main-ABCDEFGH.js": b"// no imports",
                BASE + "chunks/index.v1.json": b'{"demo":{"h":"abcdef123456","b":10}}',
            }

            def handler(request, **_kwargs):
                url = request.full_url
                if url.endswith("/chunks/demo.abcdef123456.pk"):
                    error = urllib.error.HTTPError(url, 503, "Unavailable", {}, None)
                    error.close()
                    raise error
                return FakeResponse(responses.get(url, b"{}"))

            with self.assertRaises(urllib.error.HTTPError):
                self.run_update(root, handler)
            self.assertEqual((chunks / "demo.pk").read_bytes(), b"previous-chunk")
            self.assertEqual((chunks / "index.v1.json").read_text("utf-8"), previous_index)
            self.assertEqual((client_source / ".chunk-hashes.json").read_text("utf-8"), previous_hashes)


if __name__ == "__main__":
    unittest.main()
