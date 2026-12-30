# Progress record

Update this file at the end of every work session. Git holds the authoritative version of every file.

**Current phase:** 7 of 7, audit, testing, benchmarks and release. **Paused on 29 December 2026 at the owner's request**, until the weekly usage limit resets on 31 December. Phases 1 to 6 are complete and await the owner's review.
**Next:** go on with the section "Phase 7, where it stopped" below.

The pull requests build on each other: each phase starts from the branch of the one before.

## How work is done

The owner's directive of 29 December 2026 moved development into Claude Projects. VS Code and the owner's own computer are not part of the workflow. Work runs in a cloud Linux container with a real terminal, Blood compiler and Git. If a later session has no compiler, it must label its code unverified and give the exact commands to check it.

Label every result as **verified** (it ran), **statically reviewed** (it was read) or **unverified**.

## Phase 7, where it stopped

The branch starts from the head of Phase 6 (`5ddd1f5`). Nothing is released, and no pull request for this phase exists yet. It belongs on top of the branch of Phase 6.

**Baseline, before any change (verified):** check and lint clean, 319 Blood tests, the 58 end-to-end checks and 20 browser tests in Chromium passed.

**Read so far:** the engine, ingest, most of the store, the CLI except the end of `cli/database.blood`, the server except `server/openapi.blood`, the benchmark tool and all scripts of the dashboard. **Not read yet:** those two files, the end of `store/query.blood` and of `store/index.blood`, `app.css`, the test scripts in Python, and the documents in `docs/` compared with the program.

### Findings

| # | Finding | State |
|---|---|---|
| F1 | **Critical.** An `--interval` such as 11 or 3601 ended the program with an integer overflow in `engine/analyze.blood` when an error group had errors in more than 1,000 different seconds. One request, `GET /api/stats?interval=11`, ended the whole server | Fixed, with a property test and a test of the API |
| F1b | The same overflow with `steps=1` and times before and after 1970, found by the new property test | Fixed in the engine, with a test |
| F2 | "Unexpected token" counted as an authentication error, and `StackOverflowError`, `FileNotFoundException` and `IllegalArgumentException` had no category | Fixed, with tests |
| F3 | A very long message could be cut inside a character before grouping, which could give two groups with one name when threads were merged | Fixed, with a test |
| F4 | Gzip logs are not read, although the owner's directive lists them. `std.compress` works, as `tests/capabilities/gzip_tests.blood` shows | Done for analysis, import and uploads, with tests. An upload may not unpack to more than the upload limit |
| F5 | `watch a.log a.log` follows one file twice; `serve` refuses this | Fixed, with a test. Packed files are refused there too |
| F6 | A killed process leaves its session marked `running` | Kept as a known issue: nothing tells a killed process from a slow one |
| F7 | In RFC 5424 structured data an escaped `\]` ends the data early | Fixed, with a test |

On 30 December, 8,600 damaged logs through five commands each and 3,500 odd requests with damaged uploads caused no crash, lost connection or status 500.

### Paused on 30 December 2026, 20:00 UTC

The owner asked for a pause until the weekly limit resets on 31 December at 09:00 UTC. Everything is on the branch of this phase. The optimisation below is finished. The comparison with Python is written, but its full measurement has not run, so there are no results in the repository yet.

**Checked at this point:** `blood check`, `blood lint` and the 115 tests of the engine passed on the committed code. The complete Blood tests (331) and the end-to-end checks (63) last passed before the optimisation, and the browser tests before the gzip work. All of them have to run again.

**Optimisation done.** One million entries, one thread, median of nine runs, old and new program in turns:

| Command | Before | After |
|---|---|---|
| `analyze`, text | 777 ms | 699 ms |
| `analyze`, JSON | 1,395 ms | 1,112 ms |
| `filter --level ERROR`, JSON | 889 ms | 713 ms |
| `filter --level ERROR`, text | 325 ms | 333 ms, not faster |

- Duplicates are looked up 64 at a time, so the processor can fetch their places in memory ahead (`Analyzer.settle` in `engine/analyze.blood`).
- The meaning of a field name is remembered by its position in the entry (`Names` in `engine/fields.blood`).
- `--lto thin` makes the program 7 to 11% faster again (text `analyze` 647 ms, `filter` 296 ms, JSON `analyze` 1,031 ms; median of seven runs). The build takes about 105 seconds. It is meant for releases and for the comparison, and is not in any document yet.
- A table of bits for the characters of names brought nothing and was taken out.
- The results are the same as before, except for the elapsed time: compared on three files of a million entries, the samples and 1,500 damaged logs.
- Searches in the database spend their time in the SQLite package, so nothing was changed there. The server answered `/api/stats` for a million entries in 1.6 seconds, and in 1.4 ms when asked again.

### What comes next

