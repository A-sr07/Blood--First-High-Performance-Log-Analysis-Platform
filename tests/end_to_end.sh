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

if [ "$(id -u)" = 0 ]; then as_user="setpriv --reuid 65534 --regid 65534 --clear-groups"; else as_user=""; fi
cp "$bin" program; cp app.log secret.log; chmod 000 secret.log; mkdir locked; chmod 555 locked
$as_user ./program analyze secret.log app.log > out 2> err
check "a file without permission exits 1" 1 $?
contains "a file without permission is named" "secret.log: Permission denied" err
contains "the other file still counts" "2 entries" out
$as_user ./program analyze app.log -o locked/x > out 2> err
check "a folder without permission exits 1" 1 $?
contains "a folder without permission is named" "locked/x: Permission denied" err

"$bin" export app.log --records --format jsonl | "$bin" stats --json > out
contains "commands can be combined" '"entries": 2' out

cd / && rm -r "$dir"
echo "$failures failed"
[ "$failures" = 0 ]
