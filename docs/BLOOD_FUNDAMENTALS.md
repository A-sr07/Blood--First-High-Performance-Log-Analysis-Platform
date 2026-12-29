# Blood fundamentals

Each topic has a small example with tests in [`examples/fundamentals`](../examples/fundamentals). Run them all with `blood test examples/fundamentals`, or one with `blood test examples/fundamentals/loops.blood`.

| Topic | File | Worth knowing |
|---|---|---|
| Variables and types | `variables.blood` | `let` bindings can change. Arithmetic overflow traps, but conversions such as `to_u8()` wrap |
| Functions | `functions.blood` | The last expression is the result. `{ x => ... }` is a closure |
| Structs and enums | `structs.blood` | `@derive(Eq, Show)` writes comparison and printing |
| Conditions | `conditions.blood` | `if` and `match` return values. `x is .Some(v)` tests and binds |
| Loops | `loops.blood` | `loop (n: u64 = 0) { ... continue(n + 1) }` passes state to the next round |
| Collections | `collections.blood` | `v[i]` traps when out of range; `v.get_view(i)` returns an `Option` |
| Files | `files.blood` | `FdLineReader` reads one line at a time with a length limit |
| Text | `strings.blood` | `len()` counts bytes. Cutting a character in half traps |
| Errors | `errors.blood` | See below |
| JSON | `json.blood` | `@derive(std.Json)`, or `std.json.Cursor` for unknown fields |
| CSV | `csv.blood` | The `csv` package handles quotes and line breaks inside fields |
| Regular expressions | `regex.blood` | The `regex` package reports spans as byte offsets `lo` and `hi` |
| Ownership | `ownership.blood` | See below |
| Typed effects | `effects.blood` | See below |
| Concurrency | `concurrency.blood` | `par_map` runs on threads or on a repeatable test scheduler |
| Testing | `testing.blood`, `testing_tests.blood` | A test with a `seed` runs several times with generated input |

## Three ideas to learn first

**Ownership.** A parameter borrows its argument unless it says otherwise. `mut` lets the function change the caller's value, and `move` takes the value away from the caller. Both appear at the call: `bump(mut n)`, `finish(move t)`. A method call adds `mut` by itself. Use `.clone()` for a second copy. There is no garbage collector and there are no lifetime parameters.

**Failures.** `fn parse_port(text: str) -> u64 fails { ConfigError }` declares what can go wrong. A caller must respond:

| Syntax | Effect |
|---|---|
| `f()?` | Passes the failure to the caller |
| `f() ?? 80` | Uses a default |
| `try { f()? } catch { ConfigError.Missing { key } => ... }` | Handles each case |

A **trap** is different. It is a bug, such as an index out of range, and it ends the program.

**Effects.** `needs { std.sys.Fs }` declares that a function uses the file system. `main` receives the real one. A test writes `provide { std.sys.MemFs } { ... }` and the same function runs in memory.

## Surprises met while writing the examples

- `Map.insert` takes ownership of its key, so a borrowed loop variable needs `.clone()`.
- A `view` cannot be returned inside a tuple. Clone the text first.
- `regex.find_all` returns a `buf`, which `for` cannot walk directly. Use `.view_of()`.
- A number inside `sql"${...}"` needs a type, such as `900i64`.
- A `linear` value, such as a task handle, must be consumed on every path, including early exits through `?`.
- A forked task may raise only one error type.
