/* Speak&SID: a software C64 SID (6581). See sid.h. (c) 2026 Cyborg Unicorn Pty Ltd */
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "sid.h"

#define SID_CLK 985248.0
static const int RATE[16] = { 9, 32, 63, 95, 149, 220, 267, 313, 392, 977, 1954, 3126, 3907, 11720, 19532, 31251 };

static int exp_div(int e) { return e > 93 ? 1 : e > 54 ? 2 : e > 26 ? 4 : e > 14 ? 8 : e > 6 ? 16 : 30; }

void sid_reset(Sid *s) {
    bool en = s->enabled;
    float mix = s->mix;
    memset(s, 0, sizeof *s);
    s->enabled = en;
    s->mix = mix;
    for (int i = 0; i < 3; i++) { s->v[i].lfsr = 0x7FFFF8; s->v[i].state = 3; }
}

void sid_init(Sid *s) {
    memset(s, 0, sizeof *s);
    s->mix = 1.0f;
    sid_reset(s);
}

void sid_set_enabled(Sid *s, bool on) { s->enabled = on; }

static void sid_write(Sid *s, int r, u8 v) {
    if (r < 21) {
        SidVoice *o = &s->v[r / 7];
        switch (r % 7) {
        case 0: o->freq = (o->freq & 0xFF00) | v; break;
        case 1: o->freq = (o->freq & 0x00FF) | (v << 8); break;
        case 2: o->pw = (o->pw & 0xF00) | v; break;
        case 3: o->pw = (o->pw & 0x0FF) | ((v & 15) << 8); break;
        case 4:
            if ((v & 1) && !(o->ctrl & 1)) { o->state = 0; o->ec = 0; }     /* gate on: attack */
            if (!(v & 1) && (o->ctrl & 1)) { o->state = 3; o->ec = 0; }     /* gate off: release */
            if (v & 8) { o->acc = 0; o->lfsr = 0x7FFFF8; }                  /* test */
            o->ctrl = v;
            break;
        case 5: o->ad = v; break;
        default: o->sr = v; break;
        }
    } else if (r == 21) s->fc = (s->fc & 0x7F8) | (v & 7);
    else if (r == 22) s->fc = (s->fc & 7) | (v << 3);
    else if (r == 23) s->resfilt = v;
    else if (r == 24) s->modevol = v;
}

bool sid_io_write(Sid *s, u16 port, u8 val) {
    if (!s->enabled) return false;
    if ((port >> 8) == 0xFA && (port & 0xE0) == 0xC0) { sid_write(s, port & 0x1F, val); return true; }
    if (port == 0xFBEE) return true;                    /* the card's control: nothing to model */
    return false;
}

bool sid_io_read(Sid *s, u16 port, u8 *val) {
    if (!s->enabled) return false;
    if (port == 0xFBDE) { *val = 0; return true; }      /* a SID answers (below 2) */
    return false;
}

static void env_step(SidVoice *o, int cyc) {
    int per;
    if (o->state == 0) per = RATE[o->ad >> 4];
    else if (o->state == 1) per = RATE[o->ad & 15] * exp_div(o->env);
    else if (o->state == 2) return;
    else per = RATE[o->sr & 15] * exp_div(o->env);
    o->ec += cyc;
    while (o->ec >= per) {
        o->ec -= per;
        if (o->state == 0) { if (++o->env >= 255) { o->env = 255; o->state = 1; } }
        else if (o->state == 1) {
            int sus = (o->sr >> 4) * 17;
            if (o->env > sus) o->env--;
            if (o->env <= sus) { o->env = sus; o->state = 2; return; }
            per = RATE[o->ad & 15] * exp_div(o->env);
        } else {
            if (o->env > 0) o->env--;
            per = RATE[o->sr & 15] * exp_div(o->env);
        }
    }
}

static int noise_out(u32 l) {
    return (((l >> 20) & 1) << 11) | (((l >> 18) & 1) << 10) | (((l >> 14) & 1) << 9) | (((l >> 11) & 1) << 8) |
           (((l >> 9) & 1) << 7) | (((l >> 5) & 1) << 6) | (((l >> 2) & 1) << 5) | ((l & 1) << 4);
}

static double cutoff_hz(int f) {            /* the 6581's cutoff, approximately: flat low, rising steeply */
    double x = f / 2047.0, t = x - 0.08;
    if (t < 0) t = 0;
    return 220.0 + 14000.0 * pow(t / 0.92, 1.9);
}

