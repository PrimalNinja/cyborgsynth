# chiprun.py - runs a Cyborg Synthesizer CPC program on NTC's emulated CPC at the real CPC's speed
# (the way NTC's own test/cpctime.py does) and logs every write to the sound chips, with the time.
#
#   NTC_DIR=/path/to/ntc python3 -I chiprun.py prog.bas [classes.cls ...] [--keys='text'] [--secs=N]
#        [--chips=playcity,sid] [--log=file] [--platform=cpc] [--mark=label,...]
#
# --chips says which cards the emulated machine has (the program finds them as it would on a CPC):
# playcity: its CTC counts at &F882; sid: a Speak&SID answers 0 at &FBDE.
# Prints the screen, the run time, and a summary of the chip writes; --log writes every write.
import sys, os, subprocess
ntc = os.environ['NTC_DIR']
sys.path.insert(0, os.path.join(ntc, 'test'))
import cpcrun, cpctime

AY_PORTS = {0xF984: (1, 'reg'), 0xF884: (1, 'dat'), 0xF988: (2, 'reg'), 0xF888: (2, 'dat')}

class Rec(cpcrun.CPC):
    def __init__(s, *a):
        cpcrun.CPC.__init__(s, *a)
        s.log = []; s.now = 0.0; s.sel = {0: 0, 1: 0, 2: 0}; s.psel = 0; s.ay = [[0] * 16 for _ in range(3)]
        s.sid = [0] * 32; s.cards = set(); s.ctc = 0; s.ppi_c = 0; s.ppi_a = 0; s.sidon = False
    def out(s, port, val):
        hi = (port >> 8) & 0xFF
        if hi == 0xF4: s.ppi_a = val
        elif hi == 0xF6:
            old = s.ppi_c; s.ppi_c = val & 0xC0
            if val & 0xC0 == 0xC0: s.psel = s.ppi_a & 15
            elif val & 0xC0 == 0x80 and old != 0x80: s.reg(0, s.psel, s.ppi_a)
        elif port in AY_PORTS:
            ch, kind = AY_PORTS[port]
            if kind == 'reg': s.sel[ch] = val & 15
            else: s.reg(ch, s.sel[ch], val)
        elif 0xFAC0 <= port <= 0xFADC: s.sid[port - 0xFAC0] = val; s.log.append((s.now, 'SID', port - 0xFAC0, val))
        elif port == 0xFBEE: s.log.append((s.now, 'SIDCTL', 0, val))
        cpcrun.CPC.out(s, port, val)
    def reg(s, ch, r, v):
        s.ay[ch][r] = v; s.log.append((s.now, 'AY%d' % ch, r, v))

def save_png(c, path):
    # the screen as the CRTC shows it: mode 2 (640 x 200, pen 1 on pen 0), mode 1 (320 x 200, 4 pens), doubled in height
    from PIL import Image
    mem = bytearray(c.m.memory)
    if c.uram is not None and c.ram.view[3] == ('m', 3): mem[0xC000:0x10000] = c.uram
    else: mem[0xC000:0x10000] = c.ram.main_page(3)
    mode = c.m.memory[c.syms['ntc_smode']]
    cols = [(0, 0, 0), (60, 255, 90), (255, 200, 40), (255, 255, 255)]
    w = {0: 160, 1: 320, 2: 640}[mode]
    img = Image.new('RGB', (w, 200))
    px = img.load()
    for y in range(200):
        base = 0xC000 + (y >> 3) * 80 + (y & 7) * 0x800
        for bx in range(80):
            v = mem[base + bx]
            if mode == 2:
                for i in range(8): px[bx * 8 + i, y] = cols[(v >> (7 - i)) & 1]
            elif mode == 1:
                for i in range(4):
                    pen = ((v >> (7 - i)) & 1) | (((v >> (3 - i)) & 1) << 1)
                    px[bx * 4 + i, y] = cols[pen]
    img = img.resize((w * (2 if mode == 0 else 1) * (2 if w == 320 else 1), 400))
    img.save(path)

