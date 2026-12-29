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
```

Formats are `text`, `json` and `csv`. Stages are `parse`, `search`, `regex` and `analyze`. The generator always writes the same bytes.
