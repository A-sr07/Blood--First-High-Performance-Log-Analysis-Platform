# Progress record

Update this file at the end of every work session. Git holds the authoritative version of every file.

**Current phase:** 1 of 7, research and foundation. Its tasks are complete and it awaits the owner's review.
**Next:** Phase 2, the core processing engine. Do not start it until the owner sends its prompt.

## How work is done

The owner's directive of 29 December 2026 moved development into Claude Projects. VS Code and the owner's own computer are not part of the workflow. Work runs in a cloud Linux container with a real terminal, Blood compiler and Git. If a later session has no compiler, it must label its code unverified and give the exact commands to check it.

Label every result as **verified** (it ran), **statically reviewed** (it was read) or **unverified**.

## Phase 1 deliverables

| Deliverable | Location | State |
|---|---|---|
| Compatibility report | `docs/BLOOD_COMPATIBILITY.md` | Done |
| Installation guide | `DEVELOPMENT.md` | Verified on Ubuntu 24.04 x86-64 only |
| Fundamentals, 16 topics | `examples/fundamentals/`, `docs/BLOOD_FUNDAMENTALS.md` | Verified |
| Application skeleton | `engine/`, `cli/` | Verified |
| Capability tests | `tests/capabilities/` | Verified |
| Architecture draft | `ARCHITECTURE.md` | Statically reviewed; mostly describes later phases |

All files are new in Phase 1, except `README.md`, which replaced a one-line title.

## Verified results

29 December 2026, Blood 0.0.26, Ubuntu 24.04.5, Clang 18.1.3:

| Check | Result |
|---|---|
| Install by following `DEVELOPMENT.md` into an empty home folder, then fetch packages in a fresh clone | Passed |
| `blood check` | `ok: check` |
| `blood test` | 77 passed, 0 failed, 0 refused: CLI 5, engine 1, fundamentals 53, capabilities 18 |
| `blood lint` | No findings |
| `blood build logforge.main` | Built; `version` printed `LogForge 0.1.0`, an unknown command exited 2 |

## Decisions

| Decision | Reason |
|---|---|
| Pin Blood 0.0.26 and lock packages | Every release may break code |
| The engine has no capabilities | The compiler enforces that the CLI and server share I/O-free logic |
| Separate packages for engine, CLI, store and server | Each gets only the access it needs |
| Keep package trials in `tests/capabilities` | Evidence can be run again after an upgrade, and the application gains no unused dependency |
| MIT license | Same as Blood. The owner can change it before release |

## Not verified

- Windows, WSL2 and macOS.
- Any behaviour marked "documented" in the compatibility report.
- LogForge performance. No engine exists yet.

## Known issues

- `blood-lang.org` is blocked from the cloud environment. The repository supplied the same installer and guides.
- `sql` cannot run `REGEXP`, `FdLineReader` cannot follow a growing file, and `std.time` reads only RFC 3339 timestamps. The compatibility report gives the alternatives.

## Remaining in Phase 1

Owner review.
