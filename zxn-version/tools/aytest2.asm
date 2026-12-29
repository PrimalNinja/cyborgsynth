; aytest2.asm - is it TurboSound? The same notes on one AY and on three, NextRegs read back. No DMA, no DAC, no interrupts. The registers are written once.
; Exact octaves (periods 836, 418, 209) can not beat; the chord C E G beats about 5 times a second on any chip, so compare 2 with 4.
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
            INCBIN "aytest2.scr"
            ORG $8000
start:      di
            ld sp, $7F00
            ld a, 3
            call speed
            ld a, 1
            jp stage
; ---- everything off, then on again up to the number in A
stage:      ld (num), a
            di
            im 1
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
            ld a, 3
            call speed
            ld a, (num)
            or a
            jr z, shown
            dec a
            add a, a
            ld l, a
            ld h, 0
            ld de, t_tab
            add hl, de
            ld a, (hl)
            inc hl
            ld h, (hl)
            ld l, a
            ld a, (hl)                  ; TurboSound: 2 on, 0 off
            inc hl
            push hl
            ld e, a
            ld a, 8
            call nrr
            or e
            ld e, a
            ld d, 8
            call nrw
            pop hl
            ld bc, $FFFD                ; (with it off the chip last chosen is the one that plays)
tn_w:       ld a, (hl)
            inc hl
            cp $80
            jr z, shown
            ld b, $FF
            out (c), a
            cp $80
            jr nc, tn_w                 ; a chip select: no value
            ld b, $BF
            ld a, (hl)
            inc hl
            out (c), a
            jr tn_w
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
t_tab:      dw t1, t2, t3, t4, t5, t6, t7, t8, t9
            MACRO CH r, p, v
            db r * 2, p & 255, r * 2 + 1, p / 256, 8 + r, v
            ENDM
t1:         db 2, $FF, 7, $3E
            CH 0, 418, 12
            db $80
t2:         db 0, 7, $38
            CH 0, 418, 12
            CH 1, 332, 12
            CH 2, 279, 12
            db $80
t3:         db 2, $FF, 7, $38
            CH 0, 418, 12
            CH 1, 332, 12
            CH 2, 279, 12
            db $80
t4:         db 2, $FF, 7, $3E
            CH 0, 418, 12
            db $FE, 7, $3E
            CH 0, 332, 12
            db $FD, 7, $3E
            CH 0, 279, 12
            db $80
t5:         db 2, $FF, 7, $3E
            CH 0, 418, 7
            db $FE, 7, $3E
            CH 0, 332, 7
            db $FD, 7, $3E
            CH 0, 279, 7
            db $80
t6:         db 0, 7, $38
            CH 0, 836, 12
            CH 1, 418, 12
            CH 2, 209, 12
            db $80
t7:         db 2, $FF, 7, $3E
            CH 0, 836, 12
            db $FE, 7, $3E
            CH 0, 418, 12
            db $FD, 7, $3E
            CH 0, 209, 12
            db $80
t8:         db 2, $FF, 7, $3E
            CH 0, 836, 7
            db $FE, 7, $3E
            CH 0, 418, 7
            db $FD, 7, $3E
            CH 0, 209, 7
            db $80
t9:         db 2, $DF, 7, $3E           ; the first AY left, the second both, the third right
            CH 0, 836, 12
            db $FE, 7, $3E
            CH 0, 418, 12
            db $BD, 7, $3E
            CH 0, 209, 12
            db $80
num:        db 0
hexf:       INCBIN "aytest.hex"
            SAVENEX OPEN "AYTEST2.NEX", start, $7F00
            SAVENEX CORE 3, 0, 0
            SAVENEX CFG 1
            SAVENEX AUTO
            SAVENEX CLOSE
