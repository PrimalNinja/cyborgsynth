#!/usr/bin/env python3
# zxsynth_run.py - runs the built CYBSYNTH.NEX (tools/build.mjs) on NTC's ZX Spectrum Next test host (test/zxnrun.py: the NEX loaded
# as NextZXOS loads it, the MMU, NextRegs, the line interrupts, the keyboard, the tilemap) with the parts that host leaves out: the
# zxnDMA that plays the DAC's ring (port #6B, the DAC at #DF, 875 kHz / the prescaler), the three TurboSound AYs (#FFFD / #BFFD) and
# a screenshot of the tilemap. It writes what the DAC and the AYs played as a WAV and the AY registers as a log.
#
#   python3 tools/zxsynth_run.py [--ntc=DIR] [--seconds=N] [--keys="T:text;T:text"] [--wav=out.wav] [--png=out.png]
#                                [--shots="T,T"] [--files=DIR] [--log=ayregs.txt] [--screen] [--nex=build/CYBSYNTH.NEX]
#   keys: at T seconds, keys pressed (+n) and released (-n) by number (half row * 8 + bit: Symbol Shift 57, Caps Shift 0, 1 = 24, 0 = 32 ...),
#   or song=FILE.CYS loaded into the player's memory (the host has no SD card): --keys="1:+24,+57;1.3:-24,-57;2:song=NEONRAIN.CYS"
# (c) 2026 Cyborg Unicorn Pty Ltd
import os, sys, re, wave, struct, subprocess
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.join(here, '..')
opts = {'ntc': os.environ.get('NTC_DIR', os.path.join(root, '..', 'ntc2')), 'seconds': '5', 'keys': '', 'wav': '', 'png': '', 'shots': '',
        'files': '', 'log': '', 'nex': os.path.join(root, 'build', 'CYBSYNTH.NEX'), 'screen': ''}
for a in sys.argv[1:]:
    m = re.match(r'--(\w+)(?:=(.*))?$', a)
    if m: opts[m.group(1)] = m.group(2) if m.group(2) is not None else '1'
sys.path.insert(0, os.path.join(opts['ntc'], 'test'))
if opts['files']: os.environ['NTC_FILES'] = os.path.abspath(opts['files'])
import zxnrun, z80, cpcrun
CLK = 28000000
LINES = 262 if os.environ.get('HZ60') else 312
# NEXTIRQ=1: NextReg #C0 bit 0 (hw IM2 mode) as the Next has it (JNEXT's src/cpu/im2.cpp, which follows im2_peripheral.vhd:186 and im2_device.vhd:150):
# with the bit set the line interrupt makes no pulse, and its held INT reaches the Z80 only when the Z80 is in IM 2 (in IM 0 / IM 1: no interrupt
# at all); with the bit clear it is the pulse of NTC_INTPULSE. Without NEXTIRQ the old model: bit 0 set = held whatever the Z80's mode.
NEXTIRQ = os.environ.get('NEXTIRQ'); PULSE0 = zxnrun.INTPULSE
IMATTR = [a for a in dir(z80.Z80Machine()) if a.endswith('__int_mode')][0]
HWIM2 = [0]

