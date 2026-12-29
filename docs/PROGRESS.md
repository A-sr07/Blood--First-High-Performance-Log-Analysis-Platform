# Progress record

Update this file at the end of every work session. Git holds the authoritative version of every file.

**Current phase:** 4 of 7, the database. Its tasks are complete and it awaits the owner's review, as do Phases 1 to 3.
**Next:** Phase 5, the HTTP server. The owner has already sent the prompts for Phases 2 to 7.

The pull requests build on each other: each phase starts from the branch of the one before.

## How work is done

The owner's directive of 29 December 2026 moved development into Claude Projects. VS Code and the owner's own computer are not part of the workflow. Work runs in a cloud Linux container with a real terminal, Blood compiler and Git. If a later session has no compiler, it must label its code unverified and give the exact commands to check it.

Label every result as **verified** (it ran), **statically reviewed** (it was read) or **unverified**.

## Phase 4 deliverables

| Deliverable | Location | State |
|---|---|---|
| Connections, schema, migrations | `store/open.blood`, `schema.blood` | Verified |
| Single and bulk insertion, transactions, recognising files, going on after an interruption, import history | `store/recorder.blood`, `codec.blood`, `import.blood` | Verified |
| Historical search, optional text index | `store/query.blood`, `index.blood` | Verified |
| Sessions, stored error groups, saved reports, positions of `watch`, analysis and comparison of stored entries | `store/history.blood` | Verified |
| Size, checks, deletion, retention, compaction, backup, restore | `store/maintenance.blood` | Verified |
| Redaction of secrets | `engine/redact.blood` | Verified |
| Commands `import`, `sessions`, `groups`, `reports`, `db`; options `--stored`, `--store`, `--save`, `--redact` | `cli/import.blood`, `history.blood`, `database.blood` and the existing commands | Verified |
| Measurements of insertion, lookups and searches | `bench/store.blood`, `docs/BENCHMARKS.md` | Verified |
| Database guide | `docs/DATABASE.md` | Done |

New: every file in `store/`, `engine/redact.blood`, `cli/import.blood`, `cli/history.blood`, `cli/database.blood`, `cli/history_tests.blood`, `bench/store.blood`, `docs/DATABASE.md`. Modified: the rest of `cli/`, `engine/parser.blood`, `model.blood`, `search.blood`, `render.blood`, `ingest/ingest.blood`, `tail.blood`, `bench/main.blood`, their tests, `tests/end_to_end.sh`, the package files and the documents. Dependencies `sql` and `sql.sqlite`, which the capability tests already used, now belong to the application.

### For Phase 5

- The server can use `logforge.store` as the CLI does. Every function asks for `sql.Db`; the server provides one `sql.sqlite.Open` with `readers`.
- `store.scan`, `analyze_stored`, `error_groups`, `sessions`, `saved_reports` and `delete_session` match the planned endpoints for logs, statistics, error groups, reports and datasets. Paging through `scan` by entry number does not exist yet.
- `store.import_stream` accepts chunks from any source, such as an upload.
- A function that takes `tick` calls it often and stops when it returns false. Long ones must not run on the thread that serves requests.

## Phase 3 deliverables

| Deliverable | Location | State |
|---|---|---|
| Commands `analyze`, `search`, `filter`, `stats`, `export`, `watch`, `compare`, `version`, `help` | `cli/` | Verified |
| Analysis on several threads, progress, interruption | `ingest/parallel.blood` | Verified |
| Following files through rotation, truncation and read errors | `ingest/tail.blood`, `cli/watch.blood` | Verified |
| Anomalies and trends; joining similar messages; merging and comparing analyses | `engine/anomaly.blood`, `analyze.blood`, `compare.blood` | Verified |
| Text and HTML reports, protected CSV | `engine/render.blood`, `report_html.blood`, `export.blood` | Verified |
| End-to-end check | `tests/end_to_end.sh` | Verified |
| Command line guide, measurements | `docs/CLI.md`, `docs/BENCHMARKS.md` | Done |

New: `docs/CLI.md`, `tests/end_to_end.sh`, `ingest/parallel.blood`, `ingest/tail.blood`, `engine/anomaly.blood`, `compare.blood`, `render.blood`, `report_html.blood`, every file in `cli/` except `main.blood`, `main_tests.blood` and `package.blood`, and their tests. Modified: the rest of `cli/`, `ingest/ingest.blood`, `engine/analyze.blood`, `parser.blood`, `export.blood`, `timestamp.blood`, `bench/`, the package files, and the documents. One dependency was added: Blood's own `html` package, which has no capabilities.

## Phase 2 deliverables

