"""Import reviewed Court changes into editable data. With no flags this is a dry run.

There is deliberately no path from a scraped status string to a published ruling.
Discovery only proposes sources. A dated plan records the reviewed changes.
"""
import argparse
from collections import Counter
from datetime import date, datetime, timezone
from contextlib import contextmanager
from functools import cache
from hashlib import sha256
from http.client import HTTPSConnection, HTTPException
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import tempfile
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urljoin, urlsplit, unquote

from application_status import final_state

HERE = Path(__file__).resolve().parent
DATA = HERE.parent / "dist" / "data"
CACHE = HERE / "cache" / "court"
DEFAULT = HERE / "court_updates" / "2026-12-28.json"
ORIGINALS = HERE / "cache" / "originals"
JSON_EXT = ".json"
DATA_PREFIX = "data/"
MAX_BYTES = 80 * 1024 * 1024
COURT = "https://www.supremecourt.gov"
COMPACT = {"current-term", "case-milestones", "current-text-index", "pdf-paths", "opinion-section-overrides"}


def encoded(value, compact=False):
    return (json.dumps(value, ensure_ascii=False, allow_nan=False, indent=None if compact else 2,
                       separators=(",", ":") if compact else (",", ": ")) + "\n").encode("utf8")


def put(path, body):
    """Only accept literal paths without a redirected file or parent."""
    if path.absolute() != path.resolve() or path.is_symlink():
        raise ValueError("Unsafe output path")
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        f.write(body)
    try:
        os.replace(f.name, path)
    finally:
        Path(f.name).unlink(missing_ok=True)


def checked(url):
    bits = urlsplit(url)
    if bits.scheme != "https" or bits.netloc != "www.supremecourt.gov":
        raise ValueError("Not a Court URL")
    if not bits.path.startswith("/") or bits.path.startswith("//") or re.search(r"[\x00-\x20\\]", url):
        raise ValueError("Invalid Court request target")
    return url


@cache
def published_ids():
    # Retain identifiers that people already have in saved links and notes.
    suffixes = {}
    orders = json.loads((DATA / "court-orders.json").read_bytes())
    for record in orders["documents"]:
        suffixes[(record["sourceUrl"], 16)] = record["id"].removeprefix("court-order-")
    for name in ("catalog", "current-term"):
        for case in json.loads((DATA / (name + JSON_EXT)).read_bytes())["cases"]:
            for record in case["documents"]:
                suffix = record["id"].rsplit("-", 1)[-1]
                if re.fullmatch(r"[0-9a-f]{12}", suffix):
                    suffixes[(record.get("sourceUrl"), 12)] = suffix
    return suffixes


def source_id(url, length=12):
    return published_ids().get((checked(url), length), sha256(url.encode()).hexdigest()[:length])


class CourtOrigin:
    """Use a fixed HTTPS authority. A reviewed URL supplies only an origin-form path."""

    @contextmanager
    def open(self, url, headers, timeout):
        parts = urlsplit(checked(url))
        target = parts.path + ("?" + parts.query if parts.query else "")
        connection = HTTPSConnection("www.supremecourt.gov", timeout=timeout)
        try:
            connection.request("GET", target, headers=headers)
            with connection.getresponse() as reply:
                if reply.status != 200:
                    # Refuse redirects. An unexpected source move needs review.
                    raise HTTPError(url, reply.status, reply.reason, reply.headers, None)
                yield reply
        finally:
            connection.close()


def request_headers(key, old):
    headers = {"User-Agent": "Decisum/1.0 (public Court materials, incremental manual update)"}
    if key.exists() and sha256(key.read_bytes()).hexdigest() == old.get("sha256"):
        for field, header in (("etag", "If-None-Match"), ("modified", "If-Modified-Since")):
            if old.get(field):
                headers[header] = old[field]
    return headers


def retry_http(err, attempt, limit):
    if err.code not in (408, 429, 500, 502, 503, 504) or attempt >= limit:
        raise err
    wait = err.headers.get("Retry-After")
    if wait and (not wait.isdigit() or int(wait) > 90):
        raise err
    time.sleep(max(2 ** (attempt + 1), int(wait or 0)))


