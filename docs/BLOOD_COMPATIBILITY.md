# Blood compatibility report

Checked on 29 December 2026 against Blood **0.0.26**, the newest release tag, on Ubuntu 24.04 x86-64.

**Conclusion:** no LogForge requirement needs another language in the application. SQLite, HTTP, live events, regex, CSV, JSON and gzip all exist in Blood and passed tests here. The main risks are Blood's pre-alpha status and the limits listed below.

How to read the evidence:

- **Tested** means a test in this repository passed.
- **Documented** means Blood's own documentation or source says so. It was not run here.
- Blood marks some packages "early". It does not mark `regex`, `csv`, `sql`, `sql.sqlite`, `bsqlite`, `http` or `watch` that way, but the whole language is pre-alpha.

## Fully supported for LogForge's needs

| Need | Package and API | Evidence |
|---|---|---|
| Types, generics, ownership, failures, services | Language | Tested, `examples/fundamentals` |
| Collections | `Vec`, `Map`, `Set`, `std.SecureMap` | Tested |
| Whole-file and line-by-line reading | `std.sys.Fs.read_text`, `std.sys.Fs.open`, `std.io.FdLineReader.next_line_bytes`, `std.io.Options.bounded` | Tested, and see [Large files](#large-files) |
| Text and bytes | `str`, `std.text.from_utf8`, `std.bytes.Bytes` | Tested |
| JSON | `@derive(std.Json)`, `std.json.encode`, `std.json.decode<T>`, `std.json.Cursor.field` | Tested |
| CSV | `csv.Cursor.next_record`, `csv.OwnedRecord.field`, `csv.write_field` | Tested. `csv.StreamReader.feed` for chunks is documented |
| Regex | `regex.Matcher.compile`, `regex.is_match`, `regex.find`, `regex.find_all`, `regex.Matcher.captures` | Tested, including a pattern that ruins backtracking engines |
| Gzip | `std.compress.gzip.compress`, `decompress(input, max_out)`, `Decoder.push_bounded` | Tested, including an output limit and chunked decoding |
| Command line | `@derive(cli.Command)`, `cli.parse_versioned`, `cli.help`, `cli.report` | Tested, `cli/` |
| Parallel work | `std.tasks.PoolTasks`, `run_workers`, `par_map`, `all`, `scope`, `std.sync.Channel` | Tested, `ingest/parallel.blood` |
| Ctrl+C and termination | `std.sys.Signals.open`, `try_recv`, `wait` | Tested, `tests/end_to_end.sh`. Usable only on the thread that opened it |
| Replacing a file as a whole | `std.sys.AtomicFile` | Tested |
| HTML escaping | `html.escape_text` | Tested, `engine/render_tests.blood` |
| Tests | `test`, `std.Tape`, `std.sys.MemFs`, `std.sys.Stdio.Capture`, `std.r#test.TempDir` | Tested |

## Partially supported

| Need | What works | What is missing |
|---|---|---|
| SQLite through `sql` and `sql.sqlite` | `sql.insert_many`, `sql"... $value"`, `sql.sqlite.Open`, `sql.sqlite.Memory`, FTS5 `MATCH`. All tested | `REGEXP` (tested: refused). Documented gaps: `EXPLAIN`, `ANALYZE`, recursive `WITH`, `RIGHT` and `FULL` joins, FTS5 `prefix=` |
| HTTP through `http` | `@derive(http.Api)`, `http.App`, `http.call`, `http.BoundServer`. JSON, 404 and 405 tested in memory | No multipart parser was found in the source. Request bodies are buffered, with a 1 MiB default limit (`Config.max_body`) |
| Live events | `http.Outcome.Sse`, `http.SseHub.Memory`, `http.Ticker`. Tested over a real local socket | Not in the basic `http.App` interface; needs `http.Exchange` |
| Timestamps through `std.time` | `parse_rfc3339`, `format_rfc3339`. Tested | No parser for Apache, syslog or comma-fraction formats (tested: refused). LogForge must write these |
| Following a growing file | `std.sys.Fs.read_some` and `read_at` continue after the end. Tested, and used by `watch` | `FdLineReader` stays at the end of the file. Tested |
| File change events through `watch` | `watch.Watch.open`, `attach`, `next_batch`. Tested | `next_batch` needs `std.os.Libc`, so the package that uses it must declare `ffi` |
| Benchmarks and profiles | `blood bench`, `blood profile --alloc`. Both ran | `blood bench` functions cannot use files or other services. CPU counters were not available in the container |
| Editors | Syntax highlighting for VS Code; `blood lsp` reported a type error in a live check | The VS Code extension does not start `blood lsp`. Completion and rename are missing |

## Experimental

| Item | Consequence |
|---|---|
| Whole language: "will change a lot, with no backward compatibility before 1.0" | The compiler and packages are pinned |
| Ownership checker "still accepts some unsafe programs" | Memory safety is strong but not guaranteed |
| Cryptography and TLS are unaudited | LogForge will not use Blood TLS. `http` depends on the `tls` package even for plain HTTP |
| Native Windows | Use Linux or WSL2 |

## Missing

- Imports: use full names such as `std.sys.Fs.read_text`.
- Trait objects (`dyn`), associated types and generic trait methods: use enums or services.
- Regex backreferences and lookbehind in `regex.Matcher` (tested: refused). A separate engine, `regex.compile_pcre`, documents both.
- A ready-made package for grouping similar log messages or detecting anomalies. LogForge will write these in Blood.

## Limits that shape the design

- A trap in a request handler ends the whole server (documented), so input must never reach one.
- `std.Map` has a predictable hash (documented). Use `std.SecureMap` for keys taken from logs.
- A forked task may raise one error type.
- One SQLite connection writes at a time (documented). Writes will be batched.
- With `sql.sqlite.Open` defaults, a power failure can lose the most recent commits (documented: WAL with `synchronous = NORMAL`).

## Large files

A throwaway Blood program counted the lines of a generated 434 MB file with `FdLineReader`. It read all 5,000,000 lines in 0.17 seconds and used 13 MB of memory at its peak.

This was one run on a 4-core cloud machine with the file already in memory, and it did no parsing. It shows that memory stays small. It is not a LogForge benchmark.

## Access each package needs

| Package | Capabilities |
|---|---|
| `regex`, `csv`, `html` | None |
| `sql` | `Clock` |
| `sql.sqlite` | `Clock`, `Fs`, `Stdio` |
| `http` | `Clock`, `Fs`, `Net`, `Process`, `Random`, `Scheduler` |
| `watch` | `Clock`, `Env`, `Fs`, and native calls (`allow_ffi`) |

## Sources

- The Blood repository at tag `v0.0.26` and its `dev` branch: `README.md`, `AGENTS.md`, `skills/blood/`, `docs/guide/`, `.github/SECURITY.md`, package READMEs and source.
- `blood guide`, `blood map --sig`, `blood show` and `blood pkg` from the installed compiler.
- `blood-lang.org` could not be opened from the cloud environment. Its source is in the repository under `site/`; the installer and guides were read from the repository.
