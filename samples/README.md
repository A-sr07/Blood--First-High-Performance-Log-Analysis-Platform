# Sample logs

Every line here is invented. The addresses come from ranges reserved for documentation.

| File | Shows |
|---|---|
| `app.log` | Plain text: a stack trace, a missing timestamp, an unknown severity, a duplicate, Unicode |
| `service.ndjson` | JSON with different field names, number levels, nested fields, one broken object and one plain line |
| `events.csv` | CSV with quotes, a line break inside a field and one short record |
| `access.log` | Combined access log; severity comes from the status |

`blood test bench` checks the exact totals of all four files together.

```sh
mkdir -p build && blood build logforge.bench.main -o build/logforge-bench
./build/logforge-bench report samples/app.log samples/service.ndjson samples/events.csv samples/access.log
```
