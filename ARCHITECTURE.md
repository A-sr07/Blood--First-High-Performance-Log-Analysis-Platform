# Architecture

This is a draft. Only the parts marked **exists** are built.

## Packages

Each package is a Blood workspace member with its own list of allowed capabilities (`caps`). The compiler refuses a package that reaches for anything else.

```text
        cli  (logforge)            server  (logforge.server)  <--- browser dashboard
           \                         /        |
            \                       /      store  (logforge.store)
             \                     /          |
              +----->  engine  <---+----------+
                  (logforge.engine)
```

| Package | Responsibility | `caps` | State |
|---|---|---|---|
| `logforge.engine` in `engine/` | Data model, parsing, classification, search, filters, analytics, redaction, export formats | none | **exists**, name and version only |
| `logforge` in `cli/` | Arguments, output, exit codes; later opens files and starts the server | `Env`, `Stdio`; later more | **exists**, `version` and `help` |
| `logforge.store` in `store/` | SQLite schema, bulk insert, history, retention | `Clock`, `Fs`, `Stdio` | Phase 4 |
| `logforge.server` in `server/` | REST API, uploads, live events, static dashboard files | those of `http` | Phase 5 |
| `web/` | HTML, CSS and minimal JavaScript | not Blood | Phase 6 |

Inside the engine, each concern gets its own namespace, such as `logforge.engine.parse` and `logforge.engine.search`.

## Decisions

**The engine performs no I/O.** It has `caps: []`, so it cannot open files or sockets. Callers pass it bytes and receive records or summaries. The CLI and the server therefore use the same logic, and tests need no files.

**Input arrives in chunks.** The caller reads a file in pieces and the engine keeps only the unfinished line. Memory then depends on the longest allowed line and on the summaries, not on file size.

**Bad input is data.** A malformed line becomes a counted, reportable result and does not stop the run. Typed `fails` errors are for problems that end an operation, such as an unreadable file.

**Traps must not be reachable from input.** Out-of-range indexing and integer overflow end the whole process, including an HTTP server. Code that handles outside data uses `get_view`, `??` and checked parsing.

**Untrusted text never becomes a key in `std.Map`.** Its hash is predictable. Grouping by service or message uses `std.SecureMap`.

**The database is an adapter.** Code asks for the `sql.Db` service. Tests supply an in-memory database and production supplies a file.

**Local only by default.** `http.serve` and `http.ServerConfig` listen on `127.0.0.1`. LogForge will not use Blood's unaudited TLS.

## Planned data flow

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
