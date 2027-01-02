"""Offline checks for the release-to-Pages staging step."""
import base64
import gzip
import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
import zipfile

spec = importlib.util.spec_from_file_location(
    "stage_release_pages", Path(__file__).resolve().parents[1] / "scripts/stage-release-pages.py"
)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

VERSION, SHA = "1.2.6", "a" * 40
PREFIX = "htmlapps-max-text-print-v" + VERSION
NORMAL, COMPACT, BUNDLE = PREFIX + ".html", PREFIX + ".self-extract.html", PREFIX + ".zip"


def digest(data):
    return hashlib.sha256(data).hexdigest()


class StageTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.downloads = self.root / "release"
        self.output = self.root / "verified"
        self.downloads.mkdir()
        self.normal = (f'<html><div data-version="{VERSION}" data-revision="{SHA}">'
                       f'https://github.com/ttomohisa/htmlapps-max-text-print/tree/{SHA}</div></html>').encode()

    def tearDown(self):
        self.temp.cleanup()

    def fixture(self, wrong_payload=False, wrong_provenance=False, wrong_zip=False):
        payload = gzip.compress(b"<html>different</html>" if wrong_payload else self.normal)
        compact = (b'<script id="self-extract-payload" type="application/octet-stream">'
                   + base64.b64encode(payload) + b'</script>')
        versioned = {NORMAL: self.normal, COMPACT: compact}
        for name, content in versioned.items():
            (self.downloads / name).write_bytes(content)
        with zipfile.ZipFile(self.downloads / BUNDLE, "w") as archive:
            archive.writestr(NORMAL, b"another document" if wrong_zip else self.normal)
            archive.writestr(COMPACT, compact)
            archive.writestr("RELEASE_PROVENANCE.txt", f"Version: {VERSION}\nCommit: " +
                             ("b" * 40 if wrong_provenance else SHA))
            archive.writestr("dependency-manifest.json", json.dumps({"app": {"version": VERSION}}))
            archive.writestr("self-extract-manifest.json", json.dumps({
                "source": {"sha256": digest(self.normal)}, "output": {"sha256": digest(compact)}
            }))
            archive.writestr("build-size-report.json", "{}")
        self.refresh_checksums()
        return compact

    def refresh_checksums(self):
        (self.downloads / "SHA256SUMS.txt").write_text("".join(
            f"{digest((self.downloads / name).read_bytes())}  {name}\n" for name in (NORMAL, COMPACT, BUNDLE)
        ), encoding="utf-8")

    def verify(self):
        module.stage(self.downloads, self.output, VERSION, SHA)

    def test_exact_bytes_and_flat_site(self):
        compact = self.fixture()
        self.verify()
        self.assertEqual((self.output / "index.html").read_bytes(), self.normal)
        self.assertEqual((self.output / "index.self-extract.html").read_bytes(), compact)
        self.assertEqual({p.name for p in self.output.iterdir()}, {
            ".nojekyll", "index.html", "index.self-extract.html", "build-size-report.json",
            "dependency-manifest.json", "self-extract-manifest.json"
        })

    def test_checksum_mismatch(self):
        self.fixture()
        (self.downloads / NORMAL).write_bytes(b"corrupt download")
        with self.assertRaisesRegex(ValueError, "Checksum mismatch"):
            self.verify()
        self.assertFalse(self.output.exists())

    def test_zip_disagrees_with_download(self):
        self.fixture(wrong_zip=True)
        with self.assertRaisesRegex(ValueError, "ZIP and HTML downloads disagree"):
            self.verify()
        self.assertFalse(self.output.exists())

    def test_incorrect_revision(self):
        self.fixture(wrong_provenance=True)
        with self.assertRaisesRegex(ValueError, "provenance mismatch"):
            self.verify()
        self.assertFalse(self.output.exists())

    def test_compressed_variant_disagrees(self):
        self.fixture(wrong_payload=True)
        with self.assertRaisesRegex(ValueError, "payload differs"):
            self.verify()
        self.assertFalse(self.output.exists())


if __name__ == "__main__":
    unittest.main()