class Fetch:
    def __init__(self, cache, delay=1.25, retries=2):
        self.cache, self.delay, self.retries = cache, max(1.0, delay), retries
        self.opener = CourtOrigin()
        self.last = 0

    def download(self, url, headers, key, check):
        with self.opener.open(url, headers=headers, timeout=35) as reply:
            if reply.status != 200 or reply.headers.get("Content-Range"):
                raise ValueError("Partial response")
            raw = reply.read(MAX_BYTES + 1)
            if not raw or len(raw) > MAX_BYTES or int(reply.headers.get("Content-Length", len(raw))) != len(raw):
                raise ValueError("Invalid length")
            result = check(raw)
            put(key, raw)
            put(key.with_suffix(JSON_EXT), encoded({
                "url": url, "retrievedAt": datetime.now(timezone.utc).isoformat(),
                "etag": reply.headers.get("ETag"), "modified": reply.headers.get("Last-Modified"),
                "sha256": sha256(raw).hexdigest()}))
            return raw, result

    @staticmethod
    def cached_result(key, old, check):
        body = key.read_bytes()
        if sha256(body).hexdigest() != old.get("sha256"):
            raise ValueError("Corrupt cache")
        return body, check(body)

    def request(self, url, check):
        key = self.cache / sha256(checked(url).encode()).hexdigest()
        info = key.with_suffix(JSON_EXT)
        old = json.loads(info.read_bytes()) if info.exists() else {}
        headers = request_headers(key, old)
        for attempt in range(self.retries + 1):
            time.sleep(max(0, self.delay - (time.monotonic() - self.last)))
            self.last = time.monotonic()
            try:
                return self.download(url, headers, key, check)
            except HTTPError as err:
                with err:
                    if err.code == 304 and key.exists():
                        return self.cached_result(key, old, check)
                    retry_http(err, attempt, self.retries)
            except (TimeoutError, URLError, ConnectionError, HTTPException):
                if attempt >= self.retries:
                    raise
                time.sleep(2 ** (attempt + 1))


class Listing(HTMLParser):
    def __init__(self, url):
        super().__init__()
        self.url, self.links, self.text = url, set(), []

    def handle_starttag(self, tag, attrs):
        href = dict(attrs).get("href") or ""
        if tag != "a" or not href:
            return
        target = urljoin(self.url, href).split("#")[0]
        if target.startswith(COURT + "/") and re.search(r"\.pdf(?:$|\?)|/oral_arguments/audio/|/ordercasebycircuit/", target, re.I):
            self.links.add(target)

    def handle_data(self, text):
        self.text.append(text)

    def parse(self, raw):
        self.feed(raw.decode("utf-8", errors="replace"))
        self.close()
        if re.search(r"access denied|page not found|an error occurred|just a moment", " ".join(self.text), re.I):
            raise ValueError("Court returned an error page")
        if not self.links and "Proceedings and Orders" not in " ".join(self.text):
            raise ValueError("Unrecognized listing")
        return sorted(self.links)


def pdf_pages(raw, expected=None, extractor="pypdf"):
    if not raw.startswith(b"%PDF-") or not raw.rstrip().endswith(b"%%EOF"):
        raise ValueError("Incomplete PDF or non-PDF response")
    from io import BytesIO
    if extractor == "pdfplumber":
        # The revised Salazar opinion has kerning that splits words in pypdf.
        import pdfplumber
        with pdfplumber.open(BytesIO(raw)) as pdf:
            if not pdf.pages or (expected and len(pdf.pages) != expected):
                raise ValueError("Page count changed. Review the source revision")
            return [{"number": i, "label": str(i), "text": p.extract_text() or ""}
                    for i, p in enumerate(pdf.pages, 1)]
    if extractor != "pypdf":
        raise ValueError("Unknown PDF extractor")
    from pypdf import PdfReader
    reader = PdfReader(BytesIO(raw))
    if not len(reader.pages) or (expected and len(reader.pages) != expected):
        raise ValueError("Page count changed. Review the source revision")
    pages = []
    for i, page in enumerate(reader.pages, 1):
        text = page.extract_text() or ""
        pages.append({"number": i, "label": str(i), "text": text})
    return pages


APPLICATION_COLLECTION = "Emergency applications"
DOCKET_PATTERN = re.compile(r"\d{2}[-A]\d{1,6}")


def _audio_start(raw):
    pos = 0
    if raw.startswith(b"ID3"):
        if len(raw) < 10 or any(x >= 128 for x in raw[6:10]):
            raise ValueError("Invalid ID3 length")
        pos = 10 + sum(raw[6 + i] << (7 * (3 - i)) for i in range(4))
        if raw[3] == 4 and raw[5] & 16:
            pos += 10
    return pos


