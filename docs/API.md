# HTTP API

`logforge serve` answers requests from programs and browsers on the same computer. It is written in Blood and uses the same engine and database as the commands. The [dashboard](DASHBOARD.md) at `http://127.0.0.1:8471/` is one of its clients.

```sh
logforge serve --watch /var/log/app.log --import-dir ~/logs
curl http://127.0.0.1:8471/api/health
```

| Option | Meaning |
|---|---|
| `--port 8471` | Port. `0` takes a free one, and the first line of output names it |
| `--watch FILE` | Follow this file and store what is added to it. Repeat for several |
| `--max-upload 100` | Largest upload in MB, at most 1024 |
| `--import-dir DIR` | Let requests import files from this folder. Without it they can only upload |
| `--db FILE` | The database, as for every command |
| `--verbose` | Print one line for each request, without the values of its parameters |

Ctrl+C or SIGTERM ends it. Requests that are being answered have three seconds to finish.

**The server is for one person on one computer.** It has no accounts and no encryption, so it listens on `127.0.0.1` and has no option to change that. [Security](#security) explains what this protects and what more a remote server would need.

A machine-readable description is at `/api/openapi.json` (OpenAPI 3.1). It is made from the same definitions as the server, so it has every parameter and field. It does not list the event stream.

## Endpoints

| Method and address | Purpose |
|---|---|
| `GET /api/health` | Whether the server and its database work |
| `GET /api/logs` | [Entries](#entries) with filters, sorting and pages |
| `GET /api/logs/search` | The same, chosen by a text |
| `GET /api/logs/{id}` | One entry with its original text |
| `GET /api/logs/export` | Entries as a JSON Lines, CSV or text file |
| `POST /api/logs/upload` | [Store a log](#upload-a-log) that is sent as the body |
| `GET /api/errors` | Entries of severity ERROR and FATAL |
| `GET /api/errors/groups` | [Errors with the same message](#error-groups-and-services), counted together |
| `GET /api/services` | Services with their numbers of entries and errors |
| `GET /api/stats` | [Totals and a report](#statistics): severities, services, errors, timeline, unusual periods |
| `GET /api/reports` | [Saved reports](#reports) |
| `POST /api/reports` | Analyse entries and save the result |
| `GET /api/reports/{id}` | A saved report |
| `GET /api/reports/{id}/export` | A saved report as JSON, CSV, HTML or text |
| `DELETE /api/reports/{id}` | Delete a saved report. Its entries stay |
| `GET /api/datasets` | [Datasets](#datasets): each import, upload or time of watching makes one |
| `POST /api/datasets` | Import files from the import folder |
| `GET /api/datasets/{id}` | A dataset with its files |
| `GET /api/datasets/compare` | Compare two datasets |
| `DELETE /api/datasets/{id}` | Delete a dataset with all its entries |
| `GET /api/monitor` | What is being watched, and how that goes |
| `GET /api/stream` | [Live events](#live-events) |
| `GET /api/openapi.json` | This interface as an OpenAPI document |

`HEAD` works wherever `GET` does, except for the stream.

## In general

- Answers are JSON. Times are RFC 3339 text in UTC, such as `2026-01-02T08:01:12.031Z`. A value that is not known is `null` or left out, as each section says.
- A parameter that may have several values is repeated: `?service=api&service=auth`. At most 50 values are taken, each of up to 2,000 bytes.
- An unknown parameter is an error, so that a misspelled filter never returns everything.
- In an address, write `+` as `%2B` and a space as `%20`.

### Errors

Every error has one form, `application/problem+json` (RFC 9457). `code` is a fixed word for programs, and `detail` is for people.

```json
{"type":"about:blank","title":"Bad Request","status":400,"code":"unknown_parameter","detail":"there is no parameter \"limt\" here"}
```

| Status | `code` | Meaning |
|---|---|---|
| 400 | `bad_parameter` | A value is not allowed. `detail` names the parameter |
| 400 | `unknown_parameter` | This address has no such parameter |
| 400 | `bad_search` | The regular expression has a mistake |
| 400 | `bad_request` | A value has the wrong type, or the request cannot be understood |
| 403 | `forbidden` | The request comes from another page or names another host |
| 403 | `imports_off` | The server was started without `--import-dir` |
| 404 | `not_found` | There is nothing at this address |
| 404 | `no_entry`, `no_report`, `no_dataset` | There is none with this number |
| 405 | `method_not_allowed` | The `Allow` header lists the methods that work here |
| 409 | `in_use` | The dataset receives the entries of watched files |
| 409 | `refused` | The database cannot do this, and `detail` says why |
| 413 | `too_large` | The body is larger than allowed |
| 415 | `unsupported_type` | The upload is packed with something other than gzip, UTF-16, not text, or a form |
| 422 | `bad_body` | The JSON body has a mistake or a wrong value |
| 422 | `empty_upload`, `bad_upload` | The upload has no content, or cannot be read |
| 422 | `no_file` | The import folder has no such file |
| 429 | `too_many_requests` | More than 200 requests a second. See `Retry-After` |
| 500 | `internal` | A mistake in LogForge. Details are in the output of the server only |
| 500 | `database_damaged` | The disk is full, or the database is damaged |
| 503 | `database_busy` | Another program has been writing for more than five seconds. See `Retry-After` |
| 503 | `database_unavailable`, `database_newer` | The database cannot be opened |
| 503 | `overloaded` | Too many requests are waiting. See `Retry-After` |
| 503 | `too_many_listeners` | 16 programs already listen to the stream |
| 503 | `too_much` | The analysis takes longer than 30 seconds |
| 503 | `stopping` | The server is ending |

Blood's `http` package refuses some requests before LogForge sees them, and answers with plain text: a request that is no HTTP (400), one that arrives too slowly (408), a chunked body over the limit (413), headers over the limit (431), and more than 128 requests at the same moment (503).

## Entries

`GET /api/logs`, `/api/logs/search`, `/api/errors` and `/api/logs/export` choose entries in the same way.

### Filters

All that are given must hold.

| Parameter | Keeps entries |
|---|---|
| `dataset` | Of this dataset. Repeatable |
| `level` | Of this severity or worse: `TRACE`, `DEBUG`, `INFO`, `NOTICE`, `WARN`, `ERROR`, `FATAL` |
| `severity` | Of exactly this severity, or `UNKNOWN`. Repeatable |
| `from`, `to` | In this period. A date alone includes the whole day |
| `zone` | No filter: the zone of `from` and `to` when they name none, such as `+05:30`. UTC otherwise |
| `service` | Of this service. Repeatable |
| `source` | From files whose name matches, such as `api*`. Repeatable |
| `category` | In this error category, such as `timeout` or `database`. Repeatable |
| `request_id` | With this request |
| `group` | In this [error group](#error-groups-and-services), by its `id` |

These choose by text, everywhere but in `/api/logs`:

| Parameter | Keeps entries |
|---|---|
| `q` | With this text. Repeat to require several. `/api/logs/search` needs `q`, `any` or `exclude` |
| `any` | With at least one of these texts |
| `exclude` | Without this text |
| `mode` | How texts are meant: `text` (default), `word` or `regex` |
| `case_sensitive` | `true` to tell capitals apart |

### Order and pages

| Parameter | Meaning |
|---|---|
| `limit` | Entries in a page, 1 to 1,000. 100 without it |
| `cursor` | The `next` of the page before |
| `sort` | `time` (default), or `entry` for the order in which they were stored |
| `order` | `desc` (default, newest first) or `asc` |

```sh
curl 'http://127.0.0.1:8471/api/logs?level=ERROR&service=auth&limit=1'
```

```json
{
  "entries": [
    {"id": 12, "dataset": 2, "timestamp": "2026-01-02T08:02:05Z", "severity": "ERROR",
     "service": "auth", "request_id": "req-1008",
     "message": "HTTP 401 for client 10.0.0.7: invalid token", "source": "app.log", "line": 17}
  ],
  "next": "t1767340925000000000.12",
  "searched": 2,
  "complete": true
}
```

- Ask for the next page with the same parameters and `cursor` set to `next`. The last page has `"next": null`. A cursor is a place and not a number of entries to skip, so later pages are as fast as the first, and new entries neither repeat nor hide others.
- `searched` counts the entries that were looked at. **`"complete": false` means that the two seconds for one search ran out.** The page may then be short or empty, and `next` goes on from there.
- A page also ends early at 8 MB.
- Entries without a time come last in either direction.
- `service`, `thread`, `request_id`, `fields` and `problem` are left out when an entry has none. `fields` holds what else the entry says, and `problem` what was wrong with it.

`GET /api/logs/{id}` adds `format`, `raw` (the original text), `lines`, `truncated` and `lossy` (it was not valid UTF-8).

### Export

`GET /api/logs/export` takes the same parameters and `format`: `jsonl` (default), `csv` or `text`. One answer has at most 50,000 entries or 8 MB. When there are more, the header `X-Next-Cursor` has the `cursor` for the next part. Only the first part of a CSV file has a line with column names, so the parts can be put together. CSV cells that a spreadsheet would run get a `'` in front.

```sh
curl -OJ 'http://127.0.0.1:8471/api/logs/export?format=csv&level=WARN'
```

## Upload a log

`POST /api/logs/upload` stores its body as a dataset. Send the log itself, not a form.

```sh
curl --data-binary @app.log 'http://127.0.0.1:8471/api/logs/upload?name=app.log'
```

```json
{
  "dataset": 2,
  "files": [{"path": "app.log", "outcome": "imported", "entries": 13, "stored": 13, "earlier_dataset": null, "error": null}],
  "stored": 13, "redacted": 0, "elapsed_ms": 1
}
```

| Parameter | Meaning |
|---|---|
| `name` | Name of the file without a folder. `upload.log` without it |
| `format` | `auto` (default), `text`, `json` or `csv` |
| `zone` | Zone of timestamps that name none, such as `+05:30` |
| `multiline` | Which lines continue an entry: `indented` (default), `timestamp` or `off` |
| `again` | `true` stores a log that is already stored |

- The status is 201 with a `Location` for a new dataset, and 200 with `"dataset": null` when everything was known.
- A log is recognised by its content. `outcome` is `imported`; `continued`, when it had grown and only the end was new; or `known`. So a broken upload can be sent again, and goes on where it stopped.
- Passwords, tokens and keys are replaced with `[redacted]` before anything is stored, and this cannot be turned off here. `redacted` counts the entries where that happened. The rules [can miss some](DATABASE.md#secrets).
- A log may be packed with gzip. The limit then counts for the unpacked text too. For a log over the limit, use `logforge import` or the import folder.

## Error groups and services

`GET /api/errors/groups` joins errors whose messages differ only in numbers, addresses and the like. `GET /api/services` ranks services by entries. Both take `dataset`, `from`, `to`, `zone` and `limit` (1 to 1,000), and say in `more` whether there are others. For groups, `sort` is `errors` (default, most frequent first) or `latest`.

```json
{
  "groups": [
    {"id": 1, "template": "Database connection failed for user <n>", "category": "database", "errors": 3,
     "datasets": 1, "first": "2026-01-02T08:01:12.031Z", "last": "2026-01-02T08:01:14.377Z", "first_dataset": 2}
  ],
  "more": true
}
```

`GET /api/errors?group=1` then lists the errors of a group.

## Statistics

`GET /api/stats` analyses the entries that the [filters](#filters) choose, including those by text.

| Parameter | Meaning |
|---|---|
| `detail` | `totals` gives the totals of everything only, at once and without filters. `full` is the default |
| `top` | Length of each ranking, 1 to 100. 10 without it |
| `interval` | Seconds in one step of the timeline. 0 (default) chooses |
| `steps` | For a chart: steps are made longer until at most this many lie between the first and the last entry, counting empty ones. 1 to 1,000. Without it, or with 0, only the steps with entries are limited, to 1,000 |

```json
{
  "totals": {"datasets": 2, "entries": 13, "errors": 7, "warnings": 1, "last_entry": 13},
  "report": {
    "entries": 13, "errors": 7, "warnings": 1, "error_rate": 0.538,
    "severities": [{"severity": "FATAL", "entries": 1}],
    "services": [{"service": "api", "entries": 5, "errors": 3, "warnings": 0}],
    "error_groups": [{"template": "Database connection failed for user <n>", "errors": 3, "trend": "steady"}],
    "keywords": [{"keyword": "user", "entries": 4}],
    "interval_seconds": 1,
    "timeline": [{"start": "2026-01-02T08:01:12Z", "entries": 2, "errors": 2, "warnings": 0}],
    "anomalies": []
  },
  "complete": true
}
```

The report is shortened here. It is the one that `logforge analyze --json` prints, and the OpenAPI document has all of its fields. The timeline leaves out steps without entries. `"complete": false` means that the 30 seconds for one analysis ran out, so the report covers only those of the chosen entries that were stored first.

Results are kept in memory until the stored entries change, so asking again is cheap.

## Reports

`POST /api/reports` analyses entries and keeps the result, also after the entries are deleted. Only `name` is required.

```sh
curl -d '{"name": "Errors in January", "level": "ERROR", "from": "2026-01-01", "to": "2026-01-31"}' http://127.0.0.1:8471/api/reports
```

```json
{"id": 1, "name": "Errors in January", "created": "2026-12-29T16:56:04.179415011Z", "source": "all stored entries; ERROR and above; from 2026-01-01; to 2026-01-31", "entries": 7, "errors": 7}
```

Other fields are `datasets`, `severity`, `service`, `source`, `category` and `q` (lists), `zone`, `request_id`, `top`, `interval` and `steps`, with the meaning of the parameters above. Secrets are always hidden in saved reports.

`GET /api/reports/{id}` returns `info`, as above, and `analysis` with the whole report. `/export` takes `format`: `json` (default), `csv` (the error groups), `html` or `text`. `DELETE` answers 204.

## Datasets

`GET /api/datasets` and `GET /api/reports` list the newest first and take `limit` and `cursor`, with `next` in the answer.

```json
{"id": 2, "kind": "import", "name": "app.log", "state": "complete", "started": "2026-12-29T16:56:04.09063987Z",
 "finished": "2026-12-29T16:56:04.092002626Z", "options": "", "redacted": true, "files": 1, "entries": 13, "stored": 13, "errors": 7, "warnings": 1}
```

- `kind` is `import`, also for uploads, or `watch`. `state` is `complete`, `running`, `interrupted` or `failed`. These are the sessions of `logforge sessions`, with the same numbers.
- `GET /api/datasets/{id}` returns `dataset` and `files`.
- `POST /api/datasets` imports files from `--import-dir`. The body has `files`, 1 to 100 paths inside that folder, and may have `name`, `format`, `zone`, `multiline` and `again`. The answer is that of an upload. Nothing outside the folder can be named, not even through a link, and the answer never tells whether something exists there.
- `GET /api/datasets/compare?old=1&new=2` shows errors that are new, gone or changed. `top` limits each list.
- `DELETE /api/datasets/{id}` deletes the entries for good and returns their number: `{"entries": 13}`.

```sh
curl -d '{"files": ["app.log", "old/app.log.1"], "name": "Before the release"}' http://127.0.0.1:8471/api/datasets
curl -X DELETE http://127.0.0.1:8471/api/datasets/2
```

## Live events

`GET /api/stream` is a stream of server-sent events, for `EventSource` in a browser or `curl -N`. Events say what changed. They carry numbers and states and **never the text of an entry**; a program that wants the entries asks for them.

| Event | Sent | Data |
|---|---|---|
| `status` | First on every connection | `totals`, `monitor` and `after` |
| `entries` | Entries were added or deleted, whichever program did it | `added`, `totals` and `after` |
| `datasets` | A dataset was added, finished or deleted | `datasets`, `running`, `newest` |
| `monitor` | The state of watching changed | As `GET /api/monitor` |
| `burst` | Watched files began to have many more errors than usual | `errors`, `seconds`, `usual` |

```text
event: entries
id: 13
data: {"added":13,"totals":{"datasets":2,"entries":13,"errors":7,"warnings":1,"last_entry":13},"after":"e0"}
```

`after` is a cursor. This asks for exactly the entries that the event is about:

```text
GET /api/logs?sort=entry&order=asc&cursor=e0
```

```js
const live = new EventSource('/api/stream');
live.addEventListener('entries', e => {
  const { totals, after } = JSON.parse(e.data);
  showErrors(totals.errors);
  if (!paused) loadEntries(`/api/logs?sort=entry&order=asc&cursor=${after}`);
});
```

- **Reconnection.** A browser reconnects on its own and sends the `id` of the last event as `Last-Event-ID`. The `after` of the new `status` event then begins there, so nothing is missed.
- The server looks at the database twice a second, so many new entries arrive as one event.
- A comment is sent every 15 seconds to notice lost connections. A listener that reads too slowly is disconnected.
- At most 16 listeners are accepted.

Server-sent events were chosen over WebSocket because news only flows from the server to the browser. They are plain HTTP, browsers reconnect by themselves, and Blood's `http` package supports them directly. Pausing is up to the page: it stops asking for entries.

## Limits

| What | Limit |
|---|---|
| Upload | `--max-upload`, 100 MB. It is held in memory, up to three times |
| JSON bodies | 64 KB |
| Requests | 200 a second, 400 in a short burst |
| Requests at the same moment | 128. Of these, 10 analyses and 5 changes, counting those that wait. More get 503 at once |
| Time | 2 seconds for a search or export, 30 for an analysis |

Quick reads, analyses and changes have separate queues, so a long import or analysis does not delay the others.

## Security

What protects the logs now:

- The server listens on `127.0.0.1` only. That is not an option.
- It answers only when the `Host` header names this computer, which stops pages that point their own name at it (DNS rebinding).
- It refuses requests whose `Origin` or `Sec-Fetch-Site` shows that they come from another page. It sends no CORS permission, so other pages can neither read nor change anything.
- Files can only be read from the import folder. Uploads never become files.
- Errors never contain paths of this computer, SQL or internal details.
- Answers forbid caching, framing and content sniffing. Only the files of the dashboard may be kept by the browser, which asks each time whether they changed.
- The dashboard's `Content-Security-Policy` allows files and requests of this server only. It forbids scripts and styles inside a page, and HTML made from text, so an entry of a log cannot run anything.
- A link on another page may open the dashboard, but that page learns nothing from it. It cannot put the dashboard in a frame.

What it does not protect against: **every program and every user of the same computer can use it**, because there are no accounts. Don't run it on a computer that you share with people who may not see the logs.

To reach it from elsewhere, forward the port through SSH, which brings its own login and encryption:

```sh
ssh -L 8471:127.0.0.1:8471 you@server
```

**Don't publish it on a network.** That would need, at least, a trusted reverse proxy such as nginx or Caddy in front for TLS, and a separately designed and reviewed way to log in. Blood's cryptography and TLS are unaudited, so LogForge uses them for neither. Neither part exists today, and a proxy that rewrites the `Host` header would remove one of the protections above.
