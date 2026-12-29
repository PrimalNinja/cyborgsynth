# test_nxsid.py

What it does: runs the soft SID alone on a small Z80 model with a zxnDMA and DAC model and checks it: scenarios saw, tri, pulse, noise, env, filt, p330, t110, idle, three, threef. The test Z80 has no MUL D,E: each one is a breakpoint (nxm_N labels) done in Python. Env FQ sets the saw frequency, REGS (JSON) overrides SID registers.

Build: nothing (needs python3 with numpy and the Z80 module of NTC's test folder; sjasmplus for build/nxtest.*).
Run: `python3 tools/test_nxsid.py out.wav seconds scenario` (writes what the DAC played as a WAV and prints its measurements)
