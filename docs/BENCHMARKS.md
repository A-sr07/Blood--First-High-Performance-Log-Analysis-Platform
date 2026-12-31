# Benchmarks

All numbers were measured in a cloud container, and nothing was left out. The logs are invented by `logforge-bench generate`: short entries from six services with about fifteen kinds of message. Real logs with longer and more varied messages take more time and memory.

## LogForge and Python

How fast is a program in Blood beside one in Python that does the same work? `benchmarks/logbench.py` does the steps of LogForge in the same order and prints the same results. `benchmarks/run.py` runs both, checks that they agree, and keeps every measurement in [`benchmarks/results/comparison.csv`](../benchmarks/results/comparison.csv).

**In short: on one thread, LogForge was 4.3 to 5.3 times as fast at parsing, filtering and searching a million entries or more, and 7 to 9 times as fast at aggregating them. It used less than half the memory.**

| | |
|---|---|
| When | 30 December 2026, commit `b2eccc0` (`30a969b` in the raw data, from before the history was cleaned) |
| Where | Intel Xeon at 2.10 GHz, 4 virtual processors, 16 GB of memory, Ubuntu 24.04, Linux 6.18 |
| Blood | 0.0.26, built with `--lto thin`, which is how a release is built |
| Python | 3.13.18, with its standard library only |

| Task | What both do |
|---|---|
| Parse | Read each entry into time, severity, service, request, message and further fields, and join stack traces. Print counts and sums that prove it |
| Filter | Parse, and print the entries of one service with severity ERROR or above |
| Search | Parse, and print the entries that contain `timed out` in capitals or small letters |
| Aggregate | Parse, and print a report: severities, services, groups of similar errors, a timeline, and repeated entries |

### Results

**10,000 text entries, 0.8 MB**

| Task | LogForge, median (range) | Python, median (range) | LogForge is faster |
|---|---|---|---|
| Parse | 4.6 ms (4.4 to 4.7) | 56 ms (56 to 58) | 12.3 times |
| Filter | 4.8 ms (4.7 to 4.9) | 56 ms (53 to 61) | 11.6 times |
| Search | 5.3 ms (5.2 to 5.4) | 56 ms (55 to 57) | 10.5 times |
| Aggregate | 8.7 ms (8.6 to 8.7) | 98 ms (95 to 104) | 11.4 times |
| Aggregate, 4 threads or processes | 8.6 ms (8.4 to 8.7) | 88 ms (86 to 90) | 10.3 times |

**100,000 text entries, 8 MB**

| Task | LogForge, median (range) | Python, median (range) | LogForge is faster |
|---|---|---|---|
| Parse | 28 ms (27 to 29) | 180 ms (170 to 186) | 6.4 times |
| Filter | 29 ms (29 to 30) | 162 ms (159 to 165) | 5.6 times |
| Search | 33 ms (32 to 33) | 178 ms (171 to 180) | 5.5 times |
| Aggregate | 61 ms (60 to 64) | 567 ms (560 to 590) | 9.3 times |
| Aggregate, 4 threads or processes | 62 ms (60 to 68) | 257 ms (252 to 261) | 4.1 times |

**1 million text entries, 83 MB**

| Task | LogForge, median (range) | Python, median (range) | LogForge is faster |
|---|---|---|---|
| Parse | 259 ms (255 to 265) | 1.38 s (1.35 to 1.44) | 5.3 times |
| Filter | 283 ms (270 to 309) | 1.26 s (1.22 to 1.31) | 4.5 times |
| Search | 310 ms (303 to 382) | 1.39 s (1.35 to 1.43) | 4.5 times |
| Aggregate | 599 ms (583 to 697) | 5.22 s (5.17 to 5.28) | 8.7 times |
| Aggregate, 4 threads or processes | 250 ms (244 to 353) | 1.76 s (1.75 to 1.85) | 7.1 times |

**10 million text entries, 827 MB (three runs)**

