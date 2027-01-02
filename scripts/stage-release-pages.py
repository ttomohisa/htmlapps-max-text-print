#!/usr/bin/env python3
"""Verify the published release and stage its exact HTML bytes for Pages."""
import argparse
import base64
import gzip
import hashlib
import json
from pathlib import Path
import re
from zipfile import ZipFile


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def stage(downloads, output, version, revision):
    prefix = f"htmlapps-max-text-print-v{version}"
    normal, compact, bundle = (prefix + suffix for suffix in (".html", ".self-extract.html", ".zip"))
    expected = {normal, compact, bundle}
    checksums = {}
    for line in (downloads / "SHA256SUMS.txt").read_text(encoding="utf-8").splitlines():
        match = re.fullmatch(r"([0-9a-f]{64})  (.+)", line)
        require(match is not None, "Malformed SHA256SUMS.txt")
        sha, name = match.groups()
        require(name in expected and name not in checksums, "Unexpected or duplicate checksum entry")
        checksums[name] = sha
    require(checksums.keys() == expected, "Missing checksum entry")
    for name, sha in checksums.items():
        require(digest((downloads / name).read_bytes()) == sha, f"Checksum mismatch: {name}")

    site = {
        normal: "index.html",
        compact: "index.self-extract.html",
        "dependency-manifest.json": "dependency-manifest.json",
        "self-extract-manifest.json": "self-extract-manifest.json",
        "build-size-report.json": "build-size-report.json",
    }
    with ZipFile(downloads / bundle) as archive:
        names = archive.namelist()
        require(len(names) == len(set(names)), "Duplicate ZIP entries")
        require(archive.testzip() is None, "ZIP CRC mismatch")
        extracted = {target: archive.read(name) for name, target in site.items()}
        for name in (normal, compact):
            require(extracted[site[name]] == (downloads / name).read_bytes(), "ZIP and HTML downloads disagree")
        provenance = archive.read("RELEASE_PROVENANCE.txt").decode("utf-8").splitlines()
        require(f"Version: {version}" in provenance and f"Commit: {revision}" in provenance, "Release provenance mismatch")

    readable = extracted["index.html"]
    compressed = extracted["index.self-extract.html"]
    require(f'data-version="{version}"'.encode() in readable, "HTML version mismatch")
    require(f'data-revision="{revision}"'.encode() in readable, "HTML revision mismatch")
    require(f"https://github.com/ttomohisa/htmlapps-max-text-print/tree/{revision}".encode() in readable,
            "HTML source link mismatch")
    payload = re.search(rb'<script id="self-extract-payload" type="application/octet-stream">([A-Za-z0-9+/=]+)</script>', compressed)
    require(payload is not None, "Self-extract payload missing")
    require(gzip.decompress(base64.b64decode(payload.group(1), validate=True)) == readable,
            "Self-extract payload differs from readable HTML")
    manifest = json.loads(extracted["self-extract-manifest.json"])
    require(manifest["source"]["sha256"] == digest(readable) and manifest["output"]["sha256"] == digest(compressed),
            "Self-extract manifest checksum mismatch")
    require(json.loads(extracted["dependency-manifest.json"])["app"]["version"] == version,
            "Dependency manifest version mismatch")
    output.mkdir(parents=True, exist_ok=False)
    for name, content in extracted.items():
        (output / name).write_bytes(content)
    (output / ".nojekyll").touch()
    print(f"Verified release {version} at {revision}; staged {digest(readable)} and {digest(compressed)}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("downloads", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("version")
    parser.add_argument("revision")
    args = parser.parse_args()
    require(re.fullmatch(r"(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)", args.version), "Invalid version")
    require(re.fullmatch("[0-9a-f]{40}", args.revision), "Invalid revision")
    stage(args.downloads, args.output, args.version, args.revision)
