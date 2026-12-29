# Benchmarks

Measured on 29 December 2026 with Blood 0.0.26 in a cloud container: Intel Xeon at 2.80 GHz, 4 virtual CPUs, 15 GB of memory, Ubuntu 24.04. The files were already in the operating system's cache, so disk speed is not included.

The input is invented: one million short entries from six services with about fifteen kinds of message. Real logs with more varied messages will be slower to analyse and use more memory.

## The program

The built `logforge`, from start to exit, with output discarded. Each row is the median of three runs, except where noted.

| Text log | 1 thread | 4 threads | Gain | Peak memory, 1 thread | Peak memory, 4 threads |
|---|---|---|---|---|---|
| 100,000 entries, 8 MB | 78 ms | 77 ms | none | 8.7 MB | 8.8 MB |
| 1 million, 83 MB | 761 ms | 295 ms | 2.6 times | 36.7 MB | 63.0 MB |
| 5 million, 414 MB | 3,726 ms | 1,343 ms | 2.8 times | 36.7 MB | 135.2 MB |
| 10 million, 827 MB | 7,428 ms | 2,137 ms | 3.5 times | 36.7 MB | 135.2 MB |

A small file stays on one thread, because another one would not pay off. Memory stops growing once each thread remembers its maximum number of entries. Merging the threads' results takes a fixed time, so larger files gain more. More threads than processors made it slower: 8 threads took 374 ms for one million entries.

| Command, 1 million entries (83 MB) | Time | Peak memory |
|---|---|---|
| `filter` that keeps everything | 354 ms | 5.6 MB |
| `filter --level ERROR` | 341 ms | 5.2 MB |
| `search "timed out"` | 382 ms | 5.2 MB |
| `search --regex "timed? out"` | 414 ms | 5.2 MB |
| `export --records --format csv` | 494 ms | 5.8 MB |
| `export --records --format jsonl` | 645 ms | 6.6 MB |
| `export --format html`, 4 threads | 317 ms | 37.9 MB |
| `compare`, two such files, 4 threads | 605 ms | 79.4 MB |

`search` on 10 million entries took 3.8 seconds and 5.2 MB (one run). An idle `watch` used 28 ms of processor time in 20 seconds (one run).

JSON divides like text: 154 MB took 438 ms on four threads. CSV cannot be divided and stays on one.

## The database

Measured in Phase 4 on the same kind of machine, with the same invented log. The database was on a local disk whose content was in the operating system's cache. Values are the median of three runs, except where noted.

### Commands

One million entries (83 MB of text) become a database of 167 MB.

| Command | Time | Peak memory |
|---|---|---|
| `import`, new file | 7,881 ms, 127,000 entries/s | 45.7 MB |
| `import`, the same file again | 284 ms | 13.0 MB |
| `import --index` (one run) | 22,287 ms | 45.9 MB |
| `filter --stored`, retrieving everything | 1,134 ms | 27.5 MB |
| `export --stored --records --format csv` | 1,171 ms | 27.4 MB |
| `stats --stored` | 1,494 ms | 57.5 MB |
| `groups` | 181 ms | 26.5 MB |
| `sessions` | 5 ms | 12.8 MB |
| `db info` | 194 ms | 26.7 MB |
| `db check` | 5,110 ms | 27.4 MB |
| `db backup`, with its check (one run) | 5,254 ms | 27.7 MB |
| `db restore --replace`, with its check (one run) | 5,381 ms | 27.5 MB |
| `db delete` of a session with all entries (one run) | 7,769 ms | 27.7 MB |

Analysing the file itself is faster than analysing stored entries: 0.3 seconds with four threads. The database pays off when only a part of the history is wanted, or when the logs are gone.

### Searches

1,178,466 entries in five sessions, best of three runs inside one process, as `search --stored` and `filter --stored` do it.

| Search | Found | Without the text index | With it |
|---|---|---|---|
| Everything | 1,178,466 | 1,196 ms | the same |
| `ERROR` and above | 220,967 | 470 ms | the same |
| One hour | 26,278 | 52 ms | the same |
| Errors of one service in one hour | 806 | 34 ms | the same |
| One request identifier | 3 | 278 ms | 1.2 ms |
| Text `timed out` | 36,758 | 1,241 ms | 388 ms |
| Text `for order 4242` | 5 | 1,228 ms | 2.9 ms |
| Text that is nowhere | 0 | 1,243 ms | 0.2 ms |