| Deliverable | Location | State |
|---|---|---|
| Record, severity, timestamps | `engine/model.blood`, `severity.blood`, `timestamp.blood` | Verified |
| Streaming parser; text, JSON and CSV readers | `engine/parser.blood`, `parse_text.blood`, `parse_json.blood`, `parse_csv.blood`, `fields.blood` | Verified |
| Search and filters | `engine/search.blood`, `filter.blood` | Verified |
| Error grouping and categories | `engine/group.blood` | Verified |
| Statistics | `engine/analyze.blood` | Verified |
| JSON and CSV export | `engine/export.blood` | Verified |
| File ingestion | `ingest/` | Verified |
| Developer tool and sample logs | `bench/`, `samples/` | Verified |
| Engine guide and benchmarks | `docs/ENGINE.md`, `docs/BENCHMARKS.md` | Done |

All files above are new. Modified: `workspace.blood`, `engine/package.blood`, `.gitignore`, `README.md`, `ARCHITECTURE.md`, `DEVELOPMENT.md`, `CHANGELOG.md` and this file. `engine/engine.blood` and `cli/` are unchanged.

## Phase 1 deliverables

| Deliverable | Location | State |
|---|---|---|
| Compatibility report | `docs/BLOOD_COMPATIBILITY.md` | Done |
| Installation guide | `DEVELOPMENT.md` | Verified on Ubuntu 24.04 x86-64 only |
| Fundamentals, 16 topics | `examples/fundamentals/`, `docs/BLOOD_FUNDAMENTALS.md` | Verified |
| Application skeleton | `engine/`, `cli/` | Verified |
| Capability tests | `tests/capabilities/` | Verified |
| Architecture draft | `ARCHITECTURE.md` | Statically reviewed; mostly describes later phases |

All of these files were new in Phase 1, except `README.md`, which replaced a one-line title.

## Verified results

Phase 4, 29 December 2026, Blood 0.0.26, Ubuntu 24.04:

| Check | Result |
|---|---|
| `blood check`, `blood lint` | `ok: check`, no findings |
| `blood test` | 269 passed, 0 failed, 0 refused: CLI 38, store 27, engine, ingest and bench 133, fundamentals and capabilities 71 |
| Searches in the database against the same searches in files, 300 random logs with six searches each, with and without the text index | Equal results |
| A database file cut off, with up to 40 bytes overwritten, or with a cleared page, at random places, 150 times | Refused or still readable, and never a trap |
| `tests/end_to_end.sh` on the built program: also killed and interrupted imports, a full disk, `watch` killed while storing, two writers | 42 passed, 0 failed |
| SQLite 3.55 (from Python) on a database written by LogForge | `integrity_check` and `foreign_key_check` clean, text index consistent, entries byte for byte those of the log |
| Speed and memory up to 10 million entries | `docs/BENCHMARKS.md` |

Phase 3, 29 December 2026, Blood 0.0.26, Ubuntu 24.04:

| Check | Result |
|---|---|
| `blood check`, `blood lint` | `ok: check`, no findings |
| `blood test` | 217 passed, 0 failed, 0 refused: CLI 23, engine, ingest and bench 123, fundamentals and capabilities 71 |
| A log divided at random places against the undivided log, 300 inputs | Equal reports |
| 1, 2, 3, 5 and 8 threads against one, with text, JSON, CSV and a missing file | Equal results |
| `tests/end_to_end.sh` on the built program: Ctrl+C, rotation, permissions, full disk, pipes | 23 passed, 0 failed |
| Speed and memory up to 10 million entries | `docs/BENCHMARKS.md` |

Phase 2, 29 December 2026, Blood 0.0.26, Ubuntu 24.04:

| Check | Result |
|---|---|
| `blood check`, `blood lint` | `ok: check`, no findings |
| `blood test` | 165 passed, 0 failed, 0 refused: engine 81, ingest 5, bench 3, CLI 5, fundamentals 53, capabilities 18 |
| Property tests on arbitrary input and chunk boundaries, 300 inputs each | Passed |
| Random bytes, a 50 MB line, deeply nested JSON and unclosed CSV quotes | No trap, and memory stayed under 20 MB |
| Engine totals against a separate Python count and `grep`, one million entries | Equal |
| Speed and memory | `docs/BENCHMARKS.md` |

Phase 1, 29 December 2026, Blood 0.0.26, Ubuntu 24.04.5, Clang 18.1.3:

| Check | Result |
|---|---|
| Install by following `DEVELOPMENT.md` into an empty home folder, then fetch packages in a fresh clone | Passed |
| `blood check` | `ok: check` |
| `blood test` | 77 passed, 0 failed, 0 refused: CLI 5, engine 1, fundamentals 53, capabilities 18 |
| `blood lint` | No findings |
| `blood build logforge.main` | Built; `version` printed `LogForge 0.1.0`, an unknown command exited 2 |

