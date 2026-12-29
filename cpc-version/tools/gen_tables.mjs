// gen_tables.mjs - writes src/Tables.cls: the tables the player reads (note periods, SID frequencies,
// envelope rates, volume scaling, the vibrato's triangle). Run:  node gen_tables.mjs ../src/Tables.cls
import fs from 'fs';
var strOut = process.argv[2] || '../src/Tables.cls';
var arrLines = [];
var arrBase = [];
var intI = 0;
var intO = 0;
var intK = 0;
var fltF = 0;
var intA = 0;
var intR = 0;
var arrPer = [];
var arrSfq = [];
var arrBas = [];
// the AY clock is 1 MHz on the CPC (and the PlayCity is set to match): period = 1000000 / (16 * f)
// the SID's 1 MHz clock: register = f * 2^24 / 1000000
for (intI = 0; intI < 12; intI += 1)
{
    fltF = 16.3516 * Math.pow(2, intI / 12);
    arrBase.push([Math.round(62500 / fltF), Math.round(fltF * 16.777216)]);
}
for (intI = 0; intI < 96; intI += 1)
{
    intO = Math.floor(intI / 12);
    intK = intI % 12;
    intA = Math.pow(2, intO);
    arrPer.push(Math.max(1, Math.floor((arrBase[intK][0] + intA / 2) / intA)));
    arrSfq.push(Math.min(65535, arrBase[intK][1] * intA));
}
arrLines.push("' Tables - the numbers the player reads, as data in the program. Made by tools/gen_tables.mjs: do not edit by hand.");
arrLines.push("' Cyborg Synthesizer for the Amstrad CPC. (c) 2026 Cyborg Unicorn Pty Ltd");
arrLines.push("'");
arrLines.push("' tab_per:  the AY period of each note (96 words, C-0 to B-7)");
arrLines.push("' tab_sfq:  the SID frequency of each note (96 words)");
arrLines.push("' tab_rate: how much an envelope moves in a frame, by its 0-15 setting (16 words)");
arrLines.push("' tab_vtab: (level * (volume + 1)) / 16, indexed level * 16 + volume (256 bytes)");
arrLines.push("' tab_tri:  the vibrato's triangle, -16 to 16 (64 signed bytes)");
arrLines.push('Option Explicit');
arrLines.push('');
arrLines.push('Public Sub Init()');
arrLines.push('#asm');
arrLines.push('            jp tb_end');
function words(label, arr)
{
    var intJ = 0;
    arrLines.push('@' + label + ':');
    for (intJ = 0; intJ < arr.length; intJ += 12)
    {
        arrLines.push('            dw ' + arr.slice(intJ, intJ + 12).join(', '));
    }
}
function bytes(label, arr)
{
    var intJ = 0;
    arrLines.push('@' + label + ':');
    for (intJ = 0; intJ < arr.length; intJ += 16)
    {
        arrLines.push('            db ' + arr.slice(intJ, intJ + 16).join(', '));
    }
}
var arrRate = [];
var arrVtab = [];
var arrTri = [];
for (intI = 0; intI < 16; intI += 1)
{
    arrRate.push(Math.floor(4096 / (1 + intI * intI)));
}
for (intI = 0; intI < 256; intI += 1)
{
    arrVtab.push(Math.floor((Math.floor(intI / 16) * ((intI % 16) + 1)) / 16));
}
for (intI = 0; intI < 64; intI += 1)
{
    arrTri.push((intI < 16) ? intI : ((intI < 48) ? 32 - intI : intI - 64));
}
words('tab_per', arrPer);
words('tab_sfq', arrSfq);
words('tab_rate', arrRate);
bytes('tab_vtab', arrVtab);
bytes('tab_tri', arrTri);
arrLines.push('tb_end:');
arrLines.push('#endasm');
arrLines.push('End Sub');
fs.writeFileSync(strOut, arrLines.join('\r\n') + '\r\n');
console.log('wrote ' + strOut + ' (' + arrLines.length + ' lines)');
