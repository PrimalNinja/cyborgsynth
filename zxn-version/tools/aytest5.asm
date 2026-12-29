; aytest5.asm - NEON RAIN's AY part alone (build/ayreplay.bin, 18 s round and round) from the 50 Hz frame interrupt, with keys that take the drums
; (the third AY: kick, hat and snare, all noise) out or change them. No soft SID, DMA or DAC. A key starts the tune again.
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
            INCBIN "aytest5.scr"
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
            ld de, $2200
            call nrw                    ; the frame interrupt, no line interrupt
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
            and %11110111
            ld e, a
            ld d, 8
            call nrw
            ld a, (num)
            or a
            jp z, shown
            ld a, 3
            call speed
            ld hl, data
            ld (ptr), hl
            ld hl, $FE00                ; IM 2: 257 bytes of $FD, the routine at $FDFD
            ld de, $FE01
            ld bc, 256
            ld (hl), $FD
            ldir
            ld a, $C3
            ld ($FDFD), a
            ld hl, isr
            ld ($FDFE), hl
            ld a, $FE
            ld i, a
            im 2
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
            ld a, (num)
            or a
            jr z, keyup
            ei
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
; one frame of the tune: count, then chip, register, value
isr:        push af
            push bc
            push de
            push hl
            ld hl, (ptr)
is_0:       ld a, (hl)
            inc hl
            cp 255
            jr nz, is_1
            ld hl, data
            jr is_0
is_1:       or a
            jr z, is_x
            ld d, a
is_l:       ld a, (hl)                  ; the chip
            inc hl
            ld bc, $FFFD
            out (c), a
            ld e, a
            ld a, (hl)                  ; the register
            inc hl
            out (c), a
            ld b, a
            ld c, (hl)                  ; the value
            inc hl
            call change
            ld a, c
            ld bc, $BFFD
            out (c), a
            dec d
            jr nz, is_l
is_x:       ld (ptr), hl
            pop hl
            pop de
            pop bc
            pop af
            ei
            reti
; E the chip, B the register, C the value -> C as the key says
change:     ld a, b
            cp 8
            jr c, ch_n
            cp 11
            ret nc
            ld a, (num)                 ; a volume
            ld b, a
            ld a, e
            cp $FD
            jr z, ch_d
            ld a, b
            cp 2
            ret nz                      ; 2: the drums alone, the tones out
            ld c, 0
            ret
ch_d:       ld a, b
            cp 1
            jr nz, ch_q
            ld c, 0                     ; 1: the drums out
            ret
ch_q:       cp 5
            ret nz
            ld a, c                     ; 5: the drums 5 steps quieter
            sub 5
            jr nc, ch_s
            xor a
ch_s:       ld c, a
            ret
ch_n:       cp 6
            ret nz
            ld a, (num)
            cp 4
            ret c
            push hl                     ; 4 and 5: the noise period times 1.75, as the notes
            ld b, 0
            ld hl, noise
            add hl, bc
            ld c, (hl)
            pop hl
            ret
noise:      db 0, 2, 4, 5, 7, 9, 10, 12, 14, 16, 18, 19, 21, 23, 24, 26, 28, 30, 31, 31, 31, 31, 31, 31, 31, 31, 31, 31, 31, 31, 31, 31
ptr:        dw 0
num:        db 0
hexf:       INCBIN "aytest.hex"
data:       INCBIN "ayreplay.bin"
            ASSERT $ < $FD00
            SAVENEX OPEN "AYTEST5.NEX", start, $7F00
            SAVENEX CORE 3, 0, 0
            SAVENEX CFG 1
            SAVENEX AUTO
            SAVENEX CLOSE
