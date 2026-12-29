# Architecture

Only the parts marked **exists** are built. The rest is a plan.

## Packages

Each package is a Blood workspace member with its own list of allowed capabilities (`caps`). The compiler refuses a package that reaches for anything else.

```text
        cli  (logforge)            server  (logforge.server)  <--- browser dashboard
           \                         /        |
            \                       /      store  (logforge.store)
             \                     /          |
              +-----> ingest <----+           |
              |   (logforge.ingest)           |
              |          |                    |
              +----->  engine  <--------------+
                  (logforge.engine)
```

| Package | Responsibility | `caps` | State |
|---|---|---|---|
| `logforge.engine` in `engine/` | Data model, parsing, classification, search, filters, grouping, statistics, anomalies, comparison, report and export formats; later redaction | none | **exists** |
| `logforge.ingest` in `ingest/` | Opens files, streams them through the engine on one or more threads, follows growing files | `Clock`, `Fs`, `Random` | **exists** |
| `logforge.bench` in `bench/` | Developer tool for invented logs and measurements. Not shipped | `Clock`, `Env`, `Fs`, `Random`, `Scheduler`, `Stdio` | **exists** |
| `logforge` in `cli/` | Arguments, output, progress, signals, exit codes; later starts the server | `Clock`, `Env`, `Fs`, `Process` (signals), `Random`, `Scheduler`, `Stdio`, `Tty` | **exists** |
| `logforge.store` in `store/` | SQLite schema, bulk insert, history, retention | `Clock`, `Fs`, `Stdio` | Phase 4 |
| `logforge.server` in `server/` | REST API, uploads, live events, static dashboard files | those of `http` | Phase 5 |
| `web/` | HTML, CSS and minimal JavaScript | not Blood | Phase 6 |

Inside the engine, each concern has its own namespace:

| Namespace | Contents |
|---|---|
| `logforge.engine` | `LogRecord`, `Severity`, `Span` |
| `logforge.engine.timestamp` | Timestamp layouts and range bounds |
| `logforge.engine.fields` | Which field names hold which part of a record |
| `logforge.engine.parse` | Streaming `Parser`, and the text, JSON and CSV readers |
| `logforge.engine.search`, `.filter` | Compiled searches and composable conditions |
| `logforge.engine.group` | Message templates and error categories |
| `logforge.engine.analyze` | `Analyzer` and its `Report` |
| `logforge.engine.anomaly` | Rolling averages, deviations and trends |
| `logforge.engine.render` | Text and HTML reports |
| `logforge.engine.export` | JSON and CSV output |

[Using the engine](docs/ENGINE.md) describes the interfaces.

## Decisions

**The engine performs no I/O.** It has `caps: []`, so it cannot open files or sockets. Callers pass it bytes and receive records or summaries. The CLI and the server therefore use the same logic, and tests need no files.

**Input arrives in chunks.** The caller reads a file in pieces and the engine keeps only the unfinished line. Memory then depends on the longest allowed line and on the summaries, not on file size.

**A record owns its text once.** `LogRecord` stores the original entry in one buffer, followed by any text that had to be decoded. Every part is a byte range into that buffer. The parser reuses one record, so reading a file makes almost no allocations.

**The engine splits lines itself.** Blood's `FdLineReader` stops for good at the first line over its limit and copies each line. The engine's parser cuts an overlong entry, reports it and continues, and it also joins stack traces and quoted CSV fields.

**A broken CSV quote costs one line.** When a quote never closes, only the line that opened it is reported as malformed. The lines after it are read again.

**Grouping is by rule.** Variable parts of a message become placeholders, and equal results form a group. The same input always gives the same groups. Keywords come from these templates, weighted by how often each occurred.

**Every collection has a limit.** Templates, services, remembered entries and timeline steps are all capped. The report says when a cap was reached.

**Work is divided by bytes, before it starts.** The files are laid end to end and cut into one contiguous share for each worker, so there are never more tasks than workers. A cut is moved forward to a line that certainly begins an entry: one with a timestamp, or a JSON object. CSV and UTF-16 are never cut. Each worker has its own parser and analyzer, and nothing is shared but a stop flag and a byte counter. Results are merged in input order. A property test cuts logs at random places and requires the report of an uncut log.

**The calling thread only waits.** While workers read, it draws progress and looks for Ctrl+C. Blood does not let signals be used from workers. A failing file is recorded and stops nothing else.

**`watch` polls.** It looks at each file four times a second, which used 28 ms of processor time in 20 seconds. The `watch` package was the alternative. It needs native-call rights, it observes whole folders, and Linux file events do not arrive for network drives or Windows drives under WSL.

**A rotated file is read to its end first.** `watch` keeps the old file open and compares device and inode numbers, so renaming loses nothing.

**Anomalies are plain statistics.** Each step is compared with the average and standard deviation of the 20 steps before it. Unusual steps are left out of that history until 20 follow each other; then they become the new normal.

**Terminal output is plain text with colour.** The `tui` and `terminal` packages are for full-screen programs and need native calls.

**The caller supplies the hash key.** The engine has no access to randomness, so `AnalyzeOptions` requires a `SipKey`. `logforge.ingest.random_key` makes one.

**Bad input is data.** A malformed line becomes a counted, reportable result and does not stop the run. Typed `fails` errors are for problems that end an operation, such as an unreadable file.

**Traps must not be reachable from input.** Out-of-range indexing and integer overflow end the whole process, including an HTTP server. Code that handles outside data uses `get_view`, `??` and checked parsing.

**Untrusted text never becomes a key in `std.Map`.** Its hash is predictable. Grouping by service or message uses `std.SecureMap`.

**The database is an adapter.** Code asks for the `sql.Db` service. Tests supply an in-memory database and production supplies a file.

**Local only by default.** `http.serve` and `http.ServerConfig` listen on `127.0.0.1`. LogForge will not use Blood's unaudited TLS.

## Data flow

Chunks, lines, parsing, classification, filters, aggregation and output exist. Gzip, redaction and the store are planned.

```text
file, stdin or upload -> chunks -> optional gzip decoding -> lines or CSV records
  -> parser -> record -> classifier -> redaction -> filters -> aggregation -> text, JSON, CSV or HTML
                                          |
                                          +-> store (batched inserts) -> history and dashboard
```

## Open questions

| Question | Decide in |
|---|---|
| Whether message search uses FTS5 or an engine scan. SQL `REGEXP` is not available | Phase 4 |
| How to accept large uploads. `http` buffers request bodies and has no multipart parser | Phase 5 |
