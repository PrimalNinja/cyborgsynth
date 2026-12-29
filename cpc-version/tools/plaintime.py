#!/usr/bin/env python3
# plaintime.py - the CPC plain player's real tempo. Runs a build whose Main is tools/plainrun_main.bas (see plainrun.md) an instruction at a time on NTC's
# CPC host with the CPC's own timing: 4 MHz, each instruction stretched to whole microseconds, an interrupt every 52 lines (13312 T) that waits until it
# is taken and is LOST when the next one comes first. (plainrun.py stops the clock while an interrupt waits, so it can not see a lost one.)
# usage: NTC_DIR=<ntc folder> python3 tools/plaintime.py [seconds=20] [song.CYS]      (c) 2026 Cyborg Unicorn Pty Ltd
import os, sys, collections
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.join(here, '..'); ntc = os.environ['NTC_DIR']
secs = float(sys.argv[1]) if len(sys.argv) > 1 else 20; song = sys.argv[2] if len(sys.argv) > 2 else ''
sys.path.insert(0, os.path.join(ntc, 'test')); import cpcrun
data, syms = cpcrun.assemble(os.path.join(root, 'build', 'CYBSYNTH.asm'))
class Host(cpcrun.CPC):
    def fwcall(s, lo):
        if s.fwport.get(lo) == 'kl_rom_walk': s.m.hl = 0xA6FB; return
        return super().fwcall(lo)
c = Host(data, syms.get('ntc_start', 0x40), [], syms); m = c.m; c.cur = None; c.T = 0
isr = next(v for k, v in syms.items() if k.endswith('pr_isr')); row = syms['pl_row']; fl = syms['ch_flush']; ev = syms['pl_event']
# the start-up at full speed, until the player's handler is in
n = 0
while not (m.memory[0x38] == 0xC3 and m.memory[0x39] | m.memory[0x3A] << 8 == isr):
    m.ticks_to_stop = 13333; cpcrun.endkey_run(c); n += 1
    if m.iff1: m.on_handle_active_int()
    if n > 9000 or (m.halted and not m.iff1): sys.exit('the plain player did not start')
if song:
    d = open(song, 'rb').read(); mem = m.memory
    for lab, a, b in (('ord', 32, 96), ('ins', 96, 352), ('cn', 352, 6496), ('cx', 6496, 12640)):
        for i, v in enumerate(d[a:b]): mem[syms['arr_song_' + lab] + i] = v
    for lab, v in (('ordlen', d[5]), ('speed', d[6])): mem[syms['var_song_' + lab]] = v; mem[syms['var_song_' + lab] + 1] = 0
T = 0; nxt = 13312; pend = False; lost = took = 0; rows = []; flush = []; end = int(secs * 4e6); idle = 0; t0 = None; cost = []
sp = 0
while T < end:
    if m.pc == row: rows.append(T)
    elif m.pc == fl: flush.append(T)
    if m.pc == ev: t0 = (T, idle, m.sp, m.memory[m.sp] | m.memory[m.sp + 1] << 8)
    elif t0 and m.pc == t0[3]: cost.append(T - t0[0]); t0 = None
    h = bool(m.halted) and m.iff1
    if m.halted and not m.iff1: break
    if h: d = 4; idle += 4
    else: d = (cpcrun.step1(c) + 3) & ~3
    T += d
    if T >= nxt:
        nxt += 13312
        if pend: lost += 1
        pend = True
    if pend and m.iff1 and m.on_handle_active_int(): pend = False; took += 1; T += 20
import statistics as st
speed = m.memory[syms['var_song_speed']]
g = [(b - a) / 4000.0 for a, b in zip(flush, flush[1:])]
print('%s: rows a second %.2f (right: %.2f), interrupts taken %d, LOST %d (%.1f%%), CPU idle %.0f%%, a slice at most %d T of 13312, AY updates every %.1f ms (%.1f to %.1f)' % (
    os.path.basename(song) or 'demo tune', (len(rows) - 1) / ((rows[-1] - rows[0]) / 4e6), 4e6 / 13312 / 6 / speed, took, lost, 100.0 * lost / (took + lost), 100.0 * idle / T, max(cost or [0]), st.mean(g), min(g), max(g)))
