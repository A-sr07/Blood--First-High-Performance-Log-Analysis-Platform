# Progress record

Update this file at the end of every work session. Git holds the authoritative version of every file.

**Current phase:** 2 of 7, the core processing engine. Its tasks are complete and it awaits the owner's review.
**Next:** Phase 3, concurrency and the complete command line. The owner has already sent the prompts for Phases 2 to 7.

## How work is done

The owner's directive of 29 December 2026 moved development into Claude Projects. VS Code and the owner's own computer are not part of the workflow. Work runs in a cloud Linux container with a real terminal, Blood compiler and Git. If a later session has no compiler, it must label its code unverified and give the exact commands to check it.

Label every result as **verified** (it ran), **statically reviewed** (it was read) or **unverified**.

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
| `Analyzer` has no `merge` yet | Phase 3 decides how parallel results combine |
| Pin Blood 0.0.26 and lock packages | Every release may break code |
| The engine has no capabilities | The compiler enforces that the CLI and server share I/O-free logic |
| Separate packages for engine, CLI, store and server | Each gets only the access it needs |
| Keep package trials in `tests/capabilities` | Evidence can be run again after an upgrade, and the application gains no unused dependency |
| MIT license | Same as Blood. The owner can change it before release |

## Not verified

- Windows, WSL2 and macOS.
- Any behaviour marked "documented" in the compatibility report.
- Speed on real logs. The benchmarks use invented ones.

## Known issues

- `blood-lang.org` is blocked from the cloud environment. The repository supplied the same installer and guides.
- `sql` cannot run `REGEXP`, `FdLineReader` cannot follow a growing file, and `std.time` reads only RFC 3339 timestamps. The compatibility report gives the alternatives.

- Service names in text logs are found by position, so an unusual layout can name the wrong word. `ParseOptions.guess_service` turns this off.
- In plain text, an unknown severity word stays in the message, because it cannot be told from an ordinary word.
- The last text entry of a growing file is returned only when the next line arrives or the input ends, because it may continue. Phase 3's `watch` needs a time limit for this.
- CSV exports copy cells unchanged. A spreadsheet may run a cell that starts with `=`; decide in Phase 3 whether to guard against it.

## Remaining in Phase 2

Owner review.
