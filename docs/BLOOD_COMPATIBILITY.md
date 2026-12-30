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
| Gzip | `std.compress.gzip.compress`, `decompress(input, max_out)`, `Decoder.push_bounded` | Tested, and used for packed logs, `ingest/ingest.blood`. Unpacks a gzip file of 3 GB of text in 13 MB of memory |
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
| SQLite at scale | Files of 1.7 GB with 10 million entries, write-ahead log, crash recovery, `VACUUM`, foreign keys, migrations. Tested, `store/`. SQLite 3.55 reads the files and finds them sound | See [SQLite in practice](#sqlite-in-practice) |
| HTTP through `http` | Routes, typed parameters, JSON, problem answers, workers, limits and graceful shutdown. Tested, `server/` | See [HTTP in practice](#http-in-practice). No multipart parser. Request bodies are buffered, with a 1 MiB default limit (`Config.max_body`) |
| Live events | `http.Outcome.Sse`, `http.SseHub.Memory`. Tested with lost and returning connections, `server/server_tests.blood` | Not in the basic `http.App` interface; needs `http.Exchange` |
| OpenAPI | `std.JsonSchema` makes the schemas, and `http.Router` knows the routes. Tested, `server/openapi_tests.blood` | `http` has no finished document. LogForge puts it together |
| Rate limits | `ratelimit.AtomicLimiter`. Tested | |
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

- A value inside an `Option` cannot be changed in place: `if x is .Some(v) { v.n += 1 }` changes a copy (tested). `Contents` in `ingest/ingest.blood` keeps plain fields for that reason.
- `blood build` has no whole-program optimisation unless `--lto thin` is given, which made LogForge 7 to 11% faster.
- A trap in a request handler ends the whole server (documented), so input must never reach one.
- `std.Map` has a predictable hash (documented). Use `std.SecureMap` for keys taken from logs.
- A forked task may raise one error type.
- One SQLite connection writes at a time (tested). Writes are batched.
- With `sql.sqlite.Open` defaults, a power failure can lose the most recent commits (documented: WAL with `synchronous = NORMAL`).

## SQLite in practice

Found by measuring `sql.sqlite` with 1 to 10 million entries. The first column is what LogForge must avoid.

| Behaviour | What LogForge does |
|---|---|
| `min(id)` and `max(id)` read the whole table | `ORDER BY id LIMIT 1`, which is instant |
| A condition on a column did not use a partial index (`CREATE INDEX ... WHERE`) | Full indexes only |
| `OFFSET`, `count(*)` over a `LIMIT`, and the list of a `NOT IN` keep all their rows in memory, and fail above 128 MB | Counts in steps, and uses `DISTINCT` in the list |
| `MATCH` with several words collects all matches of each, and fails above 128 MB | Looks up only the rarest word; the engine checks the rest |
| `id IN (SELECT rowid FROM search ...)` did not start from the text index | Fetches the ids first, then the rows |
| One transaction in WAL mode cannot be larger than 1 GiB, which includes `VACUUM` (documented) | Leaves WAL mode to compact |
| A database path that is a link is refused | Follows the link first |
| A full disk and a damaged file are the same error | The message names both |
| `VACUUM INTO` is missing | Copies the file and its log while it holds the write lock, then checks the copy |
| `trusted: false` checks the structure of the whole file when it is opened | Used before writing only, because it takes about a quarter of a second for a million entries |

Also: `std.sys.Fs.stat` describes a link and not the file it leads to. `stat_follow_os` follows it.

## HTTP in practice

Found while building the server with `http`.

| Behaviour | What LogForge does |
|---|---|
| A handler that runs on a worker may only use services that threads can share. `sql.Db` is not one | Workers pass requests over a channel to tasks that own the database |
| A handler on the main thread blocks all connections | Every address uses `body_plan: .Worker` |
| `Channel.send` waits when the channel is full, although it returns a `Full` error in its type | `try_send`, which refuses at once |
| Signals that arrive before `std.sys.Signals.open` end the process, also when only another thread existed by then | Opens them before the first thread starts |
| Unknown query parameters are ignored | Compares them with the parameters that the address declares |
| Errors for wrong parameters, bodies, addresses and methods have different forms | Middleware gives all of them one form. The refusals that `http` sends before any handler stay plain text |
| A trap in a handler ends the server. Cutting a `str` inside a letter is one | Looks at the bytes first, and tests with random input |
| `Host` is required but not checked | Accepts only names of this computer |

## Large files

A throwaway Blood program counted the lines of a generated 434 MB file with `FdLineReader`. It read all 5,000,000 lines in 0.17 seconds and used 13 MB of memory at its peak.

This was one run on a 4-core cloud machine with the file already in memory, and it did no parsing. It shows that memory stays small. It is not a LogForge benchmark.

## Access each package needs

| Package | Capabilities |
|---|---|
| `regex`, `csv`, `html`, `ratelimit` | None |
| `sql` | `Clock` |
| `sql.sqlite` | `Clock`, `Fs`, `Stdio` |
| `http` | `Clock`, `Fs`, `Net`, `Process`, `Random`, `Scheduler` |
| `watch` | `Clock`, `Env`, `Fs`, and native calls (`allow_ffi`) |

## Sources

- The Blood repository at tag `v0.0.26` and its `dev` branch: `README.md`, `AGENTS.md`, `skills/blood/`, `docs/guide/`, `.github/SECURITY.md`, package READMEs and source.
- `blood guide`, `blood map --sig`, `blood show` and `blood pkg` from the installed compiler.
- `blood-lang.org` could not be opened from the cloud environment. Its source is in the repository under `site/`; the installer and guides were read from the repository.
