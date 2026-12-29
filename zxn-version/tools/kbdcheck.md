# kbdcheck.py

What it does: calls the machine code Kbd.Scan of the test build with 3000 random sets of keys held and checks Cur and Hits against the rules written out in Python (which key, Caps Shift, Symbol Shift, neither), and that IX and IY come back.

Build: node tools/build.mjs --test first. Run: `NTC_DIR=<ntc folder> python3 tools/kbdcheck.py .`
