#!/usr/bin/env python3
"""Compares LogForge with the same log processing in Python, and keeps every measurement.

    python3 benchmarks/run.py                      all of it, about half an hour and 4 GB of disk
    python3 benchmarks/run.py --sizes 10000        only small logs, for a first look
    python3 benchmarks/run.py --report             print the tables from the kept measurements

Both programs read the same files, one after the other in turns, on an otherwise idle computer. Before
each group of runs both read the file once, so that it is in the memory of the operating system. Those
runs are kept as well, marked as warm-up, and are not part of the summary. Time and memory are those of
the whole process as the operating system counts them, from start to exit, with the start of Python.

The run fails if the two programs do not print the same.
"""
import argparse
import csv
import ctypes
import datetime
import hashlib
import json
import os
import platform
import statistics
import subprocess
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
LOGFORGE, BENCH = f'{ROOT}/build/logforge', f'{ROOT}/build/logforge-bench'
SIZES = [10_000, 100_000, 1_000_000, 10_000_000]
FORMATS = {'text': 'log', 'json': 'ndjson', 'csv': 'csv'}
COLUMNS = ['format', 'entries', 'bytes', 'task', 'program', 'jobs', 'run', 'seconds', 'user_seconds', 'system_seconds', 'peak_kb', 'same_output']
TASKS = {
    'parse': lambda f: [BENCH, 'parse', f],
    'filter': lambda f: [LOGFORGE, 'filter', f, '--level', 'ERROR', '--service', 'billing', '-q'],
    'search': lambda f: [LOGFORGE, 'search', 'timed out', f, '-q'],
    'aggregate': lambda f: [LOGFORGE, 'analyze', f, '--json', '-q', '--jobs', '1'],
}


def python(task, path, kind, jobs=1):
    return [sys.executable, f'{HERE}/logbench.py', task, path, '--format', kind, '--jobs', str(jobs)]


LIBC = ctypes.CDLL(None, use_errno=True)
LIBC.ptrace.argtypes = [ctypes.c_long, ctypes.c_long, ctypes.c_void_p, ctypes.c_void_p]
SEIZE, TRACE_EXIT, CONTINUE = 0x4206, 0x40, 7


def finish(pid):
    """Waits for a process. Returns its status, its use of resources and its peak memory in KB.

    The memory that the system reports afterwards is never less than that of this program, from which
    the process was started. So the process is stopped at its very end to read the true value.
    """
    peak = None
    if LIBC.ptrace(SEIZE, pid, None, TRACE_EXIT) == 0:
        _, status = os.waitpid(pid, 0)
        while os.WIFSTOPPED(status):
            if status >> 16:
                with open(f'/proc/{pid}/status') as f:
                    peak = next((int(l.split()[1]) for l in f if l.startswith('VmHWM')), None)
            LIBC.ptrace(CONTINUE, pid, None, None if status >> 16 else os.WSTOPSIG(status))
            if status >> 16:
                break
            _, status = os.waitpid(pid, 0)
    if peak is None:
        sys.exit('the peak memory cannot be read: this needs Linux and the right to trace processes')
    _, status, used = os.wait4(pid, 0)
    return status, used, peak


def measure(command):
    """Runs a command and returns what it used and printed."""
    with tempfile.TemporaryFile(dir='/dev/shm' if os.path.isdir('/dev/shm') else None) as out, tempfile.TemporaryFile() as err:
        start = time.perf_counter()
        p = subprocess.Popen(command, stdout=out, stderr=err, stdin=subprocess.DEVNULL)
        status, used, peak = finish(p.pid)
        seconds = time.perf_counter() - start
        p.returncode = os.waitstatus_to_exitcode(status)
        out.seek(0), err.seek(0)
        said = err.read().decode()
        if p.returncode != 0:
            sys.exit(f'{command} failed: {said}')
        # Several processes add up their memory themselves.
        memory = int(said.split()[1]) if said.startswith('memory ') else peak
        return {'seconds': round(seconds, 5), 'user_seconds': round(used.ru_utime, 5), 'system_seconds': round(used.ru_stime, 5), 'peak_kb': memory}, out.read()


