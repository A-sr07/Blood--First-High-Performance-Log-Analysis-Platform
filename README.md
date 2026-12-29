# LogForge

A log analysis, processing and monitoring platform written in [Blood](https://github.com/anomalyco/blood). A command line, an HTTP server and a browser dashboard share one processing engine.

![The dashboard with one day of an invented shop: counts, entries over time with a burst of errors, and the most frequent errors](docs/images/overview.png)

**Status: Phase 6 of 7, the dashboard.** `logforge` analyses, searches, filters, exports, compares and follows text, JSON and CSV logs. It reads large files on several threads with bounded memory, and can keep entries in an SQLite database to search and compare them later. `logforge serve` shows the database in a browser on the same computer, and offers it to programs. The last phase is testing and hardening for a release.

> Blood is pre-alpha and can change without backward compatibility. LogForge is experimental software. Don't use it for production logs.

## Try it

[Install Blood 0.0.26](DEVELOPMENT.md#install-blood), then run this in the repository:

```sh
mkdir -p build
blood build logforge.main -o build/logforge
./build/logforge analyze samples/app.log samples/service.ndjson
```

| Command | Result |
|---|---|
| `logforge analyze app.log` | Errors, unusual periods, services and activity |
| `logforge search "timed out" app.log` | Entries that contain a text |
| `logforge filter --level ERROR app.log` | Entries that pass the filters |
| `logforge stats app.log` | Counts by severity, service and time |
| `logforge export --format html -o report.html app.log` | A report as JSON, CSV, text or HTML |
| `logforge watch app.log` | New entries as they arrive, and bursts of errors |
| `logforge compare old.log new.log` | Errors that are new, changed or gone |
| `logforge import app.log` | Entries stored in the database, without passwords and tokens |
| `logforge search "timed out" --stored` | The same search in everything stored |
| `logforge serve --watch app.log` | The dashboard at `http://127.0.0.1:8471/`, with new entries as they arrive |
| `logforge help analyze` | Every option of a command |

To use it from any folder, copy it to one on your `PATH`: `install -Dm755 build/logforge ~/.local/bin/logforge`.

The [command line guide](docs/CLI.md) explains options, formats and exit codes. On four processors LogForge analysed an invented log of 10 million entries (827 MB) in 2.1 seconds; see [benchmarks](docs/BENCHMARKS.md).

## The dashboard

`logforge serve` needs nothing beside it: the pages are a part of the program, and they load nothing from the internet. Every number in them is counted by the engine in Blood.

| | |
|---|---|
| ![Explorer: search, filters, and one entry in full](docs/images/explorer.png) **Explorer.** Search, filter and export entries | ![Errors: one group of similar errors with its own chart](docs/images/errors.png) **Errors.** Similar errors in groups, with trends and bursts |
| ![Live: counters and the newest entries](docs/images/live.png) **Live.** New entries, counters and watched files | ![Comparison of two datasets before and after a release](docs/images/comparison.png) **Reports.** Saved analyses, and two logs compared |
| ![Datasets: uploads and what is stored](docs/images/datasets.png) **Datasets.** Uploads, imports and deletion | <img src="docs/images/phone-overview.png" width="190" alt="Overview on a phone"> <img src="docs/images/phone-explorer.png" width="190" alt="Explorer on a phone"> **Phones** have the same pages |

The logs in these pictures are invented by `tests/demo_logs.py`. The [dashboard guide](docs/DASHBOARD.md) explains the pages.

## Safety

`--redact` hides passwords and tokens in output, and what goes into the database is always redacted unless you say otherwise. The rules can miss a secret, so check a report before you share it.

The server has no accounts and no encryption, so it listens on this computer only. Don't make it reachable from a network; the [API guide](docs/API.md#security) says why, and what that would need.

## Repository

| Path | Contents |
|---|---|
| `engine/` | Parsing, search, filters, grouping, statistics, anomalies, reports and export. Performs no I/O |
| `ingest/` | Reads log files, on several threads or as they grow, and passes them to the engine |
| `store/` | The SQLite database: import, history, text index, retention and backup |
| `server/` | The HTTP server: REST API, uploads and live events |
| `web/` | The dashboard: HTML, CSS and JavaScript without a framework, packed into the program |
| `cli/` | The `logforge` program |
| `bench/` | Developer tool: invented logs, measurements and reports |
| `samples/` | Small invented logs in every format |
| `examples/fundamentals/` | Tested Blood examples, one topic per file |
| `tests/capabilities/` | Tests that show which Blood packages later phases can use |
| `tests/end_to_end.sh` | Checks the built program: signals, permissions, pipes, full disks, interrupted imports and the server |
| `tests/browser_test.py`, `tests/demo_logs.py` | Developer tools in Python: use the dashboard in a real browser, and invent logs for it |
| `docs/` | Compatibility report, language notes and progress record |

## Documentation

- [Command line guide](docs/CLI.md)
- [The dashboard](docs/DASHBOARD.md)
- [The database](docs/DATABASE.md)
- [HTTP API](docs/API.md)
- [Architecture](ARCHITECTURE.md)
- [Using the engine](docs/ENGINE.md) and [benchmarks](docs/BENCHMARKS.md)
- [Development: installation, commands and troubleshooting](DEVELOPMENT.md)
- [Blood compatibility report](docs/BLOOD_COMPATIBILITY.md)
- [Blood fundamentals](docs/BLOOD_FUNDAMENTALS.md)
- [Progress record](docs/PROGRESS.md)
- [Contributing](CONTRIBUTING.md) and [changelog](CHANGELOG.md)

## License

[MIT](LICENSE). The dashboard contains Chart.js (MIT) and the fonts Hanken Grotesk and Geist Mono (SIL Open Font License); [their licences](web/assets/licenses.txt) come with the program.
