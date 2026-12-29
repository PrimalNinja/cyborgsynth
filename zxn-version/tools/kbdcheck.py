# kbdcheck.py <project folder> - see kbdcheck.md. (c) 2026 Cyborg Unicorn Pty Ltd
import sys, os, io, contextlib, random
os.environ.update(NEXTIRQ='1', NTC_INTPULSE='4'); root=os.path.abspath(sys.argv[1]); random.seed(5)
sys.argv=['x','--ntc='+os.environ.get('NTC_DIR','../ntc2'),'--nex=%s/build/test/CYBSYNTH.NEX'%root,'--files=%s/build'%root,'--seconds=0.6','--keys=','--shots=0.5']
sys.path.insert(0, root+'/tools'); import zxsynth_run as Z, cpcrun
import contextlib
with contextlib.redirect_stdout(io.StringIO()): z=Z.main()
m=z.m._m; sy=z.syms; mem=m.memory; import z80
mp=list(mem[sy['arr_kbd_map']:][:80]); md=list(mem[sy['arr_kbd_mmod']:][:80]); m.clear_marks if 0 else None
prev=[0]*10; bad=0
for a in range(10): mem[sy['arr_kbd_cur']+a]=0
N=3000
for n in range(N):
    z.held=set(random.sample([0,57],random.randint(0,2)))|set(random.choice([r*8+b for r in range(8) for b in range(5)]) for _ in range(random.randint(0,4)))
    caps=0 in z.held; sym=57 in z.held; cur=[0]*10
    for k in range(80):
        s=mp[k]
        if s!=255 and s in z.held and not(md[k]&1 and not caps) and not(md[k]&2 and not sym) and not(md[k]&4 and caps) and not(md[k]&8 and sym): cur[k>>3]|=1<<(k&7)
    mem[0xD700]=0xF3; mem[0xD701]=0x76; mem[0xD710]=0; mem[0xD711]=0xD7    # the thread: go on at a di / halt
    m.sp=0xD710; m.pc=sy['fn_kbd_scan']; m.halted=False; m.iff1=0; m.ix=0x1234; m.iy=0x4321
    for _ in range(9):
        m.ticks_to_stop=90000; m.run()
        if m.halted: break
    c=list(mem[sy['arr_kbd_cur']:][:10]); h=list(mem[sy['arr_kbd_hits']:][:10])
    if c!=cur or h!=[x&~y&255 for x,y in zip(cur,prev)] or m.ix!=0x1234 or m.iy!=0x4321: bad+=1; print(z.held,cur,c,h) if bad<4 else 0
    prev=cur
print('keyboard: %d random key sets, %d wrong'%(N,bad))
