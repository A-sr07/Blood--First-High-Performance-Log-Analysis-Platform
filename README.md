# LogForge

Finds out what went wrong in a log: which errors, how often, since when, and in which service. LogForge analyses, searches and follows text, JSON and CSV logs from the command line, keeps them in a database, and shows them in a dashboard on your own computer.

It is written in [Blood](https://github.com/anomalyco/blood), a young systems language: the engine, the database access, the HTTP server and the command line. The dashboard is plain HTML, CSS and JavaScript inside the same program.

[![CI](https://github.com/a-sr07/blood-first-high-performance-log-analysis-platform/actions/workflows/ci.yml/badge.svg)](https://github.com/a-sr07/blood-first-high-performance-log-analysis-platform/actions/workflows/ci.yml)

![A tour of the dashboard: the overview, the search, a group of errors and the live view](docs/images/demo.gif)

> **This is an experimental portfolio release.** Blood is pre-alpha, and nobody outside the project has reviewed LogForge. Don't use it for production logs, and don't make its server reachable from a network. [SECURITY.md](SECURITY.md) lists what it protects and what it does not.

## Features

- **Reads what is there.** Text logs in the usual layouts, JSON lines and CSV, mixed and packed with gzip. Broken lines are counted and kept, never dropped in silence.
- **Finds the errors that matter.** Errors that differ only in numbers and names form one group, with a category, a trend and the time between them. Sudden bursts are reported.
- **Searches and filters** by text, word, regular expression, severity, service, file, request, date and time of day.
- **Follows growing logs**, through rotation, truncation and restarts.
- **Keeps a history** in one SQLite file. An import that was interrupted goes on where it stopped, and nothing is stored twice.
- **Hides passwords and tokens** before anything is stored.
- **Compares** two logs or two days: which errors are new, more frequent or gone.
- **Exports** JSON, JSON Lines, CSV, text and an HTML report in one file.
- **Handles large files** on several threads in a memory that does not grow with them.
- **Offers a dashboard and an HTTP API** with live events, on this computer only.

## Quick start

On Ubuntu 24.04 or another Linux with an x86-64 processor:

```sh
sudo apt-get update && sudo apt-get install -y clang git curl
git clone https://github.com/a-sr07/blood-first-high-performance-log-analysis-platform.git logforge
cd logforge
tools/install_blood.sh                      # Blood 0.0.26, checked against its checksum
export PATH="$HOME/.blood/bin:$PATH"
mkdir -p build
blood build logforge.main --lto thin -o build/logforge
./build/logforge analyze samples/app.log samples/service.ndjson
```

To use it from any folder: `install -Dm755 build/logforge ~/.local/bin/logforge`. The program needs no other files. [DEVELOPMENT.md](DEVELOPMENT.md) covers other systems and what can go wrong.

## On the command line

```sh
logforge analyze app.log app.log.1 app.log.2.gz    # errors, unusual periods, services, activity
logforge search "timed out" app.log --level ERROR
logforge filter app.log --service billing --from 2026-01-02 --to 2026-01-03
logforge export app.log --format html --output report.html
logforge compare yesterday.log today.log
logforge watch app.log --level WARN                # new entries as they arrive, and bursts of errors
```

Part of what `logforge analyze samples/app.log` prints:

```text
13 entries, 7 errors (53.8%), 1 warning
2026-01-02 08:00:00 to 2026-01-02 08:02:09 UTC

Most frequent errors (4 of 4 groups)
  Errors  Trend   Every  Category        Message
       3  steady  1.2 s  database        Database connection failed for user <n>
       2  steady      -  authentication  HTTP 401 for client <ip>: invalid token
       1  steady      -  crash           NullPointerException while charging order <n>
       1  -           -  other           This entry has no timestamp

Services (3 of 3)
  Entries  Errors  Error rate  Service
        5       3       60.0%  api
        4       2       50.0%  auth
        2       1       50.0%  billing

Notes
  1 entry repeated an earlier one exactly.
  1 entry had no readable timestamp and is missing from activity, trends and anomalies.
```

With a database, the logs may disappear and the answers stay:

```sh
logforge import app.log                            # without passwords and tokens
logforge search "timed out" --stored
logforge groups                                    # errors over everything stored
```

`logforge help COMMAND` lists every option. The [command line guide](docs/CLI.md) explains formats, filters and exit codes, and the [database guide](docs/DATABASE.md) explains importing, retention and backup.

## The dashboard

```sh
logforge serve --watch app.log
```

Then open `http://127.0.0.1:8471/`. Nothing is loaded from the internet, and every number is counted by the engine in Blood.

| | |
|---|---|
| ![Explorer: search, filters, and one entry in full](docs/images/explorer.png) **Explorer.** Search, filter and export entries | ![Errors: one group of similar errors with its own chart](docs/images/errors.png) **Errors.** Similar errors in groups, with trends and bursts |
| ![Live: counters and the newest entries](docs/images/live.png) **Live.** New entries, counters and watched files | ![Comparison of two datasets before and after a release](docs/images/comparison.png) **Reports.** Saved analyses, and two logs compared |
| ![Datasets: uploads and what is stored](docs/images/datasets.png) **Datasets.** Uploads, imports and deletion | <img src="docs/images/phone-overview.png" width="190" alt="Overview on a phone"> <img src="docs/images/phone-explorer.png" width="190" alt="Explorer on a phone"> **Phones** have the same pages |

The logs in these pictures are invented. The [dashboard guide](docs/DASHBOARD.md) explains the pages.

## The HTTP API

The same server answers programs. Every address, parameter and error is in the [API guide](docs/API.md), and `/api/openapi.json` describes them for machines.

```sh
curl --data-binary @app.log 'http://127.0.0.1:8471/api/logs/upload?name=app.log'
curl 'http://127.0.0.1:8471/api/logs/search?q=timed%20out&level=ERROR&limit=20'
curl 'http://127.0.0.1:8471/api/stats?service=billing'
curl -N http://127.0.0.1:8471/api/stream            # live events
```

## Supported formats

| Format | Recognised |
|---|---|
| Text | ISO 8601 and RFC 3339 timestamps, Apache and nginx access and error logs, syslog (RFC 3164 and 5424), Python, Log4j and Spring Boot layouts, `key=value` lines, epoch times, stack traces over several lines |
| JSON | One object in each line, with the field names of common logging libraries. Others can be named with `--field` |
| CSV | Comma, semicolon, tab or pipe, with a header |
| Packed | gzip, for any of these |

UTF-8 only. An entry that fits no format is kept as text and counted as malformed. [Using the engine](docs/ENGINE.md#formats) has the details, and `samples/` has a small invented log in each format.

## Configuration

LogForge has no configuration file. Options are given on the command line, and these come from the environment:

| Setting | Meaning | Default |
|---|---|---|
| `LOGFORGE_DB` or `--db FILE` | The database | `logforge/logforge.db` in `$XDG_DATA_HOME` or `~/.local/share` |
| `NO_COLOR` or `--color never` | No colour | Colour on a terminal only |
| `serve --port N` | Port of the server, always on `127.0.0.1` | 8471 |
| `serve --max-upload MB` | Largest upload | 100 |
| `serve --import-dir DIR` | The folder from which the dashboard may import | None, so only uploads |
| `db retention --days N` | Delete older entries after each import. Kept in the database | Nothing is deleted |

## Architecture

```mermaid
flowchart LR
    files[Log files, gzip, stdin] --> ingest
    subgraph logforge [One program, written in Blood]
        cli[cli<br>commands, output] --> ingest[ingest<br>reading, threads, following]
        cli --> server[server<br>HTTP API, live events]
        server --> web[web<br>pages of the dashboard]
        server --> store
        cli --> store[store<br>import, history, search]
        ingest --> engine[engine<br>parsing, search, grouping, statistics]
        store --> ingest
        store --> engine
    end
    store --> db[(SQLite file)]
    browser[Browser or program] <--> server
```

The engine may not touch files, the network or the clock, and the compiler enforces that. The commands and the server call the same functions, so both give the same answer. [ARCHITECTURE.md](ARCHITECTURE.md) explains the decisions.

| Part | Technology |
|---|---|
| Engine, command line, server, database access | Blood 0.0.26 with its own packages `sql`, `sql.sqlite`, `http`, `regex`, `csv`, `html` and `ratelimit` |
| Database | One SQLite file, optionally with a full-text index |
| Dashboard | HTML, CSS and JavaScript modules without a framework or a build step; Chart.js 4.6.3 for the charts |
| Tests | Blood's own test runner, a shell script for the built program, Playwright for the browser |
| Benchmarks | Python 3 with its standard library, only to compare |

## Benchmarks

The same work in LogForge and in an optimised Python program, on the same files and the same computer (4 virtual processors, 30 December 2026). Both printed the same results in every run.

| 1 million text entries, 83 MB | LogForge | Python 3.13 | |
|---|---|---|---|
| Parse | 0.26 s, 3.9 million entries/s | 1.38 s | 5.3 times as fast |
| Filter | 0.28 s | 1.26 s | 4.5 times |
| Search | 0.31 s | 1.39 s | 4.5 times |
| Aggregate, one thread | 0.60 s, 40 MB of memory | 5.22 s, 93 MB | 8.7 times |
| Aggregate, four threads or processes | 0.25 s, 66 MB | 1.76 s, 278 MB | 7.1 times |

10 million entries (827 MB) were aggregated in 2.0 seconds on four threads. [The benchmarks](docs/BENCHMARKS.md) have all sizes and formats, the method, its limits, the raw measurements and the scripts to repeat them.

## Testing

```sh
blood check && blood lint && blood test     # types, ownership, style and all tests in Blood
tests/end_to_end.sh                         # the built program: signals, full disks, killed imports, the server
python3 tests/browser_test.py               # the dashboard in Chromium; needs Playwright
```

For this version, 331 Blood tests, 66 checks of the built program and 20 browser tests passed. [DEVELOPMENT.md](DEVELOPMENT.md) has every command with its expected result, and [the release report](docs/RELEASE_REPORT.md) has what was run and found for this version. GitHub Actions repeats it for every change.

## Known limitations

- Blood is pre-alpha. A mistake in it or in LogForge can end the program. The database survives that, but keep your original logs.
- Built and tested on Linux with an x86-64 processor only. The dashboard was tested in Chromium only.
- The server has no accounts and no encryption. Every user of the same computer can open it while it runs.
- Redaction finds secrets by their name or shape and [misses others](docs/DATABASE.md#secrets).
- Service names in text logs are found by their position, so an unusual layout can name the wrong word.
- The errors of a killed process stay in a session marked `running`.
- UTF-16, JSON objects over several lines, and packings other than gzip are not read.
- Unusual periods are found by plain statistics, which know neither weekends nor nights.

## Roadmap

1. Tests on ARM, macOS and in Firefox and Safari.
2. Follow whole folders, and packed logs beside the current one.
3. Own layouts for text logs, given as a pattern.
4. Alerts: run a command when a burst begins.
5. A server for several people, but only with audited TLS and a reviewed login.

## Repository

| Path | Contents |
|---|---|
| `engine/`, `ingest/`, `store/`, `server/`, `web/`, `cli/` | The program, as in the diagram |
| `bench/` | Developer tool in Blood: invented logs, measurements, packing of the dashboard |
| `benchmarks/` | The comparison with Python: scripts and raw measurements |
| `samples/` | Small invented logs in every format |
| `tests/` | Tests of the built program and of the dashboard, a generator of invented logs, and `capabilities/`, which shows what Blood's packages can do |
| `examples/fundamentals/` | Tested Blood examples, one topic in each file |
| `tools/` | Installs the pinned compiler |
| `docs/` | The guides below |

| Guide | For |
|---|---|
| [Command line](docs/CLI.md), [dashboard](docs/DASHBOARD.md), [database](docs/DATABASE.md), [HTTP API](docs/API.md) | Using LogForge |
| [Architecture](ARCHITECTURE.md), [engine](docs/ENGINE.md), [development](DEVELOPMENT.md), [contributing](CONTRIBUTING.md) | Changing it |
| [Benchmarks](docs/BENCHMARKS.md), [security](SECURITY.md), [release report](docs/RELEASE_REPORT.md), [changelog](CHANGELOG.md) | Judging it |
| [Blood compatibility](docs/BLOOD_COMPATIBILITY.md), [Blood fundamentals](docs/BLOOD_FUNDAMENTALS.md), [progress record](docs/PROGRESS.md) | How it was built |

## License

[MIT](LICENSE). The program contains Blood's standard library and packages (MIT), Chart.js (MIT) and the fonts Hanken Grotesk and Geist Mono (SIL Open Font License); [their licences](web/assets/licenses.txt) come with the dashboard.
