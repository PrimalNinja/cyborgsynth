# check_nxsid.py

What it does: runs the soft SID on the test model and prints PASS or FAIL for: silence is 128, no DC, aliasing at -27 dB or better, envelope steps of 6 or less, low pass at reg22 6, 12, 18 (-3 dB at the cutoff), resonance of 6 dB or more, band pass, high pass, and the tick costs.

Build: node tools/build.mjs --test (makes build/nxtest.*). Needs python3, numpy, sjasmplus with --zxnext.
Run: python3 tools/check_nxsid.py
