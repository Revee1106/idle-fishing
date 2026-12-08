from pathlib import Path
import hashlib, csv, json, sys
root = Path(__file__).resolve().parent
bad = []
n = 0
for manifest in sorted((root / "manifests").glob("part*.tsv")):
    with manifest.open(encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f, delimiter="\t"):
            n += 1
            p = root / row["archive_path"]
            if not p.is_file():
                bad.append((row["archive_path"], "missing")); continue
            b = p.read_bytes()
            sha = hashlib.sha1(f"blob {len(b)}\0".encode() + b).hexdigest()
            if sha != row["git_blob_sha"]:
                bad.append((row["archive_path"], "blob SHA mismatch: " + sha))
            if row["bytes"] and len(b) != int(row["bytes"]):
                bad.append((row["archive_path"], "byte count mismatch"))
for a,b in [("main","candidate"),("candidate","instructions"),("be010_previous","be010"),("fe003_candidate","fe003")]:
    def load(k):
        j=json.loads((root/"git-evidence"/"trees"/(k+".json")).read_text(encoding="utf-8"))
        assert not j["truncated"]
        return {v["path"]:(v["sha"],v["mode"]) for v in j["tree"] if v["type"]!="tree"}
    x,y=load(a),load(b)
    expected={p for p in x.keys()|y.keys() if x.get(p)!=y.get(p)}
    cmp=json.loads((root/"git-evidence"/"compare"/(a+"--"+b+".json")).read_text(encoding="utf-8"))
    api={v["filename"] for v in cmp["files"]}
    print(a,b,"changed paths:",len(expected),"matches API:",expected==api)
    if expected!=api: bad.append((a+"--"+b,"diff mismatch"))
print("Original files:",n,"problems:",len(bad))
for item in bad: print(*item)
sys.exit(bool(bad))
