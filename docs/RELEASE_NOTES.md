# LogForge 1.0.0-experimental

The first release of LogForge, a log analysis program written in Blood. **It is an experimental portfolio release and not ready for production**, because Blood is pre-alpha, its cryptography is unaudited, and nobody outside the project has reviewed LogForge.

## What it does

- Analyses, searches, filters, compares, follows and exports text, JSON and CSV logs, also packed with gzip.
- Groups errors that differ only in numbers and names, and reports sudden bursts.
- Keeps a history in one SQLite file, without passwords and tokens.
- Shows all of it in a dashboard in the browser, and offers it to programs over HTTP, on this computer only.

On four processors it analysed 10 million entries (827 MB) in 2.0 seconds. On one thread it was 4 to 9 times as fast as an optimised Python program with the same results, for a million entries or more; see [the benchmarks](https://github.com/a-sr07/blood-first-high-performance-log-analysis-platform/blob/main/docs/BENCHMARKS.md).

## Install

You need Linux on an x86-64 processor with AVX2, and glibc 2.38 or newer, such as Ubuntu 24.04.

```sh
sha256sum --check logforge-1.0.0-experimental-linux-x86_64.tar.gz.sha256
tar -xzf logforge-1.0.0-experimental-linux-x86_64.tar.gz
install -Dm755 logforge-1.0.0-experimental-linux-x86_64/logforge ~/.local/bin/logforge
logforge analyze app.log
```

To build it yourself, see the [quick start](https://github.com/a-sr07/blood-first-high-performance-log-analysis-platform#quick-start).

## Before you rely on it

- Keep your original logs. The database is Blood's own SQLite implementation.
- The server has no accounts and no encryption. Don't make it reachable from a network, and don't run it on a computer you share.
- Redaction can miss a secret. Check a report before you share it.
- Only Linux on x86-64 and only Chromium were tested.

[SECURITY.md](https://github.com/a-sr07/blood-first-high-performance-log-analysis-platform/blob/main/SECURITY.md) and the [release report](https://github.com/a-sr07/blood-first-high-performance-log-analysis-platform/blob/main/docs/RELEASE_REPORT.md) have the details.
