# Architecture

What LogForge is made of, and why. Everything described here is built.

## Packages

Each package is a Blood workspace member with its own list of allowed capabilities (`caps`). The compiler refuses a package that reaches for anything else.

```text
        cli  (logforge)            server  (logforge.server)  <--- requests --- browser
             |                          |    |                                     ^
             +----- starts ------------>|    +---> web  (logforge.web)  --- pages --+
             +------------+-------------+
             |            |
             |            v
             |     store  (logforge.store)  ---> sql, sql.sqlite ---> one SQLite file
             |            |
             +-----> ingest  (logforge.ingest)  ---> log files
             |            |
             +-----> engine  (logforge.engine)       no access to anything outside
```

An arrow means "uses". The engine knows nothing of the others.

| Package | Responsibility | `caps` |
|---|---|---|
| `logforge.engine` in `engine/` | Data model, parsing, classification, search, filters, grouping, statistics, anomalies, comparison, redaction, report and export formats | none |
| `logforge.ingest` in `ingest/` | Opens files, unpacks gzip, streams them through the engine on one or more threads, follows growing files | `Clock`, `Fs`, `Random` |
| `logforge.bench` in `bench/` | Developer tool for invented logs and measurements. Not shipped | `Clock`, `Env`, `Fs`, `Random`, `Scheduler`, `Stdio` |
| `logforge` in `cli/` | Arguments, output, progress, signals, exit codes; starts the server | `Clock`, `Env`, `Fs`, `Net`, `Process` (signals), `Random`, `Scheduler`, `Stdio`, `Tty` |
| `logforge.store` in `store/` | SQLite schema, import, history, text index, retention, backup | `Clock`, `Fs`, `Random`, `Stdio` |
| `logforge.server` in `server/` | REST API, uploads, live events, the files of the dashboard | `Clock`, `Fs`, `Net`, `Process`, `Random`, `Scheduler`, `Stdio` |
| `logforge.web` in `web/` | The dashboard: HTML, CSS and JavaScript, as constants in Blood | none |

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
| `logforge.engine.redact` | Hiding of passwords, tokens and keys |
| `logforge.engine.render` | Text and HTML reports |
| `logforge.engine.export` | JSON and CSV output |

[Using the engine](docs/ENGINE.md) describes the interfaces.

The store has one file for each concern: `open` and `schema` for connections and tables, `recorder` and `codec` for insertion, `import` for files and going on, `query` and `index` for searching, `history` for sessions, groups and reports, and `maintenance`. [The database](docs/DATABASE.md) describes them and the tables.

The server has one file for each concern:

| File | Concern |
|---|---|
| `api.blood`, `types.blood` | Every address with its parameters and answers. The OpenAPI document is made from these |
| `service.blood` | What each address does, by calling the store and the engine |
| `validate.blood` | Checks parameters, and makes the store's selection from them |
| `problem.blood` | The one form of all errors |
| `access.blood` | Who may ask, how often, the security headers, and the files of the dashboard |
| `desk.blood` | Queues between the HTTP workers and the database |
| `live.blood` | Events, watched files, retention |
| `board.blood` | Settings, and what the tasks know in common |
| `serve.blood` | Puts these together and runs them |

[The HTTP API](docs/API.md) describes what it offers.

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

**Gzip is unpacked as a stream.** A packed file goes through the same parser in small pieces, and the unpacked text is never kept. The same text is therefore recognised by an import whether it is packed or not. A packed file cannot be cut, so one thread reads it. An upload is unpacked once in advance, only to count: more text than an upload may have is refused before anything is stored.

**Duplicates are looked up in groups.** The analyzer remembers a hash of each entry. In a large log nearly every look into that table waits for memory, so 64 entries are looked up together and the processor can wait for them at the same time. The result is the same as one by one.

**Field names are recognised by their place.** Programs write the same JSON fields in the same order each time. The parser first compares a name with the one that was at this place in the entry before, and only then searches the list of known names.

**`watch` polls.** It looks at each file four times a second, which used 28 ms of processor time in 20 seconds. The `watch` package was the alternative. It needs native-call rights, it observes whole folders, and Linux file events do not arrive for network drives or Windows drives under WSL.

**A rotated file is read to its end first.** `watch` keeps the old file open and compares device and inode numbers, so renaming loses nothing.

**Anomalies are plain statistics.** Each step is compared with the average and standard deviation of the 20 steps before it. Unusual steps are left out of that history until 20 follow each other; then they become the new normal.

**Terminal output is plain text with colour.** The `tui` and `terminal` packages are for full-screen programs and need native calls.

**The caller supplies the hash key.** The engine has no access to randomness, so `AnalyzeOptions` requires a `SipKey`. `logforge.ingest.random_key` makes one.

**Bad input is data.** A malformed line becomes a counted, reportable result and does not stop the run. Typed `fails` errors are for problems that end an operation, such as an unreadable file.

**Traps must not be reachable from input.** Out-of-range indexing and integer overflow end the whole process, including an HTTP server. Code that handles outside data uses `get_view`, `??` and checked parsing.

