// make_songs.mjs - writes four fast, SID-heavy tunes as song files (the format Song.Save makes), in the manner of the C64's
// driving three-voice tunes: a pulse bass with a sweeping pulse width, a pulse lead, fast chord arpeggios on the third SID voice,
// the drums on the PlayCity, the CPC's AY doubling the lead. The tunes are original (their own chords and riffs).
// usage: node tools/make_songs.mjs [outdir]   (default build/; build.mjs runs it and puts the files on the disc)
// IRONHRZN.CYS  IRON HORIZON   E minor, 150 bpm
// PULSENGN.CYS  PULSE ENGINE   D minor, 150 bpm, the bass never stops
// CRIMSRAD.CYS  CRIMSON RAID   G minor, 125 bpm, saw bass through the filter, a half-time break
// ORBITDEB.CYS  ORBITAL DEBRIS C minor, 150 bpm, arpeggios first
// (c) 2026 Cyborg Unicorn Pty Ltd
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROWS = 32, NTRK = 12, OFF = 97;
// tracks: 0-2 the CPC's AY, 3-5 the PlayCity's right chip, 6-8 its left chip, 9-11 the SID
const T = { LD: 0, EC: 1, HM: 2, PA: 3, PB: 4, TOM: 5, KICK: 6, HAT: 7, SNR: 8, BASS: 9, LEAD: 10, ARP: 11 };
// instruments
const I = { LEAD: 0, BPWM: 1, BSAW: 2, AMIN: 3, AMAJ: 4, ASUS: 5, APWR: 6, STAB: 7, KICK: 8, SNARE: 9, HAT: 10, TOM: 11, AYLD: 12, PAD: 13, SAWLD: 14, CRASH: 15 };
const SC = [0, 2, 3, 5, 7, 8, 10];            // natural minor
const ARPI = { m: I.AMIN, M: I.AMAJ, s: I.ASUS, 5: I.APWR };

// ---- the drum patterns (rows of a 32 row pattern)
const ev = (step, from = 0, to = ROWS) => { const a = []; for (let r = from; r < to; r += step) a.push(r); return a; };
const KITS = {
  rock:  { kick: [0, 6, 8, 16, 22, 24], snr: [4, 12, 20, 28], hat: ev(2) },
  four:  { kick: ev(4), snr: [4, 12, 20, 28], hat: ev(2, 1) },
  syn:   { kick: [0, 3, 6, 10, 12, 16, 19, 22, 26, 28], snr: [4, 12, 20, 28], hat: ev(1) },
  half:  { kick: [0, 10, 16, 26], snr: [8, 24], hat: ev(4) },
  roll:  { kick: [0, 8, 16, 24], snr: [0, 8, 16, 20, 24, 26, 28, 29, 30, 31], hat: ev(2) },
  none:  { kick: [], snr: [], hat: [] },
};

