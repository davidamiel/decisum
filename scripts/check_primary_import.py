"""Run from a clean repo checkout. No staging, commits or pushes."""
from pathlib import Path
from hashlib import sha256
import argparse, json, os, subprocess, sys, tempfile

LIMIT = 225_000_000
TERM_FILE = "current-term.json"
ORDERS_FILE = "court-orders.json"
MANIFESTS = {TERM_FILE, "current-text-index.json", ORDERS_FILE, "pdf-paths.json"}


def import_filings(data, plan, missing, prior_bytes, temp, manifests):
    """Prepare the entire diff in memory. Only current, reviewed external PDFs can be fetched."""
    from refresh_court import Fetch, encoded, put, update

    class FilingFetch(Fetch):
        # Reserve headroom for three indexes and all record metadata, including prior runs.
        remaining = LIMIT - 1_500_000 - prior_bytes

        def request(self, url, check):
            if url not in missing:
                raise RuntimeError("Source not approved for filing download: " + url)
            try:
                raw, pages = super().request(url, check)
                size = len(raw) + len(encoded(pages, True)) + 2048
            except (MemoryError, RecursionError):
                raise
            except Exception as err:
                # Some pypdf errors (e.g. malformed streams) are not ValueErrors.
                raise ValueError(f"{type(err).__name__}: {err}") from err
            if size > self.remaining:
                raise ValueError("Filing retained as a link to respect the total size limit")
            self.remaining -= size
            return raw, pages

    writes, report = update(data, plan, fetch=FilingFetch(Path(temp)), all_files=True)
    growth = 0
    for name, raw in writes.items():
        path = data / name
        if name in manifests:
            growth += len(raw) - path.stat().st_size
        else:
            assert path.parent in (data / "pdfs", data / "current-docs") and not path.exists()
            growth += len(raw)
    assert prior_bytes + growth <= LIMIT
    for name in sorted(writes, key=lambda n: ("/" not in n, n == TERM_FILE)):
        put(data / name, writes[name])
    return report


def read(path):
    return json.loads(Path(path).read_bytes())


def inventory(data):
    term = read(data / TERM_FILE)
    cases = {c["id"]: c for c in term["cases"]}
    orders = read(data / ORDERS_FILE)
    local = {d["id"]: d for c in cases.values() for d in c["documents"]}
    local.update({d["id"]: d for d in orders["documents"]})
    links = {(c["id"], d["url"]) for c in cases.values() for d in c.get("courtLinks", [])}
    links.update({("orders", d["sourceUrl"]) for d in orders["externalDocuments"]})
    return cases, local, links


def import_primary():
    cmd = [sys.executable, "scripts/refresh_court.py", "--download", "primary", "--write"]
    proc = subprocess.run(cmd, stdout=subprocess.PIPE)
    if proc.returncode not in (0, 2):
        raise RuntimeError(f"Importer failed with status {proc.returncode}")
    report = json.loads(proc.stdout)
    assert bool(report["downloadsFailed"]) == bool(proc.returncode)
    return report


def run_import(data, plan, before, filings):
    _, old, old_links = before
    rows = []
    approved = {r["transcriptUrl"]: r["pages"] for r in plan["arguments"]}
    approved.update({r["url"]: r["pages"] for r in plan["orders"]})
    assert len(approved) == 10
    if filings:
        rows = [r for r in plan["filings"] if r["url"].startswith("https://www.supremecourt.gov/DocketPDF/")]
        approved = {r["url"]: r["pages"] for r in rows}
        assert len(approved) == len(rows) == 124
        assert all(u.lower().endswith(".pdf") and n > 0 for u, n in approved.items())
    missing = {u for _, u in old_links if u in approved}
    assert {d["sourceUrl"] for d in old.values()} & missing == set()
    if filings:
        prior = [d for d in old.values() if d["sourceUrl"] in approved]
        assert missing | {d["sourceUrl"] for d in prior} == set(approved)
        assert all((r["caseId"], r["url"]) in old_links for r in rows if r["url"] in missing)
        prior_bytes = sum((data.parent / d[k]).stat().st_size for d in prior
                          for k in ("pdfPath", "textPath") if d.get(k))
        with tempfile.TemporaryDirectory() as temp:
            report = import_filings(data, plan, missing, prior_bytes, temp, MANIFESTS)
    else:
        report = import_primary()
    return report, missing, approved


def validate_inventory(data, before, done):
    old_cases, old, old_links = before
    cases, local, links = inventory(data)
    assert old_cases.keys() == cases.keys() and all(local[k] == d for k, d in old.items())
    assert links == {(cid, url) for cid, url in old_links if url not in done}
    added = [d for key, d in local.items() if key not in old]
    assert {d["sourceUrl"] for d in added} == done
    return added


def verify_assets(data, added, approved, filings):
    assets, hashes = set(), {}
    for d in added:
        url = d["sourceUrl"]
        pdf, txt = "pdfs/" + d["id"] + ".pdf", "current-docs/" + d["id"] + ".json"
        assert d["pdfPath"] == "data/" + pdf and d["pageCount"] == approved[url]
        assets.add(pdf)
        raw = (data / pdf).read_bytes()
        assert sha256(raw).hexdigest() == d["sourceSha256"] == hashes.setdefault(url, d["sourceSha256"])
        if filings and d.get("scanOnly"):
            assert not d.get("textPath") and raw.startswith(b"%PDF-") and raw.rstrip().endswith(b"%%EOF")
            continue
        assert d["textPath"] == "data/" + txt
        assets.add(txt)
        text = read(data / txt)
        assert text["id"] == d["id"] and text["sourceUrl"] == url
        assert len(text["pages"]) == d["pageCount"] == approved[url]
        assert any(p["text"].strip() for p in text["pages"])
    return assets


def report_changes(data, sizes, changed, report, added, done, failed):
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


def main():
    if not __debug__:
        raise RuntimeError("Enable Python assertions")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--filings", action="store_true", help="Import reviewed linked DocketPDF filings only")
    args = parser.parse_args()
    data = Path("dist/data")
    plan = read("scripts/court_updates/2026-12-28.json")
    sizes = {name: (data / name).stat().st_size for name in MANIFESTS}
    before = inventory(data)
    report, missing, approved = run_import(data, plan, before, args.filings)
    failed = set(report["downloadsFailed"])
    assert failed <= missing
    for url in sorted(failed):
        print("FAILED", url, ascii(report["downloadsFailed"][url])[:250])
    done = missing - failed
    added = validate_inventory(data, before, done)
    assets = verify_assets(data, added, approved, args.filings)
    changed = set(report["changedFiles"])
    assert changed - MANIFESTS == assets
    if not done:
        assert not changed
    for check in ["check_court_refresh.py", "check_orders.py"]:
        subprocess.run([sys.executable, "scripts/" + check], check=True)
    if args.filings:
        subprocess.run([sys.executable, "scripts/check_term_reader.py"], check=True)
    report_changes(data, sizes, changed, report, added, done, failed)
    if failed and not done:
        raise SystemExit(2)


if __name__ == "__main__":
    main()
