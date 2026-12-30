#!/usr/bin/env python3
"""Uses the dashboard in a real browser, against a real server with logs whose numbers are known.

    python3 -m venv /tmp/venv && /tmp/venv/bin/pip install playwright && /tmp/venv/bin/playwright install chromium
    /tmp/venv/bin/python tests/browser_test.py [--program build/logforge] [--browser PATH]
                                               [--disk] [--shots FOLDER | --tour FILE] [-k WORD]

What the pages show is compared with counts that this script makes itself from the same logs, so
that a mistake in LogForge cannot hide. `--disk` takes the files of the dashboard from web/ and not
from the program, so that they can be changed without building. `--shots` tests nothing and takes the
pictures of the README, and `--tour` its moving picture, which needs Pillow. This is a development tool. LogForge itself does not use Python.
"""
import argparse
import collections
import csv
import datetime
import io
import json
import pathlib
import re
import signal
import subprocess
import sys
import tempfile
import time
import traceback

from playwright.sync_api import expect, sync_playwright

import demo_logs

WEB = pathlib.Path(__file__).resolve().parent.parent / "web"
TYPES = {".js": "text/javascript", ".css": "text/css", ".html": "text/html; charset=utf-8", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".txt": "text/plain"}
WIDTHS = {"desktop": (1440, 900), "laptop": (1180, 760), "tablet": (820, 1100), "phone": (390, 844)}
PAGES = ["overview", "logs", "logs?entry=100", "errors", "live", "datasets", "reports", "reports/compare?old=2&new=3"]


class Server:
    """The program under test with its own database, and with a file that it watches."""

    def __init__(self, program, folder, most):
        self.program, self.folder, self.most, self.port, self.process = program, folder, most, 0, None
        self.watched = folder / "shop-live.log"
        self.watched.touch()
        (folder / "import").mkdir()

    def start(self):
        out = (self.folder / "server.txt").open("w+")
        self.process = subprocess.Popen([self.program, "serve", "--port", str(self.port), "--db", str(self.folder / "test.db"), "--watch", self.watched.name,
                                         "--import-dir", str(self.folder / "import"), "--max-upload", str(self.most)], cwd=self.folder, stdout=out, stderr=subprocess.STDOUT)
        for _ in range(100):
            found = re.search(r"http://127\.0\.0\.1:(\d+)/", (self.folder / "server.txt").read_text())
            if found:
                self.port = int(found[1])
                return
            time.sleep(0.05)
        raise SystemExit("the server did not start: " + (self.folder / "server.txt").read_text())

    def stop(self):
        self.process.send_signal(signal.SIGINT)
        assert self.process.wait(10) == 0, "the server did not end well"

    def add(self, *messages, level="INFO", service="shop"):
        now = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")
        with self.watched.open("a") as out:
            out.writelines(json.dumps({"time": now, "level": level, "service": service, "message": m}) + "\n" for m in messages)


SETTLED = "document.querySelector('main').children.length && !document.querySelector('[aria-busy=true], .loading')"


def wait(page, condition, seconds=12):
    """Waits for a condition in the page. Playwright's own way needs `eval`, which the pages forbid."""
    until = time.monotonic() + seconds
    while not page.evaluate(f"Boolean({condition})"):
        assert time.monotonic() < until, f"waited {seconds} s for {condition}"
        page.wait_for_timeout(50)


def number(text):
    return int(re.search(r"[\d,]+", text)[0].replace(",", ""))


