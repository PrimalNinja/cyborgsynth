# plainrun.py

What it does: runs the built CYBSYNTH (build/CYBSYNTH.asm, the cpcfw build) in NTC's CPC test host (test/cpcrun.py: the Z80, a 300 Hz interrupt held until the Z80 takes it, the keyboard matrix, stand-ins for the firmware's calls) and tests the plain player (Player.PlainRun): it counts the rows the sequencer plays in each 2 seconds (8.33 a second is right at speed 6), shows the three bytes at &0038 while the plain player runs (C3 lo hi = JP to the player's own handler, not the firmware stand-in FB C9) and after Esc (put back), presses Esc (line 8, bit 2) at --stop-at seconds, and logs the AY register writes the program makes through the PPI (#F4 / #F6) to --log. The host stops at a HALT; a HALT with the interrupts on is treated as a wait. The host's file calls and start-up do not run the whole editor, so the test builds a copy of the project whose Main is tools/plainrun_main.bas: no editor, the built-in demo tune, then the plain player at once, then a marker loop.

Build: nothing to build. Needs python3, an NTC folder (its test/cpcrun.py), sjasmplus and node.

Run (in a COPY of the project, so src/Main.bas stays):
  cp -r <project> /tmp/cpctest && cd /tmp/cpctest && cp tools/plainrun_main.bas src/Main.bas
  NTC_DIR=<ntc folder> node tools/build.mjs
  NTC_DIR=<ntc folder> python3 -I tools/plainrun.py --secs=20 --play-at=999 --stop-at=14 --log=/tmp/ay.txt
(--play-at presses pad ENTER at that second; the test Main does not need it.)
