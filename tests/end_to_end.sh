#!/bin/sh
# Checks the built program where only a real system will do: signals, permissions, pipes, full disks.
# Usage: tests/end_to_end.sh [path to logforge]
bin=$(realpath "${1:-build/logforge}")
dir=$(mktemp -d) && chmod 755 "$dir" && cd "$dir" || exit 1
failures=0
check() { # name, expected, actual
    if [ "$2" = "$3" ]; then echo "ok    $1"; else echo "FAIL  $1: expected '$2', got '$3'"; failures=$((failures + 1)); fi
}
contains() { # name, text, file
    if grep -qF -- "$2" "$3"; then echo "ok    $1"; else echo "FAIL  $1: '$2' is missing from: $(head -c 300 "$3")"; failures=$((failures + 1)); fi
}

# Large enough that an interruption arrives while it is read.
awk 'BEGIN { for (i = 0; i < 1500000; i++) printf "2026-01-02T10:%02d:%02dZ ERROR [api] request %d failed\n", int(i / 60) % 60, i % 60, i }' > big.log
echo "2026-01-02T10:00:00Z ERROR [api] first" > app.log

# Children of a script ignore Ctrl+C unless they get their own group, so use a helper that resets it.
start() { env --default-signal=INT "$bin" "$@" & pid=$!; }

for command in "analyze --jobs 1" "analyze --jobs 4" "filter"; do
    # shellcheck disable=SC2086
    start $command big.log big.log big.log > out 2> err
    sleep 0.15; kill -INT $pid; wait $pid
    check "Ctrl+C during $command exits 130" 130 $?
    contains "Ctrl+C during $command says so" "stopped early" err
    check "Ctrl+C during $command still prints" yes "$([ -s out ] && echo yes)"
done

start analyze big.log big.log big.log -o report.txt > out 2> err
sleep 0.15; kill -KILL $pid; wait $pid 2> /dev/null
check "a killed command leaves no report behind" no "$([ -e report.txt ] && echo yes || echo no)"

start watch app.log --every 50 > out 2> err
sleep 0.4; echo "2026-01-02T10:00:01Z ERROR [api] second" >> app.log
sleep 0.3; mv app.log app.log.1; echo "2026-01-02T10:00:02Z WARN [api] third" > app.log
sleep 0.4; echo "2026-01-02T10:00:03Z INFO [api] fourth" >> app.log
sleep 0.3; kill -INT $pid; wait $pid
check "Ctrl+C ends watch with success" 0 $?
check "watch prints each new entry once, across a rotation" "second third fourth" "$(grep -o 'second$\|third$\|fourth$\|first$' out | awk '!/^ /' | head -3 | xargs)"
contains "watch ends with a summary" "3 entries, 1 error" out
contains "watch reports the rotation" "replaced by a new file" err

"$bin" filter big.log | head -1 > out
check "a reader may stop early" 1 "$(wc -l < out | xargs)"
"$bin" filter app.log > /dev/full 2> err
check "a full disk exits 1" 1 $?
contains "a full disk is reported" "No space left on device" err

# Packed logs. The enormous one is 1 GB of text in 1 MB, and may not take more memory than others.
gzip -c app.log > app.log.gz
"$bin" analyze app.log --json | grep -v '"elapsed_ms"\|"path"\|"bytes"\|"modified"\|"source"' > out
"$bin" analyze app.log.gz --json | grep -v '"elapsed_ms"\|"path"\|"bytes"\|"modified"\|"source"' > out2
check "a packed log gives the report of its text" yes "$(cmp -s out out2 && echo yes)"
head -c 1000000000 /dev/zero | tr '\0' 'a' | gzip -1 > huge.gz
(ulimit -v 400000; "$bin" analyze huge.gz -q > out 2> err)
check "an enormous packed log does not fill the memory" 0 $?
head -c 60 app.log.gz > cut.gz; "$bin" analyze cut.gz -q > out 2> err
check "a cut packed log exits 1" 1 $?
contains "a cut packed log is named" "ends too early" err