def mp3_info(raw):
    """Reject malformed and truncated MPEG layer III streams, including ID3-only files."""
    pos = _audio_start(raw)
    end = len(raw) - 128 if raw[-128:-125] == b"TAG" else len(raw)
    frames, seconds = 0, 0
    while pos < end:
        header = int.from_bytes(raw[pos:pos + 4], "big")
        version, layer = (header >> 19) & 3, (header >> 17) & 3
        bitrate, sample, padding = (header >> 12) & 15, (header >> 10) & 3, (header >> 9) & 1
        if header >> 21 != 0x7ff or version == 1 or layer != 1 or bitrate in (0, 15) or sample == 3:
            raise ValueError("Invalid MPEG frame header")
        kbps = ([0,32,40,48,56,64,80,96,112,128,160,192,224,256,320] if version == 3 else
                [0,8,16,24,32,40,48,56,64,80,96,112,128,144,160])[bitrate]
        rate = [44100,48000,32000][sample] // {3:1, 2:2, 0:4}[version]
        count = 1152 if version == 3 else 576
        pos += count * kbps * 125 // rate + padding
        frames += 1
        seconds += count / rate
    if frames < 4 or pos != end:
        raise ValueError("Short or partial MPEG stream")
    return {"seconds": round(seconds, 3), "frames": frames, "sha256": sha256(raw).hexdigest()}


def discover(data, plan, fetch, dockets):
    """Compare indexes with bundled sources without treating missing links as deletions."""
    urls = list(plan["indexes"])
    for ident in dockets:
        if not DOCKET_PATTERN.fullmatch(ident):
            raise ValueError("Invalid docket")
        urls.append(f"{COURT}/docket/docketfiles/html/public/{ident}.html")
    known = set()
    for name in ("catalog", "current-term", "court-orders"):
        known.update(re.findall(r'https://www\.supremecourt\.gov/[^"\s]+', (data / (name + JSON_EXT)).read_text("utf8")))
    changes = {}
    for url in dict.fromkeys(urls):
        try:
            if url.lower().endswith(".pdf"):
                raw, pages = fetch.request(url, pdf_pages)
                matches = sorted(set(re.findall(r"\b\d\d-\d{1,5}\b", "\n".join(p["text"] for p in pages))))
                changes[url] = {"rosterCandidates": matches}
            else:
                raw, links = fetch.request(url, Listing(url).parse)
                changes[url] = {"linked": len(links), "unmatched": sorted(set(links) - known)}
            changes[url]["sha256"] = sha256(raw).hexdigest()
        except (OSError, ValueError, ImportError, HTTPException) as err:
            changes[url] = {"error": str(err)}
    return changes


def fixture(url, directory):
    # Names from the reviewed URL manifest, never arbitrary download paths.
    name = unquote(urlsplit(checked(url)).path.rsplit("/", 1)[-1])
    if "/" in name or "\\" in name or ":" in name or not name.lower().endswith(".pdf"):
        raise ValueError("Invalid local PDF name")
    for path in (directory / name, directory / urlsplit(url).path.rsplit("/", 1)[-1]):
        if path.is_symlink() or path.resolve().parent != directory.resolve():
            raise ValueError("Local input must be a regular file in the supplied folder")
        if path.is_file():
            return path
    return None


def _asset_paths(data, ident):
    if not re.fullmatch(r"[A-Za-z0-9_-]+", ident):
        raise ValueError("Invalid document ID")
    names = f"pdfs/{ident}.pdf", f"current-docs/{ident}.json"
    for name in names:
        path = data / name
        if data.is_symlink() or path.parent.is_symlink() or path.is_symlink():
            raise ValueError("Refusing a symbolic link in the document path")
    return names


def asset(record, ident, title, raw, pages, writes, data):
    digest = sha256(raw).hexdigest()
    if record.get("sha256") and record["sha256"] != digest:
        raise ValueError("Unexpected revision for " + ident)
    pdf_path, text_path = _asset_paths(data, ident)
    if (data / pdf_path).exists() and sha256((data / pdf_path).read_bytes()).hexdigest() != digest:
        raise ValueError("Refusing to replace an existing document without a reviewed revision")
    writes[pdf_path] = raw
    meta = {"pageCount": len(pages), "sourceSha256": digest, "pdfPath": DATA_PREFIX + pdf_path}
    if any(p["text"].strip() for p in pages):
        payload = {"id": ident, "title": title, "sourceUrl": record["url"], "pages": pages}
        writes[text_path] = encoded(payload, True)
        meta.update(textPath=DATA_PREFIX + text_path, characterCount=sum(len(p["text"]) for p in pages), extractionStatus="Extracted")
    else:
        meta.update(scanOnly=True, extractionStatus="Scan only")
    return meta


