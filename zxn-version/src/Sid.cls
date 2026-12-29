' Sid - the SID, in software: three voices (saw, triangle, pulse, noise and the pulse combinations, the SID's ADSR, a state variable filter with resonance)
' made as 8-bit samples at 15625 Hz into a 1K ring that the zxnDMA plays to the DAC (port #DF). It reads the registers the player puts in
' Chips.Rs, as the SID has them, and runs 300 times a second from the player's event (nx_tick: Player.Engine's pl_event calls it).
' Machine code made by tools/gen_sid_cls.mjs from tools/nxsid.asm: do not edit by hand. The tests: tools/test_nxsid.py.
' Cyborg Synthesizer for the ZX Spectrum Next. © 2026 Cyborg Unicorn Pty Ltd
Option Explicit

Dim spsv As Integer

' the machine code (Engine only holds it: it jumps over it when called) and its aligned places; Start makes the DMA play the ring
Public Sub Engine()
#asm
            jp sid_over
NXRS:       equ {Chips.Rs}
NXBT:       equ #C000                   ; the ULA's bitmap, which the tilemap covers: 3K of band tables (12 of 256), 1K for making them,
NXWK:       equ #CC00                   ;   then the DAC's ring (1K); #D400-#DFFF is free
NXRING:     equ #D000
NXVST:      ds 80
NXPL:       ds 256
; nxsid - the Cyborg Synthesizer's soft SID for the ZX Spectrum Next: three SID voices made as 8-bit samples
; at 15625 Hz into a 1K ring that the zxnDMA plays to the DAC (port #DF). It reads the SID register file the
; player fills (NXRS: the 25 registers, as the SID has them) and runs from the 300 Hz interrupt: nx_tick.
; (c) 2026 Cyborg Unicorn Pty Ltd
;
; Voice: a 24-bit phase stepped by F * 64 a sample (the SID's clock taken as 1 MHz: F = f * 2^24 / 1e6).
;  - saw and pulse are BAND-LIMITED: a table of 256 points for the saw, one per band of pitch, each holding only the harmonics that
;    fit under 7 kHz (12 tables, 1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48 and 64 harmonics, made at start from a sine table). The pulse is the
;    difference of two saws, PW apart. So nothing folds back below Nyquist as it did with the raw phase counter.
;  - triangle and noise as before (the triangle's harmonics fall off as 1/n^2; the noise has none to fold). The pulse+saw and pulse+triangle
;    combinations are the SID's AND of the gate and the wave.
; Every wave is an unsigned byte U with a known mean M. The sample is (U * K) >> 8 - (M * K) >> 8, K from the envelope (8 bits: 0 to 96),
; so the output is signed around 0 with NO DC (the old unsigned samples moved the DC with every note: a thump). The multiply is the
; Next's MUL D,E. The planes are signed; the ring gets plane + 128.
; The envelope is the SID's own ADSR stepped each tick (the rates in SID clocks, the exponential decay's divisors), applied as K
; (a multiply, not the old 16-level table: no steps).
; The filter: a state variable filter (Chamberlin) at the full 15625 Hz: low, band and high pass (any mix), cutoff (11 bits of the SID's
; register, up to about 2.4 kHz; above that no filter), resonance (the SID's 4 bits), routed per voice.
; Master volume ignored.
;
;
; This is the three voice version (one SID); ZXN+'s six voices are nxsid6.asm.
; The noise is clocked as the SID's is (its 16-bit step is F * 2^20 / the rate, one step a sample at most).
;
; Names the host gives: NXRS, NXVST (80 bytes), NXPL (256 bytes: plane 0 at 0, plane 1 at 120), NXRINGP (the ring's page, a byte),
; NXBT (the band tables, 3K, aligned), NXWK (1K of work, aligned: the sine table), NXRING (the ring's address, 1024),
; NXSAVEAF (the interrupt's scratch).
NX_NV: equ 3                   ; voices
NX_LEAD: equ 256                 ; samples kept ahead of the DMA
NX_MAXN: equ 62                  ; most made in one tick (a tick plays 52: more would make a late tick later still)
NX_KMAX: equ 96                  ; the loudest K of the band-limited waves (their swing is about 198)
NX_PRE: equ 56                  ; the DMA's prescaler: 875 kHz / 56 = 15625 Hz
NX_FCK: equ 153                 ; the filter's cutoff: 0.6 of the register's 11 bits
NX_PMID: equ 110                 ; the pulse's middle: it is half the difference of its two saws round this (so its K is doubled)
NX_KMAXT: equ 75                  ; the triangle, noise and the triangle combination (swing 255)

V_PH: equ 0                       ; 3 bytes
V_NS: equ 3                       ; 2: the noise LFSR
V_ENV: equ 5
V_STG: equ 6                       ; 0 idle, 1 attack, 2 decay, 3 sustain, 4 release
V_ACC: equ 7                       ; the envelope's fraction
V_GATE: equ 8
V_NACC: equ 9                       ; 2
V_LVLP: equ 11                      ; (free)
V_RT: equ 12                      ; 1: this voice goes through the filter
C_WP: equ NX_NV * 16                      ; 2: where the next sample goes (an address in the ring)
C_LP: equ NX_NV * 16 + 2                      ; 2: the filter's low pass state (x 16)
C_BP: equ NX_NV * 16 + 4                      ; 2: its band pass state
C_F: equ NX_NV * 16 + 6                      ; the cutoff coefficient (0 = no filter)
C_Q: equ NX_NV * 16 + 7                      ; the damping x 128
C_N: equ NX_NV * 16 + 11                      ; samples this tick

; ---- nx_init: the state, the ring and the tables cleared / made, the DMA on
@nx_init:
            ld      hl, NXVST
            ld      de, NXVST + 1
            ld      bc, NX_NV * 16 + 31
            ld      (hl), 0
            ldir
            ld      hl, NXRING
            ld      de, NXRING + 1
            ld      bc, 1023
            ld      (hl), 128               ; silence is the middle
            ldir
            ld      hl, #ACE1
            ld      (NXVST + V_NS), hl
            ld      (NXVST + 16 + V_NS), hl
            ld      (NXVST + 32 + V_NS), hl
            ld      hl, NXRING
            ld      (NXVST + C_WP), hl
            ld      (nx_dma + 2), hl
            call    nx_gen                  ; the sine table and the band tables
            ; the DMA: the ring to the DAC, 875 kHz / 56 = 15625 Hz, round and round (auto restart)
            ld      hl, nx_dma
            ld      b, nx_dma_end - nx_dma
            ld      c, #6B
            otir
            ret
@nx_dma:     db      #83
            db      #7D
            dw      0, 1024
            db      #54, #02
            db      #68, #22, NX_PRE
            db      #CD
            dw      #00DF
            db      #A2
            db      #CF
            db      #BB, #18
            db      #87
@nx_dma_end:

; ---- nx_gen: the band tables. NXWK = the sine table (256 signed bytes, 127 sin), then for every point i of the 256:
;      acc = sum over h = 1..64 of sin(h * i) * W[h] (W = 127 / h); when h is a table's harmonic count the table's byte i = 128 - ((acc + 128) >> 8)
nx_gen:     ld      hl, nx_sin
            ld      de, NXWK
            ld      bc, 256
            ldir
            xor     a
            ld      (nx_gi), a
ng_i:       ld      hl, 0
            ld      (nx_ga), hl
            xor     a
            ld      (nx_gx), a
            ld      (nx_gk), a              ; the next boundary
            inc     a
            ld      (nx_gh), a              ; h
ng_h:       ld      a, (nx_gx)
            ld      c, a
            ld      a, (nx_gi)
            add     a, c
            ld      (nx_gx), a              ; the sine index = h * i mod 256
            ld      l, a
            ld      h, NXWK / 256
            ld      e, (hl)                 ; the sine, signed
            ld      a, e
            add     a, a
            sbc     a, a
            ld      d, a                    ; DE = the sine, 16 bits
            ld      a, (nx_gh)
            dec     a
            ld      l, a
            ld      h, 0
            ld      bc, nx_w
            add     hl, bc
            ld      c, (hl)                 ; C = the weight (1..127)
            ld      hl, 0                   ; HL = sine * weight
            ld      b, 7
ng_m:       srl     c
            jr      nc, ng_n
            add     hl, de
ng_n:       sla     e
            rl      d
            djnz    ng_m
            ld      de, (nx_ga)
            add     hl, de
            ld      (nx_ga), hl
            ld      a, (nx_gk)
            ld      e, a
            ld      d, 0
            ld      hl, nx_hb
            add     hl, de
            ld      a, (nx_gh)
            cp      (hl)
            jr      nz, ng_nx
            ; a table is due: byte i = 128 - ((acc + 128) >> 8)
            ld      hl, nx_hp
            add     hl, de
            ld      d, (hl)                 ; its page
            ld      a, (nx_gi)
            ld      e, a                    ; DE = the address
            ld      hl, (nx_ga)
            push    de
            ld      de, 128
            add     hl, de
            pop     de
            ld      a, 128
            sub     h
            ld      (de), a
            ld      hl, nx_gk
            inc     (hl)
ng_nx:      ld      hl, nx_gh
            inc     (hl)
            ld      a, (hl)
            cp      65
            jp      nz, ng_h
            ld      hl, nx_gi
            inc     (hl)
            jp      nz, ng_i
            ret
nx_gi:      db      0
nx_gx:      db      0
nx_gk:      db      0
nx_ga:      dw      0
nx_gh:      db      0

; ---- nx_tick: one 300 Hz tick: the envelopes, then the samples the ring needs, mixed in
@nx_tick:
            ; ======== the envelopes
            ld      ix, NXVST
            ld      iy, NXRS
            ld      b, NX_NV
nt_v:       push    bc
            ld      a, (iy+4)               ; the control: the gate
            and     1
            ld      c, a
            ld      a, (ix+V_GATE)
            cp      c
            jr      z, nt_g
            ld      (ix+V_GATE), c
            ld      a, c
            or      a
            ld      a, 4
            jr      z, nt_gs
            ld      a, 1
nt_gs:      ld      (ix+V_STG), a
nt_g:       ld      a, (ix+V_STG)
            or      a
            jr      z, nt_lv
            cp      1
            jr      z, nt_att
            cp      2
            jr      z, nt_dec
            cp      3
            jr      z, nt_sus
            ; release: SR & 15
            ld      a, (iy+6)
            and     15
            call    nx_rate
            call    nx_expsh
            call    nx_down
            jr      nc, nt_lv
            xor     a
            ld      (ix+V_ENV), a
            ld      (ix+V_STG), a
            jr      nt_lv
nt_att:     ld      a, (iy+5)
            rrca
            rrca
            rrca
            rrca
            and     15
            call    nx_rate                 ; HL = the steps (8.8) this tick
            ld      a, (ix+V_ACC)
            add     a, l
            ld      (ix+V_ACC), a
            ld      a, h
            adc     a, 0
            jr      c, nt_ahi
            add     a, (ix+V_ENV)
            jr      nc, nt_aok
nt_ahi:     ld      a, 255
nt_aok:     ld      (ix+V_ENV), a
            cp      255
            jr      nz, nt_lv
            ld      (ix+V_STG), 2
            jr      nt_lv
nt_dec:     ld      a, (iy+5)
            and     15
            call    nx_rate
            call    nx_expsh
            call    nx_down                 ; env down, the carry set if it reached 0
            call    nx_sust                 ; A = the sustain level
            cp      (ix+V_ENV)
            jr      c, nt_lv                ; still above it
            ld      (ix+V_ENV), a
            ld      (ix+V_STG), 3
            jr      nt_lv
nt_sus:     call    nx_sust
            cp      (ix+V_ENV)
            jr      nc, nt_lv
            ld      (ix+V_ENV), a
nt_lv:      ld      de, 7
            add     iy, de
            ld      de, 16
            add     ix, de
            pop     bc
            dec     b
            jp      nz, nt_v
            ; ======== how many samples
            call    nx_dpos                 ; HL = the DMA's address in the ring
            ld      de, (NXVST + C_WP)
            ex      de, hl
            or      a
            sbc     hl, de                  ; HL = the write point - the DMA (mod 1024)
            ld      a, h
            and     3
            ld      h, a
            cp      2                       ; (the writer is never more than NX_LEAD + 2 ahead: half the ring or more is a DMA that has passed it)
            jr      c, nt_ok
            ld      hl, 64                  ; (the DMA got past what was made: start again a little ahead of it)
            add     hl, de
            res     2, h                    ; (the ring is 1K at a page with bit 2 clear)
            ld      (NXVST + C_WP), hl
            ld      hl, nx_rwc              ; (counts the times the DMA got ahead of the samples: a tick came too late)
            inc     (hl)
            ld      hl, 64
nt_ok:      ld      bc, NX_LEAD
            or      a
            sbc     hl, bc
            ret     nc                      ; enough ahead
            ld      a, l
            neg
            jr      z, nt_max
            cp      NX_MAXN
            jr      c, nt_n
nt_max:     ld      a, NX_MAXN
nt_n:       inc     a                       ; (an even number: the voice loops make two samples a round)
            and     #FE
            ld      (NXVST + C_N), a
            ; ======== the filter's settings: C_F (0 = none), C_Q, the three output masks
            ld      a, (nx_fr + 3)
            and     #70
            jr      z, nt_f0                ; no mode
            ld      a, (nx_rtd)
            and     NX_RTM
            jr      z, nt_f0                ; no voice routed
            ld      a, (nx_fr + 1)
            ld      l, a
            ld      h, 0
            add     hl, hl
            add     hl, hl
            add     hl, hl
            ld      a, (nx_fr)
            and     7
            or      l
            ld      l, a                    ; HL = the 11 bit cutoff
            ld      d, h
            ld      e, NX_FCK
nxm_0:    mul     d, e
            push    de
            ld      d, l
            ld      e, NX_FCK
nxm_1:    mul     d, e
            ld      e, d
            ld      d, 0
            pop     hl
            add     hl, de                  ; HL = cutoff * 153 / 256 (the 0.6 Hz of the SID's 5.8 Hz a step at fs / (2 pi))
            ld      a, h                    ; the coefficient 127 at most (twice it is 1.0 in the pair filter: about 1.2 kHz)
            or      a
            jr      nz, nt_fx
            ld      a, l
            add     a, 3
            jr      c, nt_fx
            cp      128
            jr      c, nt_fk
nt_fx:      ld      a, 127
nt_fk:      ld      (NXVST + C_F), a
            ld      a, (nx_fr + 2)          ; the resonance: q = 180 - 10 * RES (x 128: 1.4 down to 0.23)
            rrca
            rrca
            rrca
            rrca
            and     15
            ld      c, a
            add     a, a
            ld      b, a
            add     a, a
            add     a, a
            add     a, b
            ld      b, a
            ld      a, 180
            sub     b
            ld      (NXVST + C_Q), a
            ld      a, (nx_fr + 3)          ; the modes: the jump over a term of the output is patched in (or out)
            and     #10
            ld      hl, nm_s0
            call    nt_pat
            ld      a, (nx_fr + 3)
            and     #20
            ld      hl, nm_s1
            call    nt_pat
            ld      a, (nx_fr + 3)
            and     #40
            ld      hl, nm_s2
            call    nt_pat
            jr      nt_fset
nt_f0:      xor     a
            ld      (NXVST + C_F), a
            ld      h, a
            ld      l, a
            ld      (NXVST + C_LP), hl
            ld      (NXVST + C_BP), hl
nt_fset:    ld      a, (NXVST + C_F)
            or      a
            ld      c, a
            ld      a, (nx_rtd)
            jr      nz, nt_rt
            xor     a                       ; (no filter: nothing is routed)
nt_rt:      ld      b, a
            ld      hl, NXVST + V_RT
            ld      de, 16
            ld      a, NX_NV
nt_rl:      ex      af, af'
            xor     a
            srl     b
            jr      nc, nt_r1
            inc     a
nt_r1:      ld      (hl), a
            add     hl, de
            ex      af, af'
            dec     a
            jr      nz, nt_rl
            ; the two planes cleared (the unfiltered sum, the filtered sum)
            ld      hl, NXPL
            ld      de, NXPL + 1
            ld      a, (NXVST + C_N)
            ld      c, a
            ld      b, 0
            dec     bc
            ld      (hl), 0
            ldir
            ld      a, (NXVST + C_F)
            or      a
            jr      z, nt_nc                ; no filter: its plane is not used
            ld      hl, NXPL + 120
            ld      de, NXPL + 121
            ld      a, (NXVST + C_N)
            ld      c, a
            dec     c
            ld      (hl), b                 ; (B = 0 after the ldir)
            ldir
nt_nc:
            ; ======== the voices
            ld      ix, NXVST
            ld      iy, NXRS
            ld      b, NX_NV
nt_w:       push    bc
            call    nx_voice
            ld      de, 7
            add     iy, de
            ld      de, 16
            add     ix, de
            pop     bc
            dec     b
            jr      nz, nt_w
            ; ======== the mix
            call    nx_mix
            ret
nx_out:     dw      0
nx_fr: equ NXRS + 21
nx_rtd: equ NXRS + 23
NX_RTM: equ 7
; A (the mode's bit, zero if off), HL = the two bytes of the term's jump: a mode on = two NOPs, off = JR over the term
nt_pat:     jr      z, nt_po
            xor     a
            ld      (hl), a
            inc     hl
            ld      (hl), a
            ret
nt_po:      ld      (hl), #18
            inc     hl
            ld      (hl), 5
            ret

; HL = the steps this tick for the rate A (0-15), 8.8 fixed
nx_rate:    add     a, a
            ld      e, a
            ld      d, 0
            ld      hl, nx_rinc
            add     hl, de
            ld      a, (hl)
            inc     hl
            ld      h, (hl)
            ld      l, a
            ret
; HL = HL >> the exponential decay's shift for the envelope now (/1 from 93 up, /2 54, /4 26, /8 14, /16 6, /32)
nx_expsh:   ld      a, (ix+V_ENV)
            ld      b, 0
            cp      93
            jr      nc, nx_e9
            inc     b
            cp      54
            jr      nc, nx_e9
            inc     b
            cp      26
            jr      nc, nx_e9
            inc     b
            cp      14
            jr      nc, nx_e9
            inc     b
            cp      6
            jr      nc, nx_e9
            inc     b
nx_e9:      ld      a, b
            or      a
            ret     z
nx_e8:      srl     h
            rr      l
            djnz    nx_e8
            ret
; the envelope down by HL (8.8): the carry set if it reached 0
nx_down:    ld      a, (ix+V_ACC)
            add     a, l
            ld      (ix+V_ACC), a
            ld      a, h
            adc     a, 0
            jr      c, nx_dz
            ld      c, a
            ld      a, (ix+V_ENV)
            sub     c
            jr      c, nx_dz
            ld      (ix+V_ENV), a
            or      a
            ret     nz
            scf
            ret
nx_dz:      xor     a
            ld      (ix+V_ENV), a
            scf
            ret
; A = the sustain level, SR's top nibble x 17
nx_sust:    ld      a, (iy+6)
            and     #F0
            ld      c, a
            rrca
            rrca
            rrca
            rrca
            or      c
            ret

; HL = the DMA's address in the ring
nx_dpos:    ld      a, #A7
            out     (#6B), a
            in      a, (#6B)
            ld      l, a
            in      a, (#6B)
            ld      h, a
            ret

; ---- nx_voice: IX = the voice's state, IY = its registers, (nx_out) = where its samples go (one a sample): N samples
nx_voice:   ld      (nx_vs), ix
            ld      (nx_rsp), iy
            ld      hl, NXPL
            ld      a, (ix+V_RT)
            or      a
            jr      z, nv_pl
            ld      hl, NXPL + 120
nv_pl:      ld      (nx_out), hl
            ld      a, (ix+V_STG)
            or      a
            ret     z                       ; idle (the planes were cleared: nothing to add)
            ld      a, (ix+V_PH)
            ld      (nv_ph), a
            ld      a, (ix+V_PH+1)
            ld      (nv_ph+1), a
            ld      a, (ix+V_PH+2)
            ld      (nv_ph+2), a
            ; the step as a 24-bit number in C:HL: F * 64 (15625 Hz), F * 96 (10417 Hz)
            ld      l, (iy+0)
            ld      h, (iy+1)
            ld      c, 0
            ld      b, 6
nv_sh:      add     hl, hl
            rl      c
            djnz    nv_sh
            ld      (nx_inc), hl
            ld      a, c
            ld      (nx_inch), a
            ; the pulse width: PW (12 bits) x 16 as 16 bits (the gate of the combinations); its high byte is PWH (the pulse's second saw)
            ld      a, (iy+3)
            and     15
            ld      h, a
            ld      l, (iy+2)
            add     hl, hl
            add     hl, hl
            add     hl, hl
            add     hl, hl
            ld      a, l
            ld      (nx_pl0 + 1), a
            ld      (nx_pl1 + 1), a
            ld      (nx_pl2 + 1), a
            ld      (nx_pl3 + 1), a
            ld      a, h
            ld      (nx_ph0 + 1), a
            ld      (nx_ph1 + 1), a
            ld      (nx_ph2 + 1), a
            ld      (nx_ph3 + 1), a
            ld      (nx_pwh), a
            ld      (nx_pwh0 + 1), a
            ld      (nx_pwh1 + 1), a
            ; the band: the first table whose pitch limit is not below F
            ld      l, (iy+0)
            ld      h, (iy+1)
            ld      de, nx_bth
            ld      b, 0
nv_b1:      ld      a, (de)
            inc     de
            sub     l
            ld      a, (de)
            inc     de
            sbc     a, h
            jr      nc, nv_b2
            inc     b
            jr      nv_b1
nv_b2:      ld      hl, nx_bpg
            ld      c, b
            ld      b, 0
            add     hl, bc
            ld      a, (hl)                 ; the table's page
            ld      (nx_band), a
            ; the wave: its loop (HL), its loudest K (B) and how its mean is found (C)
            ld      a, (iy+4)
            bit     7, a
            jr      z, nv_w
            ld      l, (iy+0)               ; its step: F * 4 (15625 Hz), F * 6 (10417 Hz), 65535 at most
            ld      h, (iy+1)
            ld      a, h
            cp      #40
            jr      c, nv_ns
            ld      hl, 65535
            jr      nv_nt
nv_ns:      add     hl, hl
            add     hl, hl
nv_nt:      ld      (nx_inc), hl
            ld      b, NX_KMAXT             ; noise: mean 128
            ld      c, 0
            ld      hl, nv_noise
            jr      nv_wk
nv_w:       rrca
            rrca
            rrca
            rrca
            and     7
            add     a, a
            ld      e, a
            ld      d, 0
            ld      hl, nv_kt
            add     hl, de
            ld      b, (hl)
            inc     hl
            ld      c, (hl)
            ld      hl, nv_tab
            add     hl, de
            ld      a, (hl)
            inc     hl
            ld      h, (hl)
            ld      l, a
            or      h
            ret     z                       ; no wave
nv_wk:      ld      (nv_loop), hl
            ; the mean M (A)
            ld      a, c
            or      a
            ld      a, 128
            jr      z, nv_mk                ; 0: 128 (saw, triangle, noise)
            dec     c
            ld      a, NX_PMID
            jr      z, nv_mk                ; 1: the pulse: its middle
            ld      a, (nx_pwh)
            cpl
            ld      e, a                    ; E = 255 - PWH
            dec     c
            ld      a, e
            jr      nz, nv_m3
            ld      a, (nx_pwh)             ; 2: pulse and saw: (255 - PWH) * (128 + PWH * 99 / 256) / 256
            ld      d, a
            ld      e, 99
nxm_2:    mul     d, e
            ld      a, d
            add     a, 128
            ld      e, a
            ld      a, (nx_pwh)
            cpl
            ld      d, a
nxm_3:    mul     d, e
            ld      a, d
            jr      nv_mk
nv_m3:      ld      a, (nx_pwh)             ; 3: pulse and triangle: 127 - PWH^2 / 256 up to half the width, then (255 - PWH)^2 / 256
            bit     7, a
            jr      nz, nv_m4
            ld      d, a
            ld      e, a
nxm_4:    mul     d, e
            ld      a, 127
            sub     d
            jr      nv_mk
nv_m4:      cpl
            ld      d, a
            ld      e, a
nxm_5:    mul     d, e
            ld      a, d
nv_mk:      ld      c, a                    ; C = M
            ld      a, (ix+V_ENV)           ; K = ENV * KMAX / 256
            ld      d, a
            ld      e, b
nxm_6:    mul     d, e
            ld      a, d
            ld      (nx_k), a
            ld      e, c                    ; the bias = K * M / 256
nxm_7:    mul     d, e
            ld      a, d
            ld      (nx_bias0 + 1), a
            ld      (nx_bias1 + 1), a
            ld      (nx_bias2 + 1), a
            ld      (nx_bias3 + 1), a
            ld      (nx_bias4 + 1), a
            ld      (nx_bias5 + 1), a
            ld      (nx_bias6 + 1), a
            ld      (nx_bias7 + 1), a
            ld      (nx_bias8 + 1), a
            ld      (nx_bias9 + 1), a
            ld      (nx_bias10 + 1), a
            ld      hl, (nv_loop)
            ld      de, nv_back
            push    de
            jp      (hl)
nv_back:    ld      iy, (nx_rsp)
            ld      ix, (nx_vs)
            ld      a, (nv_ph)
            ld      (ix+V_PH), a
            ld      a, (nv_ph+1)
            ld      (ix+V_PH+1), a
            ld      a, (nv_ph+2)
            ld      (ix+V_PH+2), a
            ret
; the waves by the SID's bits 4-6: none, triangle, saw, saw+triangle (the saw), pulse, pulse+triangle, pulse+saw, all (pulse+saw)
nv_tab:     dw      0, nv_tri, nv_saw, nv_saw, nv_pul, nv_ptri, nv_psaw, nv_psaw
; the loudest K of each and how its mean is found (0 = 128, 1 = the pulse's middle, 2 = pulse and saw, 3 = pulse and triangle)
nv_kt:      db      0, 0, NX_KMAXT, 0, NX_KMAX, 0, NX_KMAX, 0, NX_KMAX * 2, 1, NX_KMAXT, 3, NX_KMAX, 2, NX_KMAX, 2
nv_loop:    dw      0
nx_vs:      dw      0
nx_rsp:     dw      0
nx_inc:     dw      0
nx_inch:    db      0
nx_k:       db      0
nx_pwh:     db      0
nx_band:    db      0
nv_ph:      db      0, 0, 0

nv_tri:
            ld      ix, (nv_ph)
            ld      a, (nv_ph+2)
            ld      b, a
            ld      de, (nx_inc)
            ld      a, (nx_inch)
            ld      c, a
            exx
            ld      hl, (nx_out)
            ld      a, (NXVST + C_N)
            srl     a
            ld      b, a
            ld      a, (nx_k)
            ld      c, a
            exx
            ld      a, (nx_band)
            ld      h, a
nv_tri_l:
            add     ix, de
            ld      a, b
            adc     a, c
            ld      b, a
            ld      a, b
            add     a, a
            ld      l, a
            sbc     a, a
            xor     l
            exx
            ld      d, a
            ld      e, c
nxm_8:    mul     d, e
            ld      a, d
nx_bias0:   sub     0
            add     a, (hl)
            ld      (hl), a
            inc     hl
            exx
            add     ix, de
            ld      a, b
            adc     a, c
            ld      b, a
            ld      a, b
            add     a, a
            ld      l, a
            sbc     a, a
            xor     l
            exx
            ld      d, a
            ld      e, c
nxm_9:    mul     d, e
            ld      a, d
nx_bias1:   sub     0
            add     a, (hl)
            ld      (hl), a
            inc     hl
            dec     b
            exx
            jp      nz, nv_tri_l
            ld      (nv_ph), ix
            ld      a, b
            ld      (nv_ph+2), a
            ret
nv_saw:
            ld      ix, (nv_ph)
            ld      a, (nv_ph+2)
            ld      b, a
            ld      de, (nx_inc)
            ld      a, (nx_inch)
            ld      c, a
            exx
            ld      hl, (nx_out)
            ld      a, (NXVST + C_N)
            srl     a
            ld      b, a
            ld      a, (nx_k)
            ld      c, a
            exx
            ld      a, (nx_band)
            ld      h, a
nv_saw_l:
            add     ix, de
            ld      a, b
            adc     a, c
            ld      b, a
            ld      l, b
            ld      a, (hl)
            exx
            ld      d, a
            ld      e, c
nxm_10:    mul     d, e
            ld      a, d
nx_bias2:   sub     0
            add     a, (hl)
            ld      (hl), a
            inc     hl
            exx
            add     ix, de
            ld      a, b
            adc     a, c
            ld      b, a
            ld      l, b
            ld      a, (hl)
            exx
            ld      d, a
            ld      e, c
nxm_11:    mul     d, e
            ld      a, d
nx_bias3:   sub     0
            add     a, (hl)
            ld      (hl), a
            inc     hl
            dec     b
            exx
            jp      nz, nv_saw_l
            ld      (nv_ph), ix
            ld      a, b
            ld      (nv_ph+2), a
            ret
nv_pul:
            ld      ix, (nv_ph)
            ld      a, (nv_ph+2)
            ld      b, a
            ld      de, (nx_inc)
            ld      a, (nx_inch)
            ld      c, a
            exx
            ld      hl, (nx_out)
            ld      a, (NXVST + C_N)
            srl     a
            ld      b, a
            ld      a, (nx_k)
            ld      c, a
            exx
            ld      a, (nx_band)
            ld      h, a
nv_pul_l:
            add     ix, de
            ld      a, b
            adc     a, c
            ld      b, a
            ld      a, b
nx_pwh0:  sub     0
            ld      l, a
            ld      a, (hl)
            ld      l, b
            sub     (hl)
            rra
            add     a, NX_PMID
            exx
            ld      d, a
            ld      e, c
nxm_12:    mul     d, e
            ld      a, d
nx_bias4:   sub     0
            add     a, (hl)
            ld      (hl), a
            inc     hl
            exx
            add     ix, de
            ld      a, b
            adc     a, c
            ld      b, a
            ld      a, b
nx_pwh1:  sub     0
            ld      l, a
            ld      a, (hl)
            ld      l, b
            sub     (hl)
            rra
            add     a, NX_PMID
            exx
            ld      d, a
            ld      e, c
nxm_13:    mul     d, e
            ld      a, d
nx_bias5:   sub     0
            add     a, (hl)
            ld      (hl), a
            inc     hl
            dec     b
            exx
            jp      nz, nv_pul_l
            ld      (nv_ph), ix
            ld      a, b
            ld      (nv_ph+2), a
            ret
nv_psaw:
            ld      ix, (nv_ph)
            ld      a, (nv_ph+2)
            ld      b, a
            ld      de, (nx_inc)
            ld      a, (nx_inch)
            ld      c, a
            exx
            ld      hl, (nx_out)
            ld      a, (NXVST + C_N)
            srl     a
            ld      b, a
            ld      a, (nx_k)
            ld      c, a
            exx
            ld      a, (nx_band)
            ld      h, a
nv_psaw_l:
            add     ix, de
            ld      a, b
            adc     a, c
            ld      b, a
            ld      a, ixh
nx_pl0:     sub     0
            ld      a, b
nx_ph0:     sbc     a, 0
            ccf
            sbc     a, a
            ld      l, b
            and     (hl)
            exx
            ld      d, a
            ld      e, c
nxm_14:    mul     d, e
            ld      a, d
nx_bias6:   sub     0
            add     a, (hl)
            ld      (hl), a
            inc     hl
            exx
            add     ix, de
            ld      a, b
            adc     a, c
            ld      b, a
            ld      a, ixh
nx_pl1:     sub     0
            ld      a, b
nx_ph1:     sbc     a, 0
            ccf
            sbc     a, a
            ld      l, b
            and     (hl)
            exx
            ld      d, a
            ld      e, c
nxm_15:    mul     d, e
            ld      a, d
nx_bias7:   sub     0
            add     a, (hl)
            ld      (hl), a
            inc     hl
            dec     b
            exx
            jp      nz, nv_psaw_l
            ld      (nv_ph), ix
            ld      a, b
            ld      (nv_ph+2), a
            ret
nv_ptri:
            ld      ix, (nv_ph)
            ld      a, (nv_ph+2)
            ld      b, a
            ld      de, (nx_inc)
            ld      a, (nx_inch)
            ld      c, a
            exx
            ld      hl, (nx_out)
            ld      a, (NXVST + C_N)
            srl     a
            ld      b, a
            ld      a, (nx_k)
            ld      c, a
            exx
            ld      a, (nx_band)
            ld      h, a
nv_ptri_l:
            add     ix, de
            ld      a, b
            adc     a, c
            ld      b, a
            ld      a, ixh
nx_pl2:     sub     0
            ld      a, b
nx_ph2:     sbc     a, 0
            ccf
            sbc     a, a
            ex      af, af'
            ld      a, b
            add     a, a
            ld      l, a
            sbc     a, a
            xor     l
            ld      l, a
            ex      af, af'
            and     l
            exx
            ld      d, a
            ld      e, c
nxm_16:    mul     d, e
            ld      a, d
nx_bias8:   sub     0
            add     a, (hl)
            ld      (hl), a
            inc     hl
            exx
            add     ix, de
            ld      a, b
            adc     a, c
            ld      b, a
            ld      a, ixh
nx_pl3:     sub     0
            ld      a, b
nx_ph3:     sbc     a, 0
            ccf
            sbc     a, a
            ex      af, af'
            ld      a, b
            add     a, a
            ld      l, a
            sbc     a, a
            xor     l
            ld      l, a
            ex      af, af'
            and     l
            exx
            ld      d, a
            ld      e, c
nxm_17:    mul     d, e
            ld      a, d
nx_bias9:   sub     0
            add     a, (hl)
            ld      (hl), a
            inc     hl
            dec     b
            exx
            jp      nz, nv_ptri_l
            ld      (nv_ph), ix
            ld      a, b
            ld      (nv_ph+2), a
            ret
nv_noise:
            ld      ix, (nx_vs)
            ld      c, (ix+V_NS)
            ld      b, (ix+V_NS+1)
            ld      e, (ix+V_NACC)
            ld      d, (ix+V_NACC+1)
            push    de
            ld      de, (nx_inc)
            pop     ix
            exx
            ld      hl, (nx_out)
            ld      a, (NXVST + C_N)
            ld      b, a
            ld      a, (nx_k)
            ld      c, a
            exx
nv_noise_l: add     ix, de
            jr      nc, nvn_k
            srl     b
            rr      c
            jr      nc, nvn_k
            ld      a, b
            xor     #B4
            ld      b, a
nvn_k:      ld      a, b
            exx
            ld      d, a
            ld      e, c
nxm_18:    mul     d, e
            ld      a, d
nx_bias10:   sub     0
            add     a, (hl)
            ld      (hl), a
            inc     hl
            dec     b
            exx
            jp      nz, nv_noise_l
            push    ix
            ld      ix, (nx_vs)
            ld      (ix+V_NS), c
            ld      (ix+V_NS+1), b
            pop     de
            ld      (ix+V_NACC), e
            ld      (ix+V_NACC+1), d
            ret


; ---- nx_mix: the unfiltered plane (NXPL) and the filtered plane (NXPL + 120), signed, into the ring (+ 128)
nx_mix:     ld      a, (NXVST + C_N)
            srl     a
            ld      b, a                    ; pairs of samples
            ld      hl, NXPL
            ld      de, (NXVST + C_WP)
            ld      a, (NXVST + C_F)
            or      a
            jr      nz, nm_f
            ld      c, #80
nm_l:       ld      a, (hl)                 ; no filter: the one plane
            xor     c
            ld      (de), a
            inc     hl
            inc     de
            res     2, d
            ld      a, (hl)
            xor     c
            ld      (de), a
            inc     hl
            inc     de
            res     2, d
            djnz    nm_l
            ld      (NXVST + C_WP), de
            ret
; the filter: one step of the state variable filter (lp += f bp; hp = x - lp - q bp; bp += f hp) for each pair of samples (the pair's sum in, twice
; the coefficient, the output halfway then whole): half the time of the full rate, and a cutoff up to about 1.2 kHz (2 f must stay under 1.0 for
; the filter to be stable). IY = the low pass, IX = the filtered plane; HL' = the unfiltered plane, DE' = the ring
nm_f:       add     a, a
            ld      (nm_f1 + 1), a          ; 2 f
            ld      (nm_f2 + 1), a
            ld      a, (NXVST + C_Q)
            ld      (nm_q1 + 1), a
            ld      a, b
            exx
            ld      b, a
            ld      ix, NXPL + 120
            ld      iy, (NXVST + C_LP)
nm_hl:      ld      a, (ix+0)
            xor     #80
            ld      l, a
            ld      a, (ix+1)
            xor     #80
            add     a, l
            ld      l, a
            ld      a, 0
            adc     a, #FF
            ld      h, a                    ; the pair's sum, signed
            add     hl, hl
            add     hl, hl
            add     hl, hl                  ; x = the sum * 8
            push    hl
            ld      de, (NXVST + C_BP)
nm_f1:      ld      c, 0
            ; f * bp
            ld      l, e                    ; HL = DE * C / 256 (DE signed, C unsigned), rounded down (MUL leaves the flags)
            ld      e, c
            ld      a, d
            add     a, a                    ; the carry: negative
nxm_19:    mul     d, e
            jr      nc, nb_p0
            ld      a, d
            sub     c
            ld      d, a
nb_p0:      ex      de, hl                  ; HL = the high part, E = the low byte
            ld      d, c
nxm_20:    mul     d, e
            ld      e, d
            ld      d, 0
            add     hl, de
            ex      de, hl
            add     iy, de                  ; the new low pass
            pop     hl
            ld      e, iyl
            ld      d, iyh
            or      a
            sbc     hl, de                  ; x - lp
            push    hl
            ld      de, (NXVST + C_BP)
nm_q1:      ld      c, 0
            ; q / 2 * bp
            ld      l, e                    ; HL = DE * C / 256 (DE signed, C unsigned), rounded down (MUL leaves the flags)
            ld      e, c
            ld      a, d
            add     a, a                    ; the carry: negative
nxm_21:    mul     d, e
            jr      nc, nb_p1
            ld      a, d
            sub     c
            ld      d, a
nb_p1:      ex      de, hl                  ; HL = the high part, E = the low byte
            ld      d, c
nxm_22:    mul     d, e
            ld      e, d
            ld      d, 0
            add     hl, de
            add     hl, hl                  ; q * bp
            ex      de, hl
            pop     hl
            or      a
            sbc     hl, de                  ; the high pass
            ld      (nx_hpv), hl
            ex      de, hl
nm_f2:      ld      c, 0
            ; f * hp
            ld      l, e                    ; HL = DE * C / 256 (DE signed, C unsigned), rounded down (MUL leaves the flags)
            ld      e, c
            ld      a, d
            add     a, a                    ; the carry: negative
nxm_23:    mul     d, e
            jr      nc, nb_p2
            ld      a, d
            sub     c
            ld      d, a
nb_p2:      ex      de, hl                  ; HL = the high part, E = the low byte
            ld      d, c
nxm_24:    mul     d, e
            ld      e, d
            ld      d, 0
            add     hl, de
            ld      de, (NXVST + C_BP)
            add     hl, de
            ld      (NXVST + C_BP), hl      ; the new band pass
            ; the output: the modes chosen (nm_s0-2 are patched each tick: nothing, or a jump over the term)
            ld      hl, 0
nm_s0:      jr      nm_t1
            ld      e, iyl
            ld      d, iyh
            add     hl, de
nm_t1:
nm_s1:      jr      nm_t2
            ld      de, (NXVST + C_BP)
            add     hl, de
nm_t2:
nm_s2:      jr      nm_t3
            ld      de, (nx_hpv)
            add     hl, de
nm_t3:      ld      a, h                    ; / 16, kept in -128..127, as an unsigned byte round 128
            add     a, 8
            cp      16
            jr      nc, nm_sat
            add     hl, hl
            add     hl, hl
            add     hl, hl
            add     hl, hl
            ld      a, h
            xor     #80
nm_c:       ld      c, a                    ; the new output
nm_yp:      ld      a, 128                  ; the one before: the first of the pair is their mean
            add     a, c
            rra
            xor     #80                     ; plus the unfiltered plane's, saturating, into the ring
            exx
            add     a, (hl)
            jp      po, nm_fp0
            rlca
            sbc     a, a
            xor     #80
nm_fp0:     xor     #80
            ld      (de), a
            inc     hl
            inc     de
            res     2, d
            exx
            ld      a, c
            ld      (nm_yp + 1), a
            xor     #80                     ; plus the unfiltered plane's, saturating, into the ring
            exx
            add     a, (hl)
            jp      po, nm_fp1
            rlca
            sbc     a, a
            xor     #80
nm_fp1:     xor     #80
            ld      (de), a
            inc     hl
            inc     de
            res     2, d
            exx
            inc     ix
            inc     ix
            dec     b
            jp      nz, nm_hl
            ld      (NXVST + C_LP), iy
            exx
            ld      (NXVST + C_WP), de
            ret
nm_sat:     ld      a, h                    ; past the end: 255, or 0 when it is negative
            add     a, a
            sbc     a, a
            cpl
            jr      nm_c
nx_rwc:     db      0,0
nx_hpv:     dw      0
nx_rinc:    dw      65535, 26666, 13544, 8982, 5727, 3878, 3196, 2726, 2176, 873, 436, 272, 218, 72, 43, 27
nx_bth:     dw      1835, 2446, 3670, 4893, 7340, 9786, 14680, 19573, 29360, 39146, 58720, 65535
nx_bpg:     db      high NXBT + 0, high NXBT + 1, high NXBT + 2, high NXBT + 3, high NXBT + 4, high NXBT + 5, high NXBT + 6, high NXBT + 7, high NXBT + 8, high NXBT + 9, high NXBT + 10, high NXBT + 11
nx_hb:      db      1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64, 255
nx_hp:      db      high NXBT + 11, high NXBT + 10, high NXBT + 9, high NXBT + 8, high NXBT + 7, high NXBT + 6, high NXBT + 5, high NXBT + 4, high NXBT + 3, high NXBT + 2, high NXBT + 1, high NXBT + 0
nx_w:
            db      127, 64, 42, 32, 25, 21, 18, 16, 14, 13, 12, 11, 10, 9, 8, 8
            db      7, 7, 7, 6, 6, 6, 6, 5, 5, 5, 5, 5, 4, 4, 4, 4
            db      4, 4, 4, 4, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3
            db      3, 3, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2
nx_sin:
            db      0, 3, 6, 9, 12, 16, 19, 22, 25, 28, 31, 34, 37, 40, 43, 46
            db      49, 51, 54, 57, 60, 63, 65, 68, 71, 73, 76, 78, 81, 83, 85, 88
            db      90, 92, 94, 96, 98, 100, 102, 104, 106, 107, 109, 111, 112, 113, 115, 116
            db      117, 118, 120, 121, 122, 122, 123, 124, 125, 125, 126, 126, 126, 127, 127, 127
            db      127, 127, 127, 127, 126, 126, 126, 125, 125, 124, 123, 122, 122, 121, 120, 118
            db      117, 116, 115, 113, 112, 111, 109, 107, 106, 104, 102, 100, 98, 96, 94, 92
            db      90, 88, 85, 83, 81, 78, 76, 73, 71, 68, 65, 63, 60, 57, 54, 51
            db      49, 46, 43, 40, 37, 34, 31, 28, 25, 22, 19, 16, 12, 9, 6, 3
            db      0, -3, -6, -9, -12, -16, -19, -22, -25, -28, -31, -34, -37, -40, -43, -46
            db      -49, -51, -54, -57, -60, -63, -65, -68, -71, -73, -76, -78, -81, -83, -85, -88
            db      -90, -92, -94, -96, -98, -100, -102, -104, -106, -107, -109, -111, -112, -113, -115, -116
            db      -117, -118, -120, -121, -122, -122, -123, -124, -125, -125, -126, -126, -126, -127, -127, -127
            db      -127, -127, -127, -127, -126, -126, -126, -125, -125, -124, -123, -122, -122, -121, -120, -118
            db      -117, -116, -115, -113, -112, -111, -109, -107, -106, -104, -102, -100, -98, -96, -94, -92
            db      -90, -88, -85, -83, -81, -78, -76, -73, -71, -68, -65, -63, -60, -57, -54, -51
            db      -49, -46, -43, -40, -37, -34, -31, -28, -25, -22, -19, -16, -12, -9, -6, -3


sid_over:
#endasm
End Sub

' the ring and the tables made, the DMA playing them
Public Sub Start()
    Engine
#asm
            ld ({spsv}), sp
            ld sp, (ntc_csp)
            call nx_init
            ld sp, ({spsv})
#endasm
End Sub
