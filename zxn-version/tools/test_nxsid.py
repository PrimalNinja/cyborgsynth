#!/usr/bin/env python3
# test_nxsid.py - runs the soft SID (nxsid.asm, through tools/gen_nxsid.mjs) in the Python Z80 with a DMA/DAC model
# as tools/nextrun.py has (a ring byte each 28 MHz / 1792 T), 300 ticks a second, and writes what the DAC played as a WAV.
#   python3 tools/test_nxsid.py out.wav seconds scenario
# scenarios: saw (A-3 saw, gate on), pulse, tri, noise, env (a pulse with a short decay), filt (a saw through the low pass)
# NX_PLUS=1: the six voice build (scenarios six, six2). WAIT28=1: the tick's cost with the Next's extra clock a memory read at 28 MHz
# (c) 2026 Cyborg Unicorn Pty Ltd
import sys, os, subprocess, struct, wave
import z80
here = os.path.dirname(os.path.abspath(__file__)); build = os.path.join(here, '..', 'build')
subprocess.check_call(['node', os.path.join(here, 'gen_nxsid.mjs')])
wrap = '''NXRS equ #7000
NXVST equ #7100
%sNXPL equ #7200
NXBT equ #A000
NXWK equ #AC00
NXRING equ #C000
ntc_zxsel equ #7300
            org #8000
            include "nxsid_full.asm"
''' % (';' if os.environ.get('NX_PLUS') else '')
open(os.path.join(build, 'nxtest.asm'), 'w').write(wrap)
subprocess.check_call(['sjasmplus', '--nologo', '--zxnext', '--raw=nxtest.bin', '--sym=nxtest.sym', 'nxtest.asm'], cwd=build)
code = open(os.path.join(build, 'nxtest.bin'), 'rb').read()
sym = {}
for l in open(os.path.join(build, 'nxtest.sym')):
    p = l.replace(':', ' ').split()
    if len(p) >= 3 and p[1] == 'EQU': sym[p[0]] = int(p[2].replace('0x', ''), 16)
    elif len(p) >= 2 and p[1] == 'EQU': pass
for l in open(os.path.join(build, 'nxtest.sym')):
    p = l.split()
    if len(p) == 3 and p[1] == 'EQU': sym[p[0]] = int(p[2].replace('0x', ''), 16)
out, secs, scen = sys.argv[1], float(sys.argv[2]), sys.argv[3]
m = z80.Z80Machine()
mem = bytearray(65536)
mem[0x8000:0x8000 + len(code)] = code
mem[0x7F00] = 0x76
m.set_memory_block(0, bytes(mem))
CLK = 28000000
dma = {'on': False, 'start': 0, 'len': 0, 'pre': 0, 't0': 0, 'mask': 0x7F, 'rdq': [], 'restart': False, 'state': None}
T = [0]
def dma_pos(t):
    if not dma['on'] or dma['pre'] == 0: return 0
    per = CLK * dma['pre'] / 875000.0
    n = int((t - dma['t0']) / per)
    return n % dma['len'] if dma['restart'] else min(n, dma['len'])
