' Embed - copies the first song from the NEX file's Next bank 22 (Option SaveNex "EMBSONG.BIN", 22) into the Song arrays. Made by tools/gen_embed.mjs: do not edit by hand.
' Cyborg Synthesizer for the ZX Spectrum Next. © 2026 Cyborg Unicorn Pty Ltd
Option Explicit
Public Const NPATS = 16      ' the patterns that are in the NEX file

Public Sub Load()
#asm
            di
            ld hl, em_tab
            ld de, {Song.Hdr}
em_l:       ld bc, #243B
            ld a, #56               ; slot 6 (#C000) shows an 8K page of the bank
            out (c), a
            inc b
            ld a, (hl)              ; the page, 255 = end
            inc hl
            cp 255
            jr z, em_d
            out (c), a
            ld c, (hl)
            inc hl
            ld b, (hl)
            inc hl
            push hl
            ld hl, #C000
            ldir
            pop hl
            jr em_l
em_d:       ld a, 10                ; slot 6 back to page 10 (bank 5's first half)
            out (c), a
            jr em_e
em_tab:
            db 44
            dw 352
            db 255
em_e:
#endasm
End Sub
