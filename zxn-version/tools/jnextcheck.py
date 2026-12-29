#!/usr/bin/env python3
# jnextcheck.py - plays a song in the JNEXT emulator (no window) and looks at every byte its DAC played: how much of the sound is the 1K ring
# played over again (the soft SID not made in time: heard as a stutter). A second check: the longest time between two of the player's ticks.
#   python3 tools/jnextcheck.py <jnext> <NEX> <song name or -> <edit|plain> <seconds> [output folder]     (- = the song in the NEX)
# (c) 2026 Cyborg Unicorn Pty Ltd
import sys, os, re, subprocess, tempfile
import numpy as np
jn, nex, song, mode, secs = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], float(sys.argv[5])
out = sys.argv[6] if len(sys.argv) > 6 else tempfile.mkdtemp(); os.makedirs(out, exist_ok=True)
t = 4.0; keys = []
if song != '-':
    keys += ['--delayed-keypress-frames', '%d' % (t * 50), 'caps+l']; t += 1.5
    for c in song: keys += ['--delayed-keypress-frames', '%d' % (t * 50), c.lower()]; t += 0.5
    keys += ['--delayed-keypress-frames', '%d' % (t * 50), 'ENTER']; t += 3
sym = {}
for l in open(nex[:-3] + 'sym'):
    p = l.split()
    if len(p) == 3: sym[p[0].rstrip(':')] = int(p[2], 16)
f = int(t * 50); jds = 'on frame %d do\n  press "0,0"\nend\non frame %d do\n  press "%s"\nend\non frame %d do\n  release "%s"\nend\non frame %d do\n  release "0,0"\nend\n' % (f, f + 2, *(('6,0',) if mode == 'plain' else ('5,0',)), f + 8, *(('6,0',) if mode == 'plain' else ('5,0',)), f + 10)
jds += 'on execute 0x%X when FRAME > %d do\n  log "E ${CYCLE}"\nend\n' % (sym['pl_event'], f + 50)
open(out + '/k.jds', 'w').write(jds)
end = t + secs
r = subprocess.run([jn, '--headless', '--no-sdcard', '--machine', 'next', '--load', nex, *keys, '--script', out + '/k.jds', '--wav-record-stems', out, '--dac-trace', out + '/dac.csv', '--delayed-screenshot', out + '/s.png', '--delayed-screenshot-time', '%d' % (end - 1), '--delayed-automatic-exit', '%d' % end], capture_output=True, text=True)
if not os.path.exists(out + '/s.png'): sys.exit('JNEXT did not run: ' + ' | '.join(l for l in (r.stdout + r.stderr).split('\n') if l.strip())[-600:])
E = np.array([int(m) for m in re.findall(r'\] E (\d+) \[client', r.stdout + r.stderr)]); gap = np.diff(E).max() / 28000 if len(E) > 1 else -1
a = np.loadtxt(out + '/dac.csv', delimiter=',', skiprows=1, dtype=np.int64); a = a[a[:, 2] == 0]; T, v = a[:, 1] / 28e6, a[:, 3]
eq = v[1024:] == v[:-1024]; n = len(eq) // 64 * 64
E64 = eq[:n].reshape(-1, 64).all(1); A = np.ptp(v[1024:1024 + n].reshape(-1, 64), axis=1) > 6; bad = E64 & A
os.remove(out + '/dac.csv')
ok = bad.sum() <= 0.0005 * A.sum() and 0 < gap < 6
print('%s %-12s %-5s %s  replayed %.2f%% of the sounding time, %d a second, ticks %d, longest between two %.1f ms (3.3 is right)' % ('PASS' if ok else 'FAIL', os.path.basename(nex)[:-4] + ' ' + song, mode, '%4.0f s' % secs, 100 * bad.sum() / max(1, A.sum()), (len(T) - 1) / (T[-1] - T[0]), len(E), gap))
sys.exit(0 if ok else 1)
