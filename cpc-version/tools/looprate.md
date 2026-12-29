# looprate.mjs

What it does: measures how often the editor's main loop runs while a song plays. It builds a copy of src/ whose loop draws a pass counter at column 70, row 23, runs the disc in the 1984 emulator (play_1984.py, with the Speak&SID on), and takes a screenshot every 100 frames. The three counters are written side by side to `<out>.png`; the difference between two is the passes in 100 frames (50 is the most: one a frame). The project is not changed (the copy's help text is cut down so the counter fits in memory).

Build: nothing to build. Needs node, python3 with PIL, sjasmplus, an NTC folder and a 1984 binary with its ROMs (`ROMS_1984` = the folder with the CPC ROMs, if they are not in roms/ beside the binary).

Run: `ROMS_1984=<roms> node tools/looprate.mjs <NTC folder> <1984 binary> /tmp/looprate`. Read the numbers in /tmp/looprate.png.