def split_opinion(row, doc, opinions, overrides):
    """Use reviewed full-page boundaries and the original PDF for every section."""
    cid = doc["caseId"]
    if any(d.get("parentDocumentId") != doc["id"] for d in overrides.get(cid, [])):
        raise ValueError("Conflicting curated opinion sections for " + cid)
    sections = []
    parts = [{"pageIndex": 0, "type": "Syllabus", "author": None}, *opinions]
    for i, part in enumerate(parts):
        start = part["pageIndex"]
        end = parts[i+1]["pageIndex"] if i+1 < len(parts) else row["pages"]
        if not 0 <= start < end <= doc["pageCount"]:
            raise ValueError("Invalid reviewed page range for " + cid)
        kind, author = part["type"], part["author"]
        ident = doc["id"] + ("--syllabus" if not i else f"--{start}-0")
        if i:
            part["documentId"] = ident
        sections.append({
            "id": ident, "caseId": cid, "parentDocumentId": doc["id"],
            "title": kind + (" — " + author if author else ""),
            "category": "Decision", "type": kind, "date": doc["date"],
            "sourceUrl": doc["sourceUrl"], "textPath": doc["textPath"],
            "opinionType": kind, "opinionAuthor": author, "pageCount": end-start,
            "sourcePageStart": start+1, "sourcePageEnd": end,
            "sourceRange": {"startPage": start, "startOffset": 0, "endPage": end, "endOffset": 0},
            "extractionStatus": doc["extractionStatus"]
        })
    overrides[cid] = sections


def coverage(data, term, overrides):
    def read(name):
        return json.loads((data / (name + JSON_EXT)).read_bytes())
    supplements = read("record-supplement")
    sections = {**read("opinion-sections"), **overrides}
    cases = term["cases"]
    published = []
    for case in cases:
        cid = case["id"]
        split = sections.get(cid, [])
        parents = {d["parentDocumentId"] for d in split if d.get("parentDocumentId")}
        docs = {d["id"]: d for d in case["documents"] + supplements.get(cid, []) + split}
        published.extend(d for i, d in docs.items() if i not in parents and d.get("filedFor", cid) == cid)
    core = [d for d in published if d["category"] != "Other" and d["title"].lower().strip(". ") != "questions presented"]
    recordings = [c.get("audio", {}).get("url") or c.get("officialAudioUrl") for c in cases]
    merits = [c for c in cases if c["collection"] == "Cases for argument"]
    links = [d for c in cases for d in c.get("courtLinks", []) if d["type"] != "Audio"]
    term["coverage"].update(
        caseCount=len(cases), meritsDocketCount=len(merits),
        applicationDocketCount=sum(c["collection"] == APPLICATION_COLLECTION for c in cases),
        argumentRosterCount=sum(c["status"] != "Dismissed" for c in merits),
        documents=len(published), uniqueDocumentCount=len({d["id"] for d in published}),
        readableDocuments=len(published), uniqueReadableDocumentCount=len({d["id"] for d in published}),
        casesWithReaderMaterials=len({d["caseId"] for d in published}),
        coreDocumentRecords=len(core), uniqueCoreDocumentCount=len({d["id"] for d in core}),
        coreReadableDocuments=sum(not d.get("scanOnly") for d in core),
        coreScanOnlyDocuments=sum(bool(d.get("scanOnly")) for d in core),
        knownUnavailableFilings=sum(len(c.get("unavailableFilings", [])) for c in cases),
        audioRecordings=sum(bool(x) for x in recordings),
        uniqueAudioRecordings=len(set(filter(None, recordings))),
        readableByCategory=dict(Counter(d["category"] for d in published)),
        externalOnlyByCategory=dict(Counter(d["category"] for d in links)),
        externalOnlyFilings=len(links),
    )


def event(c, day, text, link=None):
    date.fromisoformat(day)
    records = c.setdefault("proceedings", [])
    if not any(m["date"] == day and m["description"] == text for m in records):
        records.append({"date": day, "description": text, "links": [link] if link else []})
        records.sort(key=lambda m: m["date"])


def _apply_publications(plan, cases, files, read):
    # The reporter PDFs use different pagination from the slip editions.
    # Keep old document IDs, passages, notes and local copy intact.
    if plan.get("publications"):
        archive = {c["id"]: c for c in read("catalog")["cases"]}
        for pub in plan["publications"]:
            cid = pub["caseId"]
            case = cases.get(cid) or archive[cid]
            if not any(d.get("sourceUrl") == pub["original"] for d in case["documents"]):
                raise ValueError("Unknown slip edition: " + cid)
            display = files["case-display"].setdefault(cid, {})
            if display.get("reporterCitation") not in (None, pub["citation"]):
                raise ValueError("Conflicting reporter citation for " + cid)
            display.update(reporterCitation=pub["citation"], latestPublicationUrl=checked(pub["url"]))


