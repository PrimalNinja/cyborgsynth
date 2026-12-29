# chiprun.py

Note: this tool has no firmware, so it runs only the `cpcmin` build. The current sources are for `cpcfw` (they call the firmware) and no longer compile for `cpcmin`, so chiprun.py cannot run them; use play_1984.py. It is kept for the earlier cpcmin sources.

What it does: compiles the program with NTC and runs it in NTC's Z80 emulator (cpcrun.py, cpctime.py from the NTC test folder) with a 50 Hz interrupt, scripted keys, simulated PlayCity and SID detection, a log of every AY/SID register write, an optional profile and a PNG of the Mode 2 screen.

Build: nothing to build. Needs python3 with PIL, node, sjasmplus and an NTC folder (it imports NTC's test/cpcrun.py).

Run: `NTC_DIR=<ntc> python3 -I tools/chiprun.py Main.bas Song.cls Chips.cls Tables.cls Player.cls Screen.cls Kbd.cls Ui.cls --platform=cpcmin --secs=9 --chips=playcity,sid --keys='~~~{10}' --png=out.png`
Run it in a folder holding copies of the src files (it writes Main.asm there). Options: `--secs=` emulated seconds, `--chips=playcity,sid`, `--keys=` script (~ waits, {n} presses key n, \n is Return), `--log=` register write log, `--png=` screenshot, `--prof` profile, `--mark=` label hits.
