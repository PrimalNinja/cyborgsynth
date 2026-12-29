#!/bin/sh
# songs.sh <cpc6128.rom> [project folder] - the editing play (f1) of every song, measured: see cpcrt.md
R=$1; D=${2:-$(dirname "$0")/../..}; H=$(dirname "$0")
for s in NEONRAIN IRONHRZN PULSENGN ONDESSIN ORBITDEB CRIMSRAD; do echo "$s"; PROF=8 "$H/cpcrt" "$R" "$D" "$D/build/$s.CYS" 26 "5:+999;6:+13;6.2:-13" - - | grep "^ 16\|^ 18\|redraws\|time:"; done
