# LogForge

A log analysis, processing and monitoring platform written in [Blood](https://github.com/anomalyco/blood). It will have a command line, an HTTP server and a browser dashboard that share one processing engine.

**Status: Phase 1 of 7, the technical foundation.** The program starts, prints its name and version, and handles usage errors. It does not process logs yet.

> Blood is pre-alpha and can change without backward compatibility. LogForge is experimental software. Don't use it for production logs.

## Try it

[Install Blood 0.0.26](DEVELOPMENT.md#install-blood), then run this in the repository:

```sh
blood test cli engine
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

Exit codes: `0` success, `1` output could not be written, `2` usage error.

## Repository

| Path | Contents |
|---|---|
| `engine/` | Shared code that performs no I/O |
| `cli/` | The `logforge` program |
| `examples/fundamentals/` | Tested Blood examples, one topic per file |
| `tests/capabilities/` | Tests that show which Blood packages later phases can use |
| `docs/` | Compatibility report, language notes and progress record |

## Documentation

- [Architecture](ARCHITECTURE.md)
- [Development: installation, commands and troubleshooting](DEVELOPMENT.md)
- [Blood compatibility report](docs/BLOOD_COMPATIBILITY.md)
- [Blood fundamentals](docs/BLOOD_FUNDAMENTALS.md)
- [Progress record](docs/PROGRESS.md)
- [Contributing](CONTRIBUTING.md) and [changelog](CHANGELOG.md)

## License

[MIT](LICENSE)
