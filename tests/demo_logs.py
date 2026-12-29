#!/usr/bin/env python3
"""Writes invented logs of an invented shop, to try the dashboard and to take its screenshots.

    python3 tests/demo_logs.py FOLDER          two logs: before and after a release
    python3 tests/demo_logs.py FOLDER --live   goes on adding entries to FOLDER/shop-live.log

This is a development tool. LogForge itself does not use Python. Nothing here comes from a real
system: names, addresses and numbers are made up, and the addresses are from the ranges that are
reserved for documentation (RFC 5737).
"""
import argparse
import datetime
import json
import math
import pathlib
import random
import time

UTC = datetime.timezone.utc

# Service, level, how often, and the message.
USUAL = [
    ("gateway", "INFO", 300, lambda r: f"GET /products/{r.randint(100, 999)} 200 in {r.randint(4, 90)} ms"),
    ("gateway", "INFO", 90, lambda r: f"POST /cart 201 in {r.randint(12, 120)} ms"),
    ("gateway", "DEBUG", 60, lambda r: f"Cache hit for /products/{r.randint(100, 999)}"),
    ("gateway", "WARN", 5, lambda r: f"Slow answer: GET /search took {r.randint(1200, 4800)} ms"),
    ("gateway", "WARN", 4, lambda r: f"Too many requests from 192.0.2.{r.randint(1, 250)}, waiting {r.randint(1, 30)} s"),
    ("checkout", "INFO", 70, lambda r: f"Order {r.randint(40000, 49999)} was placed, {r.randint(1, 9)} items"),
    ("checkout", "NOTICE", 6, lambda r: f"Voucher used for order {r.randint(40000, 49999)}"),
    ("checkout", "ERROR", 1.6, lambda r: f"Could not reserve stock for order {r.randint(40000, 49999)}: item is sold out"),
    ("payments", "INFO", 64, lambda r: f"Payment for order {r.randint(40000, 49999)} was accepted in {r.randint(80, 600)} ms"),
    ("payments", "ERROR", 1.2, lambda r: f"Connection to the card provider timed out after {r.randint(5000, 5100)} ms"),
    ("search", "INFO", 80, lambda r: f"Query answered in {r.randint(3, 70)} ms with {r.randint(0, 240)} results"),
    ("search", "WARN", 3, lambda r: f"Index is {r.randint(2, 14)} minutes behind"),
    ("mailer", "INFO", 40, lambda r: f"Receipt for order {r.randint(40000, 49999)} was sent"),
    ("mailer", "ERROR", 1.4, lambda r: f"smtp: 451 mailbox temporarily unavailable, try {r.randint(1, 5)} of 5"),
    ("auth", "INFO", 60, lambda r: f"User {r.randint(1000, 9999)} signed in"),
    ("auth", "WARN", 6, lambda r: f"Wrong password for user {r.randint(1000, 9999)} from 198.51.100.{r.randint(1, 250)}"),
]
POOL = ("checkout", "ERROR", 1, lambda r: f"Database pool is empty: {r.randint(48, 50)} of 50 connections in use, waited {r.randint(3000, 9000)} ms")
PROVIDER = USUAL[9]
CRASH = ("search", "FATAL", 1, lambda r: f"Worker {r.randint(1, 8)} crashed: out of memory after {r.randint(1900, 2050)} MB")
CURRENCY = ("payments", "ERROR", 2.6, lambda r: f"Unknown currency code in order {r.randint(40000, 49999)}")


def entry(r, at, kind):
    service, level, _, message = kind
    request = {"request_id": f"req-{r.randrange(16**8):08x}"} if service in ("gateway", "checkout", "payments") else {}
    return {"time": at.isoformat(timespec="milliseconds").replace("+00:00", "Z"), "level": level, "service": service, "message": message(r), **request}


def day(seed, start, entries, kinds, incidents):
    """A day with a quiet night, and with incidents of (hour, minutes, entries, kind)."""
    r = random.Random(seed)
    out = []
    while len(out) < entries:
        second = r.randrange(86_400)
        if r.random() < 0.55 - 0.45 * math.cos((second / 86_400 - 0.08) * 2 * math.pi):
            out.append((second * 1000 + r.randrange(1000), r.choices(kinds, [k[2] for k in kinds])[0]))
    for hour, minutes, many, kind in incidents:
        out += [(int((hour * 60 + r.triangular(0, minutes, minutes / 3)) * 60_000), kind) for _ in range(many)]
    return [entry(r, start + datetime.timedelta(milliseconds=ms), kind) for ms, kind in sorted(out, key=lambda e: e[0])]


def days(n):
    """The day before a release and the day after it. The release brings errors, and ends others."""
    better = [k for k in USUAL if "smtp" not in k[3](random.Random(1))]
    return (day(41, datetime.datetime(2026, 3, 9, tzinfo=UTC), n, USUAL, [(14.2, 40, n // 60, PROVIDER)]),
            day(42, datetime.datetime(2026, 3, 10, tzinfo=UTC), n, better + [CURRENCY], [(9.6, 55, n // 22, POOL), (9.7, 50, n // 90, PROVIDER), (19.4, 8, 6, CRASH)]))


def write(path, entries):
    path.write_text("".join(json.dumps(e, ensure_ascii=False) + "\n" for e in entries), encoding="utf-8")
    print(f"{path}: {len(entries)} entries")


def live(path, rate):
    r = random.Random()
    with path.open("a", encoding="utf-8") as out:
        while True:
            kinds = USUAL + [CURRENCY]
            kind = r.choices(kinds, [k[2] * (3 if k[1] in ("ERROR", "WARN") else 1) for k in kinds])[0]
            out.write(json.dumps(entry(r, datetime.datetime.now(UTC), kind)) + "\n")
            out.flush()
            time.sleep(r.expovariate(rate))


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("folder", type=pathlib.Path)
    parser.add_argument("--entries", type=int, default=12_000, help="ordinary entries in each log")
    parser.add_argument("--live", action="store_true")
    parser.add_argument("--rate", type=float, default=6, help="entries per second with --live")
    args = parser.parse_args()
    args.folder.mkdir(parents=True, exist_ok=True)
    if args.live:
        try:
            live(args.folder / "shop-live.log", args.rate)
        except KeyboardInterrupt:
            return
    for release, entries in zip((41, 42), days(args.entries)):
        write(args.folder / f"shop-release-{release}.log", entries)


if __name__ == "__main__":
    main()
