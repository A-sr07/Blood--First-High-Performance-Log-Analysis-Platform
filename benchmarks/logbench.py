#!/usr/bin/env python3
"""The same log processing as LogForge, in Python, for comparing speed and memory. Nothing else uses it.

It does the steps of LogForge in the same order and prints the same results, which run.py checks. Each
step uses what a Python programmer would use: str.split, json, csv, re, datetime, dict and set, most of
which run C code. It knows the layout of the invented logs of `logforge-bench generate`, while LogForge
finds out the layout of each line, so Python has less to do.

    logbench.py parse     FILE   read every entry, print counts and sums that prove it
    logbench.py filter    FILE   print entries with ERROR or above of the service billing, as written
    logbench.py search    FILE   print entries with "timed out" in any letter case, as written
    logbench.py aggregate FILE   print a report: severities, services, error groups, timeline, duplicates
"""
import argparse
import csv
import json
import multiprocessing
import os
import re
import resource
import sys
from datetime import datetime, timezone

RANK = {'TRACE': 1, 'DEBUG': 2, 'INFO': 3, 'NOTICE': 4, 'WARN': 5, 'ERROR': 6, 'FATAL': 7}
ERROR, WARN = 6, 5

# The limits of logforge.engine.analyze.
LENGTHS = (1, 5, 10, 30, 60, 300, 600, 1800, 3600, 21600, 86400, 604800, 2419200, 31449600)
MAX_STEPS, MAX_CELLS, MAX_DISTINCT = 1000, 200_000, 1_048_576
TOP = 10

# ---------------------------------------------------------------- reading
# Each reader yields (raw text, milliseconds since 1970, rank, service, request id, message, line).


def milliseconds(text, parse=datetime.fromisoformat):
    return round(parse(text).timestamp() * 1000)


def read_text(lines):
    entry = None
    for number, line in enumerate(lines, 1):
        if line[0] == ' ':
            # Lines that are indented, such as a stack trace, belong to the entry before them.
            entry[0] += line
            entry[5] += '\n' + line[:-1]
            continue
        if entry:
            yield entry
        time, level, service, request, message = line.split(' ', 4)
        entry = [line, milliseconds(time), RANK[level], service[1:-1], request[1:-1], message[:-1], number]
    if entry:
        yield entry


def read_json(lines, loads=json.loads):
    for number, line in enumerate(lines, 1):
        o = loads(line)
        yield line, milliseconds(o['timestamp']), RANK[o['level']], o['service'], o['request_id'], o['message'], number


def read_csv(lines):
    raw = []

    def remember():
        for line in lines:
            raw.append(line)
            yield line
    number = 1
    rows = csv.reader(remember())
    next(rows)
    raw.clear()
    for time, level, service, request, message in rows:
        number += 1
        yield ''.join(raw), milliseconds(time), RANK[level], service, request, message, number
        raw.clear()


READERS = {'text': read_text, 'json': read_json, 'csv': read_csv}


def open_log(path):
    return open(path, encoding='utf-8', errors='replace', newline='\n')


# ---------------------------------------------------------------- the four tasks


def parse(entries):
    count = time = message = service = request = 0
    levels = [0] * 8
    for _, ms, rank, s, r, m, _ in entries:
        count += 1
        time += ms
        levels[rank] += 1
        message += len(m)
        service += len(s)
        request += len(r)
    return {'entries': count, 'milliseconds': time % 2**64, 'message_bytes': message, 'service_bytes': service, 'request_bytes': request, 'levels': levels}


def keep_errors(entries, write):
    for e in entries:
        if e[2] >= ERROR and e[3] == 'billing':
            write(e[0])


def search(entries, write, words='timed out'):
    for e in entries:
        if words in e[0].lower():
            write(e[0])


