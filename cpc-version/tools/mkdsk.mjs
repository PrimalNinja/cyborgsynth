// Writes a standard Amstrad CPC data-format disc image (.DSK: 40 tracks, 1 side, 9 x 512 byte sectors, IDs &C1-&C9,
// 178K, AMSDOS directory) holding the files given. Files are stored as they are: an AMSDOS .BIN keeps its 128 byte header.
//
//   node mkdsk.mjs out.dsk file1 [file2 ...]      write a disc
//   node mkdsk.mjs --list in.dsk                  list a disc's directory
import fs from 'fs';
import path from 'path';

const TRACKS = 40, SPT = 9, SS = 512, BLOCK = 1024, DIRBLOCKS = 2, MAXBLOCKS = (TRACKS * SPT * SS) / BLOCK;

function sectorOffset(n) {               // logical sector n (from track 0, sector &C1) -> byte offset in the .DSK
    const t = Math.floor(n / SPT), s = n % SPT;
    return 256 + t * (256 + SPT * SS) + 256 + s * SS;
}

function make(files) {
    const img = Buffer.alloc(256 + TRACKS * (256 + SPT * SS), 0xE5);
    img.fill(0, 0, 256);
    img.write('MV - CPCEMU Disk-File\r\nDisk-Info\r\n', 0, 'latin1');
    img.write('NTC mkdsk', 34, 'latin1');
    img[48] = TRACKS; img[49] = 1; img.writeUInt16LE(256 + SPT * SS, 50);
    for (let t = 0; t < TRACKS; t++) {
        const o = 256 + t * (256 + SPT * SS);
        img.fill(0, o, o + 256);
        img.write('Track-Info\r\n', o, 'latin1');
        img[o + 16] = t; img[o + 17] = 0; img[o + 20] = 2; img[o + 21] = SPT; img[o + 22] = 0x4E; img[o + 23] = 0xE5;
        for (let s = 0; s < SPT; s++) {
            const e = o + 24 + s * 8;
            img[e] = t; img[e + 1] = 0; img[e + 2] = 0xC1 + s; img[e + 3] = 2; img.writeUInt16LE(SS, e + 6);
        }
    }
    const data = Buffer.alloc(TRACKS * SPT * SS, 0xE5);           // the disc's logical data, in sector order
    const dir = [];
    let next = DIRBLOCKS;
    for (const f of files) {
        const name = path.basename(f).toUpperCase(); const dot = name.lastIndexOf('.');
        const base = (dot < 0 ? name : name.slice(0, dot)).padEnd(8).slice(0, 8), ext = (dot < 0 ? '' : name.slice(dot + 1)).padEnd(3).slice(0, 3);
        const buf = fs.readFileSync(f);
        const nblocks = Math.ceil(buf.length / BLOCK);
        if (next + nblocks > MAXBLOCKS) throw new Error('disc full at ' + name);
        const blocks = [];
        for (let b = 0; b < nblocks; b++) {
            const bn = next++; blocks.push(bn);
            buf.copy(data, bn * BLOCK, b * BLOCK, Math.min(buf.length, (b + 1) * BLOCK));
            if ((b + 1) * BLOCK > buf.length) data.fill(0x1A, bn * BLOCK + (buf.length - b * BLOCK), (bn + 1) * BLOCK);   // (the tail of the last block: Ctrl-Z)
        }
        const records = Math.ceil(buf.length / 128);
        for (let x = 0, e = 0; x < Math.max(1, nblocks); x += 16, e++) {
            const ent = Buffer.alloc(32, 0);
            ent[0] = 0; ent.write(base, 1, 'latin1'); ent.write(ext, 9, 'latin1'); ent[12] = e;
            ent[15] = Math.min(128, records - e * 128);
            blocks.slice(x, x + 16).forEach((bn, i) => { ent[16 + i] = bn; });
            dir.push(ent);
        }
    }
    if (dir.length > 64) throw new Error('directory full');
    for (let i = 0; i < 64; i++) (dir[i] || Buffer.alloc(32, 0xE5)).copy(data, i * 32);
    for (let n = 0; n < TRACKS * SPT; n++) data.copy(img, sectorOffset(n), n * SS, (n + 1) * SS);
    return img;
}

function list(file) {
    const img = fs.readFileSync(file);
    const data = Buffer.alloc(TRACKS * SPT * SS);
    for (let n = 0; n < TRACKS * SPT; n++) img.copy(data, n * SS, sectorOffset(n), sectorOffset(n) + SS);
    const files = new Map();
    for (let i = 0; i < 64; i++) {
        const e = data.subarray(i * 32, i * 32 + 32);
        if (e[0] !== 0) continue;
        const nm = e.toString('latin1', 1, 9).trimEnd() + '.' + e.toString('latin1', 9, 12).trimEnd();
        const f = files.get(nm) || { records: 0, blocks: 0 };
        f.records += e[15]; f.blocks += e.subarray(16, 32).filter(b => b).length; files.set(nm, f);
    }
    for (const [nm, f] of files) console.log(nm.padEnd(13) + String(f.records * 128).padStart(8) + ' bytes' + String(f.blocks).padStart(4) + 'K');
    return files;
}

const a = process.argv.slice(2);
if (a[0] === '--list') list(a[1]);
else if (a.length >= 2) { fs.writeFileSync(a[0], make(a.slice(1))); console.log('wrote ' + a[0]); }
else { console.error('usage: node mkdsk.mjs out.dsk files...   |   node mkdsk.mjs --list in.dsk'); process.exit(1); }
