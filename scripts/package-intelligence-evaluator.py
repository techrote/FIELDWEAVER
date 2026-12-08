#!/usr/bin/env python3
"""Build and independently extract the source-bound offline v3 owner evaluator."""
import hashlib
import json
import pathlib
import subprocess
import sys
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUTPUT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "intelligence-owner.zip").resolve()
EXTRACT = pathlib.Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else None

def digest(data):
    return hashlib.sha256(data).hexdigest()

def identity(command):
    return subprocess.check_output(["git", *command], cwd=ROOT, text=True).strip()

paths = [ROOT / "intelligence-evaluator.html"]
paths.append(ROOT / "intelligence.html")
paths.extend(sorted((ROOT / "src/experimental/composition-intelligence").glob("*")))
paths.extend(sorted((ROOT / "tests").glob("composition-intelligence*.test.mjs")))
paths.extend(sorted(p for p in (ROOT / "scripts").glob("*intelligence*.mjs")
                    if p.name != "qualify-intelligence-preservation.mjs"))
paths.extend(sorted((ROOT / "gallery/experimental/composition-003").rglob("*")))
paths.extend(sorted((ROOT / "docs").glob("COMPOSITION_INTELLIGENCE*.md")))
paths.extend(sorted((ROOT / "docs/evidence/composition-003").glob("*.json")))
paths.extend(sorted((ROOT / "docs/evidence/composition-003").glob("*.md")))
paths = [p for p in paths if p.is_file()]
if not paths[0].is_file():
    raise SystemExit("Build intelligence-evaluator.html before packaging.")
if not (ROOT / "gallery/experimental/composition-003/manifest.json").is_file():
    raise SystemExit("The actual rendered v3 gallery manifest is required.")
# A commit label must describe the executable bytes in the package. Generated
# gallery timings may differ; executable source and its bundle may not.
bound_paths = [str(p.relative_to(ROOT)) for p in paths
               if not str(p.relative_to(ROOT)).startswith(("gallery/", "docs/evidence/"))]
bound_paths.append("scripts/package-intelligence-evaluator.py")
dirty = subprocess.check_output(["git", "status", "--porcelain=v1",
                                 "--untracked-files=all", "--", *bound_paths], cwd=ROOT, text=True)
if dirty:
    raise SystemExit("Refusing a source-labelled archive with uncommitted executable inputs:\n" + dirty)
