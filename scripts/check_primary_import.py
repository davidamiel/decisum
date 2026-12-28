"""Run from a clean repo checkout. No staging, commits or pushes."""
from pathlib import Path
from hashlib import sha256
import json, os, subprocess, sys, tempfile

def main():
    if not __debug__:
        raise RuntimeError("Enable Python assertions")
    data = Path("dist/data")
    def read(path):
        return json.loads(Path(path).read_bytes())
    def inventory():
        term = read(data / "current-term.json")
        cases = {c["id"]: c for c in term["cases"]}
        orders = read(data / "court-orders.json")
        local = {d["id"]: d for c in cases.values() for d in c["documents"]}
        local.update({d["id"]: d for d in orders["documents"]})
        links = {(c["id"], d["url"]) for c in cases.values() for d in c.get("courtLinks", [])}
        links.update({("orders", d["sourceUrl"]) for d in orders["externalDocuments"]})
        return cases, local, links
    plan = read("scripts/court_updates/2026-12-28.json")
    approved = {r["transcriptUrl"]: r["pages"] for r in plan["arguments"]}
    approved.update({r["url"]: r["pages"] for r in plan["orders"]})
    assert len(approved) == 10
    manifests = {"current-term.json", "current-text-index.json", "court-orders.json", "pdf-paths.json"}
    sizes = {name: (data / name).stat().st_size for name in manifests}
    old_cases, old, old_links = inventory()
    missing = {u for _, u in old_links if u in approved}
    assert {d["sourceUrl"] for d in old.values()} & missing == set()
    with tempfile.TemporaryDirectory() as temp:
        path = Path(temp) / "results.json"
        cmd = [sys.executable, "scripts/refresh_court.py", "--download", "primary", "--write",
               "--cache", temp, "--report", str(path)]
        proc = subprocess.run(cmd, stdout=subprocess.DEVNULL)
        if proc.returncode not in (0, 2) or not path.exists():
            raise RuntimeError(f"Importer failed with status {proc.returncode}")
        report = read(path)
    failed = set(report["downloadsFailed"])
    assert failed <= missing and bool(failed) == bool(proc.returncode)
    for url in sorted(failed):
        print("FAILED", url, ascii(report["downloadsFailed"][url])[:250])
    done = missing - failed
    cases, local, links = inventory()
    assert old_cases.keys() == cases.keys() and all(local[k] == d for k, d in old.items())
    assert links == {(cid, url) for cid, url in old_links if url not in done}
    added = [d for key, d in local.items() if key not in old]
    assert {d["sourceUrl"] for d in added} == done
    assets, hashes = set(), {}
    for d in added:
        url = d["sourceUrl"]
        pdf, txt = "pdfs/" + d["id"] + ".pdf", "current-docs/" + d["id"] + ".json"
        assert d["pdfPath"] == "data/" + pdf and d["textPath"] == "data/" + txt
        assets.update((pdf, txt))
        raw, text = (data / pdf).read_bytes(), read(data / txt)
        assert sha256(raw).hexdigest() == d["sourceSha256"] == hashes.setdefault(url, d["sourceSha256"])
        assert text["id"] == d["id"] and text["sourceUrl"] == url
        assert len(text["pages"]) == d["pageCount"] == approved[url]
        assert any(p["text"].strip() for p in text["pages"])
    changed = set(report["changedFiles"])
    assert changed - manifests == assets
    if not done:
        assert not changed
    for check in ["check_court_refresh.py", "check_orders.py"]:
        subprocess.run([sys.executable, "scripts/" + check], check=True)
    total = 0
    for name in sorted(changed):
        raw = (data / name).read_bytes()
        print("FILE", (data / name).as_posix(), len(raw), sha256(raw).hexdigest())
        total += len(raw) - sizes.get(name, 0)
    print("SUMMARY", f"sources={len(done)} failed={len(failed)} records={len(added)}",
          f"paths={len(changed)} growth={total} bytes orders={report['orderDocuments']}",
          f"transcripts={report['argumentTranscripts']} external={report['externalOnlyFilings']}")
    if os.getenv("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a") as stream:
            print("updated=" + ("yes" if changed else "no"), file=stream)
            print("failed=" + str(len(failed)), file=stream)
    if failed and not done:
        raise SystemExit(2)

if __name__ == "__main__":
    main()
