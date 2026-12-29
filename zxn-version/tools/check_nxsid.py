#!/usr/bin/env python3
# check_nxsid.py - measures the soft SID (nxsid.asm, through test_nxsid.py's Z80 model) and says PASS or FAIL for each:
#   silence (the ring's middle), no DC in every wave, the aliasing of saw and pulse, the envelope's steps, the filter (low / band / high pass:
#   where it turns, its resonance) and what a tick costs (T-states of the 93,333 there are at 28 MHz and 300 ticks a second).
#   python3 tools/check_nxsid.py
# (c) 2026 Cyborg Unicorn Pty Ltd
import os, sys, json, subprocess, wave
import numpy as np
here = os.path.dirname(os.path.abspath(__file__))
FS = 15625
F = lambda hz: int(round(hz * 16777216 / 1e6))
fails = []
def run(regs, secs=2, scen='idle', tmp='/tmp/check_nxsid.wav'):
    env = dict(os.environ)
    env.pop('REGS', None)
    if regs is not None: env['REGS'] = json.dumps(regs)
    r = subprocess.run([sys.executable, os.path.join(here, 'test_nxsid.py'), tmp, str(secs), scen], env=env, capture_output=True, text=True, cwd=here)
    w = wave.open(tmp); d = np.frombuffer(w.readframes(w.getnframes()), dtype=np.uint8).astype(float)
    m = [l for l in r.stdout.splitlines() if l.startswith('steady')]
    return d, (int(m[0].split()[4]) if m else 0)
def check(name, ok, detail):
    print('%-4s %-52s %s' % ('PASS' if ok else 'FAIL', name, detail))
    if not ok: fails.append(name)
def offharm(d, f):
    x = d[8000:8000 + 2 ** 13]; x = x - x.mean()
    X = np.abs(np.fft.rfft(x * np.hanning(len(x)))) ** 2; fr = np.fft.rfftfreq(len(x), 1 / FS)
    f0 = F(f) * 1e6 / 16777216; mask = np.zeros(len(fr), bool)
    for k in range(1, int(FS / 2 / f0) + 1): mask |= abs(fr - k * f0) < 14
    return 10 * np.log10(X[~mask].sum() / X.sum() + 1e-12)
def psd(d):
    x = d[FS // 2:] - 128; n = 2 ** 14
    P = np.mean([np.abs(np.fft.rfft(x[i:i + n] * np.hanning(n))) ** 2 for i in range(0, len(x) - n, n // 2)], axis=0)
    return np.fft.rfftfreq(n, 1 / FS), P

d, _ = run({24: 15})
check('silence is the ring middle', set(d[2000:].astype(int)) == {128}, 'values %s' % sorted(set(d[2000:].astype(int))))

waves = (('saw', 0x21), ('triangle', 0x11), ('pulse', 0x41), ('noise', 0x81), ('pulse+saw', 0x61), ('pulse+triangle', 0x51))
worst = 0
for nm, ctl in waves:
    for f in (110, 880, 2200):
        for pw in ((0x200, 0x800, 0xE00) if ctl in (0x41, 0x61, 0x51) else (0x800,)):
            d, _ = run({0: F(f) & 255, 1: F(f) >> 8, 2: pw & 255, 3: pw >> 8, 4: ctl, 5: 0, 6: 0xF0, 24: 15})
            worst = max(worst, abs(d[8000:].mean() - 128))
check('no DC in any wave (mean within 1.5 of 128)', worst <= 1.5, 'worst %.2f' % worst)

for nm, ctl, lim in (('saw', 0x21, -27), ('pulse', 0x41, -27)):
    res = []
    for f in (440, 880, 1760, 3520):
        d, _ = run({0: F(f) & 255, 1: F(f) >> 8, 2: 0, 3: 0x8, 4: ctl, 5: 0, 6: 0xF0, 24: 15}); res.append(offharm(d, f))
    check('%s: energy off the harmonics <= %d dB at 440-3520 Hz' % (nm, lim), max(res) <= lim, ' '.join('%.1f' % r for r in res))

d, _ = run({0: F(440) & 255, 1: F(440) >> 8, 2: 0, 3: 8, 4: 0x41, 5: 0x08, 6: 0x40, 24: 15})
pp = [d[i:i + 52].max() - d[i:i + 52].min() for i in range(0, 26 * 52, 52)]
check('envelope: no step of more than 6 between ticks', max(abs(np.diff(pp))) <= 6, 'largest %d' % max(abs(np.diff(pp))))

base = {0: F(3000) & 255, 1: F(3000) >> 8, 4: 0x81, 5: 0, 6: 0xF0}
ref, _ = run({**base, 23: 0, 24: 15}, 3); fr, P0 = psd(ref)
def lvl(P, f): m = (fr >= f * 0.9) & (fr < f * 1.1); return 10 * np.log10(P[m].mean() + 1e-9)
for r22, fc in ((6, 300), (12, 590), (18, 870)):      # the -3 dB point, measured (a two pole filter: it moves a little)
    d, _ = run({**base, 21: 0, 22: r22, 23: 1, 24: 0x1F}, 3); f, P = psd(d)
    h = {x: lvl(P, x) - lvl(P0, x) for x in (fc / 4, fc, fc * 4)}
    check('low pass reg22=%d: flat below, -3 dB near %d Hz, falling above' % (r22, fc), h[fc / 4] > -1.5 and -7 < h[fc] < -0.5 and h[fc * 4] < -12, ' '.join('%.1f' % v for v in h.values()))
for r22 in (6, 18):
    fc = {6: 300, 18: 870}[r22]
    d, _ = run({**base, 21: 0, 22: r22, 23: 0xF1, 24: 0x1F}, 3); f, P = psd(d)
    pk = max(lvl(P, x) - lvl(P0, x) for x in np.linspace(fc * 0.5, fc * 1.4, 12))
    check('resonance 15 at reg22=%d: a peak of 6 dB or more' % r22, pk >= 6, 'peak %.1f dB' % pk)
d, _ = run({**base, 21: 0, 22: 15, 23: 1, 24: 0x2F}, 3); f, P = psd(d)
h = {x: lvl(P, x) - lvl(P0, x) for x in (100, 900, 5000)}
check('band pass reg22=15: down at 100 Hz and 5 kHz, high at 900 Hz', h[900] > h[100] + 8 and h[900] > h[5000] + 8, ' '.join('%.1f' % v for v in h.values()))
d, _ = run({**base, 21: 0, 22: 15, 23: 1, 24: 0x4F}, 3); f, P = psd(d)
h = {x: lvl(P, x) - lvl(P0, x) for x in (100, 900, 4000)}
check('high pass reg22=15: down at 100 Hz, flat at 4 kHz', h[100] < -20 and h[4000] > -3, ' '.join('%.1f' % v for v in h.values()))

print()
for scen in ('saw', 'pulse', 'three', 'threef'):
    _, c = run(None, 2, scen)
    check('a tick of "%s" fits the 93,333 T at 28 MHz' % scen, 0 < c < 93333, '%d T (%.0f%%; the AY engine and the player take the rest)' % (c, c / 933.33))
print('\n%s' % ('ALL PASS' if not fails else 'FAILED: ' + ', '.join(fails)))
sys.exit(1 if fails else 0)
