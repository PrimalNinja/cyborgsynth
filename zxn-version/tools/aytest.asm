; aytest.asm - which part of the machine set-up spoils a plain AY tone? One held tone, and keys 1 to 9 add what Cyborg Synthesizer does, one thing
; at a time (each key starts again from nothing and sets up everything to its number). The tone's registers are written once (from 8 on: 50 times a
; second, the same values). The NextRegs are read back from the machine and shown.
; (c) 2026 Cyborg Unicorn Pty Ltd
            DEVICE ZXSPECTRUMNEXT
NXRS        equ $7000
NXVST       equ $7100
NXPL        equ $7200
NXBT        equ $A800
NXWK        equ $B400
NXRING      equ $6000                   ; bank 5, as in the program
VECT        equ $7600
            ORG $4000
            INCBIN "aytest.scr"
            ORG $8000
start:      di
            ld sp, $7F00
            ld a, 3
            call speed
            ld hl, NXRS
            ld de, NXRS + 1
            ld bc, 31
            ld (hl), 0
            ldir
            ld a, 15
            ld (NXRS + 24), a
            call nx_init                ; (its tables; the DMA it starts is stopped by stage)
            ld hl, VECT
            ld b, 16
vfill:      ld (hl), low isr
            inc hl
            ld (hl), high isr
            inc hl
            djnz vfill
            ld a, 1
            jp stage
; ---- everything off, then on again up to the number in A
stage:      ld (num), a
            di
            im 1
            ld a, $83
            out ($6B), a                ; the DMA off
            ld de, $C000
            call nrw                    ; the interrupt's hardware mode off
            ld de, $2206
            call nrw                    ; the frame interrupt off, the line interrupt on (nothing takes it: di)
            xor a
            call speed
            ld a, 8                     ; TurboSound on for a moment: the three chips silent; then it and the DACs off
            call nrr
            or 2
            ld e, a
            ld d, 8
            call nrw
            call silence
            ld a, 8
            call nrr
            and %11110101
            ld e, a
            ld d, 8
            call nrw
            ld a, (num)
            or a
            jp z, shown
            cp 2
            jr c, st1
            ld a, 3
            call speed
st1:        ld a, (num)
            cp 3
            jr c, st3
            ld a, 8
            call nrr
            or 2
            ld e, a
            ld d, 8
            call nrw
st3:        ld a, (num)
            cp 4
            jr c, st4
            ld a, 8
            call nrr
            or 8
            ld e, a
            ld d, 8
            call nrw
st4:        call tone
            ld a, (num)
            cp 5
            jr c, st5
            ld hl, NXRING
            ld de, NXRING + 1
            ld bc, 1023
            ld (hl), 128
            ldir
            ld hl, nx_dma
            ld b, nx_dma_end - nx_dma
            ld c, $6B
            otir
st5:        ld a, (num)
            cp 9
            call z, disk
            ld a, (num)
            cp 6
            jr c, shown
            ld hl, 0
            ld (line), hl
            call setline
            ld a, high VECT
            ld i, a
            im 2
            ld de, $C402
            call nrw
            ld de, $C001
            call nrw
            ei
; ---- the registers read back and shown, the border = the number, then the keys
shown:      ld a, (num)
            and 7
            out ($FE), a
            ld hl, $5800                ; the chosen line bright yellow on blue
            ld de, $5801
            ld bc, 767
            ld (hl), $47
            ldir
            ld a, (num)
            or a
            jr z, show1
            inc a
            ld b, a                     ; line n + 1, 12 pixels each: its character rows
            xor a
sh_m:       add a, 12
            djnz sh_m
            add a, 4
            srl a
            srl a
            srl a
            ld l, a
            ld h, 0
            add hl, hl
            add hl, hl
            add hl, hl
            add hl, hl
            add hl, hl
            ld de, $5800
            add hl, de
            ld b, 64
sh_c:       ld (hl), $4E
            inc hl
            djnz sh_c
show1:      ld a, 6
            ld de, $5000 + 5 * 32 + 11
            call showreg
            ld a, 8
            ld de, $5000 + 5 * 32 + 16
            call showreg
            ld a, 9
            ld de, $5000 + 5 * 32 + 21
            call showreg
            ld a, 7
            ld de, $5000 + 5 * 32 + 26
            call showreg
keyup:      call keys
            jr nz, keyup
key:        call keys
            jr z, key
            dec a
            jp stage
; A = the key + 1 (1 = "0"), 0 = none
keys:       ld bc, $F7FE                ; 1 to 5
            in a, (c)
            cpl
            and 31
            jr z, k2
            ld b, 1
k1:         inc b
            srl a
            jr nc, k1
            ld a, b
            or a
            ret
