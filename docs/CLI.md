# Command line guide

`logforge COMMAND [OPTIONS] [FILES]`. `logforge help COMMAND` lists every option of a command.

| Command | Purpose |
|---|---|
| `analyze FILES` | Report errors, unusual periods, services and activity |
| `search TEXT FILES` | Print the entries that contain a text |
| `filter FILES` | Print the entries that pass the filters |
| `stats FILES` | Count entries by severity, service and time |
| `export FILES` | Write a report, or the entries with `--records`, for other programs |
| `watch FILES` | Follow growing files and report bursts of errors |
| `compare OLD NEW` | Show errors that are new, changed or gone |
| `import FILES` | Store entries in the database |
| `sessions`, `groups`, `reports` | List what is stored: imports and watches, errors, saved reports |
| `serve` | Show the dashboard and answer HTTP requests on this computer |
| `db COMMAND` | Look after the database: size, checks, text index, retention, backup and restore |
| `version`, `help` | Print the version, or help |

The commands that read logs accept text, JSON lines and CSV, also mixed over several files. A file packed with gzip, such as `app.log.2.gz`, is unpacked while it is read. Without a file name, or with `-`, they read standard input; `watch` and `compare` need files. With `--stored`, they read the database instead. [The database](DATABASE.md) explains it and the commands for it.

## Examples

```sh
logforge analyze app.log api.log
logforge search "timed out" app.log --level ERROR
logforge search 'user \d+' app.log --regex --limit 20
logforge filter app.log --service billing --from 2026-01-02 --to 2026-01-03
logforge filter app.log --daily 22:00-06:00 --exclude heartbeat --json
logforge export app.log --format html --output report.html
logforge export app.log --records --format csv --output entries.csv
logforge watch app.log --level WARN
logforge compare yesterday.log today.log
logforge import app.log && logforge search "timed out" --stored
logforge search "timed out" app.log app.log.1 app.log.2.gz
journalctl -o cat | logforge stats
```

## Filters

Every command that reads logs takes these. All that are given must hold.

| Option | Keeps entries |
|---|---|
| `-l`, `--level ERROR` | Of this severity or worse |
| `--from`, `--to` | In this period. A date alone includes the whole day |
| `--daily 22:00-06:00` | In this part of each day |
| `-s`, `--service NAME` | Of this service. Repeat for several |
| `--source 'api*'` | From files whose name matches |
| `--category timeout` | In this error category |
| `--request-id ID` | With this request |
| `-m`, `--match TEXT` | With this text. Repeat to require several |
| `--any TEXT` | With at least one of these texts |
| `-x`, `--exclude TEXT` | Without this text |

`--regex`, `--word` and `--case-sensitive` apply to every search text, including the one of `search`. Searches ignore case otherwise.

## Reading

| Option | Meaning |
|---|---|
| `--input-format` | `text`, `json` or `csv` when the format should not be recognised for you |
| `--field message=details` | Take a part of the entry from this JSON field or CSV column |
| `--zone +05:30` | Zone of timestamps, and of `--from` and `--to`, that name none. Output is always UTC |
| `--multiline` | Which lines continue an entry: `indented` (default), `timestamp` (all without one) or `off` |

**Packed logs.** Only gzip is unpacked. Zip, bzip2, xz, zstd and tar are refused by name. Standard input is not unpacked: use `gzip -dc app.log.gz | logforge stats`. Of a damaged file, what comes before the damage counts, and the exit code is 1. `watch` and `serve --watch` refuse packed files, because these do not grow line by line.

## Output

| Command | `--format` | Default |
|---|---|---|
| `analyze` | `text`, `json`, `csv`, `html` | `text` |
| `export` | `json`, `csv`, `text`, `html` | `json` |
| `export --records` | `json`, `jsonl`, `csv`, `text` | `json` |
| `search`, `filter` | `text`, `json`, `jsonl`, `csv` | `text` |

