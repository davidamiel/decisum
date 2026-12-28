"""Offline regression checks for the reviewed Court import. No web requests or writes to dist."""
from copy import deepcopy
from hashlib import sha256
from pathlib import Path
import json
import tempfile
from unittest import TestCase, main, mock
from urllib.error import HTTPError

from refresh_court import (CourtOrigin, publish_files, DATA, DEFAULT, Fetch, Listing, asset, checked,
                           mp3_info, pdf_pages, source_id, update)


def read(name):
    return json.loads((DATA / f"{name}.json").read_bytes())


class CourtReview(TestCase):
    @classmethod
    def setUpClass(cls):
        cls.plan = json.loads(DEFAULT.read_bytes())
        cls.term = read("current-term")
        cls.cases = {c["id"]: c for c in cls.term["cases"]}

    def test_idempotent(self):
        changed, report = update(DATA, deepcopy(self.plan))
        self.assertEqual(report["addedCases"], 0)
        self.assertEqual(list(changed), [])
        older = dict(self.plan, asOf="2026-12-01")
        with self.assertRaises(ValueError):
            update(DATA, older)
        revised = deepcopy(self.plan)
        revised["arguments"][0]["date"] = "2026-12-01"
        with self.assertRaises(ValueError):
            update(DATA, revised)

    def test_roster(self):
        merits = [c for c in self.cases.values() if c["collection"] == "Cases for argument"]
        self.assertEqual(len(merits), 47)
        self.assertEqual(sum(bool(c.get("argued")) for c in merits), 22)
        self.assertEqual(sum(c["status"] == "Scheduled" for c in merits), 6)
        self.assertEqual(self.cases["25-1223"]["name"], "Montoya Palacios v. Guadian")
        self.assertIn("Montoya Palacios v. Liggins", self.cases["25-1223"]["aliases"])
        self.assertIn("Sukmanowski", self.cases["26-104"]["name"])
        self.assertIn("Viramontes v. Cook County", self.cases["25-238"]["aliases"])
        for row in self.plan["grants"]:
            c = self.cases[row["id"]]
            self.assertEqual(c["status"], "Granted")
            self.assertFalse(c.get("argued"))
            self.assertEqual(read("case-milestones")[row["id"]]["petitionFiled"], row["petitionFiled"])
            for other in c["relatedDockets"]:
                self.assertIn(row["id"], self.cases[other]["relatedDockets"])
        self.assertEqual(self.cases["25-459"]["decided"], "2026-12-09")
        self.assertEqual(self.cases["25-459"]["proceedings"][-1]["date"], "2026-12-10")
        self.assertIn("_new_", self.cases["25-459"]["decision"]["sourceUrl"])
        self.assertEqual(read("verified-votes")["25-459"]["label"], "Unanimous")
        self.assertEqual(self.cases["26A458"]["result"], "Application Denied")
        self.assertFalse(self.cases["26A841"].get("decided"))
        self.assertFalse(self.cases["26A855"].get("decided"))

    def test_revised_opinion(self):
        c = self.cases["25-459"]
        doc = next(d for d in c["documents"] if d["sourceUrl"] == c["decision"]["sourceUrl"])
        self.check_pdf(c, doc["sourceUrl"], 22)
        sections = read("opinion-section-overrides")[c["id"]]
        self.assertEqual([(d["sourcePageStart"], d["sourcePageEnd"]) for d in sections], [(1,3),(4,15),(16,22)])
        self.assertEqual([d["id"] for d in sections[1:]], [op["documentId"] for op in c["decision"]["opinions"]])
        pages = json.loads((DATA.parent / doc["textPath"]).read_bytes())["pages"]
        self.assertIn("statute does not require", pages[1]["text"])
        self.assertIn("JUSTICE GORSUCH delivered", pages[3]["text"])
        self.assertIn("JUSTICE BARRETT, concurring", pages[15]["text"])
        revised = deepcopy(self.plan)
        next(r for r in revised["filings"] if r["url"] == doc["sourceUrl"])["sha256"] = "0" * 64
        with self.assertRaisesRegex(ValueError, "Unexpected revision"):
            update(DATA, revised)

    def test_sources(self):
        seen = set()
        orders = read("court-orders")
        self.assertEqual(len(orders["documents"]) + len(orders["externalDocuments"]), 47)
        for d in orders["documents"] + orders["externalDocuments"]:
            self.assertNotIn(d["sourceUrl"], seen)
            seen.add(d["sourceUrl"])
        for row in self.plan["orders"]:
            self.assertIn(checked(row["url"]), seen)
        display = read("case-display")
        for row in self.plan["publications"]:
            metadata = display[row["caseId"]]
            self.assertEqual(metadata["reporterCitation"], row["citation"])
            self.assertEqual(metadata["latestPublicationUrl"], checked(row["url"]))
        for row in self.plan["arguments"]:
            c = self.cases[row["id"]]
            self.assertEqual(c["officialAudioUrl"], checked(row["audioUrl"]))
            self.assertEqual(c["argued"], row["date"])
            self.assertTrue(c["officialAudioUrl"].endswith("/" + c["id"] + ".mp3"))
            self.assertEqual(len(c["advocates"]), len(row["advocates"]))
            self.check_pdf(c, row["transcriptUrl"], row["pages"])
        for row in self.plan["filings"]:
            self.check_pdf(self.cases[row["caseId"]], row["url"], row["pages"])

    def check_pdf(self, c, url, pages):
        checked(url)
        published = [d for d in c["documents"] if d["sourceUrl"] == url]
        links = [d for d in c.get("courtLinks", []) if d["url"] == url]
        self.assertEqual(len(published) + len(links), 1, url)
        if published:
            doc = published[0]
            self.assertEqual(doc["pageCount"], pages)
            self.assertEqual(sha256((DATA.parent / doc["pdfPath"]).read_bytes()).hexdigest(), doc["sourceSha256"])
            if not doc.get("scanOnly"):
                page_data = json.loads((DATA.parent / doc["textPath"]).read_bytes())["pages"]
                self.assertEqual([x["number"] for x in page_data], list(range(1, pages + 1)))

    def test_cache_and_invalid_media(self):
        with self.assertRaises(ValueError):
            checked("https://www.supremecourt.gov.example.org/untrusted")
        for bad in (b"<html>Access denied</html>", b"%PDF-1.7\npartial", b"ID3"):
            with self.assertRaises(ValueError):
                pdf_pages(bad)
            with self.assertRaises(ValueError):
                mp3_info(bad)
        page = Listing("https://www.supremecourt.gov/orders/ordersofthecourt/26")
        links = page.parse(b'<a href="/orders/a.pdf">A</a><a href="/orders/a.pdf">A</a><a href="//example.org/b.pdf">B</a>')
        self.assertEqual(links, ["https://www.supremecourt.gov/orders/a.pdf"])
        with tempfile.TemporaryDirectory() as tmp:
            url = links[0]
            fetch = Fetch(Path(tmp), retries=1)
            ok = mock.MagicMock()
            ok.__enter__.return_value = ok
            ok.geturl.return_value = url
            ok.status, ok.headers = 200, {"ETag": '"approved"', "Content-Length": "3"}
            ok.read.return_value = b"abc"
            fail = HTTPError(url, 429, "retry", {}, None)
            same = HTTPError(url, 304, "same", {}, None)
            bad = mock.MagicMock()
            bad.__enter__.return_value = bad
            bad.geturl.return_value = url
            bad.status, bad.headers = 200, {"Content-Length": "50"}
            bad.read.return_value = b"x"
            fetch.opener = mock.Mock()
            fetch.opener.open.side_effect = [fail, ok, same, bad]
            with mock.patch("time.sleep"):
                self.assertEqual(fetch.request(url, len), (b"abc", 3))
                self.assertEqual(fetch.request(url, len), (b"abc", 3))
                with self.assertRaises(ValueError):
                    fetch.request(url, len)
            self.assertEqual((Path(tmp) / sha256(url.encode()).hexdigest()).read_bytes(), b"abc")

    def test_output_boundaries(self):
        with mock.patch("refresh_court.put") as writer:
            for bad in ("../notes.json", "pdfs/nested/child.pdf", "other/file.json", "file.txt"):
                with self.assertRaises(ValueError):
                    publish_files({"current-term.json": b"{}", bad: b"bad"})
            writer.assert_not_called()

    def test_fixed_court_origin(self):
        source = CourtOrigin()
        with mock.patch("refresh_court.HTTPSConnection") as connection:
            with self.assertRaises(ValueError):
                with source.open("https://example.org/order.pdf", {}, 15):
                    self.fail("Unexpected origin accepted")
            connection.assert_not_called()
            reply = connection.return_value.getresponse.return_value.__enter__.return_value
            reply.status = 302
            reply.headers = {"Location": "https://example.org/"}
            with self.assertRaises(HTTPError):
                with source.open("https://www.supremecourt.gov/orders/test.pdf", {}, 15):
                    self.fail("Unexpected redirect accepted")
            connection.assert_called_once_with("www.supremecourt.gov", timeout=15)
            connection.return_value.request.assert_called_once_with("GET", "/orders/test.pdf", headers={})
            connection.return_value.close.assert_called_once()

    def test_real_assets(self):
        for path in (DATA.parent / "audio").glob("*.mp3"):
            raw = path.read_bytes()
            self.assertGreater(mp3_info(raw)["seconds"], 1)
            with self.assertRaises(ValueError):
                mp3_info(raw[:-1])
        try:
            import pypdf
        except ImportError:
            self.skipTest("Install pypdf for the PDF ingestion fixture")
        d = next(x for x in read("court-orders")["documents"] if x["pageCount"] == 1)
        raw = (DATA.parent / d["pdfPath"]).read_bytes()
        self.assertEqual(d["id"], "court-order-" + source_id(d["sourceUrl"], 16))
        pages = pdf_pages(raw, 1)
        self.assertTrue(pages[0]["text"].strip())
        with self.assertRaises(ValueError):
            pdf_pages(raw, 2)
        with tempfile.TemporaryDirectory() as tmp:
            writes = {}
            meta = asset({"url": d["sourceUrl"]}, d["id"], d["title"], raw, pages, writes, Path(tmp))
            self.assertEqual(meta["sourceSha256"], d["sourceSha256"])
            self.assertEqual(len(writes), 2)


if __name__ == "__main__":
    main()