def main():
    args = sys.argv[1:]; files = []; keys = ''; secs = 2.0; chips = set(); logf = None; png = None; prof = False; marks = []; extra = []
    for a in args:
        if a.startswith('--keys='): keys = a[7:].replace('\\n', '\r')
        elif a.startswith('--secs='): secs = float(a[7:])
        elif a.startswith('--chips='): chips = set(a[8:].split(','))
        elif a.startswith('--log='): logf = a[6:]
        elif a.startswith('--png='): png = a[6:]
        elif a == '--prof': prof = True
        elif a.startswith('--mark='): marks += [x for x in a[7:].split(',') if x]
        elif a.startswith('--'): extra.append(a)
        else: files.append(a)
    bas = files[0]; asm = bas[:-4] + '.asm'
    r = subprocess.run(['node', os.path.join(ntc, 'test', 'cli.js')] + files + extra, capture_output=True, text=True)
    if r.stderr: print(r.stderr)
    open(asm, 'w').write(r.stdout)
    b, syms = cpcrun.assemble(asm)
    c = Rec(b, syms.get('ntc_start', 0x4000), keys, syms)
    m = c.m; mem = m.memory
    watch = {syms[n]: n for n in marks if n in syms}
    now = [0.0]; old_inp = c.inp; ctcn = [0]
    def inp(port):
        hi = (port >> 8) & 0xFF
        if hi == 0xF5: return 1 if (now[0] + 128 - 3333.33) % 20000 < 512 else 0
        if port == 0xF882 and 'playcity' in chips: ctcn[0] = (ctcn[0] + 7) & 255; return ctcn[0]
        if port == 0xFBDE: return 0 if 'sid' in chips else 0xFF
        if port == 0xFBEE: return 0xFF
        return old_inp(port)
    m.set_input_callback(inp)
    def step(): m.ticks_to_stop = 1; cpcrun.endkey_run(c)
    hist = {}; us = 0.0; nextint = 3333.33; pend = False; hits = []
    while not m.halted and us < secs * 1e6:
        pc = m.pc
        if pc in watch: hits.append((watch[pc], us))
        elif m.sp in watch: hits.append((watch[m.sp], us))
        op = mem[pc]; op2 = mem[(pc + 1) & 0xFFFF]
        now[0] = us; c.now = us
        step()
        d = cpctime.timeof(m, mem, pc, op, op2, step)
        if prof: hist[pc] = hist.get(pc, 0) + d
        us += d
        if us >= nextint: nextint += 3333.33; pend = True
        if pend and m.iff1 and m.on_handle_active_int(): pend = False; us += 5; c.ints += 1
    if png: save_png(c, png)
    fnt = cpcrun.loadfont(syms, m.memory)
    print(c.screen(fnt) if fnt else '')
    if not m.halted:
        near = sorted((a, n) for n, a in syms.items() if a <= m.pc)[-3:]
        print('pc=%04X near %s' % (m.pc, near))
    print('--- halted' if m.halted else '--- ran %.2f s' % (us / 1e6), 'ints=%d' % c.ints, 'CPC time %.3f s' % (us / 1e6))
    if logf:
        with open(logf, 'w') as f:
            for t, k, rg, v in c.log: f.write('%10.0f %-6s %2d %3d\n' % (t, k, rg, v))
    for k in ('AY0', 'AY1', 'AY2'):
        n = sum(1 for e in c.log if e[1] == k)
        if n: print('%s: %d writes, last regs %s' % (k, n, c.ay[int(k[2])]))
    n = sum(1 for e in c.log if e[1] == 'SID')
    if n: print('SID: %d writes, last regs %s' % (n, c.sid[:25]))
    if prof:
        import bisect
        names = sorted((a, n) for n, a in syms.items())
        addrs = [a for a, n in names]
        agg = {}
        for pc, d in hist.items():
            i = bisect.bisect_right(addrs, pc) - 1
            nm = names[i][1] if i >= 0 else '?'
            agg[nm] = agg.get(nm, 0) + d
        tot = sum(agg.values())
        for nm, d in sorted(agg.items(), key=lambda x: -x[1])[:25]: print('%-28s %5.1f%%' % (nm, 100.0 * d / tot))
    for nm, t in hits: print('%-20s %9.3f s' % (nm, t / 1e6))
    return c

if __name__ == '__main__': main()
