# screens.mjs

Note: it runs the program under chiprun.py, which needs the `cpcmin` build, and the current sources are for `cpcfw`: it cannot make new screens from them. The screens in screenshots/ come from the cpcmin build; take new ones with play_1984.py (its `S` step).

What it does: makes the reference screens in screenshots/ (pattern playing, instrument, song order, help) by running the program under chiprun.py with scripted keys. Compare them after a change.

Build: nothing to build. Needs node, python3 with PIL, sjasmplus and an NTC folder.

Run: `node tools/screens.mjs <NTC folder>` (or set NTC_DIR).