| Task | LogForge, median (range) | Python, median (range) | LogForge is faster |
|---|---|---|---|
| Parse | 2.58 s (2.57 to 2.70) | 13.2 s (13.0 to 13.4) | 5.1 times |
| Filter | 2.68 s (2.67 to 3.36) | 12.0 s (11.2 to 12.1) | 4.5 times |
| Search | 3.09 s (2.97 to 3.23) | 13.4 s (13.1 to 13.4) | 4.3 times |
| Aggregate | 5.56 s (5.54 to 5.64) | 50.8 s (50.5 to 50.9) | 9.1 times |
| Aggregate, 4 threads or processes | 1.97 s (1.96 to 2.03) | 14.6 s (14.5 to 14.6) | 7.4 times |

**1 million JSON entries, 154 MB**

| Task | LogForge, median (range) | Python, median (range) | LogForge is faster |
|---|---|---|---|
| Parse | 594 ms (591 to 636) | 2.88 s (2.86 to 3.04) | 4.8 times |
| Filter | 616 ms (602 to 621) | 2.76 s (2.73 to 2.85) | 4.5 times |
| Search | 656 ms (649 to 658) | 2.91 s (2.89 to 2.93) | 4.4 times |
| Aggregate | 955 ms (936 to 959) | 6.84 s (6.77 to 6.89) | 7.2 times |
| Aggregate, 4 threads or processes | 342 ms (335 to 494) | 2.20 s (2.13 to 2.22) | 6.4 times |

**1 million CSV entries, 76 MB**

| Task | LogForge, median (range) | Python, median (range) | LogForge is faster |
|---|---|---|---|
| Parse | 344 ms (339 to 373) | 1.74 s (1.73 to 1.81) | 5.1 times |
| Filter | 352 ms (344 to 359) | 1.55 s (1.54 to 1.59) | 4.4 times |
| Search | 399 ms (397 to 432) | 1.70 s (1.66 to 1.72) | 4.3 times |
| Aggregate | 684 ms (681 to 720) | 5.46 s (5.45 to 5.56) | 8.0 times |

A small text file stays on one thread in LogForge, because another one would not pay off below 4 MB for each. CSV cannot be divided.

### Throughput and memory

LogForge / Python. *Processor* is the processor time as a share of the time that passed, so 400% means that four processors were busy.

| Log | Task | Threads | Entries per second | MB per second | Processor | Peak memory |
|---|---|---|---|---|---|---|
| 1 million, text | Parse | 1 | 3.86 million / 0.72 million | 319 / 60 | 100% / 100% | 6 / 17 MB |
| 1 million, text | Filter | 1 | 3.53 million / 0.79 million | 293 / 66 | 99% / 100% | 7 / 16 MB |
| 1 million, text | Search | 1 | 3.22 million / 0.72 million | 267 / 60 | 100% / 100% | 8 / 17 MB |
| 1 million, text | Aggregate | 1 | 1.67 million / 0.19 million | 138 / 16 | 100% / 100% | 40 / 93 MB |
| 1 million, text | Aggregate | 4 | 4.01 million / 0.57 million | 332 / 47 | 339% / 341% | 66 / 278 MB |
| 10 million, text | Parse | 1 | 3.88 million / 0.76 million | 321 / 63 | 100% / 100% | 5 / 16 MB |
| 10 million, text | Filter | 1 | 3.73 million / 0.83 million | 309 / 69 | 100% / 100% | 7 / 16 MB |
| 10 million, text | Search | 1 | 3.23 million / 0.74 million | 268 / 62 | 99% / 100% | 8 / 16 MB |
| 10 million, text | Aggregate | 1 | 1.80 million / 0.20 million | 149 / 16 | 100% / 100% | 40 / 96 MB |
| 10 million, text | Aggregate | 4 | 5.09 million / 0.69 million | 421 / 57 | 344% / 379% | 138 / 780 MB |
| 1 million, JSON | Parse | 1 | 1.68 million / 0.35 million | 260 / 54 | 100% / 100% | 5 / 16 MB |
| 1 million, JSON | Filter | 1 | 1.62 million / 0.36 million | 251 / 56 | 100% / 100% | 7 / 16 MB |
| 1 million, JSON | Search | 1 | 1.52 million / 0.34 million | 235 / 53 | 100% / 100% | 8 / 16 MB |
| 1 million, JSON | Aggregate | 1 | 1.05 million / 0.15 million | 162 / 23 | 100% / 100% | 40 / 93 MB |
| 1 million, JSON | Aggregate | 4 | 2.93 million / 0.45 million | 452 / 70 | 351% / 349% | 66 / 277 MB |
| 1 million, CSV | Parse | 1 | 2.91 million / 0.57 million | 222 / 44 | 100% / 100% | 5 / 16 MB |
| 1 million, CSV | Filter | 1 | 2.84 million / 0.64 million | 217 / 49 | 100% / 100% | 7 / 16 MB |
| 1 million, CSV | Search | 1 | 2.51 million / 0.59 million | 191 / 45 | 100% / 100% | 8 / 16 MB |
| 1 million, CSV | Aggregate | 1 | 1.46 million / 0.18 million | 112 / 14 | 100% / 100% | 40 / 93 MB |