def dma_write(v):
    st = dma['state']
    if st:
        st[1].append(v)
        if len(st[1]) >= st[2]:
            name = st[0]; b = st[1]; dma['state'] = None
            if name == 'wr0':
                i = 0
                if st[3] & 0x08: dma['start'] = (dma['start'] & 0xFF00) | b[i]; i += 1
                if st[3] & 0x10: dma['start'] = (dma['start'] & 0xFF) | b[i] << 8; i += 1
                if st[3] & 0x20: dma['len'] = (dma['len'] & 0xFF00) | b[i]; i += 1
                if st[3] & 0x40: dma['len'] = (dma['len'] & 0xFF) | b[i] << 8; i += 1
            elif name == 'wr2t':
                if b[0] & 0x20: dma['state'] = ('pre', [], 1, 0)
            elif name == 'pre': dma['pre'] = b[0]
            elif name == 'mask': dma['mask'] = b[0]
        return
    if not v & 0x80 and v & 3:
        n = bin(v & 0x78).count('1'); dma['state'] = ('wr0', [], n, v) if n else None
    elif not v & 0x80 and (v & 7) == 4:
        if v & 0x40: dma['state'] = ('wr1t', [], 1, v)
    elif not v & 0x80 and (v & 7) == 0:
        if v & 0x40: dma['state'] = ('wr2t', [], 1, v)
    elif v & 0x83 == 0x81:
        n = bin(v & 0x0C).count('1')
        if n: dma['state'] = ('wr4', [], n, v)
    elif v & 0xC7 == 0x82: dma['restart'] = bool(v & 0x20)
    elif v & 0x83 == 0x83:
        if v == 0x83: dma['on'] = False
        elif v == 0x87: dma['on'] = True; dma['t0'] = T[0]
        elif v == 0xBB: dma['state'] = ('mask', [], 1, v)
        elif v == 0xA7:
            a = dma['start'] + dma_pos(T[0]); vals = [0, 0, 0, a & 255, a >> 8, 0, 0]
            dma['rdq'] = [vals[k] for k in range(7) if dma['mask'] >> k & 1]
nreg = [0]; pages = {}; mmu7 = [11]       # NextReg #57: the 8K page at #E000
def outp(port, v):
    if port == 0x243B: nreg[0] = v
    if port == 0x253B and nreg[0] == 0x57 and v != mmu7[0]:
        pages[mmu7[0]] = bytes(m.memory[0xE000:0x10000]); mmu7[0] = v; m.memory[0xE000:0x10000] = pages.get(v, bytes(8192))
    if port & 0xFF == 0x6B: dma_write(v)
def inp(port):
    if port == 0x253B: return mmu7[0]
    if port & 0xFF == 0x6B:
        if dma['rdq']: v = dma['rdq'].pop(0); dma['rdq'].append(v); return v
        return 0
    return 0xFF
m.set_output_callback(outp); m.set_input_callback(inp)
PLUS = bool(os.environ.get('NX_PLUS')); RATE = 875000 // (31 if PLUS else 56)
muls = {v for k, v in sym.items() if k.startswith('nxm_')}      # MUL D,E (Z80N): not in this Z80; a breakpoint on each, the product put in DE
for a in muls: m.set_breakpoint(a)
def call(addr, limit=1200000):
    m.sp = 0x6F00; m.sp -= 2
    m.memory[m.sp] = 0x00; m.memory[m.sp + 1] = 0x7F
    m.pc = addr; m.halted = False
    used = 0
    while m.pc != 0x7F00 and not m.halted and used < limit:
        m.ticks_to_stop = 200; ev = m.run(); left = m.ticks_to_stop
        while ev & 1 and m.pc in muls:
            p = m.d * m.e
            ev = m.step_over_breakpoint(); m.de = p
            left = m.ticks_to_stop
            if m.pc == 0x7F00 or m.halted or left <= 0: break
            ev = m.run(); left = m.ticks_to_stop
        used += 200 - max(left, 0)
    return used
call(sym['nx_init'], 80000000)
if os.environ.get('WAIT28'):
    rmem = m.memory
    def rd(a):
        if m.ticks_to_stop > 1: m.ticks_to_stop -= 1
        return rmem[a]
    m.set_read_callback(rd); m.mark_addrs(0, 65536, z80.Z80Machine.READ_MARK)
RS = 0x7000
def setregs(vals):
    for k, v in vals.items(): m.memory[RS + k] = v & 255
