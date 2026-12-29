#pragma once
/* Speak&SID: a software C64 SID (6581) on the CPC. Registers at &FAC0-&FADF (write), present check &FBDE.
 * Ported from tools/sidrender.js of the CPC SID Player (a PC-side SID: three oscillators, ADSR as the
 * SID counts it, the state-variable filter, combined waves ANDed). Not bit-accurate, but it sounds like one.
 * (c) 2026 Cyborg Unicorn Pty Ltd */
#include <stdbool.h>
#include "types.h"

typedef struct SidVoice {
    double acc;                 /* 24 bit phase */
    u16    freq, pw;
    u8     ctrl, ad, sr;
    u32    lfsr;
    int    env, state, ec;      /* state 0 attack, 1 decay, 2 sustain, 3 release */
    bool   wrapped;
} SidVoice;

typedef struct Sid {
    bool     enabled;
    SidVoice v[3];
    u16      fc;
    u8       resfilt, modevol;
    double   lp, bp, hp, dcx, dcy;
    double   frac;
    float    mix;               /* output gain */
} Sid;

void sid_init(Sid *s);
void sid_set_enabled(Sid *s, bool on);
void sid_reset(Sid *s);
bool sid_io_read(Sid *s, u16 port, u8 *val);
bool sid_io_write(Sid *s, u16 port, u8 val);
/* Renders one mono sample at the host rate and adds it to dst[0] and dst[1]. */
void sid_render(Sid *s, s16 *dst, int sample_rate);
