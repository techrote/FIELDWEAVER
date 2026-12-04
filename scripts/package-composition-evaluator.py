"""Deterministic portable evaluator archive and exact extraction witness."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import sys
import hashlib
import json
archive, output = map(Path, sys.argv[1:3])
root = Path.cwd()
paths = [Path("composition-evaluator.html"), Path("docs/COMPOSITION_RENAISSANCE_002.md"), Path("docs/COMPOSITION_RENAISSANCE_REVIEW.md")]
paths += sorted(p.relative_to(root) for p in (root/"gallery/experimental/composition-002").rglob("*") if p.is_file())
manifest = {str(p.as_posix()): hashlib.sha256(p.read_bytes()).hexdigest() for p in paths}
if output.exists():
    raise SystemExit("Extraction directory must not exist")
with ZipFile(archive,"w",compression=ZIP_DEFLATED,compresslevel=6) as z:
    for p in paths:
        info=ZipInfo(p.as_posix(),(1980,1,1,0,0,0));info.compress_type=ZIP_DEFLATED
        z.writestr(info,p.read_bytes())
    info=ZipInfo("owner-package-manifest.json",(1980,1,1,0,0,0));info.compress_type=ZIP_DEFLATED
    z.writestr(info,json.dumps(manifest,indent=2,sort_keys=True)+"\n")
with ZipFile(archive) as z:
    assert z.testzip() is None
    assert set(z.namelist())==set(manifest)|{"owner-package-manifest.json"}
    output.mkdir()
    for name in z.namelist():
        path=output/name
        assert not Path(name).is_absolute() and ".." not in Path(name).parts
        path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(z.read(name))
for name, digest in manifest.items():
    assert hashlib.sha256((output/name).read_bytes()).hexdigest()==digest
print(json.dumps({"files":len(manifest),"archiveBytes":archive.stat().st_size,"archiveSha256":hashlib.sha256(archive.read_bytes()).hexdigest()}))