QUOTED = re.compile(r"""(?<![A-Za-z0-9])(?:"[^"\n]{0,198}"|'[^'\n]{0,198}')(?![A-Za-z0-9])""")
URL = re.compile(r"""[A-Za-z]+://[^\s"'),]+""")
EMAIL = re.compile(r"""[^\s"'(\[=:,@]+@[A-Za-z0-9]+(?:[.-][A-Za-z0-9]+)*""")
UUID = re.compile(r'[0-9A-Fa-f]{8}(?:-[0-9A-Fa-f]{4}){3}-[0-9A-Fa-f]{12}(?![A-Za-z0-9])')
IDENTIFIER = re.compile(r'\b(?:0[xX][0-9A-Fa-f]+|(?=[0-9]*[A-Fa-f])(?=[A-Fa-f]*[0-9])[0-9A-Fa-f]{8,})\b')
ADDRESS = re.compile(r'\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\b')
NUMBER = re.compile(r'\d+(?:\.\d+)?')
KEPT = {'http', 'status', 'code', 'errno', 'error', 'signal', 'sqlstate', 'exit'}


def number(m):
    """A number says which error it is after a word such as HTTP, and is a value everywhere else."""
    text, at = m.string, m.start()
    if at and text[at - 1] == ' ' and text[:at - 1].rpartition(' ')[2].lower() in KEPT:
        return m[0]
    return '<n>'


def template(message):
    """The first line of a message with its values replaced, so that similar messages become the same.

    Most patterns are only tried when a character that they need is there, which makes this about
    twice as fast as one pattern for everything.
    """
    text = message.partition('\n')[0]
    if '"' in text or "'" in text:
        text = QUOTED.sub('<text>', text)
    if '://' in text:
        text = URL.sub('<url>', text)
    if '@' in text:
        text = EMAIL.sub('<email>', text)
    if text.count('-') >= 4:
        text = UUID.sub('<id>', text)
    if text.count('.') >= 3:
        text = ADDRESS.sub('<ip>', text)
    text = NUMBER.sub(number, IDENTIFIER.sub('<id>', text))
    return ' '.join(text.split())[:512]


def longer(length):
    for l in LENGTHS:
        if l > length and l % length == 0:
            return l
    return length * 2


class Group:
    __slots__ = ('example', 'line', 'rank', 'entries', 'errors', 'warnings', 'first', 'last', 'series')

    def __init__(self, example, line, rank):
        self.example, self.line, self.rank = example, line, rank
        self.entries = self.errors = self.warnings = 0
        self.first = self.last = None
        self.series = {}

    def join(self, o):
        self.rank = max(self.rank, o.rank)
        self.entries += o.entries
        self.errors += o.errors
        self.warnings += o.warnings
        self.first, self.last = min(self.first, o.first), max(self.last, o.last)
        for step, n in o.series.items():
            self.series[step] = self.series.get(step, 0) + n


def shorten(steps, length):
    out = {}
    for step, n in steps.items():
        at = step - step % length
        if isinstance(n, list):
            old = out.setdefault(at, [0, 0, 0])
            for i in range(3):
                old[i] += n[i]
        else:
            out[at] = out.get(at, 0) + n
    return out


