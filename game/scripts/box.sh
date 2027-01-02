#!/bin/bash
# Runs a command that opens browsers inside a box of 5 GB, at most two boxes at a time on
# this computer, whichever worktree they come from. Several test runs at once have filled
# the memory and ended the session before. A third one waits for its turn.
#
#   scripts/box.sh npm run component-check -- --only music
#   scripts/box.sh --alone node measure.mjs    both places, for a measurement of time
#   scripts/box.sh --alone npm run gate        and for the whole gate, which needs 6 to 7 GB
#
# A command that is given --alone has no other box beside it and the memory of both. It says nothing about the
# other programs of this computer, so look at `uptime` as well.
places="${XDG_RUNTIME_DIR:-/tmp}/qwm-box-$(id -u)"
mkdir -p "$places"
alone=
memory=5G
if [ "$1" = --alone ]; then alone=1; memory=9G; shift; fi
if [ $# -eq 0 ]; then echo "usage: box.sh [--alone] <command>..." >&2; exit 2; fi

# Chrome asks the session bus for a place of its own, outside the box, so it gets no bus.
# Whatever is left in the box when the command ends is closed with it: a run that is
# stopped leaves its browsers behind, and they go on drawing the game on the card.
boxed() {
  if ! systemd-run --user --scope -q true 2>/dev/null; then
    echo "box.sh: no systemd here, the command runs without a limit" >&2
    "$@"
    exit
  fi
  unit="qwm-box-$$"
  empty() { systemctl --user stop "$unit.scope" 2>/dev/null; }
  trap 'empty; exit 143' TERM
  trap 'empty; exit 130' INT
  systemd-run --user --scope -q --unit="$unit" -p MemoryMax=$memory -p MemorySwapMax=1G -- \
    env DBUS_SESSION_BUS_ADDRESS=disabled: "$@" 8>&- 9>&- &
  wait $!
  code=$?
  empty
  exit $code
}

if [ -n "$alone" ]; then
  exec 8>"$places/1"; flock 8
  exec 9>"$places/2"; flock 9
  boxed "$@"
fi
while :; do
  for place in 1 2; do
    exec 9>"$places/$place"
    if flock -n 9; then
      while [ "$(awk '/MemAvailable/{print int($2/1048576)}' /proc/meminfo)" -lt 8 ]; do sleep 5; done
      boxed "$@"
    fi
  done
  sleep 3
done