// ---- the songs
const SONGS = [
  {
    file: 'IRONHRZN', title: 'IRON HORIZON', speed: 5, kpc: 4, leadOct: 5, bassOct: 2, arpOct: 4,
    prog: { verse: 'm0 M5 M6 m0', chorus: 'M5 M2 M6 s4', brk: 'm3 m0 M5 M6' },
    motifs: {
      A: '4 . . 4 2 . 4 . 7 . . 4 2 . 0 .', B: '7 . 9 . 7 . 4 . 5 . 4 . 2 . . .', C: '0 . 2 . 4 . 7 . 9 . 7 . 4 . 2 .',
      D: '4 . 4 . . 4 . 4 7 . . 7 . 4 . 2', E: '0 2 4 7 4 2 0 2 4 7 9 7 4 2 4 .', F: '9 . . 7 . . 4 . 7 . . 9 11 . 9 .',
      G: '7 . . . . . . . 9 . . . 7 . 4 .', H: '4 . 2 . 0 . . . 2 . 4 . 7 . . -',
    },
    verse: 'A B A H', verse2: 'D B D F', chorus: 'F E F C', chorus2: 'F E G F', solo: 'E E C E', brkLead: 'G . G .',
    bass: { intro: 'half', verse: 'drive', chorus: 'pump', brk: 'hold' }, kits: { intro: 'half', verse: 'rock', chorus: 'four', brk: 'half' },
  },
  {
    file: 'PULSENGN', title: 'PULSE ENGINE', speed: 5, kpc: 2, leadOct: 5, bassOct: 2, arpOct: 4,
    prog: { verse: 'm0 M5 M6 m0', chorus: 'M5 M6 m0 M2', brk: 'm3 m4 M5 M6' },
    motifs: {
      A: '0 . . 0 . . 4 . 0 . . 0 . 7 . 4', B: '2 . . 2 . . 4 . 2 . . 4 . . 7 .', C: '7 . 4 . 7 . 9 . 7 . 4 . 2 . 0 .',
      D: '4 4 . 4 . 7 . . 4 4 . 4 . 9 . .', E: '0 2 4 2 0 2 4 7 4 2 0 2 4 7 9 7', F: '11 . . 9 . . 7 . 9 . . 7 . . 4 .',
      G: '7 . . . 9 . . . 11 . . . 9 . 7 .', H: '4 . 7 . 4 . 2 . 0 . . . . . . -',
    },
    verse: 'A A B H', verse2: 'D D C H', chorus: 'F C F E', chorus2: 'F C G E', solo: 'E E E C', brkLead: 'G . G .',
    bass: { intro: 'drive', verse: 'drive', chorus: 'drive', brk: 'half' }, kits: { intro: 'four', verse: 'syn', chorus: 'syn', brk: 'half' },
  },
  {
    file: 'CRIMSRAD', title: 'CRIMSON RAID', speed: 6, kpc: 7, leadOct: 4, bassOct: 2, arpOct: 4, sawBass: true,
    prog: { verse: 'm0 M5 M6 m0', chorus: 'm3 M5 M6 m4', brk: 'm0 m0 m3 m4' },
    motifs: {
      A: '0 . . . 2 . . 4 . . 2 . 0 . . .', B: '4 . . . 4 . 2 . 4 . . . 7 . . .', C: '7 . . 4 . . 7 . 9 . . 7 . . 4 .',
      D: '0 . 0 . 4 . . 0 2 . 2 . 4 . . .', E: '0 2 4 7 9 7 4 2 0 2 4 7 4 2 0 .', F: '9 . 7 . 4 . 7 . 9 . 11 . 9 . 7 .',
      G: '7 . . . . . . . . . . . . . . .', H: '2 . 0 . -2 . . . 0 . . . . . . -',
    },
    verse: 'A B A H', verse2: 'D B D C', chorus: 'F C F F', chorus2: 'F C E G', solo: 'E F E F', brkLead: 'G . G .',
    bass: { intro: 'hold', verse: 'gallop', chorus: 'gallop', brk: 'hold' }, kits: { intro: 'half', verse: 'rock', chorus: 'four', brk: 'half' },
  },
  {
    file: 'ORBITDEB', title: 'ORBITAL DEBRIS', speed: 5, kpc: 0, leadOct: 5, bassOct: 2, arpOct: 4,
    prog: { verse: 'm0 M5 M6 m4', chorus: 'M5 M6 m0 m4', brk: 'm3 M5 M6 s4' },
    motifs: {
      A: '4 . 2 . 0 . 2 . 4 . 7 . 4 . 2 .', B: '7 . . 4 7 . . 9 7 . 4 . 2 . . .', C: '9 . 7 . 4 . 7 . 9 . 11 . 12 . 11 .',
      D: '0 . 4 . 0 . 4 . 2 . 7 . 2 . 7 .', E: '0 2 4 7 11 9 7 4 0 2 4 7 11 9 7 4', F: '11 . . 9 . 7 . . 9 . . 7 . 4 . .',
      G: '4 . . . . . 2 . . . . . 0 . . .', H: '2 . 4 . 7 . . . 4 . 2 . 0 . . -',
    },
    verse: 'A B A H', verse2: 'D B D H', chorus: 'F C F C', chorus2: 'F C E F', solo: 'E E E E', brkLead: 'G . G .',
    bass: { intro: 'pump', verse: 'pump', chorus: 'drive', brk: 'hold' }, kits: { intro: 'four', verse: 'four', chorus: 'syn', brk: 'half' },
  },
];