F = lambda hz: int(round(hz * 16777216 / 1e6))
FQ = float(os.environ.get('FQ', '220'))
sc = {
 'saw':   {0: F(FQ) & 255, 1: F(FQ) >> 8, 4: 0x21, 5: 0x00, 6: 0xF0, 24: 15},
 'tri':   {0: F(220) & 255, 1: F(220) >> 8, 4: 0x11, 5: 0x00, 6: 0xF0, 24: 15},
 'pulse': {0: F(220) & 255, 1: F(220) >> 8, 2: 0x00, 3: 0x08, 4: 0x41, 5: 0x00, 6: 0xF0, 24: 15},
 'noise': {0: F(2000) & 255, 1: F(2000) >> 8, 4: 0x81, 5: 0x00, 6: 0xF0, 24: 15},
 'env':   {0: F(440) & 255, 1: F(440) >> 8, 2: 0, 3: 8, 4: 0x41, 5: 0x08, 6: 0x40, 24: 15},
 'p330': {7: F(330) & 255, 8: F(330) >> 8, 9: 0, 10: 8, 11: 0x41, 12: 0, 13: 0xF0, 24: 15},
 't110': {14: F(110) & 255, 15: F(110) >> 8, 18: 0x11, 19: 0, 20: 0xF0, 24: 15},
 'idle':  {24: 15},
 'three': {0: F(220) & 255, 1: F(220) >> 8, 4: 0x21, 5: 0, 6: 0xF0, 7: F(330) & 255, 8: F(330) >> 8, 11: 0x41, 12: 0, 13: 0xF0, 9: 0, 10: 8, 14: F(110) & 255, 15: F(110) >> 8, 18: 0x11, 19: 0, 20: 0xF0, 24: 15},
 'threef': {0: F(220) & 255, 1: F(220) >> 8, 4: 0x21, 5: 0, 6: 0xF0, 7: F(330) & 255, 8: F(330) >> 8, 11: 0x41, 12: 0, 13: 0xF0, 9: 0, 10: 8, 14: F(110) & 255, 15: F(110) >> 8, 18: 0x11, 19: 0, 20: 0xF0, 21:0, 22: 5, 23: 7, 24: 0x1F},
 'six': {**{r: v for b, f in ((0, 220), (32, 277)) for r, v in {b: F(f) & 255, b + 1: F(f) >> 8, b + 4: 0x21, b + 5: 0, b + 6: 0xF0, b + 7: F(f * 1.5) & 255, b + 8: F(f * 1.5) >> 8, b + 9: 0, b + 10: 8, b + 11: 0x41, b + 12: 0, b + 13: 0xF0, b + 14: F(f / 2) & 255, b + 15: F(f / 2) >> 8, b + 16: 0, b + 17: 6, b + 18: 0x41, b + 19: 0, b + 20: 0xF0, b + 24: 15}.items()}},
 'filt':  {0: F(220) & 255, 1: F(220) >> 8, 4: 0x21, 5: 0x00, 6: 0xF0, 21: 0, 22: 5, 23: 1, 24: 0x1F},
}
sc['six2'] = {**sc['six'], 4: 0x41, 3: 5, 36: 0x41, 35: 9}                # six pulses, the dearest
sc = sc[scen]
if os.environ.get('REGS'):
    import json; sc = {int(k): v for k, v in json.loads(os.environ['REGS']).items()}
setregs(sc)
if scen == 'chord':
    pass
samples = []; last = [-1]
tick_cost = []
ticks = int(secs * 300)
for t in range(ticks):
    if t == 150 and scen == 'env': pass
    c = call(sym['nx_tick'])
    tick_cost.append(c)
    # the DMA plays on for one tick of time
    t_end = (t + 1) * CLK // 300
    while True:
        per = CLK * dma['pre'] / 875000.0
        n_next = int((T[0] - dma['t0']) / per) + 1
        tn = dma['t0'] + n_next * per
        if tn > t_end: break
        T[0] = int(tn)
        idx = dma_pos(T[0])
        samples.append(m.memory[dma['start'] + (idx - 1) % dma['len']])
    T[0] = t_end
w = wave.open(out, 'wb'); w.setnchannels(1); w.setsampwidth(1); w.setframerate(RATE)
w.writeframes(bytes(samples)); w.close()
steady = tick_cost[20:]
print('steady tick cost avg %d max %d T of %d' % (sum(steady)//len(steady), max(steady), CLK // 300))
print('%s: %d samples (%.2f s), max tick cost %d T (limit %d at 28MHz), last sample region min/max %d/%d' % (scen, len(samples), len(samples) / float(RATE), max(tick_cost), CLK // 300, min(samples[-2000:]), max(samples[-2000:])))