1. Build both programs with `--lto thin` (`logforge.main` and `logforge.bench.main`) into `build/`.
2. On an otherwise idle machine and with `blood` on the `PATH`, run `benchmarks/run.py` for 10,000, 100,000, 1 million and 10 million text entries, and for JSON and CSV. Commit the raw results in `benchmarks/results/` and describe them in `docs/BENCHMARKS.md`, with warm-up, caching and what makes the comparison fair. Rust was not added.
3. Finish reading: `server/openapi.blood`, the end of `cli/database.blood`, of `store/query.blood` and of `store/index.blood`, `app.css`, the test scripts, and the documents in `docs/` compared with the program.
4. Review security and reliability: uploads, paths, malformed and oversized input, interrupted imports, database failures, concurrent requests, rotation, restarts.
5. Write `SECURITY.md`, the missing parts of `README.md` (features, configuration, supported formats, stack, benchmark results, testing, limitations, roadmap), GitHub Actions with a pinned and checked Blood 0.0.26, templates for issues and pull requests, a demo GIF, the changelog, release notes, test report and the acceptance checklist.
6. Run everything, open the pull request against the branch of Phase 6, and report to the owner.

## Phase 6 deliverables

| Deliverable | Location | State |
|---|---|---|
| Pages: overview, explorer, error analytics, live monitoring, datasets, reports with comparison | `web/index.html`, `web/assets/js/pages/` | Verified in Chromium |
| Requests with loading, empty and error states, retry, debounce, cancellation, live events | `web/assets/js/api.js`, `load.js`, `live.js` | Verified in Chromium |
| Charts from the server's numbers, each with a table | `web/assets/js/charts.js`, `web/assets/vendor/chart.umd.min.js` | Verified in Chromium |
| Design for desktop, laptop, tablet and phone | `web/assets/css/app.css` | Verified at 1440, 1180, 820 and 390 pixels |
| Files of the dashboard inside the program, with their own access rules and policy | `web/site.blood`, `pack.blood`, `packed.blood`, `server/access.blood`, `logforge-bench pack` | Verified |
| Statistics for charts: `steps`, and filters by text | `engine/analyze.blood`, `server/service.blood`, `api.blood` | Verified |
| Browser test, invented logs with incidents, pictures for the README | `tests/browser_test.py`, `tests/demo_logs.py`, `docs/images/` | Verified |
| Guide | `docs/DASHBOARD.md` | Done |

New: everything in `web/`, `docs/images/`, `docs/DASHBOARD.md`, `tests/browser_test.py`, `tests/demo_logs.py`. Modified: `server/access.blood`, `api.blood`, `service.blood`, `validate.blood`, `openapi.blood` and tests; `engine/analyze.blood` and tests; `bench/main.blood`; the message of `cli/serve.blood`; `tests/end_to_end.sh`; `workspace.blood`, two package files, `.gitattributes`, `.gitignore` and the documents. No Blood package was added. Chart.js 4.6.3 and two fonts are copied into `web/assets/`, with their licences in `web/assets/licenses.txt`.

### For Phase 7

- After any change in `web/`, run `./build/logforge-bench pack` and build again. A test in `bench/` fails otherwise.
- `tests/browser_test.py` needs Playwright for Python and Chromium. In the cloud container it ran with `--browser /opt/pw-browsers/chromium`. It takes about 25 seconds and could run in a CI job.
- Only Chromium was used. Firefox and Safari are worth a look before a release.
- The pictures of the README come from `--shots docs/images`. Take them again after a change of the design.
- Things to decide for a release: whether `serve` should open the browser by itself, and whether times should be shown in the local zone.

## Phase 5 deliverables

| Deliverable | Location | State |
|---|---|---|
| 23 endpoints for entries, search, errors, statistics, services, reports, datasets, monitoring and events | `server/api.blood`, `types.blood`, `service.blood` | Verified |
| Parameter checks, one form for all errors | `server/validate.blood`, `problem.blood` | Verified |
| Uploads and imports from a folder | `server/service.blood` | Verified |
| Live events with reconnection; watched files; retention while serving | `server/live.blood`, `board.blood` | Verified |
| Access rules, rate limit, security headers | `server/access.blood` | Verified |
| Queues between the HTTP workers and the database | `server/desk.blood`, `serve.blood` | Verified |
| OpenAPI document | `server/openapi.blood`, `/api/openapi.json` | Verified against the routes. Not checked with an outside validator |
| Command `serve` | `cli/serve.blood` | Verified |
| Paging, storing of followed files, burst alarm, shared by the commands and the server | `store/page.blood`, `store/follow.blood`, `engine/anomaly.blood` | Verified |
| API guide | `docs/API.md` | Done. Its examples were run |