From start to exit, `search "for order 4242" --stored` took 12 ms with the text index. The same search in the log file took 361 ms.

The text index took 17 seconds to build and made the file grow from 200 to 279 MB (one run).

### Indexes

A lookup in one million entries that also reads the entries, best of three:

| Condition | Found | Without an index | With one |
|---|---|---|---|
| One hour | 26,278 | 116 ms | 9 ms |
| One request identifier | 3 | 129 ms | under 0.1 ms |
| One error group | 31,126 | 115 ms | 42 ms |
| `FATAL` only | 62,764 | 116 ms | 105 ms |
| `ERROR` and above | 187,579 | 120 ms | 110 ms |
| One service | 167,142 | 123 ms | 113 ms |

What each index costs, importing 200,000 entries:

| Indexes | Time | Entries per second | Size |
|---|---|---|---|
| None | 1,140 ms | 175,000 | 28 MB |
| File | 1,303 ms | 153,000 | 29 MB |
| **File and time, as in LogForge** | 1,409 ms | 142,000 | 33 MB |
| File, time, service | 1,586 ms | 126,000 | 36 MB |
| File, time, error group | 1,661 ms | 120,000 | 36 MB |
| File, time, severity | 1,720 ms | 116,000 | 37 MB |
| File, time, request identifier | 2,093 ms | 96,000 | 38 MB |

An index on severity or service does not pay: such a search finds so many entries that reading them takes most of the time.

### One by one or in bulk

Storing entries that are already parsed:

| Entries in one transaction | Entries per second |
|---|---|
| 1 | 6,900 |
| 100 | 115,000 |
| 10,000 | 161,000 |
| 50,000, as in LogForge | 164,000 |

### Ten million entries

One run each, 827 MB of text.

| Command | Time | Peak memory |
|---|---|---|
| `import` | 76.6 s, 131,000 entries/s | 45.9 MB |
| `import`, the same file again | 3.0 s | 12.7 MB |
| `stats --stored` | 14.3 s | 57.5 MB |
| `groups` | 1.8 s | 26.7 MB |
| `filter --stored`, retrieving everything | 11.1 s | 27.6 MB |
| `filter --stored --level ERROR` in one hour | 59 ms | 17.7 MB |
| `db index` | 206 s | 39.9 MB |
| `search "for order 4242" --stored`, with the text index | 207 ms | 28.0 MB |
| `filter --request-id ID --stored`, with the text index | 9 ms | 12.9 MB |
| `db prune`, deleting 2 million | 23.1 s | 27.7 MB |
| `db check` | 39.1 s | 27.7 MB |
| `db backup`, with its check | 43.0 s | 27.9 MB |
| `db compact`, with a new text index | 198 s | 39.0 MB |

The database had 1.7 GB, and 2.3 GB with the text index. The last three rows are for the 8 million entries that remained after `db prune`.

### What was optimised in the database

Measuring found these, and each was fixed:

- An index of request identifiers cost a third of the import time. It was dropped, and the text index answers instead.
- SQLite looked up the file, service and group of each new row, which LogForge had just done. Leaving that out saved about a quarter.
- A search with a very common word failed on four million entries, because all its matches were collected in memory. Only the rarest word is looked up now.
- SQLite did not start from the text index, but tested every entry against it. Fetching the entry numbers first, and finding the ends of the table without reading it, took one search in four million entries from 1.8 seconds to less than 0.1.
- Pruning ten million entries failed at its last step, because a list of all entries was collected in memory.
- Deleting one million entries took 50 seconds, because each step searched for its entries anew. Going through ranges takes 8.

## The server

`logforge serve` in Phase 5, on the same kind of machine, with one million stored entries. `curl` measured the time from request to complete answer on the same computer. Values are the median of three requests, except where noted.

