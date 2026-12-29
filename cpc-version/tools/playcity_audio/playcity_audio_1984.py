import os, re, subprocess, sys, tempfile, time
binp, dsk, dump, keys = sys.argv[1:5]
home = tempfile.mkdtemp(); os.makedirs(home + '/.config/1984')
os.symlink(os.environ.get('ROMS_1984') or os.path.join(os.path.dirname(os.path.abspath(binp)), 'roms'), home + '/.config/1984/roms')
open(home + '/.config/1984/1984.conf', 'w').write('[hardware]\nplaycity=true\n')
link = home + '/pilot'
# the addresses of NTC's Ticks and Player.Frames, from the build's symbols, for the player's rate log
sym = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'build', 'CYBSYNTH.sym')).read()
m = re.search(r'^ntc_ticks: EQU 0x([0-9A-F]+)', sym, re.M)   # cpcfw builds have no ntc_ticks (the firmware's ticker counts the classes)
ta = m.group(1) if m else '0'
fa = re.search(r'^var_player_frames: EQU 0x([0-9A-F]+)', sym, re.M).group(1)
env = dict(os.environ, HOME=home, SDL_VIDEODRIVER='dummy', SDL_AUDIODRIVER='dummy', PCDUMP=dump, PCLOG=ta + ',' + fa)
p = subprocess.Popen([binp, '--6128', '--disk-a=' + dsk, '--autostart=CYBSYNTH', '--pilot=' + link, '--pilot-replies-stderr'], env=env, stderr=open(dump + '.log', 'w'))
for _ in range(100):
    if os.path.lexists(link): break
    time.sleep(0.1)
time.sleep(0.5)
f = open(link, 'w')
cmds = ['wait frames 600']
for k in keys.split(','):
    cmds += ['wait frames %s' % k[1:]] if k[0]=='W' else ['key-down '+k,'wait frames 8','key-up '+k,'wait frames 8']
cmds += ['crop %s.png 0 0 768 576' % dump]
for c in cmds: f.write(c+'\n'); f.flush()
end=time.time()+200
while time.time()<end and not os.path.exists(dump+'.png'): time.sleep(1)
time.sleep(1); p.kill()
