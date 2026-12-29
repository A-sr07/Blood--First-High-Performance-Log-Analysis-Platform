# LogForge

A log analysis, processing and monitoring platform written in [Blood](https://github.com/anomalyco/blood). It will have a command line, an HTTP server and a browser dashboard that share one processing engine.

**Status: Phase 2 of 7, the processing engine.** The engine reads, parses, searches, filters, groups and summarises text, JSON and CSV logs. The `logforge` program still offers only `version` and `help`; its log commands come in Phase 3.

> Blood is pre-alpha and can change without backward compatibility. LogForge is experimental software. Don't use it for production logs.

## Try it

[Install Blood 0.0.26](DEVELOPMENT.md#install-blood), then run this in the repository:

```sh
blood test cli engine ingest bench
mkdir -p build
blood build logforge.main -o build/logforge
./build/logforge version
```

```text
LogForge 0.1.0
```

| Command | Result |
|---|---|
| `logforge version` | Prints the name and version |
| `logforge help` | Lists the commands |

To see the engine work now, use the developer tool on the invented logs in `samples/`:

```sh
blood build logforge.bench.main -o build/logforge-bench
./build/logforge-bench report samples/app.log samples/service.ndjson
```

It prints the analysis as JSON. [Using the engine](docs/ENGINE.md) explains the result, and [Benchmarks](docs/BENCHMARKS.md) has measured speeds.

Exit codes of `logforge`: `0` success, `1` output could not be written, `2` usage error.

## Repository

| Path | Contents |
|---|---|
| `engine/` | Parsing, search, filters, grouping, statistics and export. Performs no I/O |
| `ingest/` | Reads log files and streams them through the engine |
| `cli/` | The `logforge` program |
| `bench/` | Developer tool: invented logs, measurements and reports |
| `samples/` | Small invented logs in every format |
| `examples/fundamentals/` | Tested Blood examples, one topic per file |
| `tests/capabilities/` | Tests that show which Blood packages later phases can use |
| `docs/` | Compatibility report, language notes and progress record |

## Documentation

- [Architecture](ARCHITECTURE.md)
- [Using the engine](docs/ENGINE.md) and [benchmarks](docs/BENCHMARKS.md)
- [Development: installation, commands and troubleshooting](DEVELOPMENT.md)
- [Blood compatibility report](docs/BLOOD_COMPATIBILITY.md)
- [Blood fundamentals](docs/BLOOD_FUNDAMENTALS.md)
- [Progress record](docs/PROGRESS.md)
- [Contributing](CONTRIBUTING.md) and [changelog](CHANGELOG.md)

## License

[MIT](LICENSE)
