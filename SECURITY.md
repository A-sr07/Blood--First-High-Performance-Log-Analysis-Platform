# Security

**LogForge is an experimental portfolio project, and nobody outside it has reviewed its security.** It is written in Blood 0.0.26, a pre-alpha language. Use it on your own computer, with logs whose loss or exposure you could live with. Don't use it for production logs, and don't make it reachable from a network.

## Reporting a problem

Use **Security > Report a vulnerability** on the GitHub page of this repository. If GitHub does not offer that, open an issue that says only that you have a report, without any details, and wait for an answer. Never send real logs or secrets, not even as an example. Only the newest version is looked after.

## What LogForge protects, and from whom

| It protects | From | How |
|---|---|---|
| The program | A damaged or hostile log | Input is data: it is counted as malformed and never run. Every length has a limit |
| The stored logs | Web pages open in a browser on the same computer | Checks of `Host`, `Origin` and `Sec-Fetch-Site`, no CORS, strict headers |
| The stored logs | Other computers | The server listens on `127.0.0.1`, and no option changes that |
| The stored logs | Other users who read files | The database is readable by its owner only (mode 600, in a folder with 700) |
| Files of the computer | Requests to the server | Uploads never become files. Imports read only from the folder given with `--import-dir`, not even through links |
| The reader | Text in a log that looks like a page, a terminal command or a formula | Escaping, a strict policy for the dashboard, visible codes for control characters, `'` before formulas in CSV |
| Passwords and tokens | Being stored or shared by accident | Redaction, on by default for everything that is stored |

It does **not** protect against:

- **Other programs and users of the same computer while the server runs.** It has no accounts. Whoever can open `http://127.0.0.1:8471/` can read, import and delete.
- **Somebody with access to your files.** The database is not encrypted.
- **Secrets without a telling name or shape.** Redaction is a safety net. [What it misses](docs/DATABASE.md#secrets) is listed.
- **Mistakes in Blood itself.** See the next section.

## Limits of Blood

These come from Blood's own documentation, or were found while building LogForge.

| Fact | What it means here |
|---|---|
| The language and its standard library are pre-alpha | Mistakes in the compiler are possible. Its ownership check "still accepts some unsafe programs", so memory safety is strong but not guaranteed |
| **Cryptography and TLS are unaudited** | LogForge offers no TLS and no login, and makes no claim about either. The `tls` package is compiled in because `http` depends on it, but no connection uses it |
| A broken runtime rule, such as an index out of range or an overflow, ends the whole program | A single mistake could stop the server for everybody. The audit found one, below. Imports survive it, because they write in whole batches |
| SQLite is Blood's own implementation | It passed tests with 10 million entries, killed processes and full disks, and SQLite 3.55 finds its files sound. It is still young: keep the original logs |
| The hashes of `std.Map` can be predicted | Names from logs are only used as keys in `SecureMap`, whose key is random for each run |

LogForge uses two pieces of Blood's cryptography, and neither is a protection against a skilled attacker: SipHash with a random key, against logs made to slow down hash tables, and BLAKE3, to recognise a file that was imported before.

## Review of version 1.0.0-experimental

Done on 30 and 31 December 2026 by the author's assistant, not by an independent expert. "Tested" names a test in this repository that passes.

| Subject | Result | Evidence |
|---|---|---|
| **File uploads** | A limit of 100 MB by default, checked before the body is read, and again for the text inside a gzip file. Forms, UTF-16, other packings and binary data are refused | Tested: `server/server_tests.blood`, `api_tests.blood` |
| **Path traversal** | The pages come from the program and not from a folder. An upload's name may not contain a folder. The import folder is compared after all links are followed, and an answer never tells whether something outside exists | Tested: `files are imported from the import folder and from nowhere else`, and with a running server in `tests/end_to_end.sh` |
| **Malformed input** | 8,600 damaged logs through five commands each, and 3,500 odd requests with damaged uploads: no crash, no lost connection and no status 500 | Run on 30 December. Property tests repeat smaller versions of it |
| **Oversized input** | A line is cut at 1 MiB, an entry at 1,000 lines. Files are read in pieces. 3 GB in one line from a gzip file of 2.9 MB took 13 MB of memory. Every ranking, timeline and list has a maximum | Tested: `a file that grows enormously is unpacked in small steps`, `tests/end_to_end.sh` |
| **Regular expressions** | The engine works in linear time, so no pattern makes it hang | Tested: `a pattern that ruins backtracking engines stays fast` |
| **Exposure of data** | Errors contain no paths, SQL or internals. The server's log leaves out the values of parameters. Live events have numbers and never text. Answers are never cached | Tested: `events tell what changed and never what an entry says` |
| **Database access** | Values are always bound, and no SQL is built from text. Only the engine's own filters decide what matches | Read: every query in `store/`. Blood's `sql"..."` binds every `$value` |
| **Request validation** | Every parameter has a type and bounds, and unknown ones are refused | Tested: `every parameter that is taken is described, and no other` |
| **Local binding** | `127.0.0.1` only | Tested: `serve listens on this computer only` |
| **Pages from elsewhere** | Refused, also when they point their own name at this computer | Tested: `only pages of this server may ask` |
| **Too many requests** | 200 a second, 128 at the same moment, two seconds for a search and thirty for an analysis | Tested: `too many requests in a short time are refused` |
| **Scripts in the dashboard** | Log text is always put into the page as text. The policy allows no script but the server's own files, and `require-trusted-types-for 'script'` makes the browser refuse HTML from text | Tested: `tests/browser_test.py` with an entry that contains a script |
| **Dependencies** | Blood packages come from the Blood repository only, each pinned by commit and hash in `package.lock`, and each may only use the capabilities it was granted. The application uses no native calls. The dashboard has one library, Chart.js 4.6.3, as a file in this repository | `package.lock`, `workspace.blood`, `web/assets/licenses.txt` |
| **Secrets of the project** | None are needed. The workflows use no secrets but GitHub's own short-lived token, and only the release may write with it. Actions are pinned by commit and Blood by checksum | `.github/workflows/`, `tools/install_blood.sh` |

### Found and fixed by the audit

- **Critical: a request could end the server.** `GET /api/stats?interval=11` overflowed an integer when a group of errors was spread over more than a thousand seconds. It is fixed, and property tests now try random intervals and times.
- The same overflow with `steps=1` and times on both sides of 1970.

### Known and accepted

- An upload is held in memory, up to three times its size. With `--max-upload 1024` that can be 3 GB.
- A regular expression from a request may use up to two seconds of one processor for a search, and thirty for an analysis.
- Text that was deleted stays in the file of the database until `logforge db compact`.
- A process that was killed leaves its session marked as `running`. Its entries are complete up to the last batch.

## If you need more

To reach the dashboard from another computer, forward the port through SSH: `ssh -L 8471:127.0.0.1:8471 you@server`. SSH brings the login and the encryption.

A server for several people would need accounts, a reviewed way to log in, TLS from an established proxy, and limits for each user. None of that exists here.