New: every file in `server/`, `cli/serve.blood`, `store/page.blood`, `store/follow.blood`, their tests, `docs/API.md`. Modified: `store/history.blood`, `query.blood`, `import.blood`, `error.blood` and tests; `engine/anomaly.blood`, `analyze.blood`, `compare.blood`, `parser.blood`; `ingest/ingest.blood`; `cli/watch.blood`, `main.blood` and tests; `tests/end_to_end.sh`, the package files and the documents. Dependencies `http` and `ratelimit`, both Blood's own, now belong to the application.

The names of the endpoints are those of the plan. Added to it: `/api/logs/export`, `/api/reports/{id}/export`, `DELETE /api/reports/{id}`, `/api/datasets/{id}`, `/api/datasets/compare`, `/api/monitor` and `/api/openapi.json`, because the dashboard needs them.

### Notes for Phase 6, all used

- `docs/API.md` has everything the dashboard needs, with a short `EventSource` example. The planned pages map to `/api/stats` (overview, timeline, anomalies), `/api/logs` and `/api/logs/search` (explorer), `/api/errors/groups`, `/api/services`, `/api/stream` with `/api/monitor` (live view), `/api/logs/upload` and `/api/datasets` (uploads), `/api/reports` and `/api/datasets/compare`.
- The files of the dashboard can be served from `Guarded` in `server/access.blood`, or as routes of `Api`. They need their own `Content-Security-Policy`: today every answer says `default-src 'none'`. Keep `'self'` and avoid inline scripts.
- Pages from this server pass the `Origin` check without any change. A development server on another port does not.
- `/api/stats` takes about 1.5 seconds for a million entries. Ask for `detail=totals` for quick numbers, and use the totals in the events.
- A page may be short with `"complete": false`. The explorer must then offer to go on with `next`.
- Text from logs is untrusted. Put it into the page as text and never as HTML.
- To change a parameter or field, change `server/api.blood` or `types.blood`. A test fails when the OpenAPI document or the list of known parameters does not follow.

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

Phase 6, 29 December 2026, Blood 0.0.26, Ubuntu 24.04, Chromium 1243 of Playwright:

| Check | Result |
|---|---|
| `blood check`, `blood lint` | `ok: check`, no findings |
| `blood test` | 319 passed, 0 failed, 0 refused: server and store 70, CLI, engine, ingest, web and bench 178, fundamentals and capabilities 71 |
| `tests/end_to_end.sh` on the built program: also the dashboard and the files it names | 58 passed, 0 failed |
| `tests/browser_test.py` on the built program: uploads reach the server; counts, charts, every filter, pages, exports, error groups, live counters, reports and comparisons against counts made by the script | 20 passed, 0 failed |
| The same test: text with HTML and scripts in messages, services, fields and file names | Shown as text, nothing ran, and the browser reported no violation of the policy |
| The same test: server stopped and started again, a page file that cannot be loaded, refused imports, keyboard, four widths | As described in `docs/DASHBOARD.md` |
| axe-core 4.10.3 on eight views at 1440 and 390 pixels, WCAG 2.2 AA and good practice | No violations left. It could not judge the contrast of some elements on images or behind others |
| ESLint 9, once, for undefined and unused names | No findings |
| A million entries in the browser | Overview 1.4 seconds at first and 0.06 after that, first page of the explorer 0.03, a search without a match 1.6, export of 105 MB without an error |

Phase 5, 29 December 2026, Blood 0.0.26, Ubuntu 24.04:

| Check | Result |
|---|---|
| `blood check`, `blood lint` | `ok: check`, no findings |
| `blood test` | 313 passed, 0 failed, 0 refused: CLI 39, server 35, store 34, engine, ingest and bench 134, fundamentals and capabilities 71 |
| Requests over real connections on `127.0.0.1`: 15 malformed ones, 100 at once during an upload, answers of over 4 MB, clients that leave early | Answered or refused as intended, and the server went on |
| Event stream: new entries, eight lost connections, reconnection with `Last-Event-ID`, too many listeners | As described in `docs/API.md` |
| Database locked by another program; database that fails | 503 and 500 with a reason, and writing works again afterwards |
| 300 random cursors | Refused or answered, and never a trap |
| `tests/end_to_end.sh` on the built program: also listening address, a port in use, `import` beside the server, killed during an upload, Ctrl+C with a listener, SIGTERM | 56 passed, 0 failed |
| Heavy regular expressions on a million entries through the API | Ended after 2 seconds, with 72 MB of memory |
| Speed and memory with a million entries | `docs/BENCHMARKS.md` |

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
| The dashboard's files are packed into the program | One file to install, nothing on the disk to find or change. Blood cannot include files while compiling, so a developer command writes them into a source file |
| JavaScript modules without a framework, a build step or Node.js | The owner's rule. The browser loads the files as they are written |
| Chart.js for timelines and comparisons, lists with bars for rankings | Suggested by the owner, MIT, no dependencies to install, works under a strict policy. Rankings stay text that can be read, copied and clicked |
| Chart.js 4.6.3 and not 4.6.4 | The newer one was five days old |
| Only severity has colours, and errors are at the bottom of each column | Red always means errors, and their number can be compared along one line |
| Dark only | The owner asked for dark first. All colours are in one place, so a light design can follow |
| The filters are in the address | Views can be bookmarked and shared, and Back works |
| The engine limits the steps of a chart, not the page | The owner's rule: no processing in JavaScript |
| Overview does not mark bursts of ordinary entries in its chart | Every morning is one. They are still in the list below it |
| A link from another site may open the dashboard, nothing else | It would otherwise be refused with an error page. The API stays closed |
| `/api/logs/search` accepts `exclude` alone | The explorer offers it, and there was no reason to refuse it |
| The browser test is in Python | The owner allows Python for auxiliary scripts. It also checks LogForge's numbers with separate code |
| Listening on `127.0.0.1` cannot be changed by an option | The server has no accounts. SSH forwarding reaches it safely from elsewhere |
| Server-sent events | News flows in one direction, browsers reconnect on their own, and `http` supports them. The owner preferred them |
| Events never quote entries | The owner's rule. The page asks for entries with its own filters |
| An upload is the raw body, not a form | `http` has no multipart parser, and `fetch` can send a file as it is |
| Uploads are imported from a file system in memory by the usual import | One way to recognise, continue and redact. No temporary files with secrets |
| Uploads are always redacted | Whoever reaches the server can read what is stored |
| Importing from the server's disk only from a folder named at the start | Protection against reading any file |
| Unknown parameters are errors | A misspelled filter would otherwise return everything |
| Datasets are the sessions of the store | The same thing with the word of the plan |
| Separate queues for quick reads, analyses and changes | A long import must not stop the others |
| The server looks at the database twice a second | It then also notices what other programs store |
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

- The dashboard in Firefox, Safari, and on a real phone. Phones were imitated by the size of the window.
- The dashboard with a screen reader. Names, roles and keys were checked by programs only.
- The dashboard open for days, and its memory over time.
- That a listener which reads too slowly is disconnected. The limits are set, and were only reviewed.
- The server over days, and on systems with few threads allowed. It uses about 60.
- The OpenAPI document with other tools.
- A real power failure. Killed processes and full disks were tested.
- The database on network drives, and with more than 10 million entries.
- Whether the redaction rules find the secrets of real logs. They were tested with invented ones.
- Windows, WSL2 and macOS.
- Any behaviour marked "documented" in the compatibility report.
- Speed on real logs. The benchmarks use invented ones.
- `watch` on network drives and over days.
- How spreadsheets show the protected CSV cells.

## Known issues

- The dashboard exports at most 20 parts of up to 50,000 entries as one file, and says so when there are more.
- Unusual periods on Overview compare each step with the 20 before it, so a normal morning is listed as "Many entries".
- Clicking an entry's row opens it, so its text can only be selected in the opened entry.
- A browser allows about six connections to one server. Each visible page holds one for live events, so a seventh window waits.
- Every user of the same computer can use the server while it runs.
- An upload is held in memory up to three times: 83 MB took 420 MB.
- Refusals that `http` sends before LogForge sees a request are plain text, not JSON.
- After a restart, `serve --watch` goes on where it stopped only if the file is still the same one. A file that was replaced meanwhile is read from its start.
- `blood-lang.org` is blocked from the cloud environment. The repository supplied the same installer and guides.
- `sql` cannot run `REGEXP`, `FdLineReader` cannot follow a growing file, and `std.time` reads only RFC 3339 timestamps. The compatibility report gives the alternatives.

- Service names in text logs are found by position, so an unusual layout can name the wrong word. `ParseOptions.guess_service` turns this off.
- In plain text, an unknown severity word stays in the message, because it cannot be told from an ordinary word.
- Redaction finds secrets by name or shape only. `docs/DATABASE.md` lists what it misses. Output is redacted only with `--redact`.
- Importing a file after `watch --store` has followed it stores its entries twice.
- `watch --store` misses the last lines of a log that was rotated while it was not running.
- A killed process leaves its session marked `running`.
- SQLite's Blood package has slow or limited cases, listed under "SQLite in practice" in the compatibility report.
- Only gzip is unpacked, and only from files and uploads. Standard input needs `gzip -dc` in front. A packed file is read on one thread.
- Entries exported as `--format json` are one array, which LogForge does not read back. Use `jsonl`.
- When a file is emptied in place, lines written since the last look are lost to `watch`.

## Remaining

Phase 7, as listed at the top, and the owner's review of Phases 1 to 6.
