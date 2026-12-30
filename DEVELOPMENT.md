# Development

## Verified environment

These results come from a cloud container, not from anyone's own computer:

| Part | Version |
|---|---|
| System | Ubuntu 24.04.5 LTS, x86-64, glibc 2.39 |
| Blood | `0.0.26 (#9278c48e, store vintage #33f2e756)` |
| Clang | 18.1.3 |

**Not verified:** Windows, WSL2 and macOS.

## Requirements

- Linux x86-64 with glibc 2.27 or newer. The default build needs a CPU with AVX2; set `BLOOD_CPU=generic` for an older one.
- Clang 16 or newer, `git` and `curl`.
- On Windows, use WSL2 with Ubuntu. Blood calls its native Windows support experimental, and automatic compiler downloads don't work there. Keep the repository in the Linux file system, such as `~/logforge`.

## Install Blood

On Ubuntu 24.04:

```sh
sudo apt-get update && sudo apt-get install -y clang git curl
tools/install_blood.sh
export PATH="$HOME/.blood/bin:$PATH"
```

Expected: the last line starts with `blood 0.0.26`. The script downloads Blood's own installer and the compiler, compares both with the SHA-256 checksums written in it, and installs into `~/.blood`. Nothing needs `sudo` but the first line. Add the `export` line to `~/.bashrc` to keep it.

`workspace.blood` pins the compiler with `toolchain: "0.0.26"`, and `package.lock` pins every package by commit and content hash.

## Daily commands

Run these in the repository root.

| Purpose | Command | Expected |
|---|---|---|
| Fetch locked packages | `blood pkg fetch` | `14 verified dependencies` |
| Check types and ownership | `blood check` | `ok: check` |
| Run all tests | `blood test` | `failed=0 skipped=0 refused=0`, exit code 0 |
| Test LogForge only | `blood test cli server store engine ingest web bench` | The same, in less time |
| Test the server only | `blood test server` | The same. Nine of these tests use a real connection on `127.0.0.1` |
| Run property tests with more inputs | `blood test engine --seeds 0:300 -k arbitrary` | `failed=0` |
| Run tests with optimisation | `blood test cli engine --release` | The same |
| Lint | `blood lint` | `ok: 0 lint findings` |
| Compare the history with the files on more random logs | `blood test store --seeds 0:300 -k "a search in the history"` | `failed=0` |
| Build | `mkdir -p build && blood build logforge.main -o build/logforge` | `ok: built logforge.main` |
| Build a release | `blood build logforge.main --lto thin -o build/logforge` | The same. Takes about 20 seconds longer, and the program is 7 to 11% faster |
| Run | `./build/logforge analyze samples/app.log` | A report that begins `13 entries` |
| Try the server | `./build/logforge serve --db /tmp/dev.db -v`, then `curl http://127.0.0.1:8471/api/health` | `"status":"ok"` |
| Check the built program | `tests/end_to_end.sh` | `0 failed`. The part for the server needs `curl` |
| Build the developer tool | `blood build logforge.bench.main -o build/logforge-bench` | `ok: built logforge.bench.main` |
| Pack the dashboard after changing `web/` | `./build/logforge-bench pack`, then build `logforge` again | `web/packed.blood: ... bytes` |
| Test the dashboard | [See below](#test-the-dashboard) | `20 passed, 0 failed` |
| Compare with Python | `python3 benchmarks/run.py --sizes 10000 --other-size 10000 --runs 1 --out /tmp/results` | A table. It fails when the two programs print different results |
| Analyse the samples | `./build/logforge-bench report samples/app.log` | JSON with `"entries": 13` |
| Measure the engine | See [benchmarks](docs/BENCHMARKS.md) | One line with time and peak memory |
| Microbenchmark | `blood bench` | A table; the current benchmark only shows the format |
| Profile allocations | `blood profile logforge.main --alloc -- version` | A report |

The first full test run compiles the SQLite and HTTP packages and takes about half a minute. Later runs reuse results.

Run tests from the repository root, because one of them reads `samples/`.

SQLite needs no installation. It is a Blood package that `blood pkg fetch` downloads with the others and that becomes part of the program. While developing, set `LOGFORGE_DB=/tmp/dev.db` so that experiments stay out of your own database.

`blood profile` needs Linux `perf` to show where time goes. In a container without a matching kernel package, `perf record -e cpu-clock` worked on a program built with `--symbols`.

## Test the dashboard

`tests/browser_test.py` starts the built program with an empty database, uploads invented logs through the page, and uses every page in Chromium. It counts the same logs itself and compares. It is written in Python, which only development needs.

```sh
python3 -m venv /tmp/venv
/tmp/venv/bin/pip install playwright
/tmp/venv/bin/playwright install --with-deps chromium
/tmp/venv/bin/python tests/browser_test.py
```

| Option | Purpose |
|---|---|
| `--disk` | Take the pages from `web/` and not from the program, to try a change without building |
| `-k live` | Stop after the test with this word in its name. The tests build on each other |
| `--browser PATH` | Use a Chromium that is already there |
| `--shots docs/images` | Take the pictures of the README again |
| `--tour docs/images/demo.gif` | Take its moving picture again. Needs `pip install pillow` too |

To try the dashboard by hand with changing data, run `python3 tests/demo_logs.py /tmp/shop --live` beside `./build/logforge serve --db /tmp/dev.db --watch /tmp/shop/shop-live.log`.

## Continuous integration and releases

`.github/workflows/ci.yml` runs for every pull request and every change of `main`: check, lint, all Blood tests, the build, the end-to-end check, the browser test, and the comparison with Python on a small log. It installs the compiler with `tools/install_blood.sh`, and uses no secrets.

To release a version:

1. Change `VERSION` in `engine/engine.blood` and `version` in the package files, and write `CHANGELOG.md` and `docs/RELEASE_NOTES.md`.
2. Merge, then push a tag with the same version: `git tag v1.0.0-experimental && git push origin v1.0.0-experimental`.
3. `.github/workflows/release.yml` tests again, builds, and prepares a draft with the program and its checksum. Read it and publish it.

The built program needs Linux with glibc 2.38 or newer and a processor with AVX2.

## When something fails

| Message | Meaning |
|---|---|
| `rejected <code>: ... at file:line:col` | A compile error. `blood guide effects`, `ownership` and `traps` explain the codes |
| `refused=1` in a test summary | That test did not compile, so it did not run. Treat it as a failure |
| `authority approval required` | A new dependency needs capabilities. Review the printed `Dep` and `Grant` lines before adding them |
| `blood trap: <code>` | The program broke a runtime rule, such as an index out of range |
| Exit code 2 from `blood test` | No test matched the name |
| `the program has the files of the dashboard as they are in web/` fails | `web/` was changed. Run `./build/logforge-bench pack` |
| `the disk is full, or the database is damaged` | Blood's SQLite package reports both the same way. Make room, then run `logforge db check` |
| `Address already in use` | Another program, perhaps a second `logforge serve`, has the port. Choose another with `--port` |
| `the database is in use by another program` | Another LogForge has been writing for more than five seconds. Try again |

## Upgrading Blood

Every release can break code. Upgrade in a separate change: read `blood guide upgrading`, change the pin with `blood toolchain use X.Y.Z`, run `blood pkg update`, preview `blood rewrite --to X.Y.Z`, then run every command above. The capability tests show whether a package LogForge relies on has changed.

## Editors

No editor is required. Blood ships a syntax-highlighting extension for VS Code in its repository under `editors/textmate`, and a language server, `blood lsp`. The VS Code extension does not start the language server.
