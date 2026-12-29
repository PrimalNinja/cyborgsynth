; ayreplay.asm - a test: replays, frame by frame (50 Hz), the AY register writes that Cyborg Synthesizer's player made for NEONRAIN.CYS
; (recorded by tools/zxsynth_run.py --log, 2 s to 20 s of the song), with a plain game-style loop: one interrupt a frame, the writes for that
; frame, nothing else (no soft SID, no event slices, no NTC). If this sounds right, the register stream is fine and the fault is in the
; program's timing or its SID; if it sounds as bad, the stream (the song and instruments) is the fault.
; (c) 2026 Cyborg Unicorn Pty Ltd
            DEVICE ZXSPECTRUMNEXT
            ORG $8000
start:      di
            ld sp, $FC00
            ld bc, $243B
            ld a, 8
            out (c), a
            inc b
            in a, (c)
            or %00000010                ; TurboSound on
            IFDEF VDAC
            or %00001000                ; the DACs on (as Cyborg Synthesizer does)
            ENDIF
            out (c), a
            IFDEF V28
            ld bc, $243B
            ld a, 7
            out (c), a
            inc b
            ld a, 3                     ; 28 MHz (as Cyborg Synthesizer does)
            out (c), a
            ENDIF
            IFDEF VDAC
            ; a ring of 1024 x 128 (silence) at $D000, played to the DAC (port $DF) by the zxnDMA at 15625 Hz round and round: what Cyborg
            ; Synthesizer's soft SID does with no voice playing
            ld hl, $D000
            ld de, $D001
            ld bc, 1023
            ld (hl), 128
            ldir
            ld hl, dmaprog
            ld b, dmaprog_end - dmaprog
            ld c, $6B
            otir
            ENDIF
            ; the chips silent
            ld e, $FF
sil_chip:   ld bc, $FFFD
            ld a, e
            out (c), a
            ld d, 0
sil_reg:    ld bc, $FFFD
            ld a, d
            out (c), a
            ld bc, $BFFD
            xor a
            cp d
            ld a, 0
            jr nz, sil_v
sil_v:      ld a, d
            cp 7
            ld a, 0
            jr nz, sil_w
            ld a, $3F
sil_w:      out (c), a
            inc d
            ld a, d
            cp 14
            jr nz, sil_reg
            dec e
            ld a, e
            cp $FC
            jr nz, sil_chip
            ; IM2 vector table at $FE00 (257 x $FD), the routine at $FDFD
            ld hl, $FE00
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
            IFDEF VLINE
            ; the clock as NTC does it: the ULA's frame interrupt off, the line interrupt on at line 0, moved on 52 lines each time (6 a
            ; frame of 312 lines, 300 a second); the frame's work on its 6th tick
            ld bc, $243B
            ld a, $23
            out (c), a
            inc b
            xor a
            out (c), a
            dec b
            ld a, $22
            out (c), a
            inc b
            ld a, %00000110
            out (c), a
            ENDIF
replay:     ld hl, data
            ei
frame:      xor a
            ld (flag), a
wait:       ld a, (flag)
            or a
            jr z, wait
            ld a, (hl)
            inc hl
            cp 255
            jr z, replay
            or a
            jr z, frame
            ld b, a
wr:         push bc
            ld bc, $FFFD
            ld a, (hl)
            inc hl
            out (c), a                  ; the chip
            ld a, (hl)
            inc hl
            out (c), a                  ; the register
            ld bc, $BFFD
            ld a, (hl)
            inc hl
            out (c), a                  ; the value
            pop bc
            djnz wr
            jr frame
            IFDEF VLINE
isr:        push af
            push bc
            push hl
            ld hl, (line)
            ld bc, 52
            add hl, bc
            ld bc, 312
            or a
            sbc hl, bc
            add hl, bc                  ; (hl - 312 < 0: keep)
            jr c, l_ok
            or a
            sbc hl, bc
l_ok:       ld (line), hl
            ld bc, $243B
            ld a, $23
            out (c), a
            inc b
            ld a, l
            out (c), a
            dec b
            ld a, $22
            out (c), a
            inc b
            ld a, h
            and 1
            or %00000110
            out (c), a
            ld a, (tick)
            inc a
            cp 6
            jr c, t_ok
            xor a
t_ok:       ld (tick), a
            cp 5
            jr nz, t_no
            ld a, 1
            ld (flag), a
t_no:       pop hl
            pop bc
            pop af
            ei
            reti
line:       dw 0
tick:       db 0
            ELSE
isr:        push af
            ld a, 1
            ld (flag), a
            pop af
            ei
            reti
            ENDIF
flag:       db 0
            IFDEF VDAC
dmaprog:    db $83, $7D
            dw $D000, 1024
            db $54, $02
            db $68, $22, 56
            db $CD
            dw $00DF
            db $A2, $CF, $BB, $18, $87
dmaprog_end:
            ENDIF
data:       INCBIN "../build/ayreplay.bin"
            SAVENEX OPEN OUTNEX, start, $FC00
            SAVENEX CORE 3, 0, 0
            SAVENEX CFG 0
            SAVENEX AUTO
            SAVENEX CLOSE