- `--json` is short for `--format json` in `analyze`, and for `--format jsonl` in `search`, `filter` and `watch`.
- `json` for entries is one array. `jsonl` is one object per line, which LogForge can also read back.
- CSV of a report holds the error groups only.
- The HTML report is one file without scripts or network access. Text from logs is escaped.
- `--output FILE` replaces the file only when the result is complete. A log that is being read is never overwritten.
- `--limit N` is the length of each ranking in reports, and the number of entries in `search` and `filter`.
- `--quiet` leaves out progress and remarks, `--verbose` adds timing. Errors, progress and remarks go to standard error, so standard output stays clean.
- Colour appears only on a terminal, follows `NO_COLOR`, and can be set with `--color`.

**CSV and spreadsheets.** A spreadsheet runs a cell that begins with `=`, `+`, `-` or `@`, and an attacker may control what is in a log. LogForge puts `'` before such text. `export --raw-cells`, also in `search` and `filter`, turns this off for programs that need the exact text.

**Secrets.** Output contains what the logs contain, unless you add `--redact`. It replaces passwords, tokens and keys with `[redacted]`, and `--hide REGEX` hides whatever else matches. Entries are always redacted before they are stored, unless you add `--keep-secrets`. The rules find secrets by their name or shape and [can miss some](DATABASE.md#secrets), so check a report before you share it.

## Errors and unusual periods

Messages that differ only in numbers, addresses, identifiers and the like form one group.

- `--group 'order [A-Z]+=<order>'` adds a rule: a regular expression, then `=`, then the name to show.
- `--similar 75` also joins groups when 75% of their words agree in place. It is off by default because it can join messages that mean different things.
- `Trend` compares the first and second half of the period: `new`, `rising`, `steady`, `falling` or `stopped`.

`analyze` compares each step of time with the average of the steps before it, and reports a step that lies more than three standard deviations away. `--deviations` changes the three. This is plain statistics: it finds sudden changes, and says nothing about slow ones or about causes. Short logs have too little history for it.

## Watching

```sh
logforge watch app.log --level WARN
```

- Prints entries that arrive from now on. `--all` begins with what is already there.
- Continues when the file is replaced (log rotation), emptied, missing for a while or briefly unreadable.
- Prints every entry once. An entry waits up to a second for lines that continue it.
- Counts errors over ten seconds and prints one line when a burst begins.
- Ctrl+C ends it with a summary. `--for 60` ends it after a minute.
- `--store` also stores the entries, and the next `watch --store` goes on where this one stopped. When the database is busy, entries wait in memory and are written later.

When a file is renamed or deleted, the rest of it is still read. When a file is emptied in place, lines written since the last look, normally a quarter of a second, are lost.

## Serving

```sh
logforge serve --watch app.log
```

Shows the database at `http://127.0.0.1:8471/`, and offers it to programs under `/api/`, until Ctrl+C. `--watch` also follows a file, as `watch --store` does. [The dashboard](DASHBOARD.md) explains the pages, and [the HTTP API](API.md) lists all options and addresses. The server cannot be reached from other computers.

## Large files

Files are read in pieces, so memory does not grow with their size. `analyze`, `stats`, `export` and `compare` use one thread for each processor when there is enough to read, at least 4 MiB each; `--jobs` sets the number. The result does not depend on it. A CSV file, a packed file or standard input is read by one thread, because it has to be read from its beginning. [Benchmarks](BENCHMARKS.md) has measurements.

Ctrl+C stops reading and prints the result so far. When only LogForge gets the signal while it waits for a silent pipe, it ends as soon as more input arrives.

## Exit codes

| Code | Meaning |
|---|---|
| 0 | Success, also when nothing matched, and when Ctrl+C ended `watch` or `serve` |
| 1 | Something could not be read or written. Results of the readable files are still printed |
| 2 | Wrong usage, or something the database cannot do, such as deleting a session that does not exist |
| 130 | Interrupted. The result covers what was read |