/* one output sample, cyc SID cycles long; the result is about -1..1 */
static double sid_sample(Sid *s, int cyc, int fs) {
    double out[3];
    int i;
    for (i = 0; i < 3; i++) {
        SidVoice *o = &s->v[i];
        if (o->ctrl & 8) { o->wrapped = false; continue; }
        double d = (double)o->freq * cyc, old = o->acc, nw = old + d;
        o->wrapped = nw >= 16777216.0;
        long clocks = (long)floor((nw + 524288.0) / 1048576.0) - (long)floor((old + 524288.0) / 1048576.0);
        for (long c = 0; c < clocks && c < 64; c++) {
            u32 b = ((o->lfsr >> 22) ^ (o->lfsr >> 17)) & 1;
            o->lfsr = ((o->lfsr << 1) | b) & 0x7FFFFF;
        }
        o->acc = fmod(nw, 16777216.0);
    }
    for (i = 0; i < 3; i++) {               /* hard sync: the voice before wrapped */
        SidVoice *o = &s->v[i], *src = &s->v[(i + 2) % 3];
        if ((o->ctrl & 2) && src->wrapped) o->acc = fmod((double)o->freq * cyc * 0.5, 16777216.0);
    }
    for (i = 0; i < 3; i++) {
        SidVoice *o = &s->v[i], *src = &s->v[(i + 2) % 3];
        env_step(o, cyc);
        int w = o->ctrl >> 4, wav = 0xFFF;
        bool any = false;
        u32 acc = (u32)o->acc;
        if (w & 1) {                        /* triangle (ring: the voice before's top bit) */
            int msb = (acc >> 23) & 1;
            if (o->ctrl & 4) msb ^= ((u32)src->acc >> 23) & 1;
            wav &= ((msb ? ~acc : acc) >> 11) & 0xFFF;
            any = true;
        }
        if (w & 2) { wav &= acc >> 12; any = true; }
        if (w & 4) { wav &= ((acc >> 12) >= o->pw || (o->ctrl & 8)) ? 0xFFF : 0; any = true; }
        if (w & 8) { wav &= noise_out(o->lfsr); any = true; }
        if (!any) wav = 0x800;
        out[i] = (wav - 0x800) / 2048.0 * (o->env / 255.0);
    }
    double fin = 0, dir = 0;
    for (i = 0; i < 3; i++) {
        if (s->resfilt & (1 << i)) fin += out[i];
        else if (!(i == 2 && (s->modevol & 0x80))) dir += out[i];
    }
    double f = cutoff_hz(s->fc), q = 0.707 + (s->resfilt >> 4) / 15.0 * 1.6;
    double w0 = 2.0 * sin(M_PI * f / (fs * 2.0)), fo = 0;
    for (int k = 0; k < 2; k++) {           /* 2x oversampled */
        double hp = fin - s->lp - s->bp / q;
        s->bp += w0 * hp;
        s->lp += w0 * s->bp;
        s->hp = hp;
    }
    if (s->modevol & 0x10) fo += s->lp;
    if (s->modevol & 0x20) fo += s->bp;
    if (s->modevol & 0x40) fo += s->hp;
    double mix = (dir + fo + 0.35) * (s->modevol & 15) / 15.0 * 0.33;
    double y = mix - s->dcx + 0.9977 * s->dcy;      /* the output's high pass (about 16 Hz) */
    s->dcx = mix;
    s->dcy = y;
    return y;
}

void sid_render(Sid *s, s16 *dst, int sample_rate) {
    if (!s->enabled) return;
    double cps = SID_CLK / sample_rate;
    int c = (int)floor(cps + s->frac);
    s->frac = cps + s->frac - c;
    double y = sid_sample(s, c, sample_rate) * 9000.0 * s->mix;
    {   /* SIDDUMP=path: the SID's own output, raw signed 16 bit mono at the host rate */
        static FILE *fd; static int init;
        if (!init) { const char *e = getenv("SIDDUMP"); init = 1; if (e) fd = fopen(e, "wb"); }
        if (fd) { s16 v = (s16)(y > 32767 ? 32767 : y < -32768 ? -32768 : y); fwrite(&v, 2, 1, fd); }
    }
    int l = dst[0] + (int)y, r = dst[1] + (int)y;
    if (l > 32767) l = 32767; else if (l < -32768) l = -32768;
    if (r > 32767) r = 32767; else if (r < -32768) r = -32768;
    dst[0] = (s16)l;
    dst[1] = (s16)r;
}