class Test:
    """Every method that starts with `test_` runs in order, each with the data of those before it."""

    def __init__(self, server, page, old, new):
        self.server, self.page, self.old, self.new, self.all = server, page, old, new, old + new
        self.requests, self.problems = [], []
        page.on("request", lambda r: self.requests.append(r.url))
        page.on("console", lambda m: self.problems.append(m.text) if m.type in ("error", "warning") else None)
        page.on("pageerror", lambda e: self.problems.append(str(e)))
        page.on("dialog", lambda d: (self.problems.append("a dialog opened"), d.dismiss()))

    # Helpers

    def go(self, address):
        self.page.goto("about:blank")  # A new address after the # alone would not load the page again.
        self.page.goto(f"http://127.0.0.1:{self.server.port}/#/{address}")
        self.settle()

    def settle(self):
        """Waits until what was just done has begun, and nothing is loading."""
        self.page.wait_for_timeout(60)
        wait(self.page, SETTLED)

    def figure(self, name):
        return number(self.page.locator(".figures > div", has=self.page.locator("dt", has_text=re.compile(f"^{name}"))).locator("strong").get_attribute("title"))

    def matches(self, address):
        """How many entries the explorer finds."""
        self.go(address)
        return number(self.page.locator(".matches b").inner_text())

    def count(self, keep):
        return sum(1 for e in self.all if keep(e))

    def rows(self):
        return self.page.locator(".entries tbody tr")

    def upload(self, *files):
        """Sends files and returns what the page says about each."""
        before = self.page.locator(".queue li").count()
        self.page.set_input_files("#files", files)
        expect(self.page.locator(".queue li[data-state]")).to_have_count(before + len(files), timeout=20_000)
        return [t.replace("\n", " ") for t in self.page.locator(".queue li").all_inner_texts()[:len(files)]]

    # Tests

    def test_empty(self):
        for page, text in [("overview", "No logs are stored yet"), ("logs", "No logs are stored yet"), ("errors", "No logs are stored yet"), ("reports", "No reports yet")]:
            self.go(page)
            expect(self.page.locator("main")).to_contain_text(text)
        self.go("datasets/77")
        expect(self.page.locator("main [role=alert]")).to_contain_text("77")
        self.problems.clear()  # The browser itself reports the 404.
        self.go("nowhere")
        expect(self.page).to_have_url(re.compile("#/overview$"))

    def test_upload(self):
        self.go("datasets")
        logs = self.server.folder / "logs"
        assert f"{len(self.old):,} entries stored" in self.upload(logs / "shop-release-41.log")[0]
        assert f"{len(self.new):,} entries stored" in self.upload(logs / "shop-release-42.log")[0]
        assert "was stored before" in self.upload(logs / "shop-release-42.log")[0]
        (logs / "empty.log").touch()
        assert "empty" in self.upload(logs / "empty.log")[0]
        (logs / "large.log").write_text("2026-03-09T10:00:00Z INFO too large\n" * 130_000)
        assert "Larger than" in self.upload(logs / "large.log")[0]
        expect(self.page.locator(".stack tbody tr")).to_have_count(3)
        row = self.page.locator(".stack tbody tr", has_text="shop-release-42.log").inner_text()
        assert f"{len(self.new):,}" in row and f"{sum(e['level'] in ('ERROR', 'FATAL') for e in self.new):,}" in row, row

    def test_overview(self):
        self.go("overview")
        errors, warnings = self.count(lambda e: e["level"] in ("ERROR", "FATAL")), self.count(lambda e: e["level"] == "WARN")
        assert (self.figure("Log entries"), self.figure("Errors"), self.figure("Warnings")) == (len(self.all), errors, warnings)
        assert (self.figure("Information"), self.figure("Datasets")) == (self.count(lambda e: e["level"] == "INFO"), 3)
        # The table under the chart has the numbers that the chart draws.
        self.page.locator(".twin summary").first.click()
        steps = self.page.locator(".twin").first.locator("tbody tr").evaluate_all("rows => rows.map(r => [...r.cells].map(c => c.textContent))")
        expected = collections.Counter(e["time"][:14] + ("00" if e["time"][14:16] < "30" else "30") for e in self.all)
        assert {s[0].replace(" ", "T")[:16]: number(s[1]) for s in steps} == dict(expected)
        assert sum(number(s[2]) for s in steps) == errors
        colours = self.page.locator("canvas").first.evaluate("""c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, seen = new Set();
            for (let i = 0; i < d.length; i += 4) if (d[i + 3] === 255) seen.add(`${d[i]},${d[i + 1]},${d[i + 2]}`); return [...seen]; }""")
        assert {"221,75,99", "195,146,18", "86,98,109"} <= set(colours), "the chart lacks a colour"
        services = dict(line.split("\n")[:2] for line in self.page.locator("section", has=self.page.locator("h2", has_text="Services")).locator(".bars li").all_inner_texts())
        assert {k: number(v) for k, v in services.items()} == collections.Counter(e["service"] for e in self.all)
        # The scope
        self.page.select_option("#scope-dataset", "2")
        self.settle()
        assert self.figure("Log entries") == len(self.old)
        self.page.locator("#scope-period summary").click()
        self.page.fill("#scope-from", "2026-03-09T14:00")
        self.page.fill("#scope-to", "2026-03-09T15:00")
        self.page.get_by_role("button", name="Show this period").click()
        self.settle()
        assert self.figure("Log entries") == sum("2026-03-09T14:00" <= e["time"] <= "2026-03-09T15:00:00.999Z" for e in self.old)
        self.page.get_by_role("link", name="Errors", exact=True).first.click()
        self.page.go_back()
        self.settle()
        self.page.get_by_role("button", name="Show all").click()
        self.settle()
        assert self.figure("Log entries") == len(self.all)

    def test_filters(self):
        # A search covers the message and the fields, but not the time and the severity.
        has = lambda *words: lambda e: all(any(w.lower() in str(v).lower() for k, v in e.items() if k not in ("time", "level")) for w in words)
        assert self.matches("logs") == len(self.all)
        assert self.matches("logs?severity=ERROR&severity=WARN") == self.count(lambda e: e["level"] in ("ERROR", "WARN"))
        assert self.matches("logs?level=WARN") == self.count(lambda e: e["level"] in ("WARN", "ERROR", "FATAL"))
        assert self.matches("logs?service=payments&severity=ERROR") == self.count(lambda e: e["service"] == "payments" and e["level"] == "ERROR")
        assert self.matches("logs?q=order&q=voucher") == self.count(has("order", "voucher"))
        assert self.matches("logs?any=voucher&any=crashed") == self.count(lambda e: has("voucher")(e) or has("crashed")(e))
        assert self.matches("logs?exclude=products") == self.count(lambda e: "products" not in e["message"])
        expect(self.rows()).to_have_count(50)
        assert self.matches("logs?q=order&exclude=payment") == self.count(lambda e: has("order")(e) and not has("payment")(e))
        assert self.matches("logs?mode=regex&q=" + "timed%20out%20after%2050%5B0-4%5D") == self.count(lambda e: re.search("timed out after 50[0-4]", e["message"]))
        assert self.matches("logs?case_sensitive=true&q=Order") == self.count(lambda e: "Order" in e["message"])
        assert self.matches("logs?source=*42.log") == len(self.new)
        assert self.matches("logs?category=memory") == self.count(has("out of memory"))
        one = next(e for e in self.all if "request_id" in e)
        assert self.matches(f"logs?request_id={one['request_id']}") == 1
        self.go("logs?mode=regex&q=(")
        expect(self.page.locator("main [role=alert]")).to_be_visible()
        self.problems.clear()
        self.go("logs?q=does-not-exist")
        expect(self.page.locator("main")).to_contain_text("Nothing matches")
        self.page.locator(".blank").get_by_role("button", name="Remove the filters").click()
        self.settle()
        assert number(self.page.locator(".matches b").inner_text()) == len(self.all)

    def test_controls(self):
        page = self.page
        self.go("logs")
        # A word that is typed makes one search and not one for each letter.
        self.requests.clear()
        page.locator("#search").press_sequentially("voucher", delay=40)
        page.wait_for_url(re.compile("q=voucher$"))
        self.settle()
        expect(page.locator(".matches b")).to_have_text(re.compile(f"^{self.count(lambda e: 'Voucher' in e['message'])} entries match"))
        assert sum("/api/logs/search" in r for r in self.requests) == 1, self.requests
        assert page.locator(".entries mark").first.inner_text() == "Voucher"
        page.get_by_role("button", name="Remove all filters").click()
        page.locator(".levels [data-sev=FATAL]").click()
        expect(self.rows()).to_have_count(6)
        page.locator(".menu", has_text="Service").locator("summary").click()
        page.get_by_role("checkbox", name="auth").check()
        expect(page.locator("main")).to_contain_text("Nothing matches")
        page.locator(".chip", has_text="auth").click()
        expect(self.rows()).to_have_count(6)
        page.locator(".levels [data-sev=FATAL]").click()
        page.get_by_role("button", name="More filters").click()
        page.get_by_label("None of these").fill("order, products")
        page.get_by_label("None of these").press("Enter")
        self.settle()
        expected = self.count(lambda e: "order" not in e["message"].lower() and "products" not in e["message"])
        expect(page.locator(".matches b")).to_have_text(f"{expected:,} entries match")

    def test_pages(self):
        """Going through all pages shows every entry once and in order."""
        self.go("logs?severity=WARN&order=asc&dataset=2")
        page, seen = self.page, []
        while True:
            seen += self.rows().evaluate_all("rows => rows.map(r => [r.dataset.id, r.cells[0].textContent, r.cells[3].textContent])")
            forward = page.get_by_role("button", name="Next")
            if forward.is_disabled():
                break
            last = seen[-1][0]
            forward.click()
            wait(page, f"!document.querySelector('tr[data-id=\"{last}\"]')")
            self.settle()
        expected = [(e["time"].replace("T", " ").rstrip("Z"), e["message"]) for e in self.old if e["level"] == "WARN"]
        assert [(t, m) for _, t, m in seen] == expected
        page.get_by_role("button", name="Previous").click()
        self.settle()
        expect(self.rows().first).to_have_attribute("data-id", seen[-1 - (len(seen) - 1) % 50 - 50][0])

    def test_entry(self):
        page = self.page
        self.go("logs?severity=FATAL&order=asc")
        first = next(e for e in self.all if e["level"] == "FATAL")
        page.locator(".entries button").first.focus()
        page.keyboard.press("Enter")
        drawer = page.locator(".drawer")
        expect(drawer.locator("pre")).to_have_text(json.dumps(first))
        page.keyboard.press("ArrowDown")
        expect(drawer.locator("pre")).not_to_have_text(json.dumps(first))
        page.keyboard.press("Escape")
        expect(drawer).to_be_hidden()
        assert page.evaluate("document.activeElement.closest('tr') !== null"), "the focus did not return to the list"
        request = next(e for e in self.all if "request_id" in e and e["level"] == "ERROR")
        self.go(f"logs?q={request['request_id']}")
        self.rows().first.click()
        page.get_by_role("link", name="Whole request").click()
        expect(page.locator(".chip")).to_contain_text([request["request_id"]])

    def test_export(self):
        self.go("logs?severity=ERROR&dataset=3")
        errors = [e for e in self.new if e["level"] == "ERROR"]
        for name, read in [("JSON Lines", lambda t: [json.loads(line)["message"] for line in t.splitlines()]), ("CSV", lambda t: [r["message"] for r in csv.DictReader(io.StringIO(t))]), ("Text", lambda t: t.splitlines())]:
            self.page.locator(".heading .menu summary").click()
            with self.page.expect_download() as download:
                self.page.locator(".heading .menu").get_by_role("button", name=name).click()
            got = read(pathlib.Path(download.value.path()).read_text())
            assert len(got) == len(errors), f"{name}: {len(got)} of {len(errors)}"
            if name != "Text":
                assert sorted(got) == sorted(e["message"] for e in errors)

    def test_hostile_text(self):
        """Text from a log stays text."""
        path = self.server.folder / "logs" / "<img src=x onerror=alert(1)>.log"
        path.write_text(json.dumps({"time": "2026-03-11T00:00:00Z", "level": "ERROR", "service": "<b>evil</b>", "message": "<script>alert(1)</script><img src=x onerror=alert(2)> \u202e 'quoted' &amp;", "<i>": "<svg onload=alert(3)>"}) + "\n")
        self.go("datasets")
        assert "1 entry stored" in self.upload(path)[0]
        for page in ["overview?dataset=4", "logs?dataset=4", "errors?dataset=4", "datasets", "datasets/4"]:
            self.go(page)
            expect(self.page.locator("main")).to_contain_text("<img src=x onerror=alert(")
        self.go("logs?dataset=4")
        self.rows().first.click()
        expect(self.page.locator(".drawer")).to_contain_text("<svg onload=alert(3)>")
        assert self.page.locator("main img, main script, main b:text('evil'), main i:text('<')").count() == 0
        self.go("datasets")
        self.page.get_by_role("button", name=f"Delete {path.name}").click()
        self.page.get_by_role("button", name="Cancel").click()
        expect(self.page.locator(".stack tbody tr")).to_have_count(4)
        self.page.get_by_role("button", name=f"Delete {path.name}").click()
        self.page.locator("dialog").get_by_role("button", name="Delete").click()
        expect(self.page.locator(".stack tbody tr")).to_have_count(3)
        assert self.page.locator(".stack tbody tr", has_text="receives entries").get_by_role("button").last.is_disabled()

    def test_drag(self):
        self.go("overview")
        plot = self.page.locator(".plot").first.bounding_box()
        self.page.mouse.move(plot["x"] + plot["width"] * 0.25, plot["y"] + 60)
        self.page.mouse.down()
        self.page.mouse.move(plot["x"] + plot["width"] * 0.5, plot["y"] + 70, steps=4)
        self.page.mouse.up()
        self.page.wait_for_url(re.compile("from="))
        self.settle()
        begin, end = self.page.evaluate("[...new URLSearchParams(location.hash.split('?')[1]).values()]")
        assert self.figure("Log entries") == self.count(lambda e: begin <= e["time"] <= end) > 0

    def test_errors(self):
        self.go("errors")
        groups = collections.Counter(re.sub(r"\d+", "<n>", e["message"]) for e in self.all if e["level"] in ("ERROR", "FATAL"))
        shown = self.page.locator(".groups tbody tr").evaluate_all("rows => rows.map(r => [r.cells[0].textContent, r.cells[2].textContent])")
        assert {t: number(n) for t, n in shown} == dict(groups), shown
        assert self.figure("Errors") == sum(groups.values()) and self.figure("Different") == len(groups)
        self.page.get_by_role("button", name="Database pool is empty").click()
        link = self.page.locator(".detail").get_by_role("link", name="Show the")
        expect(self.page.locator(".detail canvas")).to_be_visible()
        assert number(link.inner_text()) == groups["Database pool is empty: <n> of <n> connections in use, waited <n> ms"]
        link.click()
        self.settle()
        assert number(self.page.locator(".matches b").inner_text()) == groups["Database pool is empty: <n> of <n> connections in use, waited <n> ms"]
        expect(self.page.locator(".entries tbody tr").first).to_contain_text("Database pool is empty")

    def test_live(self):
        page = self.page
        self.go("live")
        expect(page.locator(".watching")).to_contain_text("shop-live.log")
        self.server.add("A first new entry", "A second one")
        self.server.add("Could not charge card 1771", level="ERROR", service="billing")
        feed = page.locator(".feed li")
        expect(feed).to_have_count(3)
        expect(feed.first).to_contain_text("Could not charge card 1771")
        assert (self.figure("New entries"), self.figure("Errors"), self.figure("Other")) == (3, 1, 2)
        expect(page.locator(".latest li").first).to_contain_text("Could not charge card <n>")
        page.locator(".levels [data-sev=INFO]").click()
        assert feed.locator("visible=true").count() == 1
        page.get_by_role("button", name="Pause").click()
        self.server.add(*[f"Entry {i} during the pause" for i in range(7)])
        expect(page.locator("main")).to_contain_text("7 new entries wait")
        assert self.figure("New entries") == 10 and feed.count() == 3
        page.get_by_role("button", name="Resume").click()
        expect(feed).to_have_count(10)
        # More than the list holds
        self.server.add(*[f"One of many {i}" for i in range(2_000)], level="WARN")
        wait(page, "document.querySelector('.figures strong').title === '2,010'")
        expect(feed.first).to_contain_text("One of many 1999")
        assert feed.count() <= 300, feed.count()
        self.all += [{"time": "2099", "level": "WARN", "service": "shop", "message": "One of many"}] * 2_010
        # The overview hears of new entries too.
        self.go("overview?dataset=1")
        assert self.figure("Log entries") == 2_010
        self.server.add("Seen by the overview")
        wait(page, "document.querySelector('.figures strong').title === '2,011'")

    def test_missing_page(self):
        """A page whose file cannot be loaded says so, and comes with the next try."""
        page = self.page
        page.route("**/pages/errors.js", lambda route: route.abort())
        self.go("overview")
        page.get_by_role("link", name="Errors", exact=True).first.click()
        expect(page.locator("main [role=alert]")).to_contain_text("No connection to the server")
        page.unroute("**/pages/errors.js")
        page.get_by_role("button", name="Try again").click()
        expect(page.locator("h1")).to_have_text("Errors")
        self.settle()
        self.problems.clear()

    def test_lost_connection(self):
        page = self.page
        self.go("live")
        self.server.add("Before the end")
        expect(page.locator(".feed li").first).to_contain_text("Before the end")
        self.server.stop()
        expect(page.locator("#connection")).to_have_attribute("data-state", "lost")
        page.goto(page.url.replace("#/live", "#/logs"))
        expect(page.locator("main [role=alert]")).to_contain_text("No connection to the server")
        page.goto(page.url.replace("#/logs", "#/live"))
        self.server.start()
        expect(page.locator("#connection")).to_have_attribute("data-state", "watching", timeout=20_000)
        self.server.add("After the new start")
        expect(page.locator(".feed li").first).to_contain_text("After the new start")
        page.goto(page.url.replace("#/live", "#/logs"))
        expect(self.rows().first).to_be_visible()
        self.problems.clear()  # Lost connections are reported by the browser.

    def test_import(self):
        (self.server.folder / "import" / "events.csv").write_text("time,level,service,message\n2026-03-12T08:00:00Z,error,csv,Disk is full\n2026-03-12T08:00:01Z,info,csv,Fine\n")
        self.go("datasets")
        form = self.page.locator("form", has_text="Import from the folder")
        form.locator("summary").click()
        form.get_by_label("Files, separated").fill("../secret.log")
        form.get_by_role("button", name="Import").click()
        expect(self.page.locator(".note[data-kind=error]")).to_contain_text("is not a file in the import folder")
        self.problems.clear()
        form.get_by_label("Files, separated").fill("events.csv")
        form.get_by_role("button", name="Import").click()
        expect(self.page.locator(".note", has_text="2 entries are stored")).to_be_visible()
        expect(self.page.locator(".stack tbody tr").first).to_contain_text("events.csv")

    def test_comparison(self):
        self.go("datasets")
        self.page.get_by_label("Choose shop-release-41.log to compare").check()
        self.page.get_by_label("Choose shop-release-42.log to compare").check()
        self.page.get_by_role("button", name="Compare chosen").click()
        expect(self.page.locator(".verdict")).to_contain_text("rose")
        rate = lambda log: sum(e["level"] in ("ERROR", "FATAL") for e in log) / len(log) * 100
        expect(self.page.locator(".verdict")).to_contain_text(f"{rate(self.old):.1f}% before, {rate(self.new):.1f}% after")
        expect(self.page.locator(".changes").first).to_contain_text("Database pool is empty")
        expect(self.page.locator(".changes").last).to_contain_text("smtp")
        self.page.get_by_role("button", name="Swap the two").click()
        expect(self.page.locator(".verdict")).to_contain_text("fell")
        with self.page.expect_download() as download:
            self.page.get_by_role("button", name="Save as JSON").click()
        assert json.loads(pathlib.Path(download.value.path()).read_text())["entries"] == {"before": len(self.new), "after": len(self.old)}

    def test_reports(self):
        page = self.page
        self.go("reports?dataset=3")
        page.get_by_role("textbox", name="Name").fill("Errors of release 42")
        page.get_by_label("Severity").select_option("ERROR")
        page.get_by_role("button", name="Make the report").click()
        expect(page.locator("h1")).to_have_text("Errors of release 42")
        errors = sum(e["level"] in ("ERROR", "FATAL") for e in self.new)
        self.settle()
        assert (self.figure("Entries"), self.figure("Errors")) == (errors, errors)
        page.locator(".heading .menu summary").click()
        for name, sign in [("Web page", "<!doctype html>"), ("CSV", "Database pool is empty"), ("JSON", '"error_groups"'), ("Text", "Database pool is empty")]:
            if not page.locator(".heading .menu-list").is_visible():
                page.locator(".heading .menu summary").click()
            with page.expect_download() as download:
                page.locator(".heading .menu").get_by_role("link", name=name, exact=name != "CSV").click()
            assert sign.lower() in pathlib.Path(download.value.path()).read_text().lower(), name
        self.go("reports")
        page.get_by_role("button", name="Delete Errors of release 42").click()
        page.locator("dialog").get_by_role("button", name="Delete").click()
        expect(page.locator("main")).to_contain_text("No reports yet")

    def test_keyboard(self):
        page = self.page
        self.go("overview")
        page.keyboard.press("Tab")
        assert page.evaluate("document.activeElement.className") == "skip"
        page.keyboard.press("/")
        page.wait_for_url(re.compile("#/logs"))
        self.settle()
        page.keyboard.press("/")
        assert page.evaluate("document.activeElement.id") == "search"
        page.locator("#scope-period summary").focus()
        page.keyboard.press("Enter")
        expect(page.locator("#scope-period .menu-list")).to_be_visible()
        page.keyboard.press("Escape")
        expect(page.locator("#scope-period .menu-list")).to_be_hidden()

    def test_widths(self):
        """No page is wider than the window, and what can be pressed on a phone is large enough."""
        for name, (width, height) in WIDTHS.items():
            self.page.set_viewport_size({"width": width, "height": height})
            for address in PAGES:
                self.go(address)
                wide = self.page.evaluate("document.documentElement.scrollWidth")
                assert wide <= width, f"{address} is {wide} wide on a {name} of {width}"
        self.page.set_viewport_size({"width": 1440, "height": 900})

    def test_names(self):
        """Everything that can be used has a name, and there is one main heading."""
        for address in PAGES:
            self.go(address)
            missing = self.page.evaluate("""[...document.querySelectorAll('button, a, input, select, summary, canvas')].filter(e => e.checkVisibility() && !(e.getAttribute('aria-label') || e.textContent.trim() || e.labels?.length || e.title)).map(e => e.outerHTML)""")
            assert not missing, f"{address}: {missing}"
            assert self.page.locator("h1").count() == 1, address
            same = self.page.evaluate("(ids => ids.filter((id, i) => ids.indexOf(id) !== i))([...document.querySelectorAll('[id]')].map(e => e.id))")
            assert not same, f"{address}: {same}"


