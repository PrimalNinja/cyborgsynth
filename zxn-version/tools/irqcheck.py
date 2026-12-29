#!/usr/bin/env python3
# irqcheck.py - the timing check of Cyborg Synthesizer for the ZX Spectrum Next: runs build/test/CYBSYNTH.NEX on tools/zxsynth_run.py with the
# Next's interrupt as the Next has it (NEXTIRQ=1, the pulse 32 CPU clocks) and its wait states (WAIT28=1) and measures, for the editing play, the plain player and each song:
# the sequencer's rows a second, the AY register flushes (one every 20 ms), how much of the DAC's output is a replay of the ring's lap before
# (the soft SID not fed in time) and that no interrupt was taken with SP off the real stack. PASS / FAIL per line.
#   python3 tools/irqcheck.py [--ntc=DIR] [--nex=build/test/CYBSYNTH.NEX] [--seconds=12]
# (c) 2026 Cyborg Unicorn Pty Ltd
import os, sys, re, subprocess, tempfile
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.join(here, '..')
opts = {'ntc': os.environ.get('NTC_DIR', os.path.join(root, '..', 'ntc2')), 'nex': os.path.join(root, 'build', 'test', 'CYBSYNTH.NEX'), 'seconds': '12'}
for a in sys.argv[1:]:
    m = re.match(r'--(\w+)=(.*)$', a)
    if m: opts[m.group(1)] = m.group(2)
import numpy as np
tmp = tempfile.mkdtemp()
PLAY = '+0,+40'; PLAYUP = '-0,-40'; PLAIN = '+0,+48'; PLAINUP = '-0,-48'; ESC = '+0,+56'; ESCUP = '-0,-56'

def run(name, keys, secs):
    env = dict(os.environ, NEXTIRQ='1', NTC_INTPULSE='4', NTC_INTCHK='1', ROWTRACE='1', WAIT28='1', DACRAW=os.path.join(tmp, 'dac'))
    r = subprocess.run([sys.executable, os.path.join(here, 'zxsynth_run.py'), '--ntc=' + opts['ntc'], '--nex=' + opts['nex'], '--files=' + os.path.dirname(opts['nex']),
                        '--seconds=%d' % secs, '--keys=' + keys, '--log=' + os.path.join(tmp, 'ay')], env=env, capture_output=True, text=True)
    out = r.stdout + r.stderr
    return out

def measure(out, t0, t1):
    rows = [float(m.group(1)) for m in re.finditer(r'^\s+(\d+)-\s*\d+ s:\s+([\d.]+) rows/s', out, re.M) if t0 <= int(m.group(1)) and int(m.group(1)) + 2 <= t1 for m in [re.match(r'([\d.]+)', m.group(2))]]
    d = np.frombuffer(open(os.path.join(tmp, 'dac'), 'rb').read(), dtype=np.uint8).astype(int)[int(t0 * 15625):int(t1 * 15625)]
    rep = 0; n = 0
    if len(d) > 1024:
        same = (d[1024:] == d[:-1024]) & (d[1024:] != 128); n = int((d[1024:] != 128).sum()); k = 0
        for x in same:
            if x: k += 1
            else:
                if k >= 32: rep += k
                k = 0
        if k >= 32: rep += k
    t = sorted(set(round(float(l.split()[0]), 3) for l in open(os.path.join(tmp, 'ay')) if t0 < float(l.split()[0]) < t1))
    fl = t[:1]
    for x in t[1:]:
        if x - fl[-1] > 0.004: fl.append(x)
    g = np.diff(fl) * 1000 if len(fl) > 2 else np.array([0.0])
    r20 = np.abs(g - 20.0 * np.round(g / 20.0))          # (a flush writes the changed registers only: a frame with none leaves a gap of 40, 60 ... ms)
    return {'rows': rows, 'rep': 100.0 * rep / n if n else 0.0, 'ay20': 100.0 * float(((r20 <= 2.0) & (g > 10)).mean()), 'aymax': float(g.max()), 'flushes': len(fl),
            'intchk': 'intchk' in out, 'nogive': 'gave no interrupt' in out, 'crash': 'Traceback' in out or 'TIMEOUT' in out}

