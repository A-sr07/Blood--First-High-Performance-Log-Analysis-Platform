# Changelog

## Unreleased

### Added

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

### Fixed

- The progress of `search` and `filter` was wrong for logs that are links.
