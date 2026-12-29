; nxsid6 - the soft SID of the ZXN+ version: six SID voices (two SIDs) made as 8-bit samples at 14113 Hz and played at 28226 Hz: a sample between
; every two is their mean, so the DAC's steps are out of hearing. A 1K ring that the zxnDMA plays to the DAC (port #DF). It reads the SID
; register file the player fills (NXRS; the second SID's 32 bytes on) and runs from the 300 Hz interrupt: nx_tick. No filter.
; (c) 2026 Cyborg Unicorn Pty Ltd
;
; Saw, pulse and triangle are read ready made: for each of the 12 band-limited saws (nx_gen, as in nxsid.asm) and the triangle there are 64 copies
; of its 256 points, one for each level of the envelope: 26 pages of 8K (NX_PG on), two a wave, 32 levels a page. The voice's page is shown at
; #E000 (MMU slot 7) while it is made. So a sample is a phase step, a read and an add: no multiply. The pulse is the difference of two saws PW apart.
; Noise and the combined waves (pulse and saw, pulse and triangle) are made as in nxsid.asm, with MUL.
; The SID's waves pulse+saw and all three together are a TB-303's here: a saw and a square through a resonant low pass, ready made at 32
; cutoffs and 8 levels (tools/gen_acid.mjs, nx_acid: pages 80-95). The pulse width's top 5 bits are the cutoff knob; an envelope of their own opens
; it at each gate and falls at the decay's rate, further for a louder (higher sustain) note: the accent. See nv_acid.
; The top 4 bits of the pulse width's high register, which a SID does not have, are the glide: 0 = none, 1 slow - 15 fast (nx_voice).
; The digidrum channel (nx_dig, dg_r): 8 bit samples in the 8K pages 18-31 (tools/make_kit.mjs), at any pitch and 16 volumes, added after the voices' mean.
; Voices 1-3 are summed in one plane and 4-6 in another (signed bytes, the levels of the three voice version: no overflow); the output is the mean
; of the two planes + 128.
;
; Names the host gives: NXRS, NXVST (128 bytes), NXRINGP, NXBT (the band tables, 3K, aligned), NXWK (1K, aligned: the sine table while the tables
; are made, then the planes), NXRING (the ring's address, 1024).
NX_NV       equ 6                   ; voices
NX_LEAD     equ 232                 ; samples kept ahead of the DMA (16.4 ms), two bytes of the ring each
NX_MAXN     equ 60                  ; most made in one tick (a tick plays 47)
NX_KMAX     equ 96                  ; the loudest K of the band-limited waves (their swing is about 198)
NX_PRE      equ 31                  ; the DMA's prescaler: 875 kHz / 31 = 28226 Hz
NX_PG       equ 54                  ; the first 8K page of the ready made waves (54-79)
NX_APG      equ 80                  ; the 303 waves: their loudest saw and square (from the NEX, bank 40), then the 7 lower levels of each (82-95)
NX_DPG      equ 18                  ; the digidrums: the table of them is this page's first 64 bytes
NXDG        equ NXWK + 256          ; the digidrum's samples this tick
NXPL        equ NXWK                ; the planes: 128 bytes each
NX_PMID     equ 110                 ; the pulse's middle: it is half the difference of its two saws round this (so its K is doubled)
NX_KMAXT    equ 75                  ; the triangle, noise and the triangle combination (swing 255)

V_PH    equ 0                       ; 3 bytes
V_NS    equ 3                       ; 2: the noise LFSR
V_ENV   equ 5
V_STG   equ 6                       ; 0 idle, 1 attack, 2 decay, 3 sustain, 4 release
V_ACC   equ 7                       ; the envelope's fraction
V_GATE  equ 8
V_NACC  equ 9                       ; 2
V_LVLP  equ 11                      ; (free)
V_GF    equ 12                      ; 2: the pitch now, on its way to the register's (the glide)
V_FE    equ 14                      ; 2: the 303's filter envelope, 8.8
C_WP    equ NX_NV * 16              ; 2: where the next sample goes (an address in the ring)
C_PREV  equ NX_NV * 16 + 2          ; the last sample
C_N     equ NX_NV * 16 + 4          ; samples this tick

; ---- nx_init: the state, the ring and the tables cleared / made, the DMA on
nx_init:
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
            ld      (NXVST + 48 + V_NS), hl
            ld      (NXVST + 64 + V_NS), hl
            ld      (NXVST + 80 + V_NS), hl
            ld      hl, NXRING
            ld      (NXVST + C_WP), hl
            ld      (nx_dma + 2), hl
            call    nx_gen                  ; the sine table and the band tables
            call    nx_lev                  ; the waves at every level
            call    nx_acid                 ; the 303 waves' lower levels
            ld      a, 128
            ld      (NXVST + C_PREV), a
            ; the DMA: the ring to the DAC, round and round (auto restart)
            ld      hl, nx_dma
            ld      b, nx_dma_end - nx_dma
            ld      c, #6B
            otir
            ret
nx_dma:     db      #83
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
nx_dma_end:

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

; ---- nx_lev: the waves at every level. For each table (0-11 the saws, 12 the triangle), level k (0-63) and point: (U - 128) * K / 256, rounded,
; K = k * KMAX / 64
nx_lev:     ld      a, #57                  ; MMU slot 7
            call    nx_sel
            in      a, (c)
            push    af
            ld      hl, NXWK                ; the triangle as a 13th table, after the saws
nl_t:       ld      a, l
            add     a, a
            ld      e, a
            sbc     a, a
            xor     e
            ld      (hl), a
            inc     l
            jr      nz, nl_t
            xor     a
nl_p:       ld      (nl_pg), a              ; the page: 2 a table
            add     a, NX_PG
            ld      bc, #253B
            out     (c), a
            ld      a, (nl_pg)
            srl     a
            add     a, high NXBT
            ld      h, a                    ; H = the table
            ld      de, #E000               ; DE = where to
            ld      a, (nl_pg)
            rrca                            ; the odd page: levels 32-63
            rrca
            rrca
            and     32
nl_k:       ld      (nl_lv), a
            push    de
            ld      d, a
            ld      e, NX_KMAX
            ld      a, h
            cp      high NXWK
            jr      nz, nl_k1
            ld      e, NX_KMAXT
nl_k1:
nxm_0:    mul     d, e
            ld      a, e
            add     a, 32
            ld      e, a
            jr      nc, nl_k2
            inc     d
nl_k2:      ld      a, e
            rlca
            rlca
            and     3
            ld      e, a
            ld      a, d
            add     a, a
            add     a, a
            add     a, e
            ld      c, a
            pop     de
            ld      b, a                    ; the bias: 128 * K - 128 (the 128 rounds)
            srl     b
            ld      a, 0
            rra
            sub     128
            ld      (nl_bl + 1), a
            ld      a, b
            sbc     a, 0
            ld      (nl_bh + 1), a
            ld      l, 0
nl_i:       ld      b, (hl)
            push    de
            ld      d, b
            ld      e, c
nxm_1:    mul     d, e
            ld      a, e
nl_bl:      sub     0
            ld      a, d
nl_bh:      sbc     a, 0
            pop     de
            ld      (de), a
            inc     de
            inc     l
            jr      nz, nl_i
            ld      a, (nl_lv)
            inc     a
            ld      b, a
            and     31
            ld      a, b
            jr      nz, nl_k
            ld      a, (nl_pg)
            inc     a
            cp      26
            jr      nz, nl_p
            pop     af
            ld      bc, #253B
            out     (c), a
            jp      nx_uns
nl_pg:      db      0
nl_lv:      db      0
; ---- nx_acid: the 303 waves at the 7 lower levels, from the loudest: v * K / 256, rounded
nx_acid:    ld      a, #57
            call    nx_sel
            in      a, (c)
            push    af
            xor     a
na_l:       ld      (na_ix), a              ; 0-6 the saw's levels, 8-14 the square's
            and     7
            ld      e, a
            ld      d, 0
            ld      hl, nx_akt
            add     hl, de
            ld      a, (hl)
            ld      (na_k + 1), a
            srl     a
            ld      (na_b + 1), a
            ld      de, #E000
na_r:       push    de
            ld      a, (na_ix)              ; a row of the loudest to the work page
            rlca                            ; (bit 3: which wave)
            rlca
            rlca
            rlca
            rlca
            and     1
            add     a, NX_APG
            ld      bc, #253B
            out     (c), a
            ld      h, d
            ld      l, e
            ld      de, NXWK
            ld      bc, 256
            ldir
            ld      a, (na_ix)
            call    nx_apage
            ld      bc, #253B
            out     (c), a
            pop     de
            ld      hl, NXWK
na_i:       ld      a, (hl)
            xor     #80
            push    de
            ld      d, a
na_k:       ld      e, 0
nxm_2:    mul     d, e
            ld      a, e
            add     a, a                    ; (the carry rounds)
            ld      a, d
na_b:       sbc     a, 0
            inc     a
            pop     de
            ld      (de), a
            inc     de
            inc     l
            jr      nz, na_i
            ld      a, d
            or      e
            jr      nz, na_r                ; 32 rows: to #FFFF
            ld      a, (na_ix)
            inc     a
            cp      7
            jr      nz, na_n
            inc     a
na_n:       cp      15
            jr      nz, na_l
            pop     af
            ld      bc, #253B
            out     (c), a
            jp      nx_uns
na_ix:      db      0
nx_akt:     db      16, 40, 62, 86, 114, 150, 196
; the page of the level A & 7 of the wave A & 8
nx_apage:   ld      e, a
            ld      d, 0
            ld      hl, nx_apt
            add     hl, de
            ld      a, (hl)
            ret
nx_apt:     db      82, 83, 84, 85, 86, 87, 88, 80, 89, 90, 91, 92, 93, 94, 95, 81
; NextReg A selected, BC = the data port; and back to the one that was selected (nx_uns)
nx_sel:     ld      bc, #243B
            out     (c), a
            inc     b
            ret
nx_uns:     ld      bc, #243B
            ld      a, (ntc_zxsel)
            out     (c), a
            ret

; ---- nx_tick: one 300 Hz tick: the envelopes, then the samples the ring needs, mixed in
nx_tick:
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
            ld      (ix+V_FE+1), 255        ; the 303's filter opens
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
            ld      a, b
            cp      3
            jr      nz, nt_v2
            ld      de, 11                  ; the second SID's registers
            add     iy, de
nt_v2:      or      a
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
            ld      hl, 128                 ; (the DMA got past what was made: start again a little ahead of it)
            add     hl, de
            res     2, h                    ; (the ring is 1K at a page with bit 2 clear)
            res     0, l
            ld      (NXVST + C_WP), hl
            ld      hl, nx_rwc              ; (counts the times the DMA got ahead of the samples: a tick came too late)
            inc     (hl)
            ld      hl, 128
nt_ok:      srl     h                       ; two bytes a sample
            rr      l
            ld      bc, NX_LEAD
            or      a
            sbc     hl, bc
            ret     nc                      ; enough ahead
            ld      a, l
            neg
            jr      z, nt_max
            cp      NX_MAXN
            jr      c, nt_n
nt_max:     ld      a, NX_MAXN
nt_n:       add     a, 3                    ; (the voice loops make four samples a round)
            and     #FC
            ld      (NXVST + C_N), a
            ld      hl, NXPL                ; the two planes cleared, N samples of each (four a round)
            ld      de, NXPL + 128
            rrca
            rrca
            ld      b, a
            xor     a
nt_cl:      ld      (hl), a
            inc     l
            ld      (de), a
            inc     e
            ld      (hl), a
            inc     l
            ld      (de), a
            inc     e
            ld      (hl), a
            inc     l
            ld      (de), a
            inc     e
            ld      (hl), a
            inc     l
            ld      (de), a
            inc     e
            djnz    nt_cl
            ld      a, #57                  ; MMU slot 7: what is there, to put back (the main program copies patterns by way of it too)
            call    nx_sel
            in      a, (c)
            ld      (nx_mmu), a
            ; ======== the voices
            ld      ix, NXVST
            ld      iy, NXRS
            ld      b, NX_NV
nt_w:       push    bc
            ld      hl, NXPL                ; voices 1-3 in the first plane, 4-6 in the second
            ld      a, b
            cp      4
            jr      nc, nt_w1
            set     7, l
nt_w1:      ld      (nx_out), hl
            call    nx_voice
            ld      de, 7
            add     iy, de
            ld      de, 16
            add     ix, de
            pop     bc
            dec     b
            ld      a, b
            cp      3
            jr      nz, nt_w2
            ld      de, 11
            add     iy, de
nt_w2:      or      a
            jr      nz, nt_w
            ; ======== the digidrum
            ld      a, (dg_on)
            ld      (dg_m), a
            or      a
            call    nz, dg_r
            ; ======== the mix
            ld      a, (nx_mmu)
            ld      bc, #253B
            out     (c), a
            call    nx_uns
            jp      nx_mix
nx_out:     dw      0
nx_mmu:     db      0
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
            ld      a, (ix+V_STG)
            or      a
            ret     z                       ; idle (the planes were cleared: nothing to add)
            ld      a, (ix+V_PH)
            ld      (nv_ph), a
            ld      a, (ix+V_PH+1)
            ld      (nv_ph+1), a
            ld      a, (ix+V_PH+2)
            ld      (nv_ph+2), a
            ; the pitch: the register's, or on its way there: a (2 * glide + 1) / 256 part of what is left, a tick
            ld      l, (iy+0)
            ld      h, (iy+1)
            ld      a, (iy+3)
            and     #F0
            jr      z, ng_s
            rrca
            rrca
            rrca
            inc     a
            ld      c, a                    ; C = the part
            ld      e, (ix+V_GF)
            ld      d, (ix+V_GF+1)
            ld      a, d
            or      e
            jr      z, ng_s                 ; (the voice's first note)
            push    hl
            or      a
            sbc     hl, de                  ; HL = what is left
            jr      c, ng_dn
            call    ng_part
            jr      z, ng_t
            add     hl, de
            pop     de
            jr      ng_s
ng_dn:      add     hl, de                  ; downwards
            ex      de, hl
            or      a
            sbc     hl, de
            call    ng_part
            jr      z, ng_t
            ld      e, (ix+V_GF)
            ld      d, (ix+V_GF+1)
            ex      de, hl
            or      a
            sbc     hl, de
            pop     de
            jr      ng_s
ng_t:       pop     hl                      ; there
ng_s:       ld      (ix+V_GF), l
            ld      (ix+V_GF+1), h
            ld      (nx_f), hl
            ; the step as a 24-bit number in C:HL: F * 70.857 (#46DB / 256)
            ld      d, l                    ; FL * #DB, its high byte
            ld      e, #DB
nxm_3:    mul     d, e
            ld      c, d
            ld      d, h                    ; FH * #DB
            ld      e, #DB
nxm_4:    mul     d, e
            ld      a, e
            add     a, c
            ld      c, a
            jr      nc, nv_s1
            inc     d
nv_s1:      ld      b, d                    ; BC = (F * #DB) >> 8
            ld      d, l
            ld      e, #46
nxm_5:    mul     d, e
            ld      a, e
            add     a, c
            ld      l, a
            ld      a, d
            adc     a, b
            ld      c, a
            ld      a, 0
            adc     a, 0
            ld      b, a                    ; B:C:L so far
            ld      d, h
            ld      e, #46
nxm_6:    mul     d, e
            ld      a, e
            add     a, c
            ld      h, a
            ld      a, d
            adc     a, b
            ld      c, a
            ld      (nx_inc), hl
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
            ld      (nx_pwh2 + 1), a
            ld      (nx_pwh3 + 1), a
            ; the band: the first table whose pitch limit is not below F
            ld      hl, (nx_f)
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
            ld      hl, (nx_inc)            ; its step: a sixteenth of the phase's, 65535 at most
            ld      a, (nx_inch)
            cp      16
            jr      c, nv_ns
            ld      hl, 65535
            jr      nv_nt
nv_ns:      add     hl, hl                  ; (24 bits up 4, the top 16)
            rla
            add     hl, hl
            rla
            add     hl, hl
            rla
            add     hl, hl
            rla
            ld      l, h
            ld      h, a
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
            cp      6
            jp      z, nv_acid              ; pulse and saw (WAVE 3): the 303's saw
            cp      7
            jp      z, nv_acid              ; all three (WAVE 7): its square
            cp      5
            jr      nc, nv_wo               ; the combinations: as noise, with MUL
            or      a
            ret     z                       ; no wave
            cp      1
            jr      nz, nf_1
            ld      a, high NXBT + 12       ; the triangle's table
            ld      (nx_band), a
nf_1:       ld      hl, nf_saw
            cp      4                       ; (the triangle's A is not 4 either)
            jr      nz, nf_2
            ld      hl, nf_pul
nf_2:       ld      (nv_loop), hl
            jp      nf_go
nv_wo:      add     a, a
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
nxm_7:    mul     d, e
            ld      a, d
            add     a, 128
            ld      e, a
            ld      a, (nx_pwh)
            cpl
            ld      d, a
nxm_8:    mul     d, e
            ld      a, d
            jr      nv_mk
nv_m3:      ld      a, (nx_pwh)             ; 3: pulse and triangle: 127 - PWH^2 / 256 up to half the width, then (255 - PWH)^2 / 256
            bit     7, a
            jr      nz, nv_m4
            ld      d, a
            ld      e, a
nxm_9:    mul     d, e
            ld      a, 127
            sub     d
            jr      nv_mk
nv_m4:      cpl
            ld      d, a
            ld      e, a
nxm_10:    mul     d, e
            ld      a, d
nv_mk:      ld      c, a                    ; C = M
            ld      a, (ix+V_ENV)           ; K = ENV * KMAX / 256
            ld      d, a
            ld      e, b
nxm_11:    mul     d, e
            ld      a, d
            ld      (nx_k), a
            ld      e, c                    ; the bias = K * M / 256
nxm_12:    mul     d, e
            ld      a, d
            ld      (nx_bias0 + 1), a
            ld      (nx_bias1 + 1), a
            ld      (nx_bias2 + 1), a
            ld      (nx_bias3 + 1), a
            ld      (nx_bias4 + 1), a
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
nv_tab:     dw      0, 0, 0, 0, 0, nv_ptri, nv_psaw, nv_psaw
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
nx_f:       dw      0
nv_ph:      db      0, 0, 0

; ---- saw, triangle and pulse from the ready made waves. The page: NX_PG + the table * 2 + the level's bit 5; B = #E0 + the level's low 5 bits
; the 303: A = 6 the saw, 7 the square. The page is the level, the row (B) the cutoff
nv_acid:    and     1
            add     a, a
            add     a, a
            add     a, a
            ld      (nv_as + 1), a
            ld      hl, nf_saw
            ld      (nv_loop), hl
            ; its envelope: less a part of itself a tick, by the decay
            ld      a, (iy+5)
            and     15
            ld      e, a
            ld      d, 0
            ld      hl, nx_fdr
            add     hl, de
            ld      e, (hl)
            ld      d, (ix+V_FE+1)
nxm_13:    mul     d, e
            ld      l, (ix+V_FE)
            ld      h, (ix+V_FE+1)
            or      a
            sbc     hl, de
            ld      (ix+V_FE), l
            ld      (ix+V_FE+1), h
            ; the level: the sustain's (attack and release: the envelope's, when that is lower)
            ld      a, (iy+6)
            rrca
            rrca
            rrca
            rrca
            and     15
            ld      c, a                    ; C = the sustain
            ld      e, a
            ld      d, h
nxm_14:    mul     d, e
            ld      a, (ix+V_STG)
            and     3                       ; 1 attack, 4 release (0 here); 2, 3
            cp      2
            jr      nc, nv_a1
            ld      a, (ix+V_ENV)
            rrca
            rrca
            rrca
            rrca
            and     15
            cp      c
            jr      nc, nv_a1
            ld      c, a
nv_a1:      ld      a, (nx_pwh)             ; the cutoff: the knob and the envelope
            rrca
            rrca
            rrca
            and     31
            add     a, d
            ld      e, a
            ld      a, (nx_f + 1)           ; the highest for the note: past it its harmonics would fold
            ld      b, 31
            cp      10
            jr      c, nv_a2
            ld      b, 26
            cp      18
            jr      c, nv_a2
            ld      b, 21
            cp      34
            jr      c, nv_a2
            ld      b, 14
nv_a2:      ld      a, e
            cp      b
            jr      c, nv_a3
            ld      a, b
nv_a3:      add     a, #E0
            ld      b, a
            ld      a, c
            srl     a
nv_as:      or      0
            push    bc
            call    nx_apage
            ld      bc, #253B
            out     (c), a
            pop     bc
            jr      nf_g2
nx_fdr:     db      128, 80, 56, 40, 28, 20, 14, 10, 7, 5, 4, 3, 2, 2, 1, 1
; HL * C / 256: Z if that is nothing. Keeps DE
ng_part:    push    de
            ld      d, l
            ld      e, c
nxm_15:    mul     d, e
            ld      l, d
            ld      d, h
            ld      e, c
nxm_16:    mul     d, e
            ld      h, 0
            add     hl, de
            pop     de
            ld      a, h
            or      l
            ret
nf_go:      ld      a, (ix+V_ENV)
            rrca
            rrca
            and     63                      ; the level
            ld      c, a
            and     32
            add     a, #E0                  ; (carry: level 32 and up)
            sbc     a, a
            and     1
            ld      b, a
            ld      a, (nx_band)
            sub     high NXBT
            add     a, a
            add     a, b
            add     a, NX_PG
            push    bc
            ld      bc, #253B               ; (NextReg #57 is selected)
            out     (c), a
            pop     bc
            ld      a, c
            and     31
            add     a, #E0
            ld      b, a
nf_g2:      ld      a, (NXVST + C_N)        ; IYL = the rounds
            rrca
            rrca
            and     31
            ld      iyl, a
            ld      ix, (nv_ph + 1)         ; the phase and the step: their top 16 bits
            ld      de, (nx_inc + 1)
            ld      hl, (nv_loop)
            push    hl
            ld      hl, (nx_out)
            ret
; the phase after the N samples, all 24 bits of it: + N * the step
nf_end:     ld      a, (NXVST + C_N)
            ld      b, a
            ld      hl, (nx_inc)
            ld      d, l
            ld      e, b
nxm_17:    mul     d, e
            ld      a, (nv_ph)
            add     a, e
            ld      (nv_ph), a
            ld      a, d
            adc     a, 0
            ld      c, a
            ld      d, h
            ld      e, b
nxm_18:    mul     d, e
            ld      a, e
            add     a, c
            ld      e, a
            jr      nc, nf_e1
            inc     d
nf_e1:      ld      a, (nv_ph + 1)
            add     a, e
            ld      (nv_ph + 1), a
            ld      a, d
            adc     a, 0
            ld      c, a
            ld      a, (nx_inch)
            ld      d, a
            ld      e, b
nxm_19:    mul     d, e
            ld      a, e
            add     a, c
            ld      c, a
            ld      a, (nv_ph + 2)
            add     a, c
            ld      (nv_ph + 2), a
            jp      nv_back
nf_saw:
            add     ix, de
            ld      c, ixh
            ld      a, (bc)
            add     a, (hl)
            ld      (hl), a
            inc     l
            add     ix, de
            ld      c, ixh
            ld      a, (bc)
            add     a, (hl)
            ld      (hl), a
            inc     l
            add     ix, de
            ld      c, ixh
            ld      a, (bc)
            add     a, (hl)
            ld      (hl), a
            inc     l
            add     ix, de
            ld      c, ixh
            ld      a, (bc)
            add     a, (hl)
            ld      (hl), a
            inc     l

            dec     iyl
            jp      nz, nf_saw
            jp      nf_end
nf_pul:
            add     ix, de
            ld      a, ixh
nx_pwh0:  sub     0
            ld      c, a
            ld      a, (bc)
            add     a, (hl)
            ld      (hl), a
            ld      a, ixh                  ; less the wave there: the saw is odd, so - saw(p) = saw(- p)
            cpl
            ld      c, a
            ld      a, (bc)
            add     a, (hl)
            ld      (hl), a
            inc     l
            add     ix, de
            ld      a, ixh
nx_pwh1:  sub     0
            ld      c, a
            ld      a, (bc)
            add     a, (hl)
            ld      (hl), a
            ld      a, ixh                  ; less the wave there: the saw is odd, so - saw(p) = saw(- p)
            cpl
            ld      c, a
            ld      a, (bc)
            add     a, (hl)
            ld      (hl), a
            inc     l
            add     ix, de
            ld      a, ixh
nx_pwh2:  sub     0
            ld      c, a
            ld      a, (bc)
            add     a, (hl)
            ld      (hl), a
            ld      a, ixh                  ; less the wave there: the saw is odd, so - saw(p) = saw(- p)
            cpl
            ld      c, a
            ld      a, (bc)
            add     a, (hl)
            ld      (hl), a
            inc     l
            add     ix, de
            ld      a, ixh
nx_pwh3:  sub     0
            ld      c, a
            ld      a, (bc)
            add     a, (hl)
            ld      (hl), a
            ld      a, ixh                  ; less the wave there: the saw is odd, so - saw(p) = saw(- p)
            cpl
            ld      c, a
            ld      a, (bc)
            add     a, (hl)
            ld      (hl), a
            inc     l

            dec     iyl
            jp      nz, nf_pul
            jp      nf_end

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
nxm_20:    mul     d, e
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
nxm_21:    mul     d, e
            ld      a, d
nx_bias1:   sub     0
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
nxm_22:    mul     d, e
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
nxm_23:    mul     d, e
            ld      a, d
nx_bias3:   sub     0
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
nxm_24:    mul     d, e
            ld      a, d
nx_bias4:   sub     0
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


; ---- nx_dig: a digidrum: A = the sample 0-15, B = the note (49, C-4, is the pitch it was recorded at), C = the volume 0-15. Interrupts off
nx_dig:     add     a, a
            add     a, a
            ld      l, a
            ld      h, #E0
            ld      a, c                    ; the volume: K = 9 v (15: about three voices' height)
            add     a, a
            add     a, a
            add     a, a
            add     a, c
            ld      (dg_k), a
            push    bc
            push    hl
            ld      a, #57
            call    nx_sel
            in      a, (c)
            ld      e, a
            ld      a, (dg_kit)
            out     (c), a
            pop     hl
            ld      a, (hl)
            ld      (dg_pg), a
            inc     l
            ld      d, (hl)
            inc     l
            ld      a, (hl)
            ld      (dg_n), a
            ld      (dg_on), a              ; (0: there is no such sample)
            out     (c), e
            ld      e, 0
            ld      (dg_ad), de
            call    nx_uns
            pop     bc
            xor     a
            ld      (dg_fr), a
            ld      a, b                    ; the step: the semitone's, for the octave of C-4, then halved or doubled
            dec     a
            ld      b, -1
dg_o:       inc     b
            sub     12
            jr      nc, dg_o
            add     a, 12
            add     a, a
            ld      e, a
            ld      d, 0
            ld      hl, nx_dst
            add     hl, de
            ld      e, (hl)
            inc     hl
            ld      d, (hl)
            ld      a, b
            sub     4
            jr      z, dg_s
            jr      nc, dg_u
            neg
            ld      b, a
dg_h:       srl     d
            rr      e
            djnz    dg_h
            jr      dg_s
dg_u:       cp      2                       ; (two octaves up at most)
            jr      c, dg_u1
            ld      a, 1
dg_u1:      ld      b, a
dg_u2:      sla     e
            rl      d
            djnz    dg_u2
dg_s:       ld      (dg_st), de
            ret
nx_dst:     dw      256, 271, 287, 304, 323, 342, 362, 384, 406, 431, 456, 483
dg_kit:     db      NX_DPG              ; the page of the table: the built in kit, or 32, the song's own (Song.Kit)
dg_on:      db      0
dg_m:       db      0                       ; it sounds in this tick
dg_pg:      db      0
dg_ad:      dw      0
dg_fr:      db      0
dg_st:      dw      0
dg_n:       db      0                       ; the 256s left
dg_k:       db      0

; ---- nx_kput: a K of the song's own kit from the work page (NXWK) to the page A, address DE. The player's interrupts are off (Player.FileBegin)
nx_kput:    push    af
            push    de
            ld      a, #57
            call    nx_sel
            in      a, (c)
            pop     de
            ld      h, a
            pop     af
            out     (c), a
            ld      a, h
            ld      hl, NXWK
            push    bc
            ld      bc, 1024
            ldir
            pop     bc
            out     (c), a
            jp      nx_uns

; ---- dg_r: N samples of the digidrum into NXDG, signed: (U * K >> 8) - K / 2
dg_r:       ld      a, (dg_pg)
            ld      bc, #253B               ; (NextReg #57 is selected)
            out     (c), a
            ld      a, (dg_k)
            exx
            ld      c, a
            ld      hl, NXDG
            exx
            srl     a
            ld      (dg_b + 1), a
            ld      a, (NXVST + C_N)
            ld      iyl, a
            ld      hl, (dg_ad)
            ld      bc, (dg_st)
            ld      a, (dg_fr)
            ld      e, a
dg_l:       ld      a, (hl)
            exx
            ld      d, a
            ld      e, c
nxm_25:    mul     d, e
            ld      a, d
dg_b:       sub     0
            ld      (hl), a
            inc     l
            exx
            ld      a, e
            add     a, c
            ld      e, a
            ld      a, l
            adc     a, b
            ld      l, a
            jr      c, dg_w
dg_c:       dec     iyl
            jp      nz, dg_l
            ld      (dg_ad), hl
            ld      a, e
            ld      (dg_fr), a
            ret
dg_w:       inc     h                       ; the next 256
            jr      nz, dg_w1
            ld      h, #E0                  ; the next page
            push    bc
            ld      a, (dg_pg)
            inc     a
            ld      (dg_pg), a
            ld      bc, #253B
            out     (c), a
            pop     bc
dg_w1:      ld      a, (dg_n)
            dec     a
            ld      (dg_n), a
            jr      nz, dg_c
            ld      (dg_on), a              ; the end: silence for what is left of the tick
            ld      (dg_b + 1), a
            exx
            ld      c, a
            exx
            jr      dg_c

; ---- nx_mix: the mean of the two planes (+ 128) into the ring, each sample after the mean of it and the one before
nx_mix:     ld      a, (NXVST + C_N)
            ld      iyl, a
            ld      hl, NXPL
            ld      de, (NXVST + C_WP)
            ld      bc, (NXVST + C_PREV)    ; C = the one before
            ld      a, (dg_m)
            or      a
            jr      nz, nm_d
nm_l:       ld      a, (hl)
            xor     #80
            ld      b, a
            set     7, l
            ld      a, (hl)
            xor     #80
            res     7, l
            inc     l
            add     a, b
            rra
            ld      b, a                    ; this one
            add     a, c
            rra
            ld      (de), a
            inc     e
            ld      a, b
            ld      (de), a
            ld      c, a
            inc     de
            res     2, d
            dec     iyl
            jp      nz, nm_l
nm_e:       ld      (NXVST + C_WP), de
            ld      a, c
            ld      (NXVST + C_PREV), a
            ret
nm_d:       ld      a, (hl)
            xor     #80
            ld      b, a
            set     7, l
            ld      a, (hl)
            xor     #80
            res     7, l
            add     a, b
            rra
            xor     #80                     ; and the digidrum, held at the ends
            inc     h
            ld      b, (hl)
            dec     h
            inc     l
            add     a, b
            jp      pe, nm_o
nm_d1:      xor     #80
            ld      b, a
            add     a, c
            rra
            ld      (de), a
            inc     e
            ld      a, b
            ld      (de), a
            ld      c, a
            inc     de
            res     2, d
            dec     iyl
            jp      nz, nm_d
            jp      nm_e
nm_o:       ld      a, b
            add     a, a
            sbc     a, a
            xor     #7F
            jp      nm_d1
nx_rwc:     db      0,0
nx_rinc:    dw      65535, 26666, 13544, 8982, 5727, 3878, 3196, 2726, 2176, 873, 436, 272, 218, 72, 43, 27
nx_bth:     dw      1656, 2208, 3312, 4416, 6625, 8833, 13250, 17666, 26500, 35333, 53000, 65535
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