fails = 0
def speed(song):
    return open(os.path.join(os.path.dirname(opts['nex']), song + '.CYS'), 'rb').read()[6]
def line(name, m, song='NEONRAIN', plain=True):
    # the plain player is the exact one: no replayed DAC lap, every flush on the 20 ms grid; the editing play (NTC BASIC running) may be late
    global fails
    want = 50.0 / speed(song)
    ok = not m['intchk'] and not m['nogive'] and not m['crash'] and m['rep'] < (1.0 if plain else 10.0) and m['ay20'] >= (99.0 if plain else 90.0)
    ok = ok and len(m['rows']) > 0 and all(abs(r - want) <= 0.5 for r in m['rows'])
    name = '%s (%.2f rows/s)' % (name, want)
    fails += 0 if ok else 1
    print('%-52s %s  rows/s %s  AY flushes %d (%.0f%% on the 20 ms grid, longest gap %.0f ms)  DAC replay %.1f%%%s%s%s' % (name, 'PASS' if ok else 'FAIL',
          ('%.1f-%.1f' % (min(m['rows']), max(m['rows']))) if m['rows'] else '-', m['flushes'], m['ay20'], m['aymax'], m['rep'],
          '  INTERRUPT WITH SP OFF THE REAL STACK' if m['intchk'] else '', '  NO INTERRUPT GIVEN (hw IM2 mode, Z80 not in IM 2)' if m['nogive'] else '', '  CRASH' if m['crash'] else ''))

S = int(opts['seconds'])
line('editing play (CAPS+P), NEONRAIN', measure(run('edit', '1.5:%s;1.8:%s' % (PLAY, PLAYUP), S), 4, S), plain=False)
line('plain player (CAPS+ENTER), NEONRAIN', measure(run('plain', '1.5:%s;1.8:%s' % (PLAIN, PLAINUP), S), 4, S))
for song in ('IRONHRZN', 'CRIMSRAD', 'ORBITDEB', 'PULSENGN', 'ONDESSIN'):
    line('plain player, ' + song, measure(run(song, '0.8:song=%s.CYS;1.5:%s;1.8:%s' % (song, PLAIN, PLAINUP), S), 4, S), song)
    line('editing play, ' + song, measure(run(song, '0.8:song=%s.CYS;1.5:%s;1.8:%s' % (song, PLAY, PLAYUP), S), 4, S), song, plain=False)
# plain player, CAPS+SPACE back to the editor, then the editing play: the handover both ways
out = run('handover', '1.5:%s;1.8:%s;8:%s;8.3:%s;10:%s;10.3:%s' % (PLAIN, PLAINUP, ESC, ESCUP, PLAY, PLAYUP), 20)
line('plain, CAPS+SPACE, then editing play', measure(out, 12, 20), plain=False)
# one piano key held on track 1 (an AY track), the song stopped: Z = C (key 1)
out = run('key', '2:+1;6:-1', 8)
t = [l.split() for l in open(os.path.join(tmp, 'ay'))]
per = sorted(set(int(a[3]) for a in t if 3.0 < float(a[0]) < 5.5 and int(a[1]) == 0 and int(a[2]) == 0))
vol = sorted(set(int(a[3]) for a in t if 3.0 < float(a[0]) < 5.5 and int(a[1]) == 0 and int(a[2]) == 8))
m = measure(out, 3, 5.5)      # the lead instrument has vibrato: the period's low byte moves a few steps round the note, nothing else
ok = not m['intchk'] and not m['nogive'] and not m['crash'] and len(per) > 0 and max(per) - min(per) <= 8
fails += 0 if ok else 1
print('%-52s %s  AY 1 channel A period low byte %s (the vibrato), volume writes %s%s' % ('one key held, track 1 (AY), the song stopped', 'PASS' if ok else 'FAIL', per, vol, '  NO INTERRUPT GIVEN' if m['nogive'] else ''))
print('ALL PASS' if not fails else '%d FAIL' % fails)
sys.exit(1 if fails else 0)
