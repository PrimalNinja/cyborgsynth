#!/usr/bin/env python3
"""Drives the Cyborg Synthesizer in the 1984 emulator (headless): a script of waits, key taps and screenshots.
usage: play_1984.py <1984 binary> <disc.dsk> <prefix> <item>...
items:  Wn         wait n frames (the pilot's count, about 7% ahead of the emulator's)
        S          crop the screen to <prefix>_<n>.ppm (n counts up from 1)
        +KEY -KEY  hold a key down / let it go (e.g. +Left_Shift F1 -Left_Shift)
        <KEY>      tap a key (a pilot key name, e.g. F1, F7, X, Return, Keypad_.)
env:    PLAYCITY=0 leaves the PlayCity off (the program then shows 3 tracks; f. on the number pad, key name Keypad_., switches it on)
        SID=1      switch the Speak&SID on (needs the 1984 with sid.c: tools/sid_1984)
        ROMS_1984  the folder with the CPC ROMs (default: roms/ beside the binary)
        AUTOSTART  the file RUN (default CYBSYNTH)
        any variable the binary reads (PCRING, KROW ... of tools/trace_1984) is passed on; the emulator's stderr goes to <prefix>.log
e.g.    play_1984.py ./1984 CYBSYNTH.DSK /tmp/run W1300 F1 W1000 S W1000 S"""
import os, subprocess, sys, tempfile, time
binp, dsk, tag = sys.argv[1:4]
script = sys.argv[4:]
home = tempfile.mkdtemp(); os.makedirs(home + '/.config/1984')
os.symlink(os.environ.get('ROMS_1984') or os.path.join(os.path.dirname(os.path.abspath(binp)), 'roms'), home + '/.config/1984/roms')
open(home + '/.config/1984/1984.conf', 'w').write('[hardware]\nplaycity=' + ('false' if os.environ.get('PLAYCITY') == '0' else 'true') + '\n' + ('sid=true\n' if os.environ.get('SID') else ''))
link = home + '/pilot'
env = dict(os.environ, HOME=home, SDL_VIDEODRIVER='dummy', SDL_AUDIODRIVER='dummy')
p = subprocess.Popen([binp, '--6128', '--disk-a=' + dsk, '--autostart=' + os.environ.get('AUTOSTART', 'CYBSYNTH'), '--pilot=' + link,
                      '--pilot-replies-stderr'], env=env, stderr=open(tag + '.log', 'w'))
for _ in range(100):
    if os.path.lexists(link): break
    time.sleep(0.1)
time.sleep(0.5)
f = open(link, 'w')
cmds = []; n = 0
for k in script:
    if k[0] == 'W' and k[1:].isdigit(): cmds.append('wait frames ' + k[1:])
    elif k[0] == '+': cmds += ['key-down ' + k[1:], 'wait frames 4']       # +KEY holds a key down, -KEY lets it go
    elif k[0] == '-': cmds += ['key-up ' + k[1:], 'wait frames 4']
    elif k == 'S': n += 1; cmds.append('crop %s_%d.ppm 0 0 768 576' % (tag, n))
    else:
        if k == 'K_S': k = 'S'   # K_S taps the key S (a plain S is a screenshot)
        cmds += ['key-down ' + k, 'wait frames 8', 'key-up ' + k, 'wait frames 8']
for c in cmds:
    f.write(c + '\n'); f.flush()
last = '%s_%d.ppm' % (tag, n)
end = time.time() + 600
while n and time.time() < end and not (os.path.exists(last) and os.path.getsize(last) > 1000): time.sleep(1)
time.sleep(1); p.kill()
