# uitime.py <project folder> <song> <seconds> - how well the screen keeps up in the editing play. See uitime.md. (c) 2026 Cyborg Unicorn Pty Ltd
import sys, os, io, contextlib, re
os.environ.update(NEXTIRQ='1', NTC_INTPULSE='4', WAIT28='1', ROWTRACE='1')
NTC = os.environ.get('NTC_DIR', '../ntc2')
root, song, secs = sys.argv[1], sys.argv[2], float(sys.argv[3])
sys.argv = ['x', '--ntc=' + NTC, '--nex=%s/build/test/CYBSYNTH.NEX' % root, '--files=%s/build' % root, '--seconds=%g' % secs, '--keys=0.8:song=%s.CYS;1.5:+0,+40;1.8:-0,-40' % song, '--shots=%g' % (secs - .1)]
sys.path.insert(0, root + '/tools'); import zxsynth_run as Z, cpcrun
ev = []; want = {}
orig_main_run = Z.Synth.run
def run(self, n):
    sy = self.syms
    for nm in ('p_ui_follow_c','p_ui_follow_r','p_ui_meters_c','p_ui_meters_r','p_ui_handlekeys_c','p_ui_handlekeys_r','p_kbd_scan_c','p_kbd_scan_r'):
        if nm in sy: want[sy[nm]] = nm; self.m.set_breakpoint(sy[nm])
    mem = self.m.memory; cr = sy['var_ui_currow']; pr = sy['var_player_row']; o = cpcrun.endkey_run; rbp = sy['pl_row']
    def r(obj):
        m = obj.m; e = m.run()
        while e & 1:
            now = obj.sec + (obj.now() - obj.lastT) / float(obj.cpu_clk())
            if m.pc in want: ev.append((now, want[m.pc], mem[cr], mem[pr])); e = m.step_over_breakpoint()
            elif m.pc == rbp: ev.append((now, 'row', 0, 0)); e = m.step_over_breakpoint()
            elif m.pc in muls: p = m.d * m.e; e = m.step_over_breakpoint(); m.de = p
            else: e = m.step_over_breakpoint()
            if m.halted or m.ticks_to_stop <= 0: break
            e = m.run()
    muls = {v for k, v in sy.items() if re.search(r'nxm_\d+$', k)}
    cpcrun.endkey_run = r
    return orig_main_run(self, n)
Z.Synth.run = run
b = io.StringIO()
with contextlib.redirect_stdout(b): z = Z.main()
ev = [e for e in ev if e[0] > 2.5]; T = ev[-1][0] - ev[0][0]; st = {}; dur = {}
for t, n, a, b2 in ev:
    if n.endswith('_c'): st[n[:-2]] = t
    elif n.endswith('_r') and n[:-2] in st: dur.setdefault(n[:-2], []).append(t - st.pop(n[:-2]))
rows = [e[0] for e in ev if e[1] == 'row']; fr = [(e[0], e[2]) for e in ev if e[1] == 'p_ui_follow_r']
lag = []
import bisect
ft = [f[0] for f in fr]; seen = sum(1 for x, y in zip(fr, fr[1:]) if x[1] != y[1])
print('%s: %.2f rows/s, main loop %.1f/s, the screen moved %.2f rows/s' % (song, (len(rows) - 1) / (rows[-1] - rows[0]), len(dur['p_ui_follow']) / T, seen / T))
for k, v in dur.items(): print('   %-16s avg %6.2f ms  longest %6.1f ms  share %4.1f%%' % (k[2:], 1e3 * sum(v) / len(v), 1e3 * max(v), 100 * sum(v) / T))