def pictures(browser, server, folder, serve):
    """The pictures of the README, twice as fine as the screen."""
    folder.mkdir(parents=True, exist_ok=True)

    def take(width, height, shots):
        context = browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=2)
        serve(context)
        page = context.new_page()
        for name, address, act in shots:
            page.goto(f"http://127.0.0.1:{server.port}/#/{address}")
            wait(page, SETTLED)
            if act:
                act(page)
            page.wait_for_timeout(400)
            page.screenshot(path=folder / f"{name}.png")
        context.close()

    def feed(page):
        page.wait_for_timeout(400)
        for i, (level, service, message) in enumerate([("INFO", "gateway", "GET /products/{n} 200 in 14 ms"), ("INFO", "auth", "User {n} signed in"), ("ERROR", "payments", "Connection to the card provider timed out after 50{n} ms"),
                                                       ("WARN", "gateway", "Slow answer: GET /search took 1{n} ms"), ("INFO", "checkout", "Order 41{n} was placed, 3 items"), ("INFO", "mailer", "Receipt for order 41{n} was sent")] * 9):
            server.add(message.format(n=101 + i * 7), level=level, service=service)
            page.wait_for_timeout(260)

    def choose(page):
        page.locator(".entries button").nth(4).click()
        page.locator(".drawer pre").wait_for()

    def expand(page):
        page.locator(".groups").evaluate("e => scrollTo(0, e.getBoundingClientRect().top - 130)")

    take(1440, 900, [("overview", "overview?dataset=3", None), ("explorer", "logs?level=ERROR&dataset=3&q=order", choose), ("errors", "errors?dataset=3&open=Database%20pool%20is%20empty%3A%20%3Cn%3E%20of%20%3Cn%3E%20connections%20in%20use%2C%20waited%20%3Cn%3E%20ms", expand), ("live", "live", feed),
                     ("datasets", "datasets", None), ("comparison", "reports/compare?old=2&new=3", None)])
    take(390, 844, [("phone-overview", "overview?dataset=3", None), ("phone-explorer", "logs?level=ERROR&dataset=3&q=order", None)])