## Decisions

| Decision | Reason |
|---|---|
| The database is SQLite through Blood's `sql` and `sql.sqlite` | The owner asked for Blood's own packages. They were tested first, and measured with up to 10 million entries |
| SQL narrows down, the engine decides | Searches in files and in the history must agree, and SQLite here has no `REGEXP` |
| Redaction is on by default for everything stored, and off for output | A stored secret stays for a long time and is copied by backups. Output is seen by the person who already has the log |
| A file is recognised by the hash of its contents and the choices it was imported with | Names change with rotation. Another filter gives other entries |
| Repeated entries are kept, repeated files are not | A repeated line in a log is information, a repeated import is a mistake |
| Indexes on time and source file only | Measured; `docs/DATABASE.md` lists what each gains and costs |
| The text index is optional | It triples the import time and adds 40% to the file |
| Bulk transactions skip SQLite's reference checks | It saves a quarter of the time. LogForge checks the same rows itself, and `db check` verifies everything |
| Writing starts with a check of the whole file, reading does not | Writing into a damaged file can destroy more; a check takes about a quarter of a second for a million entries |
| Retention only on request, stored in the database | The owner's rule: never delete data without explicit configuration |
| `restore` keeps the old database | A mistaken restore can be undone |
| `CRITICAL` and `FATAL` are one level | Loggers use them for the same thing. The original word stays in the record |
| CSV is chosen for a whole input, JSON or text for each entry | Real JSON logs contain plain lines from process managers |
| Entries that do not fit their format are kept as text | Nothing is lost, and the report counts them |
| Exact duplicates are found by a keyed 64-bit hash | Uses little memory; a false match is vanishingly unlikely |
| `ingest` is separate from the CLI | The Phase 5 server needs the same file reading |
| Results of threads are merged in input order | The report does not depend on the number of threads |
| CSV and standard input use one thread | A quoted cell may contain line breaks, so a CSV file cannot be cut safely |
| `watch` polls | `ARCHITECTURE.md` gives the measurements and reasons |
| CSV cells that look like formulas get a `'` in front | A log may come from an attacker. `--raw-cells` turns it off |
| Joining similar messages is off by default | It can join messages that mean different things |
| Anomalies are rolling averages and standard deviations | The owner asked for plain statistics without claims of machine learning |
| `--limit` means ranking length in reports and entries in `search` and `filter` | One option, the natural meaning in each place |
| Pin Blood 0.0.26 and lock packages | Every release may break code |
| The engine has no capabilities | The compiler enforces that the CLI and server share I/O-free logic |
| Separate packages for engine, CLI, store and server | Each gets only the access it needs |
| Keep package trials in `tests/capabilities` | Evidence can be run again after an upgrade, and the application gains no unused dependency |
| MIT license | Same as Blood. The owner can change it before release |

## Not verified

- A real power failure. Killed processes and full disks were tested.
- The database on network drives, and with more than 10 million entries.
- Whether the redaction rules find the secrets of real logs. They were tested with invented ones.
- Windows, WSL2 and macOS.
- Any behaviour marked "documented" in the compatibility report.
- Speed on real logs. The benchmarks use invented ones.
- `watch` on network drives and over days.
- How spreadsheets show the protected CSV cells.

## Known issues

- `blood-lang.org` is blocked from the cloud environment. The repository supplied the same installer and guides.
- `sql` cannot run `REGEXP`, `FdLineReader` cannot follow a growing file, and `std.time` reads only RFC 3339 timestamps. The compatibility report gives the alternatives.

- Service names in text logs are found by position, so an unusual layout can name the wrong word. `ParseOptions.guess_service` turns this off.
- In plain text, an unknown severity word stays in the message, because it cannot be told from an ordinary word.
- Redaction finds secrets by name or shape only. `docs/DATABASE.md` lists what it misses. Output is redacted only with `--redact`.
- Importing a file after `watch --store` has followed it stores its entries twice.
- `watch --store` misses the last lines of a log that was rotated while it was not running.
- A killed process leaves its session marked `running`.
- SQLite's Blood package has slow or limited cases, listed under "SQLite in practice" in the compatibility report.
- Compressed logs are not read. `gzip -dc app.log.gz | logforge analyze` works.
- Entries exported as `--format json` are one array, which LogForge does not read back. Use `jsonl`.
- When a file is emptied in place, lines written since the last look are lost to `watch`.

## Remaining in Phase 4

Owner review.