def linked(c, r):
    url = checked(r["url"])
    if any(d.get("sourceUrl") == url for d in c["documents"]):
        return
    if not any(d["url"] == url for d in c.setdefault("courtLinks", [])):
        c["courtLinks"].append({k: r[k] for k in ["date", "category", "label", "type", "url"]})


class _DocumentImport:
    """Keep one source cache and one set of pending writes for this review."""
    def __init__(self, data, files, local, fetch, all_files):
        self.data, self.files = data, files
        self.local, self.fetch, self.all_files = local, fetch, all_files
        self.seen, self.writes, self.errors = {}, {}, {}

    def load(self, record):
        url = checked(record["url"])
        if url not in self.seen:
            self.seen[url] = None
            path = fixture(url, self.local) if self.local else None
            def check(raw):
                return pdf_pages(raw, record["pages"], record.get("extractor", "pypdf"))

            if path:
                raw = path.read_bytes()
                self.seen[url] = raw, check(raw)
            elif self.fetch and (self.all_files or "/DocketPDF/" not in url):
                try:
                    self.seen[url] = self.fetch.request(url, check)
                except (OSError, ValueError, HTTPException) as err:
                    self.errors[url] = str(err)
        return self.seen[url]

    def verify_existing(self, existing, row, url):
        if row.get("sha256"):
            pdf_path, _ = _asset_paths(self.data, existing["id"])
            if existing["pdfPath"] != DATA_PREFIX + pdf_path:
                raise ValueError("Invalid path for the existing PDF")
            raw = (self.data / pdf_path).read_bytes()
            if row["sha256"] != existing.get("sourceSha256") or sha256(raw).hexdigest() != row["sha256"]:
                raise ValueError("Unexpected revision for " + url)
        if row.get("pages") and existing.get("pageCount") and row["pages"] != existing["pageCount"]:
            raise ValueError("Existing document page count changed for " + url)

    def material(self, c, row):
        url = checked(row["url"])
        existing = next((d for d in c["documents"] if d.get("sourceUrl") == url), None)
        if existing:
            self.verify_existing(existing, row, url)
            return existing
        source = self.load(row)
        if not source:
            linked(c, row)
            return None
        cid = c["id"]
        docid = cid + "-" + source_id(url)
        if docid in self.files["current-text-index"] or any(d["id"] == docid for d in c["documents"]):
            raise ValueError("Document ID collision")
        metadata = asset(row, docid, row["label"], *source, self.writes, self.data)
        doc = {"id": docid, "caseId": cid, "title": row["label"], "sourceUrl": url,
               "type": row["type"], "category": row["category"], "date": row["date"], **metadata}
        for key in ("opinionType", "opinionAuthor", "revisionSourceUrl", "revised"):
            if key in row:
                doc[key] = row[key]
        self.files["current-text-index"][docid] = metadata
        self.files["pdf-paths"][docid] = metadata["pdfPath"]
        c["documents"].insert(0, doc)
        if "courtLinks" in c:
            c["courtLinks"] = [d for d in c["courtLinks"] if d["url"] != url]
        return doc


def _add_case(cases, term, row, checked_at, application=False):
    cid = row["id"]
    if not DOCKET_PATTERN.fullmatch(cid) or ("A" in cid) != application:
        raise ValueError("Invalid docket " + cid)
    checked(row["sourceUrl"])
    if cid in cases:
        if cases[cid]["docket"] != cid or cases[cid]["sourceUrl"] != row["sourceUrl"]:
            raise ValueError("Conflicting record " + cid)
        return cases[cid]
    c = {"id": cid, "docket": cid, "term": term["term"],
         "collection": APPLICATION_COLLECTION if application else "Cases for argument",
         "documents": [], "areas": [], "amici": [], "advocates": [], "relatedDockets": [],
         "proceedings": [], "docketCheckedAt": checked_at}
    c.update({k: row[k] for k in ("name", "fullName", "sourceUrl", "relatedDockets", "courtBelow") if k in row})
    cases[cid] = c
    term["cases"].append(c)
    return c