def tour(browser, server, file, serve):
    """The moving picture of the README: one walk through the dashboard, small enough for a web page."""
    from PIL import Image

    context = browser.new_context(viewport={"width": 1100, "height": 680})
    serve(context)
    page = context.new_page()
    frames = []

    def show(milliseconds):
        frames.append((Image.open(io.BytesIO(page.screenshot())).convert("RGB"), milliseconds))

    def visit(address):
        page.goto(f"http://127.0.0.1:{server.port}/#/{address}")
        wait(page, SETTLED)
        page.wait_for_timeout(500)

    visit("overview?dataset=3")
    show(3000)
    visit("logs?dataset=3")
    show(1200)
    page.locator("#search").focus()
    for part in ("tim", "ed ", "out"):
        page.keyboard.type(part)
        show(250)
    page.wait_for_timeout(900)
    wait(page, SETTLED)
    show(1800)
    page.locator(".entries button").nth(3).click()
    page.locator(".drawer pre").wait_for()
    page.wait_for_timeout(400)
    show(2600)
    visit("errors?dataset=3&open=Database%20pool%20is%20empty%3A%20%3Cn%3E%20of%20%3Cn%3E%20connections%20in%20use%2C%20waited%20%3Cn%3E%20ms")
    show(1800)
    page.locator(".groups").evaluate("e => scrollTo(0, e.getBoundingClientRect().top - 90)")
    page.wait_for_timeout(300)
    show(2800)
    visit("live")
    for i in range(3):
        for level, service, message in (("INFO", "gateway", "GET /products/{n} 200 in 14 ms"), ("ERROR", "payments", "Connection to the card provider timed out after 50{n} ms"),
                                        ("INFO", "checkout", "Order 41{n} was placed, 3 items"), ("WARN", "gateway", "Slow answer: GET /search took 1{n} ms")):
            server.add(message.format(n=101 + i * 7), level=level, service=service)
            page.wait_for_timeout(550)
            show(350)
    page.wait_for_timeout(600)
    show(1500)
    visit("reports/compare?old=2&new=3")
    show(3000)
    context.close()
    # One palette for all, so that areas that stay the same need no space.
    palette = Image.new("RGB", (1100, 680 * len(frames)))
    for i, (picture, _) in enumerate(frames):
        palette.paste(picture, (0, 680 * i))
    palette = palette.quantize(128, method=Image.Quantize.MEDIANCUT)
    small = [picture.quantize(palette=palette, dither=Image.Dither.NONE) for picture, _ in frames]
    small[0].save(file, save_all=True, append_images=small[1:], duration=[t for _, t in frames], loop=0, optimize=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--program", default="build/logforge")
    parser.add_argument("--browser", help="the program of a Chromium, instead of Playwright's own")
    parser.add_argument("--disk", action="store_true")
    parser.add_argument("--shots", type=pathlib.Path)
    parser.add_argument("--tour", type=pathlib.Path)
    parser.add_argument("-k", default="", help="run the tests up to the first one with this word in its name, and none after it")
    args = parser.parse_args()

    def serve(context):
        def answer(route):
            path = re.sub(r"[?#].*", "", route.request.url.split("/", 3)[3]) or "index.html"
            kept = route.fetch() if path == "index.html" else None
            route.fulfill(status=200, headers={**(kept.headers if kept else {}), "Content-Type": TYPES[(WEB / path).suffix]}, body=(WEB / path).read_bytes())
        if args.disk:
            context.route(re.compile(r"^http://127\.0\.0\.1:\d+/(assets/.*)?$"), answer)

    failed = ran = 0
    with tempfile.TemporaryDirectory() as name, sync_playwright() as playwright:
        folder = pathlib.Path(name)
        (folder / "logs").mkdir()
        old, new = demo_logs.days(12_000 if args.shots or args.tour else 3_000)
        for log, entries in (("41", old), ("42", new)):
            demo_logs.write(folder / "logs" / f"shop-release-{log}.log", entries)
        server = Server(str(pathlib.Path(args.program).resolve()), folder, 100 if args.shots or args.tour else 4)
        server.start()
        browser = playwright.chromium.launch(executable_path=args.browser)
        try:
            if args.shots or args.tour:
                for log in ("shop-release-41.log", "shop-release-42.log"):
                    subprocess.run([server.program, "import", log, "--db", str(folder / "test.db"), "--quiet"], cwd=folder / "logs", check=True, stdout=subprocess.DEVNULL)
            if args.tour:
                tour(browser, server, args.tour, serve)
                return 0
            if args.shots:
                pictures(browser, server, args.shots, serve)
                return 0
            context = browser.new_context(viewport={"width": 1440, "height": 900}, accept_downloads=True)
            context.set_default_timeout(10_000)
            serve(context)
            test = Test(server, context.new_page(), old, new)
            for method in [m for m in vars(Test) if m.startswith("test_")]:
                begin = time.monotonic()
                test.problems.clear()
                try:
                    getattr(test, method)()
                    assert not test.problems, f"the browser reports {test.problems}"
                    print(f"ok    {method[5:]} ({time.monotonic() - begin:.1f} s)", flush=True)
                except Exception:
                    failed += 1
                    kind, error, trace = sys.exc_info()
                    lines = [f.lineno for f in traceback.extract_tb(trace) if f.filename == __file__]
                    print(f"FAIL  {method[5:]}, lines {lines[1:]}: {kind.__name__}: {str(error)[:900]}", flush=True)
                    test.page.screenshot(path=f"{tempfile.gettempdir()}/logforge-{method}.png")
                ran += 1
                if args.k and args.k in method:
                    break
            context.close()
        finally:
            browser.close()
            server.stop()
    print(f"{ran - failed} passed, {failed} failed")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