The peak memory of several Python processes is their sum. Some of it is shared between them, so the sum is a little too high.

### How it was measured

- Both programs read the same file, in turns, one after the other. Time and memory are those of the whole process, from start to exit, as the operating system counts them.
- **Warm-up:** before each group both programs read the file once. Those runs are in the raw data, marked `warm-up`, and are not in the tables.
- **Caching:** after that the file is in the memory of the operating system. The speed of the disk is not part of any number. Neither program keeps anything from one run to the next.
- Five runs each, and three for 10 million entries. The tables show the median and the range.
- The start of Python with its modules takes about 40 ms and is included. It decides the result for 10,000 entries and does not matter for a million.
- The computer had nothing else to do but editing of documents. A few runs were disturbed, as the ranges show.

### What makes it fair, and what does not

- **The results are the same.** The runner compares them in every run and stops at a difference. One exception is known: with more than 1,048,576 different entries on several threads, both programs may miss some repeated entries, and not the same ones.
- **In favour of Python:** it knows how the invented logs are laid out, while LogForge finds out the layout of every line. LogForge also decides categories, trends, frequent words and unusual periods, which the Python program leaves out.
- **Python is written to be fast.** It uses `str.split`, `json`, `csv`, `datetime` and `re`, which run compiled code, and checks for a character before it tries a regular expression. That alone made it about twice as fast as the first version.
- **In favour of LogForge:** more time went into its optimisation, and it was built for processors with AVX2, which Python's own build does not require.
- This compares two programs and not two languages. A library such as Polars, or a tool such as `grep`, would give other numbers.
- **Rust was not added.** A fair program in Rust would be a third implementation of the parser and the report, with its own optimisation and tests: about as much work as the Python one, for a result that says nothing about LogForge itself.

## What was optimised in the engine

Blood's profile (`blood profile`, and `perf` on a build with `--symbols`) showed where the time went. One million entries, one thread, median of nine runs, old and new program in turns:

| Command | Before | After | |
|---|---|---|---|
| `analyze`, text | 777 ms | 699 ms | 10% less |
| `analyze`, JSON | 1,395 ms | 1,112 ms | 20% less |
| `filter --level ERROR`, JSON | 889 ms | 713 ms | 20% less |
| `filter --level ERROR`, text | 325 ms | 333 ms | No gain |