def _apply_grants(plan, cases, files):
    term, milestones = files["current-term"], files["case-milestones"]
    for row in plan["grants"]:
        c = _add_case(cases, term, row, plan["checkedAt"])
        cid = c["id"]
        c.setdefault("status", "Granted")
        c.update(granted=row["granted"], rosterSource=term["sources"]["roster"],
                 question=row["question"], questionAttribution="Summary of the question granted",
                 questionSource=checked(row["questionSource"]))
        if not c["areas"]:
            c["areas"] = row["areas"]
        milestones.setdefault(cid, {k: row[k] for k in ["petitionFiled", "granted", "sourceUrl"]})
        files["case-issues"].setdefault(cid, {"text": row["question"], "sourceUrl": c["questionSource"]})
        files["current-areas"].setdefault(cid, {"areas": row["areas"], "sourceUrl": c["questionSource"]})
        other = row.get("relatedDockets", [])
        reason = "Review granted" + (f" and consolidated with {other[0]}" if other else "") + "."
        event(c, row["granted"], row.get("grantText", reason))


def _apply_captions(plan, cases):
    for row in plan["captions"]:
        c = cases[row["id"]]
        if c["name"] not in (row["oldName"], row["name"]):
            raise ValueError("Caption has changed since review")
        c["aliases"] = list(dict.fromkeys(c.get("aliases", []) + [row["oldName"]]))
        c.update(name=row["name"], fullName=row["fullName"])
    for cid, names in plan.get("argumentAliases", {}).items():
        cases[cid]["aliases"] = list(dict.fromkeys(cases[cid].get("aliases", []) + names))


def _apply_proceedings(plan, cases, term):
    checked_at = plan["checkedAt"]
    for row in plan["applications"]:
        c = _add_case(cases, term, row, checked_at, application=True)
        c["applicationFiled"] = row["applicationFiled"]
    for cid, additions in plan["proceedings"].items():
        c = cases[cid]
        for day, desc in additions:
            event(c, day, desc)
        if c["collection"] == APPLICATION_COLLECTION:
            state, result, decided = final_state(c["proceedings"])
            if [state, result, decided] != plan["applicationResults"][cid]:
                raise ValueError("Application status mismatch: " + cid)
            c.update(status=state, result=result, decided=decided)
    for cid in plan["checkedDockets"]:
        cases[cid]["docketCheckedAt"] = checked_at
    _record_unavailable(plan, cases)


def _record_unavailable(plan, cases):
    for cid, unavailable in plan["unavailable"].items():
        group = cases[cid].setdefault("unavailableFilings", [])
        for item in unavailable:
            checked(item["sourceUrl"])
            if not any(d["sourceUrl"] == item["sourceUrl"] for d in group):
                group.append(item)


def _apply_arguments(plan, cases, milestones, documents):
    for row in plan["arguments"]:
        c = cases[row["id"]]
        if c.get("scheduledArgument") != row["date"] or c.get("audio", {}).get("url") not in (None, row["audioUrl"]):
            raise ValueError("Argument date or session conflict for " + c["id"])
        c.update(argued=row["date"], status="Argued", officialAudioUrl=checked(row["audioUrl"]))
        milestones[c["id"]]["argued"] = row["date"]
        event(c, row["date"], "Oral argument heard.")
        linked(c, {"date": row["date"], "url": row["sourceUrl"], "type": "Audio",
                   "category": "Argument", "label": "Court audio player"})
        doc = documents.material(c, {"date": row["date"], "url": row["transcriptUrl"], "type": "Transcript",
                           "category": "Argument", "label": "Oral Argument Transcript", "pages": row["pages"]})
        for name, role in row["advocates"]:
            a = next((a for a in c["advocates"] if a["name"] == name), None)
            if not a:
                a = {"name": name, "role": role, "sourceUrl": c["sourceUrl"]}
                c["advocates"].append(a)
            if doc:
                a["documentId"] = doc["id"]


def _record_amicus(row, c, doc):
    name = row["label"].removeprefix("Amicus brief of ").removesuffix(" (submitted)")
    group = next((a for a in c["amici"] if a.get("sourceUrl") == row["url"]), None)
    if group is None:
        slug = re.sub("[^a-z0-9]+", "-", name.lower()).strip("-")
        group = {"name": name, "id": slug, "documentIds": [], "sourceUrl": row["url"]}
        c["amici"].append(group)
    if doc and doc["id"] not in group["documentIds"]:
        group["documentIds"].append(doc["id"])
        doc["amiciName"] = name


def _apply_filing(row, c, files, documents):
    doc = documents.material(c, row)
    if row["category"] == "Amicus":
        _record_amicus(row, c, doc)
    if row.get("activity"):
        event(c, row["date"], row["activity"], {"label": row["label"], "url": row["url"]})
    if row.get("decision"):
        decision = row["decision"]
        c.update(status="Decided", decided=row["date"], result=decision["result"],
                 decision={"holding": decision["holding"], "holdingAttribution": "Summary",
                           "sourceUrl": row["url"], "opinions": decision["opinions"]})
        if doc:
            for op in c["decision"]["opinions"]:
                op["documentId"] = doc["id"]
            if row.get("splitSections"):
                split_opinion(row, doc, c["decision"]["opinions"], files["opinion-section-overrides"])
        if decision.get("vote"):
            files["verified-votes"][c["id"]] = decision["vote"]