class Synth(zxnrun.Next):
    def __init__(s, nex, typed, syms):
        super().__init__(nex, typed, syms)
        s.dma = {'on': False, 'start': 0, 'len': 0, 'pre': 0, 't0': 0, 'mask': 0x7F, 'rdq': [], 'restart': False, 'state': None}
        s.dac = []; s.dacn = 0; s.ay = [[0] * 16 for _ in range(3)]; s.aysel = 0; s.aychip = 0; s.aylog = []
        if LINES == 262: s.regs[5] = s.regs.get(5, 0) | 4      # (NextReg 5 bit 2: 60 Hz)
        s.due = None; s.aypan = ['LR', 'LR', 'LR']
        s.sched = []; s.shots = []; s.held = set(); s.sec = 0.0; s.lastT = 0
    def now(s):
        return s.T + (s.q - s.m.ticks_to_stop if s.q else 0)
    def cpu_clk(s):
        return CLK >> (3 - (s.regs.get(0x07, 0) & 3))
    def pos(s, t):
        d = s.dma
        if not d['on'] or d['pre'] == 0: return 0
        per = s.cpu_clk() * d['pre'] / 875000.0
        n = int((t - d['t0']) / per)
        return n % d['len'] if d['restart'] else min(n, d['len'])
    def catchup(s):
        d = s.dma
        if not d['on'] or d['pre'] == 0: return
        per = s.cpu_clk() * d['pre'] / 875000.0
        n = int((s.now() - d['t0']) / per)
        mem = s.m.memory
        while s.dacn < n:
            s.dac.append(mem[d['start'] + (s.dacn % d['len'])]); s.dacn += 1
    def dma_write(s, v):
        d = s.dma; st = d['state']
        if st:
            st[1].append(v)
            if len(st[1]) >= st[2]:
                name = st[0]; b = st[1]; d['state'] = None
                if name == 'wr0':
                    i = 0
                    if st[3] & 0x08: d['start'] = (d['start'] & 0xFF00) | b[i]; i += 1
                    if st[3] & 0x10: d['start'] = (d['start'] & 0xFF) | b[i] << 8; i += 1
                    if st[3] & 0x20: d['len'] = (d['len'] & 0xFF00) | b[i]; i += 1
                    if st[3] & 0x40: d['len'] = (d['len'] & 0xFF) | b[i] << 8; i += 1
                elif name == 'wr2t':
                    if b[0] & 0x20: d['state'] = ('pre', [], 1, 0)
                elif name == 'pre': d['pre'] = b[0]
                elif name == 'mask': d['mask'] = b[0]
            return
        if not v & 0x80 and v & 3:
            n = bin(v & 0x78).count('1'); d['state'] = ('wr0', [], n, v) if n else None
        elif not v & 0x80 and (v & 7) == 4:
            if v & 0x40: d['state'] = ('wr1t', [], 1, v)
        elif not v & 0x80 and (v & 7) == 0:
            if v & 0x40: d['state'] = ('wr2t', [], 1, v)
        elif v & 0x83 == 0x81:
            n = bin(v & 0x0C).count('1')
            if n: d['state'] = ('wr4', [], n, v)
        elif v & 0xC7 == 0x82: d['restart'] = bool(v & 0x20)
        elif v & 0x83 == 0x83:
            if v == 0x83: s.catchup(); d['on'] = False
            elif v == 0x87: d['on'] = True; d['t0'] = s.now(); s.dacn = 0
            elif v == 0xBB: d['state'] = ('mask', [], 1, v)
            elif v == 0xA7:
                a = d['start'] + s.pos(s.now()); vals = [0, 0, 0, a & 255, a >> 8, 0, 0]
                d['rdq'] = [vals[k] for k in range(7) if d['mask'] >> k & 1]
    def nreg_write(s, r, v):
        if r == 0xC0:
            if NEXTIRQ:                                   # NEXTIRQ=1: NextReg #C0 bit 0 as the Next has it (im2_peripheral.vhd:186, im2_device.vhd:150):
                HWIM2[0] = v & 1                          # hw IM2 mode stops the line interrupt's pulse, and its held INT is driven only with the Z80 in IM 2
                zxnrun.INTPULSE = 0 if HWIM2[0] else PULSE0
            elif v & 1: zxnrun.INTPULSE = 0               # (the old model: held whatever the Z80's mode - not what the Next does)
        if r == 0x23 and os.environ.get('IRQLOG'):
            if not hasattr(s, 'linelog'): s.linelog = []
            s.linelog.append((s.sec + (s.now() - s.lastT) / float(s.cpu_clk()), v))
        return super().nreg_write(r, v)
    def out(s, port, val):
        lo = port & 0xFF
        if lo == 0x6B: return s.dma_write(val)
        if port == 0xFFFD:
            if (val & 0x9C) == 0x9C: s.aychip = {3: 0, 0: 0, 2: 1, 1: 2}[val & 3]; s.aypan[s.aychip] = 'LR'[:2] if val & 0x60 == 0x60 else 'L' if val & 0x40 else 'R' if val & 0x20 else '-'
            else: s.aysel = val & 15
            return
        if port == 0xBFFD:
            s.ay[s.aychip][s.aysel] = val; s.aylog.append((s.sec + (s.now() - s.lastT) / float(s.cpu_clk()), s.aychip, s.aysel, val)); return
        super().out(port, val)
    def inp(s, port):
        if (port & 0xFF) == 0xFE:        # the keyboard: the keys of the script held (half row * 8 + bit), nothing else
            hi = port >> 8; v = 0xFF
            for k in s.held:
                if not hi & (1 << (k // 8)): v &= ~(1 << (k % 8))
            return v
        if (port & 0xFF) == 0x6B:
            d = s.dma
            if d['rdq']: v = d['rdq'].pop(0); d['rdq'].append(v); return v
            return 0
        return super().inp(port)
    # HZ60=1: a 60 Hz display: 262 raster lines a frame, not 312 (the lines above 261 never come)
    def frame_t(s): return (LINES * 224) << (s.regs.get(0x07, 0) & 3)
    def line(s):
        t = s.tframe + (s.q - s.m.ticks_to_stop if s.q else 0)
        return min(LINES - 1, (t * LINES) // s.frame_t())
    def next_line(s):
        ft = s.frame_t(); r22 = s.regs.get(0x22, 0); evs = []
        if not r22 & 4: evs.append(ft)
        if r22 & 2:
            ln = ((r22 & 1) << 8) | s.regs.get(0x23, 0)
            if ln < LINES: t = ln * (ft // LINES); evs.append(t if t > s.tframe else t + ft)
        return min(evs) if evs else s.tframe + ft
    def next_event(s):
        s.catchup()
        s.sec += (s.T - s.lastT) / float(s.cpu_clk()); s.lastT = s.T
        if s.sec >= s.tend: s.reset = True; s.m.ticks_to_stop = 1
        t = s.sec
        while s.sched and s.sched[0][0] <= t:
            for c in s.sched.pop(0)[1].split(','):
                if c.startswith('+'): s.held.add(int(c[1:]))
                elif c.startswith('-'): s.held.discard(int(c[1:]))
                elif c.startswith('song='): s.inject(c[5:])
        while s.shots and s.shots[0] <= t:
            s.snap(s.shots.pop(0))
        # an interrupt the Next holds (hw IM2 mode) stays until it is taken: the base class gives up after 4000 instructions, so it is raised again
        if HWIM2[0] and im_of(s.m) == 2 and s.due is not None and s.T >= s.due[0] and s.ints == s.due[1]: return s.tframe + 1
        e = s.next_line(); s.due = (s.T + e - s.tframe, s.ints)
        return e
    def inject(s, name):
        d = open(os.path.join(opts['files'] or os.path.dirname(opts['nex']), name), 'rb').read()
        assert d[:4] == b'CYSY'
        for k in s.mmu_range(): pass
        mem = s.m.memory; sy = s.syms
        def put(label, data):
            a = sy[label]
            for i, b in enumerate(data): mem[a + i] = b
        put('arr_song_ord', d[32:96]); put('arr_song_ins', d[96:352]); 
        # the patterns where Song keeps them: 8 in an 8K page from 46 on, notes then instruments / volumes; the slots forget what they had
        nt = 15 if 'PLUS' in os.path.basename(opts['nex']).upper() else 12; half = 32 * nt
        ft = 12 if d[4] == 1 else d[353]; np = 16 if d[4] == 1 else d[352]; fh = 32 * ft
        def cells(p, k):
            at = 352 + k * 6144 + p * 384 if d[4] == 1 else 368 + (2 * p + k) * fh
            out = bytearray([15 * k]) * half
            for r in range(32): out[r * nt:r * nt + ft] = d[at + r * ft:at + r * ft + ft]
            return out
        for p in range(np):
            pg = s.page(46 + (p >> 3)); at = (p & 7) * 2 * half; pg[at:at + half] = cells(p, 0); pg[at + half:at + 2 * half] = cells(p, 1)
        put('arr_song_slo', [255] * np + [254] * (64 - np)); put('arr_song_spa', [63] * 8); put('arr_song_sdi', [0] * 8); put('arr_song_sst', [254] * 8)
        pb = mem[sy['var_ui_pb']] | mem[sy['var_ui_pb'] + 1] << 8; sl = pb // half; p0 = d[32]        # the pattern the screen shows: the order's first
        for i in range(half): mem[sy['arr_song_cn'] + pb + i] = cells(p0, 0)[i]; mem[sy['arr_song_cx'] + pb + i] = cells(p0, 1)[i]
        mem[sy['arr_song_slo'] + p0] = sl; mem[sy['arr_song_spa'] + sl] = p0; mem[sy['arr_song_sst'] + sl] = 255; mem[sy['var_song_skeep']] = p0
        for lab, val in (('var_song_ordlen', d[5]), ('var_song_speed', d[6])):
            mem[sy[lab]] = val; mem[sy[lab] + 1] = 0
        print('--- song %s injected: order %d, speed %d' % (name, d[5], d[6]))
    def mmu_range(s): return []
    def snap(s, t):
        txt = s.screen()
        print('--- screen at %.2f s' % t); print(txt)
        if opts['png']: png_shot(s, opts['png'] if len(opts['shots'].split(',')) < 2 else opts['png'].replace('.png', '_%d.png' % int(t)))

def png_shot(s, path):
    from PIL import Image
    b5 = s.bank5(); mapo = (s.regs.get(0x6E, 0x6C) & 63) << 8; tilo = (s.regs.get(0x6F, 0x4C) & 63) << 8
    cols = 80 if s.regs.get(0x6B, 0) & 0x40 else 40
    ink = s.palette.get((3, 1), 0x1C)
    rgb = lambda v: (((v >> 5) & 7) * 255 // 7, ((v >> 2) & 7) * 255 // 7, (v & 3) * 255 // 3)
    img = Image.new('RGB', (cols * 8, 256), (0, 0, 0)); px = img.load(); fg = rgb(ink)
    for r in range(32):
        for c in range(cols):
            t = b5[mapo + r * cols + c]
            for y in range(8):
                row = b5[tilo + t * 8 + y]
                for x in range(8):
                    if row & (0x80 >> x): px[c * 8 + x, r * 8 + y] = fg
    img.resize((img.width * 2, img.height * 2), Image.NEAREST).save(path)

AYCLK = 1750000                 # the Next's AY clock: 28 MHz / 16
def render_ay(s, rate=44100, secs=None):
    import numpy as np
    log = s.aylog
    if not log: return np.zeros(0)
    tend = s.sec if secs is None else secs
    n = int(tend * rate); out = np.zeros(n)
    regs = [[0] * 16 for _ in range(3)]; ev = [(t, c, r, v) for (t, c, r, v) in log]; ei = 0
    vol = [0, 1, 2, 2, 3, 5, 7, 11, 13, 22, 30, 38, 48, 60, 72, 85]
    ph = np.zeros((3, 3)); chunk = 441
    for i0 in range(0, n, chunk):
        t0 = i0 / rate
        while ei < len(ev) and ev[ei][0] <= t0: regs[ev[ei][1]][ev[ei][2]] = ev[ei][3]; ei += 1
        m = min(chunk, n - i0); tt = (np.arange(m) + i0) / rate; acc = np.zeros(m)
        for c in range(3):
            R = regs[c]
            for ch in range(3):
                per = R[ch * 2] | ((R[ch * 2 + 1] & 15) << 8)
                amp = R[8 + ch] & 15
                if per == 0 or amp == 0 or (R[7] >> ch) & 1: continue
                f = AYCLK / (16.0 * per)
                acc += (np.where(np.sin(2 * np.pi * f * tt) >= 0, 1, -1)) * vol[amp] / 255.0
        out[i0:i0 + m] = acc / 6
    return out

def dos_call(z, m, files):
    # the FileSystem class's rst 8 (its trampoline at #BA00): open, close, read, write on the folder of --files. A real DOS call has the ROM over
    # #0000-#3FFF, so an interrupt of the player's (IM 2) inside it would run ROM bytes: counted when one is possible (at start-up, in IM 1, it is the ROM's own)
    mem = m.memory; hook = mem[(m.pc + 1) & 0xFFFF]; h = z.fh; err = 0
    danger = im_of(m) == 2 or HWIM2[0] or z.dma['on']     # the player's interrupts, none at all (the SD driver wants them), or the DMA on a ring paged out
    if hook in (0x9A, 0xA9) and z.cwd == '/': files = files + '/no such folder'     # (the card's top: the songs are beside the NEX)
    name = lambda a: bytes(mem[a:a + 64]).split(b'\0')[0].decode('latin1')
    if hook in (0x89, 0xA8): m.a = 0
    elif hook == 0xA9: z.cwd = name(m.hl); m.a = 0
    elif hook == 0x9A:
        nm = name(m.ix) or name(m.hl); path = os.path.join(files, nm.split('/')[-1]); wr = m.b & 2
        if not wr and not os.path.exists(path): err = 5
        else: n = max(h or [0]) + 1; h[n] = open(path, 'wb' if wr else 'rb'); m.a = n
    elif hook == 0x9B: h.pop(m.a).close()
    elif hook == 0x9D:
        d = h[m.a].read(m.bc); a = m.ix
        for i, b in enumerate(d): mem[a + i] = b
        m.bc = len(d); m.de = len(d)
    elif hook == 0x9E: h[m.a].write(bytes(mem[m.ix:m.ix + m.bc])); m.de = m.bc
    else: print('--- dos: hook %02X not done' % hook); err = 1
    if err: m.a = err
    m.f = (m.f & 0xFE) | (1 if err else 0)
    z.doslog.append((hook, danger)); m.pc = (m.pc + 2) & 0xFFFF
def im_of(m): return getattr(getattr(m, '_m', m), IMATTR)[0]

def main():
    nex = opts['nex']
    if not os.path.exists(nex): sys.exit('no ' + nex + ' (node tools/build.mjs first)')
    syms = {}
    symf = nex[:-4] + '.sym'
    for l in open(symf):
        p = l.split()
        if len(p) == 3 and p[1] == 'EQU':
            try: syms[p[0].rstrip(':')] = int(p[2], 16)
            except ValueError: pass
    z = Synth(nex, [], syms); gated = [0]
    if NEXTIRQ: z.m.set_get_int_vector_callback(lambda *x: 0)     # hw IM2 mode: the line interrupt's vector byte (base 0, device 0)
    # the host stops at a HALT; the plain player halts between its ticks with the interrupts on, which is a wait, not the end: the Z80 is shown as
    # not halted while IFF1 is set (the core goes on as a halted CPU does and takes the interrupt when it comes)
    # WAIT28=1: at 28 MHz the Next adds a clock to every memory read, opcode fetches too (JNEXT's Mmu::sram_read_wait28, zxnext.vhd:3171-3181)
    if os.environ.get('WAIT28'):
        rm = z.m; rmem = rm.memory
        w28 = float(os.environ['WAIT28']); acc = [0.0]         # (WAIT28=1.5: one and a half clocks a read, about 10% slower: a stress test)
        def rd28(a):
            acc[0] += w28; k = int(acc[0]); acc[0] -= k
            t = rm.ticks_to_stop
            if t > k: rm.ticks_to_stop = t - k
            return rmem[a]
        rm.set_read_callback(rd28); rm.mark_addrs(0, 65536, z80.Z80Machine.READ_MARK)
    class HaltWait:
        def __init__(s, m): object.__setattr__(s, '_m', m)
        def __getattr__(s, k):
            if k == 'halted': return bool(s._m.halted) and not s._m.iff1
            if k == 'on_handle_active_int' and NEXTIRQ and HWIM2[0] and getattr(s._m, IMATTR)[0] != 2:
                gated[0] += 1; return lambda: False     # hw IM2 mode with the Z80 not in IM 2: the Next gives no interrupt
            return getattr(s._m, k)
        def __setattr__(s, k, v): setattr(s._m, k, v)
    z.m = HaltWait(z.m)
    # MUL D,E (Z80N) is not in the host's Z80: a breakpoint on each (the soft SID's nxm_N labels), the product put in DE after the 8 T no-op
    muls = {v for k, v in syms.items() if re.search(r'nxm_\d+$', k)}
    for a in muls: z.m.set_breakpoint(a)
    # EVSTAT=1: what a tick costs: the soft SID (from the event's start to after nx_tick) and the player's slice (the rest of the event)
    evs = {nm: v for k, v in syms.items() for nm in ('pl_event', 'pe_s', 'pe_x') if k.endswith('_' + nm) or k == nm}
    evstat = {'t0': 0, 'sid': [], 'rest': []} if os.environ.get('EVSTAT') and len(evs) == 3 else None
    if evstat:
        for a in evs.values(): z.m.set_breakpoint(a)
    abp = syms.get('fn_player_update_ay_nosl') if os.environ.get('NOTETRACE') else None
    avb = syms.get('fn_player_update_ay_novib') if os.environ.get('NOTETRACE') else None
    if abp: z.m.set_breakpoint(abp); z.m.set_breakpoint(avb)
    nbp = syms.get('pl_noteon') if os.environ.get('NOTETRACE') else None
    if nbp: z.m.set_breakpoint(nbp)
    rbp = syms.get('pl_row') if os.environ.get('ROWTRACE') else None
    rowt = []
    if rbp: z.m.set_breakpoint(rbp)
    hk = [v for k, v in syms.items() if k.endswith('_dc_hk')]; tr = [v for k, v in syms.items() if k.endswith('_dc_tramp')]
    dbp = 0xBA00 + hk[0] - 1 - tr[0] if hk and tr else None      # the rst 8 in the FileSystem class's trampoline (the full build only)
    z.fh = {}; z.doslog = []; z.cwd = 'the folder of the NEX'
    if dbp: z.m.set_breakpoint(dbp)
    if muls or evstat or nbp or abp or rbp or dbp:
        orig = cpcrun.endkey_run
        evset = set(evs.values()) if evstat else set()
        def run_mul(obj):
            m = obj.m; ev = m.run()
            while ev & 1:
                if m.pc in muls:
                    p = m.d * m.e
                    ev = m.step_over_breakpoint(); m.de = p
                elif abp and m.pc in (abp, avb):
                    if obj.sec + (obj.now() - obj.lastT) / float(obj.cpu_clk()) > 2.0 and m.pc and (m.de in range(380, 470)):
                        print('  %s t=%.4f DE=%d tt=%d vph0=%d' % ('after-slide' if m.pc == abp else 'after-vib', obj.sec + (obj.now() - obj.lastT) / float(obj.cpu_clk()), m.de, m.memory[syms['var_player_tt']] if 'var_player_tt' in syms else -1, m.memory[syms['arr_player_vph']] if 'arr_player_vph' in syms else -1))
                    ev = m.step_over_breakpoint()
                elif dbp and m.pc == dbp and m.memory[dbp] == 0xCF:
                    dos_call(obj, m, opts['files'] or os.path.dirname(opts['nex'])); ev = 0
                elif rbp and m.pc == rbp:
                    rowt.append(obj.sec + (obj.now() - obj.lastT) / float(obj.cpu_clk()))
                    ev = m.step_over_breakpoint()
                elif nbp and m.pc == nbp:
                    mm = m.memory; g = lambda l: mm[syms[l]]
                    print('NOTEON t=%.4f cv=%d note=%d ins=%d vol=%d' % (obj.sec + (obj.now() - obj.lastT) / float(obj.cpu_clk()), g('var_player_cv'), g('var_player_pnote'), g('var_player_pins'), g('var_player_pvol')))
                    print('  INS0', [mm[syms['arr_song_ins'] + k] for k in range(16)], 'INS1', [mm[syms['arr_song_ins'] + 16 + k] for k in range(16)])
                    ev = m.step_over_breakpoint()
                elif evstat and m.pc in evset:
                    t = obj.now()
                    if m.pc == evs['pl_event']: evstat['t0'] = t
                    elif m.pc == evs['pe_s']: evstat['s'] = t - evstat['t0']
                    else: evstat['sid'].append(evstat['s']); evstat['rest'].append(t - evstat['t0'] - evstat['s'])
                    ev = m.step_over_breakpoint()
                else:
                    if not obj.typed: obj.typed.append('\r')
                    ev = m.step_over_breakpoint()
                if m.halted or m.ticks_to_stop <= 0: break
                ev = m.run()
        cpcrun.endkey_run = run_mul
    if zxnrun.TRACEZ is not None:
        zxnrun.tracez_init(z)
        import collections; z.tzq = collections.deque(maxlen=int(os.environ.get("NTC_TRACEZ_N", "300")))   # (the last N instructions kept)
    cpu = z.cpu_clk()
    for item in [x for x in opts['keys'].split(';') if x]:
        t, txt = item.split(':', 1)
        z.sched.append((float(t), txt))
    z.sched.sort(key=lambda x: x[0])
    z.shots = sorted(float(x) for x in opts['shots'].split(',') if x)
    secs = float(opts['seconds'])
    z.tend = secs
    z.run(10 ** 9)
    z.catchup()
    cpu = z.cpu_clk()
    if os.environ.get('IRQLOG') and hasattr(z, 'linelog'):
        L = z.linelog; tot = 0; calls = 0; hist = {}
        for a, b in zip(L, L[1:]):
            if b[0] < 1.5: continue
            n = ((b[1] - a[1]) % 312) // 52; n = n if n else 6
            hist[n] = hist.get(n, 0) + 1; tot += n; calls += 1
        t0 = [x for x in L if x[0] >= 1.5][0][0]; t1 = L[-1][0]
        print('--- irq: %d handler runs in %.2f s, %.1f ticks/s counted; ticks per run %s' % (calls, t1 - t0, tot / (t1 - t0), sorted(hist.items())))
    rw = [v for k, v in z.syms.items() if k.endswith('nx_rwc')]
    if rw: print('--- sid late ticks (the DMA got ahead): %d' % z.m.memory[rw[0]])
    if evstat and evstat['sid']:
        import numpy as _np
        s = _np.array(evstat['sid']); r = _np.array(evstat['rest'])
        print('--- tick cost T (of 93333): soft SID avg %d p99 %d max %d | player slice avg %d p99 %d max %d | together max %d' % (s.mean(), _np.percentile(s, 99), s.max(), r.mean(), _np.percentile(r, 99), r.max(), (s + r).max()))
    if rbp:
        print('--- ROWTRACE: %d sequencer rows; rows per second in each 2 s window (right: %.2f at speed 6, 50 Hz):' % (len(rowt), 50.0 / 6))
        for w in range(0, int(z.sec), 2):
            n = sum(1 for t in rowt if w <= t < w + 2)
            print('   %2d-%2d s: %5.2f rows/s' % (w, w + 2, n / 2.0))
    print('--- run: %.2f s of Next time, ints %d, missed %d, T %d%s' % (z.sec, z.ints, z.missed, z.T, ' (hw IM2 mode with the Z80 not in IM 2: the Next gave no interrupt)' if gated[0] else ''))
    print('--- AYs: heard %s, NextReg 9 %02X (bits 7-5: mono)' % (' '.join(z.aypan), z.regs.get(9, 0)))
    if z.doslog:
        bad = sum(1 for x in z.doslog if x[1])
        print('--- dos: %d calls, %d in a state the DOS must not be called in' % (len(z.doslog), bad))
    if opts['screen'] or not opts['shots']: print(z.screen())
    if opts['png'] and not opts['shots']: png_shot(z, opts['png'])
    if os.environ.get('DACRAW'): open(os.environ['DACRAW'], 'wb').write(bytes(z.dac))
    if opts['wav']:
        import numpy as np
        dac = np.array(z.dac, dtype=float)
        if len(dac): dac = (dac - 128) / 255.0
        # as the DAC plays it: each sample held until the next (at 176.4 kHz, then down to 44.1 kHz), so the steps are heard as they are
        from scipy.signal import resample_poly
        rate = 875000 / (31 if 'PLUS' in os.path.basename(opts['nex']).upper() else 56)
        if len(dac): dac = resample_poly(dac[np.minimum((np.arange(int(len(dac) * 176400 / rate)) * rate / 176400).astype(int), len(dac) - 1)], 1, 4)
        ay = render_ay(z, 44100)
        n = max(len(dac), len(ay)); mix = np.zeros(n)
        mix[:len(dac)] += dac; mix[:len(ay)] += ay
        w = wave.open(opts['wav'], 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(44100)
        w.writeframes((np.clip(mix, -1, 1) * 30000).astype('<i2').tobytes()); w.close()
        print('--- wav %s: %d DAC samples, AY %d' % (opts['wav'], len(dac), len(ay)))
    if opts['log']:
        with open(opts['log'], 'w') as f:
            for (t, c, r, v) in z.aylog: f.write('%.4f %d %d %d\n' % (t, c, r, v))
    return z

if __name__ == '__main__': main()