| Subject | Found | Done |
|---|---|---|
| Memory allocation | About 1,100 allocations for a million entries, because one record is used again and again | Nothing to gain |
| Finding repeated entries | 16 to 19% of the time was waiting for memory, one entry after another | 64 entries are looked up together |
| JSON field names | 21% of the time went into comparing each name with the known ones | The name at the same place in the entry before is compared first |
| Whole-program optimisation | | `--lto thin` took another 7% from `analyze`, 11% from `filter` and 7% from `analyze` of JSON |
| Text parsing | A table of bits for the characters of names, instead of comparisons | No gain, and taken out again |
| Bracketed names in text, in Phase 2 | Many prefix comparisons | Comparing the first letter first: 345 to 302 ms for parsing |
| Reading files, threads | Reading took 4% of the processor time on one thread. Four threads are 2.4 to 2.8 times as fast as one | Nothing changed |
| Importing, searching the database | Nearly all time is spent inside Blood's SQLite package | See [the database](#what-was-optimised-in-the-database) |
| Answers of the server | `/api/stats` counts for 1.3 seconds once, then takes 1 ms until something is stored | Nothing changed |
| The dashboard | With a million entries the overview appears after 1.3 seconds, and after 0.1 seconds the next time. Its scripts take 24 ms of that | Nothing to gain |

The report of the new program was compared with that of the old one for three logs of a million entries, all samples and 1,500 damaged logs. Nothing differed but the time that the report names.

## Other commands

`logforge` built with `--lto thin`, from start to exit, one million text entries (83 MB), median of three runs on 30 December 2026.

| Command | Time | Peak memory |
|---|---|---|
| `filter` that keeps everything | 305 ms | 9 MB |
| `search --regex "timed? out"` | 349 ms | 9 MB |
| `export --records --format csv` | 450 ms | 9 MB |
| `export --records --format jsonl` | 577 ms | 10 MB |
| `export --format html`, 4 threads | 260 ms | 67 MB |
| `compare` with the same as JSON, 4 threads | 541 ms | 92 MB |
| `analyze` of the log packed with gzip (15 MB), one thread | 686 ms | 41 MB |
| `import`, new file | 7,301 ms, 137,000 entries/s | 48 MB |
| `import`, the same file again | 232 ms | 12 MB |
| `filter --stored`, retrieving everything | 939 ms | 29 MB |
| `stats --stored` | 1,196 ms | 60 MB |
| `groups` | 161 ms | 28 MB |

An idle `watch` used 28 ms of processor time in 20 seconds (one run, in Phase 3). More threads than processors made analysis slower.

## The database

Measured on 29 December 2026 in the same kind of container, whose processor then ran at 2.8 GHz, with the same invented log. The first two rows and `filter`, `stats` and `groups` were measured again on 30 December and took 7 to 20% less time; see [other commands](#other-commands). The older numbers stay here so that all rows belong together. The database was on a local disk whose content was in the operating system's cache. Values are the median of three runs, except where noted.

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

`logforge serve` on 29 December 2026, with one million stored entries. On 30 December the release build took 1,264 ms for `/api/stats`, 1,703 ms for the text that never occurs, and 90 ms for the export. `curl` measured the time from request to complete answer on the same computer. Values are the median of three requests, except where noted.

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

## Accuracy

Beside the comparison with Python, `grep` counted both searches in the text file, and `tests/browser_test.py` counts its logs on its own and compares them with what the pages show.

## Repeat it

```sh
mkdir -p build
blood build logforge.main --lto thin -o build/logforge
blood build logforge.bench.main --lto thin -o build/logforge-bench
python3 benchmarks/run.py                      # everything: 12 minutes, 1.2 GB of disk
python3 benchmarks/run.py --sizes 100000 --formats text
python3 benchmarks/run.py --report             # the tables from the raw data
```

The runner needs Linux and Python 3.11 or newer, and nothing else. The generator writes the same bytes every time; `comparison.json` has the checksums of the logs.

The measurements of the database:

```sh
./build/logforge-bench generate --format text --entries 1000000 > /tmp/1m.log
./build/logforge-bench insert --db /tmp/bench.db --indexes file,time /tmp/1m.log
./build/logforge-bench insert --db /tmp/bench.db --batch 1 --entries 3000 /tmp/1m.log
./build/logforge import /tmp/1m.log --db /tmp/1m.db
./build/logforge-bench lookup /tmp/1m.db
./build/logforge-bench search /tmp/1m.db
```

`insert` replaces its database, and `lookup` builds trial indexes in it, so use neither on a database you need.