k2:         ld bc, $EFFE                ; 0 9 8 7 6
            in a, (c)
            cpl
            and 31
            ret z
            ld b, 0
            srl a
            jr nc, k3
            ld a, 1
            or a
            ret
k3:         ld b, 11
k4:         dec b
            srl a
            jr nc, k4
            ld a, b
            or a
            ret
; NextReg D = E; A = NextReg A; with the interrupts as they are
nrw:        ld bc, $243B
            out (c), d
            inc b
            out (c), e
            ret
nrr:        ld bc, $243B
            out (c), a
            inc b
            in a, (c)
            ret
speed:      ld e, a
            ld d, 7
            jr nrw
; NextReg A in hex at DE
showreg:    di
            call nrr
            ld c, a
            ld a, (num)
            cp 6
            jr c, sr_1
            ei
sr_1:       ld a, c
            rrca
            rrca
            rrca
            rrca
            call digit
            ld a, c
digit:      and 15
            ld l, a
            ld h, 0
            add hl, hl
            add hl, hl
            add hl, hl
            push bc
            ld bc, hexf
            add hl, bc
            ld b, 8
            push de
dg_l:       ld a, (hl)
            ld (de), a
            inc hl
            inc d
            djnz dg_l
            pop de
            inc e
            pop bc
            ret
; the three chips: every register 0, the mixer off
silence:    ld e, $FF
si_c:       ld bc, $FFFD
            out (c), e
            ld d, 13
si_r:       ld b, $FF
            out (c), d
            ld b, $BF
            ld a, d
            cp 7
            ld a, 0
            jr nz, si_w
            ld a, $3F
si_w:       out (c), a
            dec d
            jp p, si_r
            dec e
            ld a, e
            cp $FC
            jr nz, si_c
            ret
; the tone: C-4 on the first AY; from 3 on, E-4 on the second and G-4 on the third
tone:       ld a, (num)
            cp 3
            ld hl, t_one
            ld b, 4
            jr c, tn_w
            ld hl, t_three
            ld b, 15
tn_w:       ld a, (hl)
            inc hl
            cp $FD
            jr nc, tn_s
            push bc
            ld bc, $FFFD
            out (c), a
            ld b, $BF
            ld a, (hl)
            inc hl
            out (c), a
            pop bc
            djnz tn_w
            ret
tn_s:       push bc
            ld bc, $FFFD
            out (c), a
            pop bc
            djnz tn_w
            ret
t_one:      db 0, 418 & 255, 1, 418 / 256, 7, $3E, 8, 12
t_three:    db $FF, 0, 418 & 255, 1, 418 / 256, 7, $3E, 8, 12
            db $FE, 0, 332 & 255, 1, 332 / 256, 7, $3E, 8, 12
            db $FD, 0, 279 & 255, 1, 279 / 256, 7, $3E, 8, 12
; one esxDOS call (F_GETCWD), the ROM in slots 0 and 1
disk:       ld de, $50FF
            call nrw
            ld de, $51FF
            call nrw
            ld de, $8E03
            call nrw
            ld a, '*'
            ld ix, $7400
            ld hl, $7400
            rst 8
            db $A8
            di
            ld de, $8E00
            jp nrw
; ---- 300 a second: the next line set, the soft SID from 7 on, the AYs from 8 on (every 6th)
isr:        push af
            push bc
            push de
            push hl
            push ix
            push iy
            exx
            ex af, af'
            push af
            push bc
            push de
            push hl
            ld hl, (line)
            ld de, 52
            add hl, de
            ld de, 312
            or a
            sbc hl, de
            jr nc, is_w
            add hl, de
is_w:       ld (line), hl
            call setline
            ld a, (num)
            cp 7
            call nc, nx_tick
            ld a, (num)
            cp 8
            jr c, is_x
            ld hl, count
            inc (hl)
            ld a, (hl)
            cp 6
            jr c, is_x
            ld (hl), 0
            call tone
is_x:       pop hl
            pop de
            pop bc
            pop af
            ex af, af'
            exx
            pop iy
            pop ix
            pop hl
            pop de
            pop bc
            pop af
            ei
            reti
setline:    ld d, $23
            ld e, l
            call nrw
            ld d, $22
            ld a, h
            and 1
            or 6
            ld e, a
            jp nrw
line:       dw 0
count:      db 0
num:        db 0
hexf:       INCBIN "aytest.hex"
            include "nxsid_full.asm"
            ASSERT $ < NXBT
            SAVENEX OPEN "AYTEST.NEX", start, $7F00
            SAVENEX CORE 3, 0, 0
            SAVENEX CFG 1
            SAVENEX AUTO
            SAVENEX CLOSE
