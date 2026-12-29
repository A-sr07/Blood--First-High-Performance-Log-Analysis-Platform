# Benchmarks

Measured on 29 December 2026 with Blood 0.0.26 in a cloud container: Intel Xeon at 2.80 GHz, 4 virtual CPUs, 15 GB of memory, Ubuntu 24.04. The engine used one thread. The files were already in the operating system's cache, so disk speed is not included.

The input is invented: one million short entries from six services with about fifteen kinds of message. Real logs with more varied messages will be slower to analyse and use more memory.

## Results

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
./build/logforge-bench measure --stage analyze /tmp/1m.log
```

Formats are `text`, `json` and `csv`. Stages are `parse`, `search`, `regex` and `analyze`. The generator always writes the same bytes.
