#!/usr/bin/env python3
"""Drives the Cyborg Synthesizer in the 1984 emulator through f7 (save) or f8 (load):
types a file name, presses Return, waits for the disc call, and writes a screenshot (PPM).
usage: save_load_1984.py <1984 binary> <disc.dsk> <save|load> <NAME> <out.ppm>
The disc image is changed by a save: use a copy."""
import os, subprocess, sys, tempfile, time
binp, dsk, mode, name, out = sys.argv[1:6]
home = tempfile.mkdtemp()
os.makedirs(home + '/.config/1984')
roms = os.path.join(os.path.dirname(os.path.abspath(binp)), 'roms')
os.symlink(roms, home + '/.config/1984/roms')
open(home + '/.config/1984/1984.conf', 'w').write('[hardware]\nplaycity=true\n')
link = home + '/pilot'
env = dict(os.environ, HOME=home, SDL_VIDEODRIVER='dummy', SDL_AUDIODRIVER='dummy')
p = subprocess.Popen([binp, '--6128', '--disk-a=' + dsk, '--autostart=CYBSYNTH', '--pilot=' + link,
                      '--pilot-replies-stderr'], env=env, stderr=subprocess.DEVNULL)
for _ in range(100):
    if os.path.lexists(link): break
    time.sleep(0.1)
time.sleep(0.5)
f = open(link, 'w')
def tap(k, n=6): return ['key-down ' + k, 'wait frames %d' % n, 'key-up ' + k, 'wait frames 8']
cmds = ["wait frames 1500"] + tap('F7' if mode == 'save' else 'F8', 8) + ['wait frames 60']
for ch in name.upper(): cmds += tap(ch)
cmds += tap('Return') + ['wait frames 1800', 'crop %s 0 0 768 576' % out]   # the disc call takes seconds
for c in cmds:
    f.write(c + '\n'); f.flush()
end = time.time() + 400
while time.time() < end:
    if os.path.exists(out) and os.path.getsize(out) > 1000: break
    time.sleep(1)
time.sleep(1)
p.kill()