**Untrusted text never becomes a key in `std.Map`.** Its hash is predictable. Grouping by service or message uses `std.SecureMap`.

**The database is an adapter.** Code asks for the `sql.Db` service. Tests supply an in-memory database and production supplies a file.

**The engine decides what matches, also in the database.** SQL only narrows the entries down, by time, severity, service, request, file and rare words. Each remaining entry is read back as the same `LogRecord` and passes the same filter. A search in the history therefore gives the results of a search in the files, and SQLite's lack of `REGEXP` does not matter. A property test compares the two.

**Entries are stored with the places of their parts.** A row has the original text and a short list of offsets, so reading a record back needs no parsing. Timestamps, severity, service, group and request are also columns, because SQL narrows by them.

**A file is known by its contents.** The hash of what was read, and the position after it, are written in the same transaction as the entries. An import that was killed goes on after its last batch, and a grown or renamed file is recognised.

**Few indexes.** Each one slows every import. Only the two that made real queries much faster are kept; [the measurements](docs/DATABASE.md#indexes) are listed. The text index is optional and built separately.

**Redaction happens before storage.** A secret that never reaches the disk needs no protection there. The caller can turn it off, and the session records whether it was on.

**Bulk writes check references themselves.** LogForge finds or adds the service, group and file of each entry in the transaction that writes it, so SQLite's own check of the same rows is off during imports, which saved about a quarter of the time. `db check` verifies all references.

**A write starts with a check of the whole file.** Writing into a damaged database could destroy more of it. Reads skip the check.

**Nothing is deleted by default.** Retention is a rule the user sets, kept in the database itself.

**Local only.** The server listens on `127.0.0.1`, and there is no option to change that, because it has no accounts. It also checks the `Host`, `Origin` and `Sec-Fetch-Site` headers, since a browser on this computer runs pages from elsewhere too. LogForge does not use Blood's unaudited TLS.

**Handlers do no work of their own.** They check parameters, call the store or the engine, and shape the answer. An upload is imported by the function that imports files: it is given a file system in memory with one file in it. So the server recognises, continues and redacts uploads as the command does.

**Requests reach the database through queues.** Blood's `http` lets a handler use only services that threads can share, and the database is none. Its workers therefore hand each request to a few tasks that own a database connection, and wait. Quick reads, analyses and changes have separate queues. The last two are short, and a request that does not fit is refused at once, so they can never hold all workers.

**Every request has a time limit.** A search stops after two seconds and an analysis after thirty, and the answer says that it is incomplete. A search gives the place where the next one goes on.

**Pages begin at a place and not at a number.** The cursor holds the time and number of the last entry. New entries do not shift the pages, and later pages are not slower.

**Live events come from the database.** The server looks at the totals twice a second, so it also notices what other LogForge programs store. Events have numbers only. A page that wants the entries asks for them with the filters it has, and gets them redacted like all others.

**Server-sent events, not WebSocket.** News flows in one direction. Browsers reconnect on their own and say what they saw last, and `http` supports it directly.

**The dashboard is a part of the program.** Blood cannot read a file while it compiles, so `logforge-bench pack` writes the files of `web/` into `web/packed.blood`: text as raw strings, fonts in Base64. The server needs no folder beside it, and no request can name a file on the disk. A test compares the packed file with the folder.

**The dashboard is a client and nothing more.** It is plain JavaScript modules without a framework or a build step, and asks the same API as any other program. What must be counted, sorted or matched is asked from the server. When a chart needed something the API could not give, the engine got it: `max_span` limits the steps of a timeline, and statistics take the same texts as a search.

**One library, for the charts that need axes.** Chart.js 4.6.3 draws timelines and comparisons. It has no dependencies of its own but a colour helper that it includes, works under a strict policy, and is loaded with the first chart. Rankings are lists with bars, which stay readable and clickable text.

**Colour means severity.** Everything else is grey, so that red is always an error. Red, amber and blue were checked against each other for colour blindness, and a word stands beside every colour.

**The browser guards against log entries too.** Code never makes HTML from text, and `require-trusted-types-for 'script'` makes the browser refuse it if it ever did.

**Signals are opened before any thread starts.** Otherwise a thread that does not expect them ends the process.

## Data flow

```text
file or stdin -> chunks -> optional gzip decoding -> lines or CSV records -> parser -> record
  -> redaction -> filters -+-> aggregation -> text, JSON, CSV or HTML
                           +-> store, in batches -> SQLite file
                                                        |
SQLite file -> SQL conditions -> record -> redaction -> the same filters -> aggregation or output

HTTP request -> access rules -> HTTP worker -> queue -> task with the database -> JSON answer
upload -> memory -> the import above              totals, twice a second -> events for listeners
```

## Open questions

| Question | Decide in |
|---|---|
| Uploads are held in memory, because `http` buffers bodies. Larger logs go through `logforge import` or the import folder | Only if someone needs it |
