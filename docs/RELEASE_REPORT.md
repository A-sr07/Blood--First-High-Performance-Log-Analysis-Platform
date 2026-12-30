# Release report for LogForge 1.0.0-experimental

30 and 31 December 2026. This is the result of the last phase: audit, tests, benchmarks, security review and release preparation.

**Verdict: the fifteen acceptance criteria are met, and LogForge is still not ready for production.** Blood is pre-alpha, its SQLite, HTTP and compiler are young, and nobody outside the project has reviewed LogForge. It is therefore labelled as an experimental portfolio release.

## Acceptance

*Met* means that it was run and checked for this version. The evidence can be repeated with the commands under [Tests](#tests).

| # | Criterion | State | Evidence |
|---|---|---|---|
| 1 | Blood is the primary language | Met | Everything that runs is Blood, but the pages of the dashboard (HTML, CSS, JavaScript). Python is only used for benchmarks and developer tools |
| 2 | The log-processing engine works | Met | 115 tests in `engine/`, and the same results as an independent Python program for 10 million entries |
| 3 | Text, JSON and CSV ingestion | Met | Tests in `engine/` and `ingest/`, samples, and the comparison in all three formats. Also gzip |
| 4 | Search and filters | Met | Tests in `engine/`, `cli/` and `store/`. A property test compares the history with the files |
| 5 | Analytics | Met | Compared with Python, and in the browser test with separate counts |
| 6 | Error grouping | Met | `engine/group_tests.blood`, and compared with Python |
| 7 | Command line | Met | Every command in `cli/*_tests.blood`, and 66 checks in `tests/end_to_end.sh` |
| 8 | SQLite persistence | Met | Tests in `store/`, killed imports, full disks. Files of 10 million entries in Phase 4 |
| 9 | HTTP API | Met | Every address in `server/*_tests.blood`. The OpenAPI document passed `openapi-spec-validator` |
| 10 | Dashboard | Met, in Chromium | 20 browser tests at four widths. Firefox and Safari were not tried |
| 11 | Live monitoring | Met | Tests with rotation, restart and lost connections; the browser test of the live page |
| 12 | Exports | Met | JSON, JSON Lines, CSV, text and HTML, in `cli/`, `server/` and the browser test |
| 13 | Automated tests pass | Met here | See below. GitHub Actions is set up; its result is shown on the pull request |
| 14 | Benchmarks can be repeated | Met | `benchmarks/run.py`, raw data in `benchmarks/results/` |
| 15 | The documents match the program | Met | Every guide was read against the program for this version, and differences were corrected |

## Tests

Run on Ubuntu 24.04 with Blood 0.0.26 after the last change of the program.

| Command | Result |
|---|---|
| `blood check` | `ok: check` |
| `blood lint` | `ok: 0 lint findings` |
| `blood test` | 331 passed, 0 failed, 0 skipped |
| `tests/end_to_end.sh` | 66 ok, 0 failed |
| `tests/browser_test.py` | 20 passed, 0 failed |
| `benchmarks/run.py` | 29 comparisons, all with the same results |
| `openapi-spec-validator` 0.9.0 | The document is valid |

Not in the repository, and run once for the audit:

| Trial | Result |
|---|---|
| 8,600 damaged logs through five commands each | No crash, no endless run |
| 3,500 odd requests with damaged uploads | No crash, no status 500, no lost connection |
| Requests with path tricks, forged `Host` headers, two lengths, huge headers, bodies of impossible size, deeply nested JSON, SQL and slow regular expressions | Refused or answered as intended |
| 1,500 idle and slow connections at the same time | Another request was answered in 1 ms |
| Old and new engine on 1,500 damaged logs and three logs of a million entries | The same results |

Not tested: Windows, macOS, ARM, Firefox, Safari, network drives, and use over weeks.

## Audit

The audit read all Blood sources, the scripts of the dashboard, the build files and the guides, and searched the styles and exports for unused parts.

| Found | State |
|---|---|
| **Critical:** a request or option with an unusual interval ended the program, because an integer overflowed | Fixed, with property tests |
| The same overflow for times before and after 1970 in one step | Fixed, with a test |
| Logs packed with gzip were not read, although the plan asked for it | Done, with tests |
| Some exceptions had a wrong error category or none | Fixed, with tests |
| Very long messages could be cut inside a character before grouping | Fixed, with a test |
| Structured data of syslog entries ended at an escaped bracket | Fixed, with a test |
| `watch` accepted the same file twice | Fixed, with a test |
| "1 entry ... are missing" in the notes of a report | Fixed |
| The API guide said that the OpenAPI document leaves out the event stream, which it has | Corrected |
| A killed process leaves its session marked `running` | Known issue. Nothing tells a killed process from a slow one |
| Unused code, styles or exports | None found. Four small functions are used by tests only, as a part of the interface of their package |

## Reliability

| Case | Behaviour | Checked by |
|---|---|---|
| Empty file | An empty report | `an empty file is fine` |
| Corrupt file | Broken lines are kept and counted. Of a damaged gzip file, what comes first counts | Property tests, `of a damaged gzip file, what comes before the damage counts` |
| Large file | Memory stays the same: 40 MB on one thread for 1 and for 10 million entries | Benchmarks |
| Interrupted import | Ctrl+C, `kill -9` and a full disk leave whole batches, and the next import goes on there | `tests/end_to_end.sh` |
| Failing database | Requests get 503 or 500 with a reason, and the server goes on | `a database that fails gives an error and not an end` |
| Damaged database | Noticed, whatever byte is damaged, and never written to | `damage is noticed, whatever the damaged byte is` |
| Lost connections | The browser connects again and gets what it missed | `the event stream ... survives lost connections`, browser test |
| Many requests at once | All answered or refused at once, also during an import | `many requests at once are all answered` |
| Restart | An import, an upload and a watched file go on where they stopped | `tests/end_to_end.sh` |
| Rotated logs | Renamed, emptied and missing files are followed | `ingest/tail_tests.blood` |
| Invalid requests | Refused with a reason | `wrong parameters are refused with their names` |
| One bad file among several | It is reported, and the others are read or stored | `a file that cannot be read is reported and the others are stored` |

A mistake that breaks a rule of Blood while the program runs still ends the whole server. That is a property of the language, and the reason for the tests with random input.

## The rest of the report

| Subject | Where |
|---|---|
| Benchmarks | [BENCHMARKS.md](BENCHMARKS.md) |
| Security assessment | [SECURITY.md](../SECURITY.md) |
| Building and installing | [Quick start](../README.md#quick-start), [DEVELOPMENT.md](../DEVELOPMENT.md) |
| Structure of the repository | [README](../README.md#repository), [ARCHITECTURE.md](../ARCHITECTURE.md) |
| Known limitations and what could follow | [Limitations](../README.md#known-limitations), [roadmap](../README.md#roadmap) |
| Release notes | [RELEASE_NOTES.md](RELEASE_NOTES.md) |

## Not done yet

- **The release itself.** After the pull requests are merged, pushing the tag `v1.0.0-experimental` builds a draft, which a person publishes.
- **The workflow for releases has not run**, because it needs that tag.
