# Changelog

Versions follow [Semantic Versioning](https://semver.org). A version with `-experimental` makes no promise of production quality.

## Unreleased

## 1.0.0-experimental

The first release, built in seven phases in December 2026. An experimental portfolio release: see [the release notes](docs/RELEASE_NOTES.md).

### Added

- Logs packed with gzip, in every command that reads files, in imports and in uploads. An import recognises a log that was packed after it was imported.
- A comparison with a program in Python that does the same work, with scripts and raw measurements.
- `SECURITY.md`, GitHub Actions with a pinned and checked compiler, templates for issues and pull requests, and an installer for the compiler.

- A dashboard at the address of `logforge serve`: overview, explorer, errors, live view, datasets and reports, for desktops, tablets and phones. Its files are a part of the program.
- `steps` in statistics and reports, which fits a timeline to a chart, and filters by text in `/api/stats`.
- `logforge-bench pack`, a browser test with independent counts, and a generator of invented logs with incidents.
- `logforge serve`, an HTTP server in Blood that listens on this computer only: 23 endpoints for entries, search, errors, statistics, services, reports and datasets, with filters, sorting, pages, exports and an OpenAPI document.
- Uploads over HTTP that are recognised when they are sent again, and imports from a folder that the user names.
- Live events for new entries, datasets, watched files and bursts of errors, which continue after a lost connection.
- Pages of stored entries in order of time or arrival, from either end.
- An SQLite database for log entries: `import`, `sessions`, `groups`, `reports` and `db`, `--stored` in every command that reads logs, `watch --store` and `analyze --save`.
- Imports that go on after an interruption or a crash, store only the new part of a grown file, and recognise files they have seen.
- An optional text index for searches in the history.
- Retention rules, deletion, compaction, integrity checks, backup and restore.
- `--redact` and `--hide`, which replace passwords, tokens and keys. Entries are always redacted before they are stored, unless `--keep-secrets` is given.
- Commands `analyze`, `search`, `filter`, `stats`, `export`, `watch` and `compare`, with filters, colour, progress and clean interruption.
- Analysis on several threads, with the same result as on one.
- Following of growing files through rotation, truncation and read errors.
- Unusual periods, trends, repeated errors, custom grouping rules and joining of similar messages.
- Text and HTML reports, and protection of CSV cells from spreadsheet formulas.
- An end-to-end check of the built program.
- Processing engine: a structured record, streaming text, JSON and CSV parsers, severity and timestamp recognition, search, composable filters, error grouping, statistics, and JSON and CSV export.
- `logforge.ingest`, which streams one or more files through the engine and reports unreadable ones.
- `logforge.bench`, a developer tool that makes invented logs, measures the engine and prints reports.
- Sample logs, an engine guide and measured benchmarks.
- Blood workspace pinned to compiler 0.0.26.
- `logforge` program with `version` and `help`.
- Sixteen tested examples of Blood fundamentals.
- Capability tests for the regex, gzip, SQLite, HTTP and file-watching packages.
- Compatibility report, architecture draft, development guide and progress record.

### Changed

- Analysis is about 10% faster for text and 20% for JSON.
- `watch` refuses a file that is named twice or packed.
- `/api/logs/search` also accepts `exclude` alone.
- `logforge serve` prints the address of the dashboard and no longer that of the API.

### Fixed

- **An unusual `--interval`, or `interval` in a request, could end the program and the server** with an integer overflow.
- A very long message could be cut inside a character before grouping.
- Several exceptions and "Unexpected token" had a wrong error category or none.
- An escaped bracket ended the structured data of a syslog entry too early.
- The progress of `search` and `filter` was wrong for logs that are links.
