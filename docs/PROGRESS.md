# Progress record

Update this file at the end of every work session. Git holds the authoritative version of every file.

**Current phase:** 3 of 7, concurrency and the command line. Its tasks are complete and it awaits the owner's review, as do Phases 1 and 2.
**Next:** Phase 4, the database. The owner has already sent the prompts for Phases 2 to 7.

## How work is done

The owner's directive of 29 December 2026 moved development into Claude Projects. VS Code and the owner's own computer are not part of the workflow. Work runs in a cloud Linux container with a real terminal, Blood compiler and Git. If a later session has no compiler, it must label its code unverified and give the exact commands to check it.

Label every result as **verified** (it ran), **statically reviewed** (it was read) or **unverified**.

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
- Output is not redacted. Secrets in a log appear in reports. Redaction is still to be built.
- Compressed logs are not read. `gzip -dc app.log.gz | logforge analyze` works.
- Entries exported as `--format json` are one array, which LogForge does not read back. Use `jsonl`.
- When a file is emptied in place, lines written since the last look are lost to `watch`.

## Remaining in Phase 3

Owner review.
