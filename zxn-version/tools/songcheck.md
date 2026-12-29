# songcheck.py

What it does: plays a song on the test host and compares every row the player reads with the song file. It counts rows whose pattern was not in the main memory in time or came in wrong, and rows out of order. With speed 1 or 2 a 54 pattern song takes well under a minute of Next time.

Build: nothing. Needs the test builds (`node tools/build.mjs --test`, `--test --plus`), NTC's folder (NTC_DIR) and the test host's Python z80 module.

Run: `python3 tools/songcheck.py CYBSYNTHPLUS build/YAADUMD6.CYS edit 38 1` (program, song, edit or plain, seconds, speed).