class Analysis:
    def __init__(self):
        self.levels = [0] * 8
        self.services, self.groups, self.steps, self.seen = {}, {}, {}, set()
        self.interval = self.series_interval = 1
        self.cells = self.duplicates = self.lines = 0
        self.first = self.last = None

    def add(self, entries):
        levels, services, groups, seen = self.levels, self.services, self.groups, self.seen
        first, last = self.first, self.last
        for raw, ms, rank, service, _, message, line in entries:
            levels[rank] += 1
            error, warning = rank >= ERROR, rank == WARN
            if first is None:
                first = last = ms
            elif ms < first:
                first = ms
            elif ms > last:
                last = ms
            second = ms // 1000

            counts = self.steps.get(second - second % self.interval)
            if counts is None:
                counts = self.steps[second - second % self.interval] = [0, 0, 0]
                if len(self.steps) > MAX_STEPS:
                    self.limit_steps()
                    counts = self.steps[second - second % self.interval]
            counts[0] += 1
            counts[1] += error
            counts[2] += warning

            counts = services.get(service)
            if counts is None:
                counts = services[service] = [0, 0, 0]
            counts[0] += 1
            counts[1] += error
            counts[2] += warning

            # Python's hash of a text is SipHash-1-3, as in LogForge.
            h = hash(raw)
            if h in seen:
                self.duplicates += 1
            elif len(seen) < MAX_DISTINCT:
                seen.add(h)

            name = template(message)
            g = groups.get(name)
            if g is None:
                g = groups[name] = Group(message.partition('\n')[0], line, rank)
            if rank > g.rank:
                g.rank = rank
            g.entries += 1
            if g.first is None:
                g.first = g.last = ms
            elif ms < g.first:
                g.first = ms
            elif ms > g.last:
                g.last = ms
            if error:
                g.errors += 1
                step = second - second % self.series_interval
                n = g.series.get(step)
                if n is None:
                    g.series[step] = 1
                    self.cells += 1
                    if len(g.series) > MAX_STEPS or self.cells > MAX_CELLS:
                        self.limit_series()
                else:
                    g.series[step] = n + 1
            elif warning:
                g.warnings += 1
        self.first, self.last = first, last

    def limit_steps(self):
        while len(self.steps) > MAX_STEPS:
            self.interval = longer(self.interval)
            self.steps = shorten(self.steps, self.interval)

    def limit_series(self):
        while self.series_interval < LENGTHS[-1] and (self.cells > MAX_CELLS or any(len(g.series) > MAX_STEPS for g in self.groups.values())):
            self.series_interval = longer(self.series_interval)
            for g in self.groups.values():
                g.series = shorten(g.series, self.series_interval)
            self.cells = sum(len(g.series) for g in self.groups.values())

    def merge(self, o):
        """Adds what was found in a later part of the file."""
        self.levels = [a + b for a, b in zip(self.levels, o.levels)]
        if o.first is not None:
            self.first = o.first if self.first is None else min(self.first, o.first)
            self.last = o.last if self.last is None else max(self.last, o.last)
        for name, n in o.services.items():
            old = self.services.setdefault(name, [0, 0, 0])
            for i in range(3):
                old[i] += n[i]
        for h in o.seen:
            if h in self.seen:
                self.duplicates += 1
            elif len(self.seen) < MAX_DISTINCT:
                self.seen.add(h)
        self.duplicates += o.duplicates
        self.interval = max(self.interval, o.interval)
        self.steps = shorten(self.steps, self.interval)
        for step, n in shorten(o.steps, self.interval).items():
            old = self.steps.setdefault(step, [0, 0, 0])
            for i in range(3):
                old[i] += n[i]
        self.limit_steps()
        self.series_interval = max(self.series_interval, o.series_interval)
        for g in (*self.groups.values(), *o.groups.values()):
            g.series = shorten(g.series, self.series_interval)
        for name, g in o.groups.items():
            g.line += self.lines
            if name in self.groups:
                self.groups[name].join(g)
            else:
                self.groups[name] = g
        self.cells = sum(len(g.series) for g in self.groups.values())
        self.limit_series()
        self.lines += o.lines

    def report(self):
        names = {rank: name for name, rank in RANK.items()} | {0: 'UNKNOWN'}
        entries, errors, warnings = sum(self.levels), sum(self.levels[ERROR:]), self.levels[WARN]
        first, last = self.first // 1000, self.last // 1000
        middle = first + (last - first + 1) // 2 if self.last > self.first else None

        def group(name, g):
            halves = [0, 0]
            if middle is not None:
                for step, n in g.series.items():
                    halves[step >= middle] += n
            dated = sum(g.series.values())
            return {
                'template': name, 'severity': names[g.rank], 'entries': g.entries, 'errors': g.errors, 'warnings': g.warnings, 'first': moment(g.first), 'last': moment(g.last),
                'every_seconds': round((g.last - g.first) / 1000 / (dated - 1), 1) if dated >= 3 else None,
                'errors_first_half': halves[0], 'errors_second_half': halves[1], 'example': g.example, 'line': g.line}
        words = {}
        for name, g in self.groups.items():
            for word in {w.lower() for w in re.findall(r"[A-Za-z0-9_]{3,}", re.sub(r'<[^>]*>', ' ', name))} - STOP_WORDS:
                words[word] = words.get(word, 0) + g.entries
        by_errors = sorted((-g.errors, name) for name, g in self.groups.items() if g.errors)
        by_entries = sorted((-g.entries, name) for name, g in self.groups.items())
        return {
            'entries': entries, 'errors': errors, 'warnings': warnings, 'error_rate': errors / entries if entries else 0,
            'severities': [{'severity': names[r], 'entries': self.levels[r]} for r in range(7, -1, -1)],
            'first_event': moment(self.first), 'last_event': moment(self.last), 'service_count': len(self.services),
            'services': [{'service': s, 'entries': n[0], 'errors': n[1], 'warnings': n[2]} for s, n in sorted(self.services.items(), key=lambda x: (-x[1][0], x[0]))[:TOP]],
            'error_group_count': len(by_errors), 'error_groups': [group(name, self.groups[name]) for _, name in by_errors[:TOP]],
            'message_group_count': len(self.groups), 'message_groups': [group(name, self.groups[name]) for _, name in by_entries[:TOP]],
            'keywords': [{'keyword': w, 'entries': n} for w, n in sorted(words.items(), key=lambda x: (-x[1], x[0]))[:TOP]],
            'interval_seconds': self.interval, 'timeline': [{'start': moment(s * 1000), 'entries': n[0], 'errors': n[1], 'warnings': n[2]} for s, n in sorted(self.steps.items())],
            'duplicates': self.duplicates}