| Request | Time | Answer |
|---|---|---|
| `/api/health` | 0.9 ms | |
| `/api/logs`, newest 100 | 1.4 ms | 22 KB |
| `/api/logs?limit=1000` | 6.3 ms | 213 KB |
| `/api/errors`, newest 100 | 29 ms | 24 KB |
| `/api/logs?service=billing&level=ERROR` | 26 ms | 25 KB |
| `/api/logs/search`, a frequent text | 7.6 ms | 26 KB |
| `/api/logs/search`, a text that never occurs | 1,827 ms | Empty, after looking at every entry |
| `/api/errors/groups` | 160 ms | |
| `/api/services` | 334 ms | |
| `/api/logs/export?format=csv`, 50,000 entries | 90 ms | 5.3 MB |
| `/api/stats`, whole report | 1,471 ms | 40 KB |
| `/api/stats` again, nothing new | 0.9 ms | 40 KB |
| `/api/datasets/compare`, a dataset of one million entries with itself | 3,117 ms | |
| `/api/logs/upload`, 83 MB, one million entries (one run) | 8,343 ms | |

- 120 requests for 50 entries, sent at once, were all answered in 44 ms (one run). Of 300 sent at once, 128 were answered and the others refused, as intended.
- Health answers took less than 1 ms while two analyses of all entries ran.
- 180 requests one after another on one connection took 55 ms (one run).
- Memory was 15 MB after the start. It peaked at 160 MB during the requests above, and at 420 MB with the upload.
- At rest the server used 20 ms of processor time in 10 seconds.

A search that finds little in a much larger database does not finish in its two seconds. The answer then says so, and the next request goes on. A text index makes rare words fast.

## The engine on one thread

Measured in Phase 2. The Phase 3 changes left analysis on one thread at the same speed: old and new builds took 738 and 744 ms side by side.

Each row is the median of three runs.

| Input | Stage | Time | Throughput | Entries per second | Peak memory |
|---|---|---|---|---|---|
| Text, 83 MB | Parse | 312 ms | 265 MB/s | 3.2 million | 4.0 MB |
| Text, 83 MB | Parse and search, ignoring case | 396 ms | 208 MB/s | 2.5 million | 4.0 MB |
| Text, 83 MB | Parse and search with a pattern | 400 ms | 206 MB/s | 2.5 million | 4.0 MB |
| Text, 83 MB | Parse and analyse | 746 ms | 110 MB/s | 1.3 million | 36.9 MB |
| JSON, 154 MB | Parse | 875 ms | 176 MB/s | 1.1 million | 4.2 MB |
| JSON, 154 MB | Parse and analyse | 1,335 ms | 115 MB/s | 0.75 million | 36.7 MB |
| CSV, 76 MB | Parse | 373 ms | 204 MB/s | 2.7 million | 4.2 MB |
| CSV, 76 MB | Parse and analyse | 807 ms | 94 MB/s | 1.2 million | 36.9 MB |

Memory does not grow with the file. One run on 10 million text entries (827 MB) took 7.5 seconds to analyse and also peaked at 36.7 MB. Most of that memory remembers entries for duplicate detection.

## Accuracy

For the text file, a separate Python script counted severities, services and error groups, and `grep` counted both searches. All agreed with the engine.

## What was optimised

A profile of the first version showed prefix comparisons for bracketed names taking time in text parsing. Checking the first letter before comparing cut text parsing from about 345 to 302 ms in runs that alternated old and new builds. The same change to JSON field names made no measurable difference and was removed. Looking up JSON field names is the clearest remaining cost.

## Repeat it

```sh
mkdir -p build && blood build logforge.bench.main -o build/logforge-bench
./build/logforge-bench generate --format text --entries 1000000 > /tmp/1m.log
./build/logforge-bench measure --stage analyze --jobs 4 /tmp/1m.log
/usr/bin/time -v ./build/logforge analyze --jobs 4 /tmp/1m.log > /dev/null

./build/logforge-bench insert --db /tmp/bench.db --indexes file,time /tmp/1m.log
./build/logforge-bench insert --db /tmp/bench.db --batch 1 --entries 3000 /tmp/1m.log
./build/logforge import /tmp/1m.log --db /tmp/1m.db
./build/logforge-bench lookup /tmp/1m.db
./build/logforge-bench search /tmp/1m.db
```

Formats are `text`, `json` and `csv`. Stages are `parse`, `search`, `regex` and `analyze`. The generator always writes the same bytes. `insert` replaces its database, and `lookup` builds trial indexes in it, so use neither on a database you need.
