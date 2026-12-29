# The database

LogForge can keep log entries in an SQLite file, so that they can be searched, compared and counted long after the logs are gone. Everything is written in Blood: the `logforge.store` package in `store/`, on top of Blood's own `sql` and `sql.sqlite` packages.

> The SQLite implementation is Blood's own and is as experimental as the language. Keep the original logs, or [backups](#backup-and-restore), of anything you need.

## Start

```sh
logforge import app.log api.log            # creates the database if there is none
logforge search "timed out" --stored       # like search in a file, but in everything stored
logforge sessions                          # what was imported, and when
logforge groups                            # errors over all sessions
```

The file is `logforge/logforge.db` in your data folder: `$XDG_DATA_HOME`, or `~/.local/share`. `--db FILE` or the variable `LOGFORGE_DB` names another one. Only your user can read the file, and its folder when LogForge created it. The path may be a link. No server, account or password is needed.

## Import

`logforge import FILES` reads the files as every other command does, and takes the same filters and [reading options](CLI.md#reading).

- **Entries are written in batches** of 50,000, each in one transaction. Ctrl+C, a crash, `kill -9` or a full disk leave whole batches behind. Run the same command again and it goes on from there.
- **A file is stored once.** LogForge recognises a file by the hash of its contents, whatever its name. When a file has grown, only the new part is stored. If its last entry has changed, for example because a stack trace was completed, that entry is replaced.
- **Other choices count as another import.** The same file with a different filter is stored again, in its own session. `--again` stores it in any case.
- **Files that cannot be read** are reported and recorded, and do not stop the others.
- **Standard input** works too, but it has no contents to compare in advance, so the same input is stored twice when it is sent twice.
- Repeated entries inside a file are all kept, because each one happened. `stats --stored` counts them.

`logforge watch app.log --store` stores entries as they arrive. Its next start goes on where the last one stopped, including what was written in between.

## Secrets

Passwords, tokens and keys are replaced by `[redacted]` **before anything is stored**. This is on by default in `import`, `watch --store` and `analyze --save`. `--hide REGEX` hides more, and `--keep-secrets` turns it off. Elsewhere `--redact` does the same for output.

LogForge finds a secret by the name in front of it, such as `password=` or `"api_key":`, or by a well-known shape, such as an `Authorization` header, a password in a URL, a private key or a cloud access key. This is a safety net and not a guarantee:

- A secret without a telling name or shape stays, such as one in the middle of a sentence.
- A value without quotes ends at a space, so the second word of a password with spaces stays.
- A private key that is spread over several entries is only hidden in the first.
- Email addresses, IP addresses and names are not secrets here and stay. Use `--hide` for them.

## Search and compare

`--stored` makes `analyze`, `stats`, `search`, `filter`, `export` and `compare` read the database instead of files. All filters and formats work. `--session 3` limits them to one session.

```sh
logforge filter --stored --level ERROR --from 2026-01-02 --to 2026-01-03
logforge stats --stored --source 'api*'
logforge compare --stored 3 7              # two sessions
logforge groups --session 7 --json
logforge analyze app.log --save "before the update"
logforge reports 1 --format html --output report.html
```

A search in the database gives exactly the results of a search in the files. SQL narrows the entries down by time, severity, service, request and file, and the same engine then checks each one.

### The text index

Searching for text reads every candidate entry, about a million in a second. `logforge db index` builds an index of words that makes most text searches many times faster, and `import --index` keeps it up to date. Entries that are not in the index yet are searched directly, so results are always the same with and without it.

It is off by default because it makes imports take about three times as long and the file about 40% larger. LogForge uses it when a whole word of the search text is rare. It cannot help with a regular expression, or with a single word that might be part of a longer one: a search for `timeout` also has to find `timeouts` and `mytimeout`, so it reads everything unless you add `--word`. Request identifiers use the index too.

## Keep it small

Nothing is ever deleted unless you ask for it.

| Command | Effect |
|---|---|
| `logforge db info` | Size, entries, period, and what could be freed |
| `logforge db delete 3` | Deletes a session and its entries |
| `logforge db prune --days 90` | Deletes older entries once. `--dry-run` only counts them |
| `logforge db retention --days 90` | Does that after every import and watch from now on. `--off` ends it |
| `logforge db compact` | Gives the space back to the system |

- `--entries N` keeps the N entries that were stored last, whatever their time.
- An entry without a time counts as old as the start of its session.
- Files whose entries were pruned are still known, so importing them again does not bring the entries back. After `db delete` it does.
- **Deleted text stays in the file until `db compact`**, as in any SQLite database. Compacting needs free disk space the size of the database, and no other program may be using it. If entries were deleted, it also builds the text index anew.

## Backup and restore

```sh
logforge db backup logs-2026-01.db         # also while others read or write
logforge db restore logs-2026-01.db --replace
logforge db check
```

- `backup` copies the file, opens the copy and checks all of it before giving it its name. It never overwrites a file. Do not use `cp` while LogForge is running, because the newest entries may still be in the `-wal` file beside the database.
- `restore` checks the backup first and keeps the old database as `NAME.before-restore`.
- `check` walks through every page, index, reference, count and entry. It changes nothing.

Before every command that writes, LogForge checks the structure of the whole file and refuses to write into a damaged one. This takes about a quarter of a second for a million entries.

## Tables

```text
sessions ─┬─< files ─┬─< records >─┬─ services
          │          │             └─ error_groups
          │          └── continues an earlier file
          └── monitors                reports       settings
```

| Table | One row for | Notable columns |
|---|---|---|
| `sessions` | An import or a watch | `kind`, `state` (`running`, `complete`, `interrupted`, `failed`), start and end, `options`, `redacted` |
| `files` | A file in a session | Counts; the hash and the position needed to go on; `continues`; `first_id` and `last_id`, between which its entries lie |
| `records` | An entry | `time_ns` (UTC), `severity` 0 to 7, `service_id`, `group_id`, `request_id`, `raw`, `decoded`, `layout` |
| `services` | A service name | `name`, unique |
| `error_groups` | A message template | `template`, unique, and `category` |
| `reports` | A saved report | Name, time, source, counts, and the report as JSON |
| `monitors` | A watched path | The position where the next `watch --store` goes on |
| `settings` | A number | Retention rule, state of the text index |

Names and templates are stored once and referred to by number. `raw` is the entry as it stood in the log, readable with any SQLite tool. `layout` lists where its parts are, so nothing has to be parsed again, and `decoded` holds text that JSON or CSV had escaped. Deleting a session deletes its files and records. Constraints keep severities, states and kinds in range.

Changes of the schema are numbered migrations in `store/schema.blood`. LogForge upgrades an older database when it opens it, and refuses a newer one and files of other programs.

### Indexes

| Index | Kept? | Reason |
|---|---|---|
| Time | Yes | An hour out of 38: 9 instead of 116 ms |
| Source file | Yes | A session of 90 entries among 4.2 million: 0.02 instead of 460 ms |
| Request identifier | No | 0 instead of 129 ms, but imports took 49% longer. The text index does the same job |
| Error group | No | 42 instead of 115 ms for one group. Imports took 18% longer, and `groups` needs all groups anyway |
| Severity | No | No faster: 105 instead of 116 ms, because the entries have to be read too |
| Service | No | No faster: 113 instead of 123 ms |

[Benchmarks](BENCHMARKS.md#the-database) has the measurements.

## For developers

`logforge.store` asks for the `sql.Db` service and never opens a file on its own, except to create, back up and restore one. The CLI and the server provide a file, and tests provide `sql.sqlite.Memory`.

```blood
logforge.store.make_ready(path, verify: true)?
provide { sql.sqlite.Open(path, trusted: true) } {
    let done = logforge.store.import_files(["app.log"], .All([]), options, { _ => true })?
    let _ = logforge.store.scan(logforge.store.Selection { sessions: [1] }, { rec => use_it(rec) }, { _ => true })?
}
```

| File | Contents |
|---|---|
| `open.blood`, `schema.blood` | Creating, opening and migrating |
| `recorder.blood`, `codec.blood` | Bulk insertion; how a record becomes a row |
| `import.blood` | Files and streams, recognising files, going on |
| `query.blood`, `index.blood` | Building queries and searching; the text index |
| `page.blood` | One page of a long result, sorted by time or by arrival |
| `follow.blood` | Storing files that are being followed, for `watch --store` and `serve --watch` |
| `history.blood` | Sessions, error groups, reports, monitors, analysis of stored entries |
| `maintenance.blood` | Size, checks, deletion, retention, compaction, backup, restore |

`page` returns entries sorted by time or by number, from either end, and the place where the next page begins. It continues from a place and does not count skipped entries, because `OFFSET` keeps them all in memory. Entries without a time come last.

One connection writes at a time, and readers are not blocked by it. A writer waits up to five seconds for another one.

## Known limits

- Importing a file after watching it with `--store` stores its entries twice, because the two are separate records of it. Two watches of one file do so too.
- When a log is rotated while no watch is running, the last lines of the old file are missed. Import the old file.
- A session stays `running` when its process was killed. Its entries are complete up to the last batch.
- `restore --replace` cannot tell whether a database that is damaged is still in use. Stop other LogForge processes first.
- On a power failure, SQLite may lose the last committed batches, but the file stays sound.
- Not tried on network drives.