def same(task, ours, theirs):
    """Whether two outputs say the same. The report of LogForge has more in it than that of Python."""
    if task in ('filter', 'search'):
        return ours == theirs
    a, b = json.loads(ours), json.loads(theirs)
    a, b = a.get('report', a), b.get('report', b)

    def equal(x, y):
        if isinstance(y, dict):
            return all(k in x and equal(x[k], y[k]) for k in y)
        if isinstance(y, list):
            return len(x) == len(y) and all(map(equal, x, y))
        return abs(x - y) <= 0.051 if isinstance(y, float) and x is not None else x == y
    return equal(a, b)


def rows_of(path):
    with open(path, newline='') as f:
        return list(csv.DictReader(f))


def machine(args):
    def output(*command):
        try:
            return subprocess.run(command, capture_output=True, text=True, cwd=ROOT).stdout.strip()
        except OSError:
            return ''
    cpu = next((l.split(':')[1].strip() for l in open('/proc/cpuinfo') if l.startswith('model name')), platform.processor())
    memory = next(int(l.split()[1]) for l in open('/proc/meminfo') if l.startswith('MemTotal'))
    return {
        'date': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%d %H:%M UTC'), 'cpu': cpu, 'processors': os.cpu_count(), 'memory_gb': round(memory / 1e6),
        'system': platform.platform(), 'python': platform.python_version(), 'blood': output('blood', '--version').splitlines()[0] if output('blood', '--version') else '',
        'logforge': output(LOGFORGE, '--version'), 'commit': output('git', 'rev-parse', '--short', 'HEAD') + (' with changes' if output('git', 'status', '--porcelain', '--', '*.blood') else ''),
        'load_before': os.getloadavg()[0], 'repetitions': args.runs, 'repetitions_from_10_million': args.long_runs}


def run(args):
    os.makedirs(args.data, exist_ok=True)
    os.makedirs(args.out, exist_ok=True)
    info, rows, digests = machine(args), [], {}
    work = [('text', n) for n in args.sizes] + [(k, args.other_size) for k in args.formats if k != 'text']
    for kind, n in work:
        path = f'{args.data}/{n}.{FORMATS[kind]}'
        if not os.path.exists(path):
            with open(path + '.part', 'wb') as f:
                subprocess.run([BENCH, 'generate', '--entries', str(n), '--format', kind], stdout=f, check=True)
            os.rename(path + '.part', path)
        with open(path, 'rb') as f:
            digests[os.path.basename(path)] = hashlib.file_digest(f, 'sha256').hexdigest()
        size = os.path.getsize(path)
        runs = args.long_runs if n >= 10_000_000 else args.runs
        for task in args.tasks:
            contenders = [('blood', 1, TASKS[task](path)), ('python', 1, python(task, path, kind))]
            if task == 'aggregate' and kind != 'csv' and args.jobs > 1:
                contenders += [('blood', args.jobs, TASKS[task](path)[:-1] + [str(args.jobs)]), ('python', args.jobs, python(task, path, kind, args.jobs))]
            expected = None
            for i in range(runs + 1):
                for program, jobs, command in contenders:
                    used, printed = measure(command)
                    if expected is None:
                        expected = printed
                    ok = same(task, expected, printed)
                    # More than this many different entries are not all remembered, and which ones depends on the parts.
                    if task == 'aggregate' and jobs > 1 and n > 1_000_000 and not ok:
                        ok = same(task, without_duplicates(expected), without_duplicates(printed))
                    if not ok:
                        with open('/tmp/expected', 'wb') as a, open('/tmp/printed', 'wb') as b:
                            a.write(expected), b.write(printed)
                        sys.exit(f'{command} did not print the same as LogForge; see /tmp/expected and /tmp/printed')
                    rows.append({'format': kind, 'entries': n, 'bytes': size, 'task': task, 'program': program, 'jobs': jobs, 'run': 'warm-up' if i == 0 else i, **used, 'same_output': 'yes'})
            done = {(p, j): statistics.median(r['seconds'] for r in rows if (r['format'], r['entries'], r['task'], r['program'], r['jobs']) == (kind, n, task, p, j) and r['run'] != 'warm-up') for p, j, _ in contenders}
            print(f'{kind:5} {n:>10,} {task:10}', '  '.join(f'{p}/{j} {s:.3f} s' for (p, j), s in done.items()), flush=True)
            with open(f'{args.out}/{args.name}.csv', 'w', newline='') as f:
                w = csv.DictWriter(f, COLUMNS, lineterminator='\n')
                w.writeheader()
                w.writerows(rows)
    info['load_after'] = os.getloadavg()[0]
    info['inputs_sha256'] = digests
    with open(f'{args.out}/{args.name}.json', 'w') as f:
        json.dump(info, f, indent=2)
        f.write('\n')


