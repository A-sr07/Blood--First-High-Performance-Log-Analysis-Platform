# Changelog

## Unreleased

### Added

- Processing engine: a structured record, streaming text, JSON and CSV parsers, severity and timestamp recognition, search, composable filters, error grouping, statistics, and JSON and CSV export.
- `logforge.ingest`, which streams one or more files through the engine and reports unreadable ones.
- `logforge.bench`, a developer tool that makes invented logs, measures the engine and prints reports.
- Sample logs, an engine guide and measured benchmarks.
- Blood workspace pinned to compiler 0.0.26.
- `logforge` program with `version` and `help`.
- Sixteen tested examples of Blood fundamentals.
- Capability tests for the regex, gzip, SQLite, HTTP and file-watching packages.
- Compatibility report, architecture draft, development guide and progress record.
