# uitime.py

What it does: runs the test build on tools/zxsynth_run.py with the Next's interrupt and wait states, plays a song in the editing play (CAPS+P) and prints the rows a second played, the passes a second of the main loop, the rows a second the screen followed, and what Follow, Scan, HandleKeys and Meters cost.

Build: node tools/build.mjs --test first. Run: `NTC_DIR=<ntc folder> python3 tools/uitime.py . IRONHRZN 9` (about a minute).