if [ "$(id -u)" = 0 ]; then as_user="setpriv --reuid 65534 --regid 65534 --clear-groups"; else as_user=""; fi
cp "$bin" program; cp app.log secret.log; chmod 000 secret.log; mkdir locked; chmod 555 locked
$as_user ./program analyze secret.log app.log > out 2> err
check "a file without permission exits 1" 1 $?
contains "a file without permission is named" "secret.log: Permission denied" err
contains "the other file still counts" "2 entries" out
$as_user ./program analyze app.log -o locked/x > out 2> err
check "a folder without permission exits 1" 1 $?
contains "a folder without permission is named" "locked/x: Permission denied" err
$as_user ./program import app.log --db locked/l.db > out 2> err
check "a database without permission exits 1" 1 $?

# The database. Each interrupted import must leave whole batches behind and go on from there.
head -n 300000 big.log > part.log
LOGFORGE_DB="$dir/data/l.db"; export LOGFORGE_DB
stored() { "$bin" db info --json | sed -n 's/^ *"entries": \([0-9]*\).*/\1/p'; }

start import part.log > out 2> err
sleep 0.9; kill -INT $pid; wait $pid
check "Ctrl+C during import exits 130" 130 $?
contains "Ctrl+C during import says how to go on" "goes on from here" err
first=$(stored)
check "Ctrl+C during import keeps what was read" yes "$([ "$first" -gt 0 ] && [ "$first" -lt 300000 ] && echo yes)"
start import part.log > out 2> err
sleep 0.9; kill -KILL $pid; wait $pid 2> /dev/null
second=$(stored)
check "a killed import leaves whole batches" yes "$([ "$second" -gt "$first" ] && [ "$second" -lt 300000 ] && echo yes)"
"$bin" import part.log > out 2> err
check "importing again finishes the file" "0 300000" "$? $(stored)"
"$bin" filter --stored > back.log
check "every entry is stored once, in order" yes "$(cmp -s part.log back.log && echo yes)"
"$bin" db check > out
check "the database is sound after that" 0 $?
check "only its owner can read the database" "600 700" "$(stat -c %a data/l.db data | xargs)"

mkdir links; ln -s ../data/l.db links/l.db
check "the database can be a link" 300000 "$("$bin" db info --json --db links/l.db | sed -n 's/^ *"entries": \([0-9]*\).*/\1/p')"

"$bin" db delete 1 2 3 > out; echo "2026-01-02T10:00:00Z INFO [api] zero" > live.log
start watch live.log --store --every 20 -q > out 2> err
sleep 0.4; for i in 1 2 3 4 5; do echo "2026-01-02T10:00:0${i}Z INFO [api] live $i" >> live.log; sleep 0.05; done
"$bin" import app.log > out2 2> err2
check "import works while watch is storing" 0 $?
sleep 1.5; kill -KILL $pid; wait $pid 2> /dev/null
for i in 6 7 8; do echo "2026-01-02T10:00:0${i}Z INFO [api] live $i" >> live.log; done
start watch live.log --store --every 20 -q > out 2> err
sleep 0.6; kill -INT $pid; wait $pid
check "watch --store ends with success" 0 $?
check "a killed watch goes on without gaps" "1 2 3 4 5 6 7 8" "$("$bin" filter --stored --source live.log | awk '{ print $NF }' | xargs)"

# A small disk of its own where the system allows that, and otherwise a limit on the size of files.
mkdir small
if unshare -rm mount -t tmpfs none small 2> /dev/null; then
    unshare -rm sh -c 'mount -t tmpfs -o size=8m none small && "$1" import part.log --db small/l.db > out 2> err; echo $? > code
        cp small/l.db small.db; cp small/l.db-wal small.db-wal' sh "$bin"
    contains "a full disk during import is reported" "the disk is full" err
else
    (trap '' XFSZ; ulimit -f 8000; "$bin" import part.log --db small.db > out 2> err; echo $? > code)
fi
check "a full disk during import exits 1" 1 "$(cat code)"
"$bin" import part.log --db small.db > out 2> err
check "the import finishes once there is room" 0 $?
"$bin" db check --db small.db > out
check "a full disk does no damage" 0 $?
gzip -1c part.log > part.log.1.gz; "$bin" import part.log.1.gz --db small.db > out 2> err
check "a log that was imported is known after rotation and packing" "0 300000" "$? $("$bin" db info --json --db small.db | sed -n 's/^ *"entries": \([0-9]*\).*/\1/p')"
"$bin" db prune --entries 120000 --db small.db > out
check "db prune keeps the newest entries" yes "$(tail -n 120000 part.log > back.log; "$bin" filter --stored --db small.db | cmp -s - back.log && "$bin" db check --db small.db > out && echo yes)"
"$bin" db backup /dev/full > out 2> err
check "a backup never overwrites anything" 2 $?
unset LOGFORGE_DB