// ---- the instruments (wave att dec sus rel pw pws vdep vrat arp1 arp2 nois fcut fres fmod slide)
function instruments(s) {
  const bass = s.sawBass ? [2, 0, 5, 10, 3, 8, 8, 0, 0, 0, 0, 0, 6, 11, 1, 0] : [1, 0, 4, 12, 2, 8, 11, 0, 0, 0, 0, 0, 9, 6, 1, 0];
  const ins = [
    [1, 0, 5, 13, 3, 5, 10, 2, 9, 0, 0, 0, 0, 8, 0, 0],      // 0 LEAD: pulse, the width sweeping, a little vibrato
    bass,                                                      // 1 BPWM / saw bass through the low pass
    [2, 0, 5, 10, 3, 8, 8, 0, 0, 0, 0, 0, 6, 11, 1, 0],      // 2 BSAW
    [1, 0, 3, 10, 3, 6, 9, 0, 0, 3, 7, 0, 0, 8, 0, 0],       // 3 arp minor
    [1, 0, 3, 10, 3, 6, 9, 0, 0, 4, 7, 0, 0, 8, 0, 0],       // 4 arp major
    [1, 0, 3, 10, 3, 6, 9, 0, 0, 5, 7, 0, 0, 8, 0, 0],       // 5 arp sus4
    [1, 0, 3, 10, 3, 6, 9, 0, 0, 7, 12, 0, 0, 8, 0, 0],      // 6 arp power
    [1, 0, 4, 0, 4, 4, 12, 0, 0, 0, 0, 0, 0, 8, 0, 0],       // 7 stab
    [8, 0, 6, 0, 5, 8, 8, 0, 0, 0, 0, 20, 0, 8, 0, 12],      // 8 kick (noise falling)
    [8, 0, 7, 0, 6, 8, 8, 0, 0, 0, 0, 3, 0, 8, 0, 0],        // 9 snare
    [8, 0, 4, 0, 4, 8, 8, 0, 0, 0, 0, 6, 0, 8, 0, 0],        // 10 hat
    [1, 0, 6, 0, 5, 8, 8, 0, 0, 0, 0, 0, 0, 8, 0, 8],        // 11 tom (square falling)
    [1, 0, 0, 12, 4, 8, 8, 2, 8, 0, 0, 0, 0, 8, 0, 0],       // 12 AY lead
    [1, 3, 6, 11, 5, 8, 8, 3, 6, 0, 0, 0, 0, 8, 0, 0],       // 13 pad
    [2, 0, 6, 13, 4, 8, 8, 3, 8, 0, 0, 0, 10, 5, 1, 0],      // 14 saw lead through the low pass
    [8, 0, 9, 7, 9, 8, 8, 0, 0, 0, 0, 10, 0, 8, 0, 0],       // 15 crash
  ];
  const out = Buffer.alloc(256);
  ins.forEach((f, i) => f.forEach((v, k) => { out[i * 16 + k] = v; }));
  return out;
}

// ---- helpers
const parseProg = (str, s) => str.split(' ').map((c) => ({ q: c[0], d: Number(c.slice(1)) }));
const rootPc = (s, d) => s.kpc + SC[((d % 7) + 7) % 7];
const degNote = (s, d, oct) => { const o = Math.floor(d / 7), i = ((d % 7) + 7) % 7; return 12 * (oct + o) + s.kpc + SC[i] + 1; };
const tok = (str) => { const a = str.split(' '); if (a.length !== 16) throw new Error('motif ' + str); return a; };

