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
| `logforge.engine` in `engine/` | Data model, parsing, classification, search, filters, grouping, statistics, export formats; later redaction | none | **exists** |
| `logforge.ingest` in `ingest/` | Opens files, streams them through the engine, reports unreadable ones | `Clock`, `Fs`, `Random` | **exists** |
| `logforge.bench` in `bench/` | Developer tool for invented logs and measurements. Not shipped | `Clock`, `Env`, `Fs`, `Random`, `Stdio` | **exists** |
| `logforge` in `cli/` | Arguments, output, exit codes; later opens files and starts the server | `Env`, `Stdio`; later more | **exists**, `version` and `help` |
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
  -> parser -> record -> classifier -> redaction -> filters -> aggregation -> text, JSON or CSV
                                          |
                                          +-> store (batched inserts) -> history and dashboard
```

## Open questions

| Question | Decide in |
|---|---|
| How to split large files between workers so that no line is cut | Phase 3 |
| Whether `watch` polls with `Fs.read_some` or uses the `watch` package, which needs access to `std.os.Libc` | Phase 3 |
| Whether message search uses FTS5 or an engine scan. SQL `REGEXP` is not available | Phase 4 |
| How to accept large uploads. `http` buffers request bodies and has no multipart parser | Phase 5 |