"$bin" export app.log --records --format jsonl | "$bin" stats --json > out
contains "commands can be combined" '"entries": 2' out

# The server, which needs curl. It picks a free port and says which one.
if command -v curl > /dev/null; then
    say() { curl -s --noproxy 127.0.0.1 --max-time 10 "$@"; }
    serve() { # logforge serve with these arguments, until it answers
        : > port
        start serve --port 0 --db served.db "$@" > port 2> err
        for _ in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do grep -q http port && break; sleep 0.1; done
        site=$(grep -o 'http://[0-9.:]*' port); api=$site/api
    }
    echo "2026-01-02T10:00:00Z INFO [api] before" > served.log
    serve --watch served.log
    contains "serve answers" '"status":"ok"' "$(say "$api/health" > health; echo health)"
    number=$(printf '%s' "$api" | sed 's/.*:\([0-9]*\).*/\1/')
    check "serve listens on this computer only" "0100007F" "$(cat /proc/net/tcp /proc/net/tcp6 2> /dev/null | awk -v p=":$(printf '%04X' "$number")" '$4 == "0A" && index($2, p) { sub(/:.*/, "", $2); print $2 }')"
    check "only its owner can read the served database" 600 "$(stat -c %a served.db)"
    say "$site/" > page
    contains "the dashboard is at the address that serve prints" "<title>LogForge</title>" page
    check "the files that the page names are there" "200 200 200 200" "$(grep -o '"/assets/[^"]*"' page | tr -d '"' | while read -r file; do say -o /dev/null -w '%{http_code}\n' "$site$file"; done | xargs)"
    check "no address leads out of the dashboard" "404 404 404 400" "$(for path in /../../../../etc/passwd /assets/../../../../etc/passwd /assets/%2e%2e/%2e%2e/etc/passwd /%2fetc%2fpasswd; do say --path-as-is -o /dev/null -w '%{http_code}\n' "$site$path"; done | xargs)"
    check "a request that names another host is refused" 403 "$(say -o /dev/null -w '%{http_code}' -H 'Host: logs.example.com' "$api/logs")"
    check "a request from another page is refused" "403 403" "$(for header in 'Origin: http://example.com' 'Sec-Fetch-Site: cross-site'; do say -o /dev/null -w '%{http_code}\n' -H "$header" --data-binary @app.log "$api/logs/upload?name=evil.log"; done | xargs)"
    curl -sN --noproxy 127.0.0.1 "$api/stream" > events & listener=$!
    sleep 0.5; echo "2026-01-02T10:00:01Z ERROR [api] while watching password=hunter2" >> served.log
    check "an upload is stored" 201 "$(say -o uploaded -w '%{http_code}' --data-binary @app.log "$api/logs/upload?name=app.log")"
    sleep 1.5
    contains "a listener hears of new entries" "event: entries" events
    check "events never quote an entry" 0 "$(grep -c 'while watching' events)"
    say "$api/logs/search?q=watching" > found
    contains "a watched file is stored without its secrets" 'password=[redacted]' found
    "$bin" serve --port "$number" --db other.db > out 2> err2
    check "a port in use exits 1" 1 $?
    contains "a port in use is reported" "in use" err2
    "$bin" import live.log --db served.db > out 2> err2
    check "import works beside a running server" 0 $?
    kill -INT $pid; wait $pid
    check "Ctrl+C ends serve with success, with a listener connected" 0 $?
    wait $listener
    sed 's/request/again/' part.log > again.log
    serve
    say --data-binary @again.log "$api/logs/upload?name=again.log" > uploaded & upload=$!
    sleep 0.6; kill -KILL $pid; wait $pid 2> /dev/null; wait $upload
    "$bin" db check --db served.db > out
    check "a killed server leaves a sound database" 0 $?
    serve
    say --max-time 60 --data-binary @again.log "$api/logs/upload?name=again.log" > uploaded
    kill -TERM $pid; wait $pid
    check "SIGTERM ends serve with success" 0 $?
    check "the same upload goes on where the killed one stopped" 300000 "$("$bin" filter --stored --source again.log --db served.db | wc -l | xargs)"
else
    echo "skip  the server: curl is not installed"
fi

cd / && rm -r "$dir"
echo "$failures failed"
[ "$failures" = 0 ]