def without_duplicates(text):
    o = json.loads(text)
    o.get('report', o).pop('duplicates', None)
    return json.dumps(o)


def report(args):
    """Prints Markdown tables. Every combination that was measured is in them."""
    rows = [r for r in rows_of(f'{args.out}/{args.name}.csv') if r['run'] != 'warm-up']
    info = json.load(open(f'{args.out}/{args.name}.json'))
    print(f"{info['date']}, {info['cpu']}, {info['processors']} processors, {info['memory_gb']} GB, {info['system']}, {info['blood']}, Python {info['python']}, LogForge commit {info['commit']}\n")
    groups = {}
    for r in rows:
        groups.setdefault((r['format'], int(r['entries']), r['task']), {}).setdefault((int(r['jobs']), r['program']), []).append(r)

    def cell(runs):
        s = [float(r['seconds']) for r in runs]
        return f'{statistics.median(s):.3f} s ({min(s):.3f} to {max(s):.3f})'
    print('| Log | Task | Threads | Blood, median (range) | Python, median (range) | Python / Blood |\n|---|---|---|---|---|---|')
    for (kind, n, task), by in groups.items():
        for jobs in sorted({j for j, _ in by}):
            b, p = by[jobs, 'blood'], by[jobs, 'python']
            ratio = statistics.median(float(r['seconds']) for r in p) / statistics.median(float(r['seconds']) for r in b)
            print(f'| {kind}, {n:,} | {task} | {jobs} | {cell(b)} | {cell(p)} | {ratio:.1f} |')
    print('\n| Log | Task | Threads | Entries/s, Blood | Entries/s, Python | MB/s, Blood | MB/s, Python | CPU, Blood | CPU, Python | Peak memory, Blood | Peak memory, Python |\n|---|---|---|---|---|---|---|---|---|---|---|')
    for (kind, n, task), by in groups.items():
        for jobs in sorted({j for j, _ in by}):
            out = []
            for f in (lambda s, c, m, z: f'{n / s:,.0f}', lambda s, c, m, z: f'{z / s / 1e6:,.0f}', lambda s, c, m, z: f'{c / s:.0%}', lambda s, c, m, z: f'{m / 1024:,.0f} MB'):
                for program in ('blood', 'python'):
                    runs = by[jobs, program]
                    middle = [statistics.median(v) for v in zip(*[(float(r['seconds']), float(r['user_seconds']) + float(r['system_seconds']), float(r['peak_kb'])) for r in runs])]
                    out.append(f(*middle, int(runs[0]['bytes'])))
            print(f'| {kind}, {n:,} | {task} | {jobs} | {" | ".join(out)} |')


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--sizes', type=int, nargs='*', default=SIZES, help='entries in the text logs')
    p.add_argument('--formats', nargs='*', default=list(FORMATS), choices=FORMATS)
    p.add_argument('--other-size', type=int, default=1_000_000, help='entries in the JSON and CSV logs')
    p.add_argument('--tasks', nargs='*', default=list(TASKS), choices=TASKS)
    p.add_argument('--runs', type=int, default=5)
    p.add_argument('--long-runs', type=int, default=3, help='runs for 10 million entries')
    p.add_argument('--jobs', type=int, default=os.cpu_count(), help='threads of LogForge and processes of Python in the second measurement of aggregate')
    p.add_argument('--data', default=f'{tempfile.gettempdir()}/logforge-benchmark', help='where the invented logs are kept')
    p.add_argument('--out', default=f'{HERE}/results')
    p.add_argument('--name', default='comparison')
    p.add_argument('--report', action='store_true')
    args = p.parse_args()
    if not args.report:
        for program in (LOGFORGE, BENCH):
            if not os.path.exists(program):
                sys.exit(f'{program} is missing; see "Building" in DEVELOPMENT.md')
        run(args)
    report(args)


if __name__ == '__main__':
    main()
