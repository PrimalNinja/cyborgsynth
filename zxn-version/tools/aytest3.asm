; aytest3.asm - one steady chord on ONE AY, and keys that change how the machine is set up: the clock, the YM / AY mode (NextReg 6), mono (NextReg 9),
; the tuning. The registers are written once; TurboSound, DMA, DAC and interrupts off.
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
            INCBIN "aytest3.scr"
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
            ld a, (num)
            or a
            jp z, shown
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
            ld a, (hl)                  ; the clock: 0 3.5 MHz, 3 28 MHz
            inc hl
            call speed
            ld a, 6
            call nrr
            and %11111100
            or (hl)                     ; 0 YM, 1 AY
            inc hl
            ld e, a
            ld d, 6
            call nrw
            ld a, 9
            call nrr
            and %00011111
            or (hl)                     ; #E0: the three chips mono
            inc hl
            ld e, a
            ld d, 9
            call nrw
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
            MACRO CHORD clk, mode, mono, p1, p2, p3, v2, v3
            db clk, mode, mono, 7, $38, 0, p1 & 255, 1, p1 / 256, 2, p2 & 255, 3, p2 / 256, 4, p3 & 255, 5, p3 / 256, 8, 12, 9, v2, 10, v3, $80
            ENDM
t1:         CHORD 3, 0, 0, 418, 332, 279, 12, 12
t2:         CHORD 0, 0, 0, 418, 332, 279, 12, 12
t3:         CHORD 3, 1, 0, 418, 332, 279, 12, 12
t4:         CHORD 3, 0, $E0, 418, 332, 279, 12, 12
t5:         CHORD 0, 1, $E0, 418, 332, 279, 12, 12
t6:         CHORD 0, 1, $E0, 418, 333, 278, 12, 12        ; the CPC's 239, 190, 159 at 1.75 MHz
t7:         CHORD 0, 1, $E0, 400, 320, 267, 12, 12        ; as near 4:5:6 as periods go: 5:4 exact, 3:2 within 2 cents
t8:         CHORD 0, 1, $E0, 420, 336, 280, 12, 12        ; 4:5:6 exactly: nothing can beat
t9:         CHORD 0, 1, $E0, 418, 332, 279, 12, 0         ; C and E alone
num:        db 0
hexf:       INCBIN "aytest.hex"
            SAVENEX OPEN "AYTEST3.NEX", start, $7F00
            SAVENEX CORE 3, 0, 0
            SAVENEX CFG 1
            SAVENEX AUTO
            SAVENEX CLOSE
