# Using the engine

The engine turns bytes into records, selects records and summarises them. The command line, and later the HTTP server, use it through the interfaces below.

## Analyse files

`logforge.ingest` opens files. The engine itself never does.

```blood
let filter = logforge.engine.filter.FilterSpec { min_severity: .Some(.Warn), services: ["billing"] }.compile()?
let options = logforge.engine.analyze.AnalyzeOptions { key: logforge.ingest.random_key()? }
let (result, _) = logforge.ingest.analyze(["app.log"], logforge.engine.parse.ParseOptions {}, filter, options, logforge.ingest.RunOptions {}, { _ => true })?
let text = logforge.engine.export.report_json(result.report)
```

| To | Use |
|---|---|
| Analyse files on several threads | `ingest.analyze`. Its last argument receives progress and returns false to stop |
| The same, but stop on a signal | `ingest.prepare`, then `Plan.run_here` or `Plan.run_workers` |
| Analyse files on the calling thread, without `Tasks` | `ingest.analyze_files` |
| Analyse input that is not a file | `ingest.analyze_stream` |
| Handle records one at a time | `ingest.read_file`, or `ingest.Source` to stop early |
| Follow a growing file | `ingest.Tail`: call `poll` at an interval |
| Parse bytes from anywhere | `engine.parse.Parser`: `begin`, `feed` each chunk, call `next` until it returns false, then `finish` and call `next` again |
| Go on where an earlier read stopped | `Parser.position`, then `ingest.Source.open_at`, or `TailStart.At` for `ingest.Tail` |
| Hide secrets | `ParseOptions.redact`, or `Redactor.apply` on one record |
| Keep and search records later | [`logforge.store`](DATABASE.md#for-developers) |
| Combine analyses | `Analyzer.merge`, in input order and with the same options |
| Compare two analyses | `engine.analyze.compare` |
| Show a report | `engine.render.report_text`, `report_html`, or `engine.export` |

A parser fills the same `LogRecord` every time. Clone what you keep.

## Records

| Part | Source |
|---|---|
| `timestamp` | UTC. `None` when the entry has none that can be read |
| `severity`, `label` | Normalised level, and the word as written |
| `message` | Decoded text. Includes continuation lines such as a stack trace |
| `service`, `thread`, `request_id` | `None` when unknown |
| `fields` | Everything else that had a name. Nested JSON names are joined with dots |
| `source`, `line`, `line_count` | File, first line and number of lines |
| `raw()` | The original entry |
| `problem`, `lossy`, `truncated` | Did not fit its format; had invalid UTF-8; was cut at the size limit |

## Formats

By default the first line decides whether the input is CSV: it must be a header with a message column and a timestamp or severity column. Otherwise each entry that is a valid JSON object is read as JSON, and everything else as text. `FormatChoice.Only` requires one format. An entry that does not fit is read as text, kept, and counted in `malformed`.

| Format | Recognised |
|---|---|
| Text | ISO 8601 and RFC 3339, with a dot or comma fraction; access log; syslog RFC 3164 and 5424; `Fri Jan 02 03:04:05 2026`; 10, 13, 16 or 19 digit epoch times; `key=value` lines; Python, Log4j, Spring Boot and nginx error layouts |
| JSON | One object per line. Names are configurable with `FieldMap`; common ones work already |
| CSV | Comma, semicolon, tab or pipe. Quoted fields may contain line breaks. Columns come from the header or `csv_columns` |

A timestamp without a zone uses `Context.offset_seconds`, which is UTC by default. A syslog timestamp has no year; it gets the latest year that is not after the file's modification time.

| Level | Also written |
|---|---|
| `TRACE` | `VERBOSE`, `TRC` |
| `DEBUG` | `DBG` |
| `INFO` | `INFORMATION`, `INF` |
| `NOTICE` | |
| `WARN` | `WARNING`, `WRN` |
| `ERROR` | `ERR`, `SEVERE` |
| `FATAL` | `CRITICAL`, `CRIT`, `ALERT`, `EMERG`, `PANIC` |
| `UNKNOWN` | Missing, or a name not listed here |

In a JSON or CSV severity field, numbers 0 to 7 are read as syslog levels and 10 to 60 as Pino levels.

## Search and filters

`SearchSpec` takes terms that must all match, terms of which one must match, and terms that must not. Each term is a substring, a whole word, the complete message or a regular expression, and ignores case unless told otherwise. Regular expressions run in time proportional to the text, so a hostile pattern cannot hang a search.

`FilterSpec` combines minimum or exact severity, a date range, a daily time window, source patterns with `*` and `?`, services, a request identifier, error categories and a search. All that are set must hold. For anything else, build a `Condition` from `All`, `Any` and `NoneOf`.

Entries without a timestamp never match a date or time filter.

## Redaction

`engine.redact.Redactor.compile(patterns)` returns the built-in rules together with your own regular expressions. With `ParseOptions { redact: .Some(it) }`, every record leaves the parser without the secrets it recognises: values after names such as `password` or `api_key`, `Authorization` headers, passwords in URLs, private keys, JSON web tokens and well-known access keys. They are replaced in the original text and in every decoded part, so no copy is left in the record. Rules cannot recognise every secret; [the limits](DATABASE.md#secrets) are listed.

## Error groups

Messages belong together when they are the same after their variable parts are replaced:

| Message | Template |
|---|---|
| `Database connection failed for user 102` | `Database connection failed for user <n>` |
| `peer 10.0.0.1:443 closed` | `peer <ip> closed` |
| `HTTP 500 from api` | `HTTP 500 from api` |

A number after words such as `HTTP`, `status` or `code` is kept, so different status codes stay apart. `GroupingRules` turns each rule on or off and accepts your own patterns. Each group also gets a category, such as `timeout` or `database`, from a fixed word list.

Names are not recognised as variable: `login failed for ana` and `login failed for bob` are two groups unless you add a rule.

`similar_percent` also joins groups whose words mostly agree, position by position. It is 0, which means off, by default.

A group has `every_seconds`, the average time between its errors, and a `trend` between the halves of the period. `repeated_error_count` counts groups with at least three errors.

## Anomalies

`engine.anomaly.Detector` receives one count per step and compares it with the average and standard deviation of the last 20. It needs five steps of history, and a count must be at least five to be high. The spread is never taken as less than the square root of the average, because independent events vary by that much.

The report lists bursts of errors, overall and for each frequent group, and unusually high or low numbers of entries. These rules find sudden changes. They do not learn, and they do not know weekends or nights.

## Limits

| Limit | Default | When reached |
|---|---|---|
| Entry size | 1 MiB, 1,000 lines | Cut, and counted in `truncated` |
| Metadata fields per entry | 256 | The rest stay in `raw()` only |
| Message templates | 50,000 | `complete` is false and `ungrouped` counts the rest |
| Services | 10,000 | `complete` is false |
| Distinct entries remembered for duplicates | 1,048,576 | `duplicates_complete` is false |
| Timeline steps | 1,000 | Steps become longer |
| Threads | 64 | More are not started |

Not supported: UTF-16 (refused with an error), JSON objects spread over several lines, and timestamps with month names in other languages.