def _source_count(source, entries):
    if source["kind"] == "Orders by circuit":
        return sum(bool(d.get("circuitSourceUrl")) for d in entries)
    return sum(d["sourceIndex"] == source["url"] for d in entries)


def _apply_orders(plan, term, orders, documents):
    bundled = {d["sourceUrl"]: d for d in orders["documents"]}
    external = {d["sourceUrl"]: d for d in orders.get("externalDocuments", [])}
    for row in plan["orders"]:
        url = checked(row["url"])
        if url in bundled:
            continue
        ident = "court-order-" + source_id(url, 16)
        entry = {k: row[k] for k in ("title", "kind", "date", "dockets", "sourceIndex", "circuitSourceUrl") if k in row}
        entry.update(id=ident, term=term["term"], sourceUrl=url, caseId=f"orders-{term['term']}", category="Other", type="Order")
        source = documents.load(row)
        if source:
            meta = asset(row, ident, entry["title"], *source, documents.writes, documents.data)
            if meta.get("scanOnly"):
                raise ValueError("Order has no extractable text")
            entry.update(**meta, searchText=" ".join(" ".join(p["text"].split()) for p in source[1])[:8000])
            bundled[url] = entry
            external.pop(url, None)
        else:
            external[url] = dict(entry, externalOnly=True)
    orders["documents"] = sorted(bundled.values(), key=lambda d: d["date"], reverse=True)
    orders["externalDocuments"] = sorted(external.values(), key=lambda d: d["date"], reverse=True)
    orders["checkedAt"] = plan["checkedAt"]
    for source in orders["sources"]:
        source["documents"] = _source_count(source, bundled.values())
        source["externalOnly"] = _source_count(source, external.values())
    if set(bundled).intersection(external):
        raise ValueError("Duplicate order")


def _update_review(data, plan, cases, files):
    term, orders = files["current-term"], files["court-orders"]
    checked_at = plan["checkedAt"]
    # Keep the previous scan and its exceptions intact. This scan is explicitly bounded.
    scan = plan["discovery"]
    applications = [c for c in cases.values() if c["collection"] == APPLICATION_COLLECTION]
    files["orders-coverage"]["latestReview"] = {
        "checkedAt": checked_at, **scan,
        "includedCount": len(applications),
        "newDockets": [r["id"] for r in plan["applications"]],
        "pendingDockets": sorted(c["id"] for c in applications if c["status"] == "Pending")
    }
    term["asOf"] = plan["asOf"]
    term["updatedAt"] = checked_at
    coverage(data, term, files["opinion-section-overrides"])
    term["coverage"]["lastMetadataReview"] = plan["asOf"]
    term["sourceChecks"] = {
        "checkedAt": checked_at, "rosterAsOf": plan["rosterAsOf"],
        "meritsDocketsChecked": sum("-" in x for x in plan["checkedDockets"]),
        "newMeritsCases": len(plan["grants"]), "newApplicationCases": len(plan["applications"]),
        "argumentTranscripts": term["coverage"]["readableByCategory"]["Argument"],
        "newArguments": len(plan["arguments"]), "orderDocuments": len(orders["documents"]),
        "externalOrderDocuments": len(orders["externalDocuments"]), "externalOnlyFilings": term["coverage"]["externalOnlyFilings"],
        "argumentsWithSynchronizedTiming": sum(bool(c.get("audio", {}).get("url")) for c in cases.values()),
        "uniqueArgumentRecordings": term["coverage"]["uniqueAudioRecordings"], "notes": plan["notes"],
    }


def _validate_cases(plan, cases):
    for c in cases.values():
        if len(c["documents"]) != len({d["id"] for d in c["documents"]}):
            raise ValueError("Duplicate document in " + c["id"])
        for link in c.get("courtLinks", []):
            checked(link["url"])
            date.fromisoformat(link["date"])
            if any(d.get("sourceUrl") == link["url"] for d in c["documents"]):
                raise ValueError("Source listed twice")
    for row in plan["grants"]:
        if any(row["id"] not in cases[x]["relatedDockets"] for x in row["relatedDockets"]):
            raise ValueError("Nonreciprocal consolidation")


