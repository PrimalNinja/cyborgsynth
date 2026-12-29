#!/usr/bin/env python3
# plainrun.py - runs the built CYBSYNTH (build/CYBSYNTH.asm, the cpcfw build) in NTC's CPC test host (test/cpcrun.py: the Z80, a 300 Hz interrupt held until
# the Z80 takes it, the keyboard matrix, stand-ins for the firmware's calls) and tests the plain player: pad ENTER is pressed, the rows the sequencer plays
# each second are counted (8.33 at speed 6), what is at &0038 and the ticks the firmware's stand-in sees are checked, Esc is pressed and the editor must come back.
# The AY writes (PSG register select / data through the PPI, #F4 / #F6) are logged to a file.
# usage: NTC_DIR=<ntc folder> python3 -I tools/plainrun.py [--secs=30] [--play-at=8] [--stop-at=24] [--log=ay.txt]
# (c) 2026 Cyborg Unicorn Pty Ltd
import os, sys, shutil, tempfile
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.join(here, '..')
opts = {'secs': '30', 'play-at': '8', 'stop-at': '24', 'log': ''}
for a in sys.argv[1:]:
    if a.startswith('--') and '=' in a: k, v = a[2:].split('=', 1); opts[k] = v
ntc = os.environ.get('NTC_DIR') or sys.exit('set NTC_DIR to the NTC folder')
sys.path.insert(0, os.path.join(ntc, 'test'))
files = tempfile.mkdtemp(); os.makedirs(os.path.join(files, 'A')); os.makedirs(os.path.join(files, 'TAPE'))
for f in os.listdir(os.path.join(root, 'build')):
    if f.endswith('.CYS'):
        for d in ('A', 'TAPE'): shutil.copy(os.path.join(root, 'build', f), os.path.join(files, d, f))
os.environ['NTC_FILES'] = files
import cpcrun
data, syms = cpcrun.assemble(os.path.join(root, 'build', 'CYBSYNTH.asm'))
class Host(cpcrun.CPC):
    def __init__(s, *a):
        super().__init__(*a); s.ay = []; s.psg_latch = 0; s.psg_reg = 0; s.t = 0.0; s.f4 = 0
    def fwcall(s, lo):
        if s.fwport.get(lo) == 'kl_rom_walk': s.m.hl = 0xA6FB; return     # no AMSDOS in the host: the file calls take the tape stand-ins
        return super().fwcall(lo)
    def out(s, port, val):
        hi = (port >> 8) & 0xFF
        if hi == 0xF4: s.f4 = val
        elif hi == 0xF6:
            c = val & 0xC0
            if c == 0xC0: s.psg_reg = s.f4
            elif c == 0x80 and s.psg_reg < 16: s.ay.append((s.t, s.psg_reg, s.f4))
        return super().out(port, val)
class HaltWait:                      # a HALT with the interrupts on is a wait, not the end (the host stops at HALT)
    def __init__(s, m): object.__setattr__(s, '_m', m)
    def __getattr__(s, k):
        if k == 'halted': return bool(s._m.halted) and not s._m.iff1
        return getattr(s._m, k)
    def __setattr__(s, k, v): setattr(s._m, k, v)
c = Host(data, syms.get('ntc_start', 0x40), [], syms)
c.m = HaltWait(c.m)
rows = []; pl_row = syms.get('pl_row'); c.m.set_breakpoint(pl_row)
orig = cpcrun.endkey_run
def run_wrap(obj):
    m = obj.m; ev = m.run()
    while ev & 1:
        if m.pc == pl_row: rows.append(obj.t)
        elif not obj.typed: obj.typed.append('\r')
        ev = m.step_over_breakpoint()
        if m.halted or m.ticks_to_stop <= 0: break
        ev = m.run()
cpcrun.endkey_run = run_wrap
secs = float(opts['secs']); play_at = float(opts['play-at']); stop_at = float(opts['stop-at'])
mem = c.m.memory; isr_seen = []; esc_seen = False
c.T = 0; n = 0; chunks = int(secs * 300)
while n < chunks and not c.m.halted:
    c.t = n / 300.0
    c.cur = None
    if play_at <= c.t < play_at + 0.4: c.cur = (0, 6, False)            # pad ENTER (line 0, bit 6)
    if stop_at <= c.t < stop_at + 0.6: c.cur = (8, 2, False)            # Esc (line 8, bit 2)
    c.m.ticks_to_stop = 13333; run_wrap(c); n += 1
    if c.m.halted: break
    steps = 0
    while not c.m.halted and steps < 2000:
        if c.m.iff1 and c.m.on_handle_active_int(): c.ints += 1; break
        steps += 1; cpcrun.step1(c)
    if abs(c.t - (stop_at - 1)) < 0.002: isr_seen = list(mem[0x38:0x3B])
    if abs(c.t - (stop_at + 3)) < 0.002: after = list(mem[0x38:0x3B])
print('--- run %.1f s, interrupts taken %d' % (n / 300.0, c.ints))
print('--- bytes at &0038 while the plain player runs (C3 lo hi = jp pr_isr, the player own handler; the firmware stand-in is FB C9 = ei, ret): %s' % ' '.join('%02X' % b for b in isr_seen))
print('--- bytes at &0038 after Esc: %s' % ' '.join('%02X' % b for b in locals().get('after', [])))
print('--- sequencer rows per second in each 2 s window (right: 8.33 at speed 6):')
for w in range(0, int(n / 300.0), 2):
    k = sum(1 for t in rows if w <= t < w + 2)
    print('   %2d-%2d s: %5.2f' % (w, w + 2, k / 2.0))
if opts['log']:
    with open(opts['log'], 'w') as f:
        for t, r, v in c.ay: f.write('%.4f %d %d\n' % (t, r, v))
