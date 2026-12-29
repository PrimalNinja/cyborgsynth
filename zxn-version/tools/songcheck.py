# songcheck.py - plays a song on the test host and compares every row the player reads with the song file: a pattern that was not brought in
# from the extra memory in time, or came in wrong, is counted (tools/songcheck.md)
#   python3 tools/songcheck.py <program (CYBSYNTH / CYBSYNTHPLUS)> <song file> <edit|plain> <seconds> [speed]      (NTC_DIR = NTC BASIC's folder)
# © 2026 Cyborg Unicorn Pty Ltd
import sys, os, io, re, contextlib, tempfile
os.environ.update(NEXTIRQ='1', NTC_INTPULSE='4'); os.environ.setdefault('WAIT28', '1')
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here)
prog, song, mode, secs = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4])
d = bytearray(open(song, 'rb').read())
if len(sys.argv) > 5: d[6] = int(sys.argv[5])
tmp = tempfile.mkdtemp(); open(tmp + '/T.CYS', 'wb').write(d)
NT = 15 if 'PLUS' in prog else 12
def row(p, r):
    ft = 12 if d[4] == 1 else d[353]; o = []
    for k in (0, 1):
        at = 352 + k * 6144 + p * 384 + r * 12 if d[4] == 1 else 368 + (2 * p + k) * 32 * ft + r * ft
        o.append(bytes(d[at:at + ft]) + bytes([15 * k]) * (NT - ft))
    return o
T0 = 2.6 if 'PLUS' in prog else 0.8          # (ZXN+ makes its waves first)
key = '48' if mode == 'plain' else '40'
sys.argv = ['x', '--ntc=' + os.environ.get('NTC_DIR', os.path.join(root, '..', 'ntc2')), '--nex=%s/build/test/%s.NEX' % (root, prog), '--files=' + tmp, '--seconds=%g' % secs,
            '--keys=%.1f:song=T.CYS;%.1f:+0,+%s;%.2f:-0,-%s' % (T0, T0 + .7, key, T0 + .82, key), '--shots=0.1']
sys.path.insert(0, here); import zxsynth_run as Z, cpcrun
got = []; bad = []; run0 = Z.Synth.run
def run(self, n):
    sy = self.syms; at = [v for k, v in sy.items() if k.endswith('_pr_ok')][0]; self.m.set_breakpoint(at); muls = {v for k, v in sy.items() if re.search(r'nxm_\d+$', k)}
    def look(m):
        mem = m.memory; pos = mem[sy['var_player_pos']]; r = mem[sy['var_player_row']]
        p = mem[sy['arr_song_ord'] + pos]; s = mem[sy['arr_song_slo'] + p]; got.append((pos, r))
        if s >= 8: bad.append((pos, p, r, 'not in memory (%d)' % s)); return
        a = (s * 32 + r) * NT; w = row(p, r)
        if bytes(mem[sy['arr_song_cn'] + a:][:NT]) != w[0] or bytes(mem[sy['arr_song_cx'] + a:][:NT]) != w[1]: bad.append((pos, p, r, 'wrong cells'))
    def r(obj):
        m = obj.m; e = m.run()
        while e & 1:
            if m.pc in muls: p = m.d * m.e; e = m.step_over_breakpoint(); m.de = p
            else:
                if m.pc == at: look(m)
                e = m.step_over_breakpoint()
            if m.halted or m.ticks_to_stop <= 0: break
            e = m.run()
    cpcrun.endkey_run = r; return run0(self, n)
Z.Synth.run = run; b = io.StringIO()
with contextlib.redirect_stdout(b): Z.main()
order = [q for i, q in enumerate(got) if i == 0 or q != got[i - 1]]; jumps = sum(1 for a, c in zip(order, order[1:]) if c != ((a[0], a[1] + 1) if a[1] < 31 else ((a[0] + 1) % d[5], 0)))
print('%s %s %s: %d rows played, %d positions, %d wrong rows, %d jumps' % (prog, os.path.basename(song), mode, len(got), len({q[0] for q in got}), len(bad), jumps))
for l in b.getvalue().split('\n'):
    if 'late ticks' in l or 'tick cost' in l or '--- run' in l: print('  ' + l[:170])
print('  ', bad[:6]); sys.exit(1 if bad or jumps or not got else 0)