def update(data, plan, local=None, fetch=None, all_files=False):
    def read(name):
        return json.loads((data / (name + JSON_EXT)).read_bytes())
    files = {k: read(k) for k in [*COMPACT, "case-display", "court-orders", "case-issues", "current-areas", "orders-coverage", "verified-votes"]}
    term = files["current-term"]
    cases = {c["id"]: c for c in term["cases"]}
    if plan["term"] != term["term"] or date.fromisoformat(plan["asOf"]) < date.fromisoformat(term["asOf"]):
        raise ValueError("Wrong term or stale update")
    if len(cases) != len(term["cases"]):
        raise ValueError("Duplicate case ID")
    before = len(cases)

    documents = _DocumentImport(data, files, local, fetch, all_files)
    _apply_publications(plan, cases, files, read)
    _apply_grants(plan, cases, files)
    _apply_captions(plan, cases)
    _apply_proceedings(plan, cases, term)
    _apply_arguments(plan, cases, files["case-milestones"], documents)
    for row in plan["filings"]:
        _apply_filing(row, cases[row["caseId"]], files, documents)
    _apply_orders(plan, term, files["court-orders"], documents)
    _update_review(data, plan, cases, files)
    _validate_cases(plan, cases)

    writes = documents.writes
    for name, obj in files.items():
        writes[name + JSON_EXT] = encoded(obj, name in COMPACT)
    changed = {name: raw for name, raw in writes.items()
               if not (data / name).exists() or (data / name).read_bytes() != raw}
    return changed, {
        "asOf": term["asOf"], "addedCases": len(cases) - before, "cases": len(cases),
        "changedFiles": sorted(changed), "downloadsFailed": documents.errors, **term["sourceChecks"]
    }


def arguments():
    parser = argparse.ArgumentParser(description=__doc__)
    plans = {p.name: p for p in DEFAULT.parent.glob("*.json")
             if p.is_file() and p.resolve().parent == DEFAULT.parent and not p.is_symlink()}
    parser.add_argument("--plan", choices=sorted(plans), default=DEFAULT.name,
                        help="Reviewed JSON filename from scripts/court_updates")
    parser.add_argument("--delay", type=float, default=1.25)
    parser.add_argument("--local", action="store_true", help="Read PDFs from scripts/cache/originals")
    parser.add_argument("--download", choices=["primary", "all"], help="Fetch unbundled sources")
    parser.add_argument("--discover", action="store_true", help="Report index changes only")
    parser.add_argument("--check-media", action="store_true", help="Check official MP3s in this plan without publishing")
    parser.add_argument("--docket", action="append", default=[], help="Additional docket to compare during discovery")
    action = parser.add_mutually_exclusive_group()
    action.add_argument("--write", action="store_true")
    action.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    if args.check_media and (args.write or args.discover):
        parser.error("Run media validation independently of writes and discovery")
    if args.discover and args.write:
        parser.error("Discovery never publishes or applies candidates")
    if any(p.resolve() != p for p in (CACHE, ORIGINALS, DATA)):
        parser.error("Data and working directories cannot be redirected")
    return args, json.loads(plans[args.plan].read_bytes())


def media_report(plan, fetch):
    report = {"media": {}, "downloadsFailed": {}}
    for row in plan["arguments"]:
        url = checked(row["audioUrl"])
        try:
            _, result = fetch.request(url, mp3_info)
            report["media"][url] = result
        except (OSError, ValueError, HTTPException) as err:
            report["downloadsFailed"][url] = str(err)
    return report


def publish_files(writes):
    # Validate all targets before the first write. Publish assets before indexes.
    for name in writes:
        if Path(name).is_absolute() or ".." in Path(name).parts:
            raise ValueError("Invalid data path")
        target = DATA / name
        if (target.resolve() != target or target.parent not in (DATA, DATA / "pdfs", DATA / "current-docs")
                or not re.fullmatch(r"[\w.-]+\.(?:json|pdf)", target.name)):
            raise ValueError("Unrecognized Court data output")
    for name in sorted(writes, key=lambda n: ("/" not in n, n == "current-term.json")):
        put(DATA / name, writes[name])


def main():
    args, plan = arguments()
    fetch = Fetch(CACHE, args.delay)
    if args.check_media:
        report = media_report(plan, fetch)
    elif args.discover:
        report = discover(DATA, plan, fetch, args.docket)
    else:
        writes, report = update(DATA, plan, ORIGINALS if args.local else None,
                                fetch if args.download else None, args.download == "all")
        report["mode"] = "write" if args.write else "dry-run"
        if args.write:
            publish_files(writes)
    print(json.dumps(report, indent=2, ensure_ascii=True))
    if report.get("downloadsFailed") or (args.discover and any("error" in entry for entry in report.values())):
        raise SystemExit(2)


if __name__ == "__main__":
    main()