function makeSong(s) {
  const cells = [];
  const pat = (p) => (cells[p] ||= Array.from({ length: ROWS }, () => Array(NTRK).fill(null)));
  const put = (p, r, t, n, i, v) => { if (r >= 0 && r < ROWS && n > 0 && n < 98) pat(p)[r][t] = [n, i, v]; };
  const P = { verse: parseProg(s.prog.verse), chorus: parseProg(s.prog.chorus), brk: parseProg(s.prog.brk) };
  const split = (x) => x.split(' ');
  const BASS = {
    drive: [0, 0, 12, 0, 0, 0, 12, 0, 0, 0, 12, 0, 0, 12, 0, 7],
    gallop: [0, null, 0, 12, 0, null, 0, 12, 0, null, 0, 12, 0, null, 7, 10],
    pump: [0, null, 12, null, 0, null, 12, null, 0, null, 12, null, 0, null, 12, 7],
    half: [0, null, null, null, null, null, null, null, 12, null, null, null, 0, null, null, null],
    hold: [0, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
  };
  // a pattern of two bars from a progression (bars b0, b1), the lead motifs, and what plays
  function build(p, o) {
    const chords = [P[o.prog][o.bar], P[o.prog][o.bar + 1]];
    chords.forEach((ch, b) => {
      const r0 = b * 16, rp = rootPc(s, ch.d);
      // the bass
      if (o.bass) {
        const pt = BASS[o.bass];
        pt.forEach((off, k) => { if (off !== null) put(p, r0 + k, T.BASS, 12 * s.bassOct + rp + off + 1, s.sawBass && o.bass !== 'drive' ? I.BSAW : I.BPWM, k === 0 ? 15 : 14); });
      }
      // the arpeggio on the third SID voice, and the PlayCity pad
      if (o.arp) {
        for (const k of o.arp) put(p, r0 + k, T.ARP, 12 * s.arpOct + rp + 1, ARPI[ch.q], 11);
        if (o.pad) { put(p, r0, T.PA, 12 * (s.arpOct + 1) + rp + 1, I.PAD, 7); put(p, r0, T.PB, 12 * (s.arpOct + 1) + rp + 8, I.PAD, 6); }
      }
      // the lead: the motif's steps are counted in the scale from the chord's root, so every strong beat is a chord tone
      if (o.lead && o.lead[b] !== '.') {
        const m = tok(s.motifs[o.lead[b]]);
        m.forEach((x, k) => {
          if (x === '.') return;
          if (x === '-') { put(p, r0 + k, T.LEAD, OFF, o.leadIns ?? I.LEAD, 0); return; }
          const st = Number(x), n = degNote(s, ch.d + st, s.leadOct);
          put(p, r0 + k, T.LEAD, n, o.leadIns ?? I.LEAD, o.leadVol ?? 14);
          if (o.double) put(p, r0 + k, T.LD, n + 12, I.AYLD, 8);                       // the AY an octave up
          if (o.harm) put(p, r0 + k, T.HM, degNote(s, ch.d + st - 2, s.leadOct), I.AYLD, 7);   // a third below
          if (o.echo && r0 + k + 3 < ROWS) put(p, r0 + k + 3, T.EC, n, I.AYLD, 4);
        });
      }
      if (o.stab) for (const k of o.stab) put(p, r0 + k, T.PB, 12 * (s.arpOct + 1) + rp + 8, I.STAB, 9);
    });
    // the drums
    const kit = KITS[o.kit || 'none'];
    for (const r of kit.kick) put(p, r, T.KICK, 37, I.KICK, 15);
    for (const r of kit.snr) put(p, r, T.SNR, 37, I.SNARE, 13);
    for (const r of kit.hat) put(p, r, T.HAT, 37, I.HAT, r % 4 === 0 ? 8 : 6);
    if (o.crash) put(p, 0, T.HAT, 37, I.CRASH, 12);
    if (o.fill) {                                                               // a snare roll and the toms into the next pattern
      for (const r of [28, 29, 30, 31]) put(p, r, T.SNR, 37, I.SNARE, 9 + (r - 28) * 2);
      [[26, 'G3'], [28, 'E3'], [30, 'C3']].forEach(([r, n]) => put(p, r, T.TOM, 12 * Number(n[1]) + { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[n[0]] + 1, I.TOM, 13));
    }
  }
  const L = (str) => split(str);
  const arpBeat = [0, 4, 8, 12], arpHalf = [0, 8], arpFast = [0, 2, 4, 6, 8, 10, 12, 14];
  // patterns
  build(0, { prog: 'verse', bar: 0, arp: arpHalf, pad: true, kit: s.kits.intro, crash: false });
  build(1, { prog: 'verse', bar: 2, arp: arpBeat, pad: true, bass: s.bass.intro, kit: s.kits.intro, fill: true });
  const V = L(s.verse), V2 = L(s.verse2), C = L(s.chorus), C2 = L(s.chorus2), SO = L(s.solo);
  build(2, { prog: 'verse', bar: 0, arp: arpHalf, bass: s.bass.verse, kit: s.kits.verse, lead: [V[0], V[1]], leadVol: 14 });
  build(3, { prog: 'verse', bar: 2, arp: arpHalf, bass: s.bass.verse, kit: s.kits.verse, lead: [V[2], V[3]], leadVol: 14 });
  build(4, { prog: 'verse', bar: 0, arp: arpBeat, bass: s.bass.verse, kit: s.kits.verse, lead: [V2[0], V2[1]], double: true, echo: true, stab: [3, 6, 11, 14] });
  build(5, { prog: 'verse', bar: 2, arp: arpBeat, bass: s.bass.verse, kit: s.kits.verse, lead: [V2[2], V2[3]], double: true, echo: true, stab: [3, 6, 11, 14], fill: true });
  build(6, { prog: 'chorus', bar: 0, arp: arpFast, pad: true, bass: s.bass.chorus, kit: s.kits.chorus, lead: [C[0], C[1]], double: true, harm: true, echo: true, crash: true });
  build(7, { prog: 'chorus', bar: 2, arp: arpFast, pad: true, bass: s.bass.chorus, kit: s.kits.chorus, lead: [C[2], C[3]], double: true, harm: true, echo: true });
  build(8, { prog: 'chorus', bar: 2, arp: arpFast, pad: true, bass: s.bass.chorus, kit: s.kits.chorus, lead: [C2[2], C2[3]], double: true, harm: true, echo: true, fill: true });
  build(9, { prog: 'brk', bar: 0, arp: arpHalf, pad: true, bass: s.bass.brk, kit: s.kits.brk, lead: [s.brkLead.split(' ')[0], s.brkLead.split(' ')[1]], echo: true });
  build(10, { prog: 'brk', bar: 2, arp: arpBeat, pad: true, bass: s.bass.brk, kit: 'roll', lead: [s.brkLead.split(' ')[2], s.brkLead.split(' ')[3]], echo: true });
  build(11, { prog: 'verse', bar: 0, arp: arpBeat, bass: s.bass.chorus, kit: s.kits.chorus, lead: [SO[0], SO[1]], leadIns: I.SAWLD, leadVol: 13, double: true, crash: true });
  build(12, { prog: 'verse', bar: 2, arp: arpBeat, bass: s.bass.chorus, kit: s.kits.chorus, lead: [SO[2], SO[3]], leadIns: I.SAWLD, leadVol: 13, double: true, fill: true });
  // the outro: the tonic, held, the arpeggio dying
  build(13, { prog: 'verse', bar: 0, arp: [0], pad: true, bass: 'hold', kit: 'none' });
  put(13, 16, T.ARP, OFF, I.AMIN, 0); put(13, 20, T.BASS, OFF, I.BPWM, 0); put(13, 24, T.PA, OFF, I.PAD, 0); put(13, 24, T.PB, OFF, I.PAD, 0);
  put(13, 0, T.KICK, 37, I.KICK, 15); put(13, 0, T.HAT, 37, I.CRASH, 12);
  const order = [0, 1, 2, 3, 4, 5, 6, 7, 6, 8, 2, 3, 4, 5, 6, 7, 6, 8, 9, 10, 11, 12, 11, 12, 6, 7, 6, 8, 13];
  return { cells, order };
}

// ---- the file: 32 byte header, the order, 16 instruments, the notes, the instrument/volume bytes
function write(s, dir) {
  const { cells, order } = makeSong(s);
  const hdr = Buffer.alloc(32);
  hdr.write('CYSY'); hdr[4] = 1; hdr[5] = order.length; hdr[6] = s.speed; hdr[7] = s.title.length; hdr.write(s.title, 8, 'latin1');
  const ord = Buffer.alloc(64); order.forEach((p, k) => { ord[k] = p; });
  const cn = Buffer.alloc(6144), cx = Buffer.alloc(6144, 15);
  for (let p = 0; p < 16; p++) for (let r = 0; r < ROWS; r++) for (let t = 0; t < NTRK; t++) {
    const c = cells[p] && cells[p][r][t]; if (!c) continue;
    const ix = (p * ROWS + r) * NTRK + t; cn[ix] = c[0]; cx[ix] = c[1] * 16 + c[2];
  }
  const f = path.join(dir, s.file + '.CYS');
  fs.writeFileSync(f, Buffer.concat([hdr, ord, instruments(s), cn, cx]));
  const secs = order.length * ROWS * s.speed / 50;
  const notes = cells.reduce((a, pp) => a + pp.reduce((b, row) => b + row.filter(Boolean).length, 0), 0);
  console.log(s.file + '.CYS', s.title, '- order', order.length, 'patterns used', cells.length, 'notes', notes, '~' + Math.round(secs) + ' s at speed', s.speed);
}

const dir = process.argv[2] || path.join(here, '..', 'build');
fs.mkdirSync(dir, { recursive: true });
for (const s of SONGS) write(s, dir);