parts = {str(p.relative_to(ROOT)).replace(chr(92), "/"): p.read_bytes() for p in paths}
parts["package.json"] = (json.dumps({
    "name": "fieldweaver-intelligence-owner-evaluator", "private": True,
    "type": "module", "engines": {"node": ">=22 <25"},
    "scripts": {
        "test": "node --max-old-space-size=512 --test --test-concurrency=1",
        "benchmark": "node --expose-gc scripts/benchmark-composition-intelligence-engine.mjs --repeats=3 --output=owner-benchmark.json",
        "verify:gallery": "node --max-old-space-size=512 scripts/qualify-intelligence-gallery.mjs gallery/experimental/composition-003 --replay --out=owner-gallery-qualification.json",
        "rebuild": "node scripts/build-intelligence-evaluator.mjs"
    }
}, indent=2) + "\n").encode()
modules = sorted((ROOT / "src/experimental/composition-intelligence").glob("*.js"))
source = {
    "classification": "Experimental / Draft / HOLD; no canonical production or artistic admission",
    "commit": identity(["rev-parse", "HEAD"]),
    "tree": identity(["rev-parse", "HEAD^{tree}"]),
    "donor": "a5a6a70354a4165478190845a7ca1e221bb86b1d",
    "modules": {str(p.relative_to(ROOT)): digest(p.read_bytes()) for p in modules},
    "offlineEvaluatorSha256": digest(parts["intelligence-evaluator.html"]),
}
parts["PACKAGE-IDENTITY.json"] = (json.dumps(source, indent=2) + "\n").encode()
readme = """# FIELDWEAVER — Composition Intelligence 003

Experimental / Draft / HOLD. Unzip the complete archive to a writable directory.

1. Open intelligence-evaluator.html directly in current Firefox or Chromium.
   No server, installation, account, or network service is required.
2. Choose an authored work, select Load work, then Play or seek to its final tick.
   The displayed recipe, state, journal and raw-pixel identities identify the run.
3. Open gallery/experimental/composition-003/review.html for the actual artwork,
   intermediate stages, development comparisons, full-resolution images and recipes.
4. Paint a field mask or edit its hierarchy. Use the material, emitter and memory
   tabs to direct growth. Recipe edits replay from the beginning to the chosen tick.
5. Record an exact timeline event, seek backward, return, then Save workspace.
   Reopen it and verify the same tick and identity. Workspace preserves constraints
   and pinned parents; Save recipe exports just the editable simulation recipe.
6. Develop candidates with an explicit mutation seed, locks, spatial regions and
   ranges. Retain adverse siblings. Spatial descriptors are aids, not beauty scores.
7. Configure output size, crop and raster tiles, then Export PNG + provenance.
   All tiles consume one global simulation. PNGs contain the exact experimental
   raster; guides and diagnostic overlays are never exported.

This v3 finite-plate simulation is a separate version. Existing FIELDWEAVER
canonical, Infinite Plate and experimental v1/v2 recipes belong in their original
instruments. No automatic semantic migration or equivalence is claimed.

Owner acceptance: exercise offline file launch, keyboard and pointer brushes,
pause/seek/reopen, mutation comparison, crop/large export and responsiveness on
Windows Firefox. Record actual browser/hardware and any refusal or long task.
Software qualification does not stand in for an independent aesthetic decision.

Optional independent software qualification requires an installed Node 22 or 24,
but no npm packages, installer downloads or external service. In the extracted
directory, run `npm test`, `npm run benchmark`, or `npm run verify:gallery`.
The benchmark writes owner-benchmark.json with the actual host's Node CPU
timings, peak process RSS, active populations, refused births and exact
receipts. Archive verification replays every work, tests reopening and seeking,
and renders full outputs with different tile shapes. It may take several minutes.
The supplied raw qualification and benchmark evidence is under docs/evidence.
The Git-history preservation check belongs in the full repository checkout.

PACKAGE-IDENTITY.json binds the source commit/tree/modules.
MANIFEST.json lists SHA-256 and size for each included file except itself.
"""
parts["OWNER-README.md"] = readme.encode()
manifest = {name: {"bytes": len(data), "sha256": digest(data)} for name, data in sorted(parts.items())}
parts["MANIFEST.json"] = (json.dumps(manifest, indent=2) + "\n").encode()
OUTPUT.parent.mkdir(parents=True, exist_ok=True)
with zipfile.ZipFile(OUTPUT, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for name, data in sorted(parts.items()):
        info = zipfile.ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
        info.compress_type = zipfile.ZIP_DEFLATED
        info.external_attr = 0o100644 << 16
        z.writestr(info, data)
with zipfile.ZipFile(OUTPUT) as z:
    assert z.testzip() is None, "Archive CRC failed"
    assert set(z.namelist()) == set(parts), "Unexpected archive entries"
    for name, data in parts.items():
        assert z.read(name) == data, name + " differs after packaging"
    if EXTRACT is not None:
        if EXTRACT.exists() and any(EXTRACT.iterdir()):
            raise SystemExit("Refusing a nonempty extraction directory: " + str(EXTRACT))
        EXTRACT.mkdir(parents=True, exist_ok=True)
        for name in z.namelist():
            dest = (EXTRACT / name).resolve()
            if EXTRACT not in dest.parents:
                raise SystemExit("Archive path leaves extraction directory")
        z.extractall(EXTRACT)
        for name, expected in manifest.items():
            payload = (EXTRACT / name).read_bytes()
            assert len(payload) == expected["bytes"] and digest(payload) == expected["sha256"], name
print(json.dumps({"archive": str(OUTPUT), "bytes": OUTPUT.stat().st_size,
                  "sha256": digest(OUTPUT.read_bytes()), "files": len(parts),
                  "source": source, "extractionVerified": EXTRACT is not None}, indent=2))
