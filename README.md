# LogForge

A log analysis, processing and monitoring platform written in [Blood](https://github.com/anomalyco/blood). It will have a command line, an HTTP server and a browser dashboard that share one processing engine.

**Status: Phase 3 of 7, the command line.** `logforge` analyses, searches, filters, exports, compares and follows text, JSON and CSV logs. It reads large files on several threads with bounded memory. A database, a server and a dashboard come in later phases.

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
| `logforge help analyze` | Every option of a command |

To use it from any folder, copy it to one on your `PATH`: `install -Dm755 build/logforge ~/.local/bin/logforge`.

The [command line guide](docs/CLI.md) explains options, formats and exit codes. On four processors LogForge analysed an invented log of 10 million entries (827 MB) in 2.1 seconds; see [benchmarks](docs/BENCHMARKS.md).

LogForge does not remove passwords or tokens from its output yet. Check a report before you share it.

## Repository

| Path | Contents |
|---|---|
| `engine/` | Parsing, search, filters, grouping, statistics, anomalies, reports and export. Performs no I/O |
| `ingest/` | Reads log files, on several threads or as they grow, and passes them to the engine |
| `cli/` | The `logforge` program |
| `bench/` | Developer tool: invented logs, measurements and reports |
| `samples/` | Small invented logs in every format |
| `examples/fundamentals/` | Tested Blood examples, one topic per file |
| `tests/capabilities/` | Tests that show which Blood packages later phases can use |
| `tests/end_to_end.sh` | Checks the built program: signals, permissions, pipes and full disks |
| `docs/` | Compatibility report, language notes and progress record |

## Documentation

- [Command line guide](docs/CLI.md)
- [Architecture](ARCHITECTURE.md)
- [Using the engine](docs/ENGINE.md) and [benchmarks](docs/BENCHMARKS.md)
- [Development: installation, commands and troubleshooting](DEVELOPMENT.md)
- [Blood compatibility report](docs/BLOOD_COMPATIBILITY.md)
- [Blood fundamentals](docs/BLOOD_FUNDAMENTALS.md)
- [Progress record](docs/PROGRESS.md)
- [Contributing](CONTRIBUTING.md) and [changelog](CHANGELOG.md)

## License

[MIT](LICENSE)