STOP_WORDS = set('the and for from with was not are has had have that this but into onto than then its his her our you your all any can did does will been were when while after before over per via out'.split())


def moment(ms):
    text = datetime.fromtimestamp(ms // 1000, timezone.utc).strftime('%Y-%m-%dT%H:%M:%S')
    return f'{text}.{ms % 1000:03}'.rstrip('0') + 'Z' if ms % 1000 else f'{text}Z'


# ---------------------------------------------------------------- several processes


class Part:
    """The lines of a file between two offsets."""

    def __init__(self, path, start, end):
        self.file, self.left, self.count = open(path, 'rb', buffering=1 << 20), end - start, 0
        self.file.seek(start)

    def __iter__(self):
        for line in self.file:
            self.left -= len(line)
            self.count += 1
            yield line.decode('utf-8', 'replace')
            if self.left <= 0:
                return


def cut(path, jobs):
    """Offsets where entries begin, for parts of about equal size."""
    size, cuts = os.path.getsize(path), [0]
    with open(path, 'rb') as f:
        for i in range(1, jobs):
            f.seek(size * i // jobs)
            f.readline()
            at = f.tell()
            while (line := f.readline())[:1] == b' ':
                at += len(line)
            cuts.append(at)
    return [(a, b) for a, b in zip(cuts, cuts[1:] + [size]) if b > a]


def work(job):
    path, kind, start, end = job
    part, a = Part(path, start, end), Analysis()
    a.add(READERS[kind](part))
    a.lines = part.count
    return a, resource.getrusage(resource.RUSAGE_SELF).ru_maxrss


def aggregate(path, kind, jobs):
    if jobs == 1 or kind == 'csv':
        a = Analysis()
        with open_log(path) as f:
            a.add(READERS[kind](f))
        return a.report()
    whole, memory = Analysis(), 0
    # The hashes of texts must agree between the processes, which they do after a fork.
    with multiprocessing.get_context('fork').Pool(jobs) as pool:
        for a, used in pool.imap(work, [(path, kind, start, end) for start, end in cut(path, jobs)]):
            memory += used
            whole.merge(a)
    # What the system counts for a process leaves out the memory of the others.
    print('memory', memory + resource.getrusage(resource.RUSAGE_SELF).ru_maxrss, file=sys.stderr)
    return whole.report()


def main():
    p = argparse.ArgumentParser(description='Log processing in Python, to compare with LogForge.')
    p.add_argument('task', choices=['parse', 'filter', 'search', 'aggregate'])
    p.add_argument('file')
    p.add_argument('--format', choices=READERS, default='text')
    p.add_argument('--jobs', type=int, default=1, help='processes, for aggregate')
    a = p.parse_args()
    if a.task == 'aggregate':
        print(json.dumps(aggregate(a.file, a.format, a.jobs)))
        return
    with open_log(a.file) as f, open(1, 'w', encoding='utf-8', newline='\n', buffering=1 << 18, closefd=False) as out:
        entries = READERS[a.format](f)
        if a.task == 'parse':
            print(json.dumps(parse(entries)), file=out)
        elif a.task == 'filter':
            keep_errors(entries, out.write)
        else:
            search(entries, out.write)


if __name__ == '__main__':
    main()
