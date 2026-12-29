' Screen - the screen: text in any column and row with a plain or reversed look, the pattern cells and the bars.
' Cyborg Synthesizer for the Amstrad CPC (MODE 2: 80 columns, 25 rows). © 2026 Cyborg Unicorn Pty Ltd
'
' Written to the screen memory directly, as NTC's own text is, but with the reversed look and a bar
' control, and letting the interrupt (and the music) in between characters.
Option Explicit

Dim tx As Integer, ty As Integer, ta As Integer, tp As Integer, tm As Integer, scrp As Integer, spsave As Integer
Dim cn As Byte, cvv As Byte, sfsp As Integer
Dim cbuf(15) As Byte
Public Vt(11) As Byte            ' the song track shown in each slot of the pattern view (the Ui fills it from the chips found)
Public Xc(11) As Byte            ' the screen column of each slot
Public Nv As Integer             ' slots shown
Public Only As Integer            ' -1: Grid draws only the cells of the cursor's track (the rest are showing what they should)
Public Slice As Integer          ' -1: Grid stops after the row it is on when the song's row has moved, or 4 of the player's frames have gone by
Public Drawn As Integer          ' the rows the last Grid did
Dim fr0 As Byte, ro0 As Byte
Public Cmp As Integer            ' -1: cells 5 characters ("C-41F"), 0: 7 ("C-4 1 F")

' ink colours: the screen black, the pen bright green (the border black), set through the firmware's tables
' (SCR SET INK, SCR SET BORDER) so its own interrupt does not put the old colours back
Public Sub Colours()
#asm
            xor a
            ld b, 0
            ld c, 0
            ld iy, #BC32                ; SCR SET INK: pen 0 black
            ld ix, ci1
            jp ntc_fwcall
ci1:        ld a, 1
            ld b, 18
            ld c, 18
            ld iy, #BC32                ; SCR SET INK: pen 1 bright green
            ld ix, ci2
            jp ntc_fwcall
ci2:        ld b, 0
            ld c, 0
            ld iy, #BC38                ; SCR SET BORDER: black
            ld ix, ci3
            jp ntc_fwcall
ci3:
#endasm
End Sub

' Font: copies the CPC's own character matrices (the lower ROM at #3900, characters 32-126) into the font the
' text is drawn from (ntc_font). On cpcfw the firmware draws NTC's own text, so nothing else fills it. Call it once,
' before Mode (the copy runs from the screen memory, as NTC's cpcmin does: the program itself can sit under the lower ROM)
Public Sub Font()
#asm
            di
            ld hl, fcopy
            ld de, #C000
            ld bc, fcopy_end - fcopy
            ldir
            jp #C000
fcopy:      ld bc, #7F88                ; lower ROM on, upper ROM off
            out (c), c
            ld hl, #3900
            ld de, ntc_font
            ld bc, 95 * 8
            ldir
            ld bc, #7F8E                ; both ROMs off again
            out (c), c
            jp fdone
fcopy_end:
fdone:      ld ({ty}), ix               ; (NTC's own IX kept)
            ld ix, ntc_font             ; each glyph's 8 lines put in the order scr_fast draws them: 0 1 3 2 6 7 5 4
            ld de, 8
            ld b, 95
fg_o:       ld l, (ix+2)
            ld a, (ix+3)
            ld (ix+2), a
            ld (ix+3), l
            ld l, (ix+4)
            ld a, (ix+6)
            ld (ix+4), a
            ld a, (ix+5)
            ld (ix+6), a
            ld a, (ix+7)
            ld (ix+5), a
            ld (ix+7), l
            add ix, de
            djnz fg_o
            ld ix, ({ty})
#endasm
End Sub

' Text x, y, s, attr: s drawn from column x (0-79), row y (0-24); attr 0 plain, 1 reversed
Public Sub Text(ByVal x As Integer, ByVal y As Integer, ByVal s As String Max 80, ByVal attr As Integer)
    If x + Len(s) > 80 Then s = Left$(s, 80 - x)
    TextRaw x, y, s, attr
End Sub

Private Sub TextRaw(ByVal x As Integer, ByVal y As Integer, ByVal s As String Max 80, ByVal attr As Integer)
#asm
            pop hl
            ld a, (hl)
            ld ({tx}), a
            pop hl
            ld a, (hl)
            ld ({ty}), a
            pop hl
            ld ({tp}), hl
            pop hl
            ld a, (hl)
            ld ({ta}), a
            ld ({spsave}), sp
            ld sp, (ntc_csp)
            push ix                     ; (NTC's own)
            call scr_run
            di
            pop ix
            ld sp, ({spsave})
            jp tend
; draw the zero ended string at (tp), at column (tx), row (ty), reversed when (ta) is not 0
@scr_run:   ld a, ({ty})
            ld l, a
            ld h, 0
            add hl, hl
            add hl, hl
            add hl, hl
            add hl, hl
            ld d, h
            ld e, l
            add hl, hl
            add hl, hl
            add hl, de                  ; row * 80
            ld a, ({tx})
            ld e, a
            ld d, 0
            add hl, de
            ld de, #C000
            add hl, de
            ld ({scrp}), hl
            ld a, ({ta})
            or a
            jr z, sr_m
            ld a, 255
sr_m:       ld ({tm}), a
            jp scr_fast
tend:
#endasm
End Sub

Dim mw As Integer, mw2 As Integer, mi As Integer, mn As Integer
Dim mtab(15) As Byte             ' the bar length in pixels for each level 0-15 (MeterInit)
Dim mo(15) As Byte               ' the length each slot's bar is showing, 255 = the screen does not show it

' MeterInit w: the level meters (row 18, under each pattern track) are w characters wide
Public Sub MeterInit(ByVal w As Integer)
    Dim i As Integer
    mw = w
    For i = 0 To 15
        mtab(i) = i * w * 8 / 15
        mo(i) = 255
    Next
End Sub


' Meters: draws the level meter of every slot (Player.Amp of its track) - only the characters whose fill changed
Public Sub Meters()
#asm
            ld ({spsave}), sp
            ld sp, (ntc_csp)
            xor a
            ld ({mi}), a
mt_slot:    ld a, ({mi})
            ld e, a
            ld d, 0
            ld hl, {Vt}
            add hl, de
            ld l, (hl)                  ; the song track
            ld h, 0
            ld bc, {Player.Amp}
            add hl, bc
            ld a, (hl)
            and 15
            ld l, a
            ld h, 0
            ld bc, {mtab}
            add hl, bc
            ld c, (hl)                  ; C = the new length in pixels
            ld hl, {mo}
            add hl, de
            ld a, (hl)
            cp c
            jp z, mt_next               ; unchanged
            ld b, a                     ; B = the length it shows now
            ld (hl), c
            ld hl, {Xc}
            add hl, de
            ld l, (hl)
            ld h, 0
            ld de, #C000 + 18 * 80
            add hl, de
            ld a, ({mw})
            call scr_barfill
            ei                          ; let an interrupt in, once a bar
            nop
            di
mt_next:    ld a, ({mi})
            inc a
            ld ({mi}), a
            ld hl, {Nv}
            cp (hl)
            jp c, mt_slot
            di
            ld sp, ({spsave})
            jp mt_end
@scr_barfill: ld ({mw2}), a              ; A = the width in characters, HL = the screen address, B = the length shown (255: nothing), C = the new length
            ld ({mn}), a
mt_ch:      ld a, c                     ; D = the new fill of this character
            cp 9
            jr c, mt_n1
            ld a, 8
mt_n1:      ld d, a
            ld a, c
            sub 8
            jr nc, mt_n2
            xor a
mt_n2:      ld c, a
            ld a, b
            cp 255
            jr z, mt_draw               ; forced: draw it
            cp 9
            jr c, mt_o1
            ld a, 8
mt_o1:      ld e, a                     ; E = the fill it shows
            ld a, b
            sub 8
            jr nc, mt_o2
            xor a
mt_o2:      ld b, a
            ld a, e
            cp d
            jr z, mt_skip
mt_draw:    ld e, 0                     ; E = the fill byte of D pixels: the top D bits
            ld a, d
            or a
            jr z, mt_m0
mt_mk:      scf
            rr e
            dec a
            jr nz, mt_mk
mt_m0:
            ld a, ({mn})
            cp 1
            jr nz, mt_e1
            ld a, e                     ; the last character: right edge
            or 1
            ld e, a
mt_e1:      ld a, ({mw2})
            ld d, a
            ld a, ({mn})
            cp d
            jr nz, mt_e2
            ld a, e                     ; the first character: left edge
            or #80
            ld e, a
mt_e2:
            ld (hl), 0
            ld a, h
            add a, 8
            ld h, a
            ld (hl), #FF
            ld a, h
            add a, 8
            ld h, a
            ld (hl), e
            ld a, h
            add a, 8
            ld h, a
            ld (hl), e
            ld a, h
            add a, 8
            ld h, a
            ld (hl), e
            ld a, h
            add a, 8
            ld h, a
            ld (hl), e
            ld a, h
            add a, 8
            ld h, a
            ld (hl), #FF
            ld a, h
            add a, 8
            ld h, a
            ld (hl), 0
            ld a, h
            sub 7 * 8
            ld h, a
mt_skip:    inc hl
            ld a, ({mn})
            dec a
            ld ({mn}), a
            jp nz, mt_ch
            ret
mt_end:
#endasm
End Sub


' Hex2 x, y, v, attr: v (0-255) as two hexadecimal digits at column x, row y
Public Sub Hex2(ByVal x As Integer, ByVal y As Integer, ByVal v As Integer, ByVal attr As Integer)
#asm
            ld ({spsave}), sp
            ld sp, (ntc_csp)
            push ix
            call h2_run
            di
            pop ix
            ld sp, ({spsave})
            jp h2_end
h2_run:     ld a, ({v})
            rrca
            rrca
            rrca
            rrca
            call ce_hex
            ld ({cbuf}), a
            ld a, ({v})
            call ce_hex
            ld ({cbuf} + 1), a
            xor a
            ld ({cbuf} + 2), a
            ld hl, {cbuf}
            ld ({tp}), hl
            ld a, ({x})
            ld ({tx}), a
            ld a, ({y})
            ld ({ty}), a
            ld a, ({attr})
            ld ({ta}), a
            jp scr_run
; A = the order number: drawn at column 40, row 14 (the plain player's, from assembler, on the real stack)
@scr_ord:   ld ({v}), a
            ld a, 40
            ld ({x}), a
            ld a, 14
            ld ({y}), a
            xor a
            ld ({attr}), a
            jr h2_run
h2_end:
#endasm
End Sub

' What each pattern cell on the screen shows is kept in the 48 bytes that each of the 8 lines of a character leaves over below the
' screen (#C7D0 + 8 * 256 * (row \ 2) + 24 * (row And 1) + 2 * slot, row 0-15): note + 128 if reversed, instrument/volume
Dim scrr As Integer, grix As Integer
Dim grr As Byte, grt As Byte, grn As Byte, gcur As Byte

' Forget: the screen is not showing the cells any more (after a clear): the next Grid draws every one
Public Sub Forget()
#asm
            ld hl, #C7D0
            ld de, #800 - 48
            ld c, 8
fg_h:       ld b, 48
fg_l:       ld (hl), 255
            inc hl
            djnz fg_l
            add hl, de
            dec c
            jr nz, fg_h
#endasm
End Sub

' Grid base, first, nrows, crow, ctrk: the pattern's rows first .. first + nrows - 1 (rows 0-31 of the pattern at
' array index base), the Nv tracks in Vt, on screen rows 2-17 ((row And 15) + 2) at the columns in Xc.
' and the rows' numbers in columns 0 and 1. Only the cells that are not already showing it are drawn. The cell (crow, ctrk) and
' the number of its row are drawn reversed.
Public Sub Grid(ByVal base As Integer, ByVal first As Integer, ByVal nrows As Integer, ByVal crow As Integer, ByVal ctrk As Integer)
#asm
            ld ({spsave}), sp
            ld sp, (ntc_csp)
            push ix                     ; (NTC's own)
            push iy
            ld a, ({nrows})
            ld ({grn}), a
            ld a, ({first})
            ld ({grr}), a
            ld l, a
            ld h, 0
            add hl, hl
            add hl, hl                  ; 4 * row
            ld d, h
            ld e, l
            add hl, hl
            add hl, de                  ; 12 * row
            ld de, ({base})
            add hl, de
            ld de, {Song.Cn}
            add hl, de
            ld ({grix}), hl             ; the notes of the row
            ld hl, 0
            ld ({Drawn}), hl
            ld a, ({Player.Frames})
            ld ({fr0}), a
            ld a, ({Player.Row})
            ld ({ro0}), a
gr_row:     ld a, ({grr})
            ld c, a
            ld hl, {crow}
            cp (hl)
            ld a, 255
            jr nz, gr_nc
            ld a, ({ctrk})
gr_nc:      ld ({gcur}), a              ; the track that is reversed on this row, 255 none
            ld a, c
            and 15
            ld c, a
            add a, 2                    ; the screen address of the row: #C000 + ((row And 15) + 2) * 80
            ld l, a
            ld h, 0
            add hl, hl
            add hl, hl
            add hl, hl
            add hl, hl
            ld d, h
            ld e, l
            add hl, hl
            add hl, hl
            add hl, de
            ld a, h
            or #C0
            ld h, a
            ld ({scrr}), hl
            ld ({scrp}), hl             ; the row's number in columns 0 and 1, reversed on the cursor's row
            push bc
            ld hl, {cbuf}
            ld ({tp}), hl
            ld a, ({grr})
            rrca
            rrca
            rrca
            rrca
            call ce_hex
            ld (hl), a
            inc hl
            ld a, ({grr})
            call ce_hex
            ld (hl), a
            inc hl
            ld (hl), 0
            ld a, ({gcur})
            inc a
            ld ({tm}), a
            call scr_fast
            pop bc
            ld a, c                     ; IY = what the row shows
            ld l, #D0
            srl a
            jr nc, gr_sh
            ld l, #E8
gr_sh:      add a, a
            add a, a
            add a, a
            add a, #C7
            ld h, a
            push hl
            pop iy
            ld ix, {Vt}
            ld a, ({Nv})
            ld ({grt}), a
gr_cell:    ld e, (ix+0)                ; the song track of this slot
            ld d, 0
            ld a, ({Only})              ; Only: just the cursor's track
            or a
            jr z, gr_all
            ld a, ({ctrk})
            cp e
            jr nz, gr_next
gr_all:     ld hl, ({grix})
            add hl, de
            ld c, (hl)                  ; C = the note, bit 7 set when reversed
            ld a, ({gcur})
            cp e
            jr nz, gr_na
            set 7, c
gr_na:      ld de, {Song.Cx} - {Song.Cn}
            add hl, de
            ld b, (hl)                  ; B = the instrument and the volume
            ld a, (iy+0)
            cp c
            jr nz, gr_draw
            ld a, (iy+1)
            cp b
            jr z, gr_next               ; already showing it
gr_draw:    ld (iy+0), c
            ld (iy+1), b
            ld hl, ({scrr})
            ld e, (ix+{Xc}-{Vt})
            ld d, 0
            add hl, de
            ld a, c
            or a
            jr z, gr_blank
            cp 97
            jr z, gr_blank
            ld ({scrp}), hl             ; a note, or the cursor's cell: glyph by glyph
            and 128
            ld ({tm}), a
            res 7, c
            ld a, c
            ld ({cn}), a
            ld a, b
            ld ({cvv}), a
            push ix
            call scr_cbuild
            call scr_fast               ; (lets the music in, once a character)
            pop ix
            jr gr_next
gr_blank:   call scr_blank
            ei                          ; let an interrupt in (the music)
            nop
            di
gr_next:    inc iy
            inc iy
            inc ix
            ld hl, {grt}
            dec (hl)
            jr nz, gr_cell
            ld hl, ({grix})
            ld de, 12
            add hl, de
            ld ({grix}), hl
            ld hl, {grr}
            inc (hl)
            ld hl, {Drawn}
            inc (hl)
            ld a, ({Slice})
            or a
            jr z, gr_more
            ld a, ({ro0})
            ld hl, {Player.Row}
            cp (hl)
            jr nz, gr_stop
            ld a, ({fr0})
            ld b, a
            ld a, ({Player.Frames})
            sub b
            cp 4
            jr nc, gr_stop
gr_more:    ld hl, {grn}
            dec (hl)
            jp nz, gr_row
gr_stop:    di
            pop iy
            pop ix
            ld sp, ({spsave})
            jp gr_end
; a cell with no note ("--- . .", A = 0) or a note off ("=== . .", A = 97), plain, at HL: cleared, then the lines of the CPC's own
; '-' (line 3), '=' (lines 2 and 5) and '.' (lines 5 and 6) put in
scr_blank:  push hl
            push af
            ld bc, #800                 ; B = a line down, C = 0
            ld d, 4                     ; two lines a pass: one to the right, one back to the left
bl_l:       ld a, ({Cmp})
            or a
            jr nz, bl_5
            ld (hl), c
            inc hl
            ld (hl), c
            inc hl
            call bl_5r
            ld (hl), c
            dec hl
            ld (hl), c
            jr bl_n
bl_5:       call bl_5r
            inc hl
bl_n:       ld a, h
            add a, b
            ld h, a
            dec d
            jr nz, bl_l
            pop af
            pop hl
            or a
            ld a, 3 * 8
            jr z, bl_d
            ld a, 2 * 8
            call bl_3
            ld a, 5 * 8
bl_d:       call bl_3
            ld a, h                     ; the two dots
            add a, 5 * 8
            ld h, a
            inc hl
            inc hl
            inc hl
            ld a, ({Cmp})
            ld e, 1
            or a
            jr nz, bl_e
            inc hl
            inc e
bl_e:       ld d, 0
            ld c, #18
            ld (hl), c
            add hl, de
            ld (hl), c
            ld a, h
            add a, b
            ld h, a
            ld (hl), c
            or a
            sbc hl, de
            ld (hl), c
            ret
bl_3:       push hl                     ; three dashes on the line A \ 8 of the cell at HL
            add a, h
            ld h, a
            ld a, #7E
            ld (hl), a
            inc hl
            ld (hl), a
            inc hl
            ld (hl), a
            pop hl
            ret
bl_5r:      ld (hl), c                  ; 5 bytes to the right, a line down, 5 back
            inc hl
            ld (hl), c
            inc hl
            ld (hl), c
            inc hl
            ld (hl), c
            inc hl
            ld (hl), c
            ld a, h
            add a, b
            ld h, a
            ld (hl), c
            dec hl
            ld (hl), c
            dec hl
            ld (hl), c
            dec hl
            ld (hl), c
            dec hl
            ld (hl), c
            dec hl
            ret
; the string at (tp) drawn at (scrp), reversed when (tm) is not 0. SP reads the glyph, two lines a pop; the lines are visited in an order
; that needs one bit of the address changed each time (0 1 3 2 6 7 5 4: Font puts the glyphs so)
@scr_fast:  ld ({sfsp}), sp
            ld ix, ({tp})
            ld bc, ({scrp})
sf_ch:      ld a, (ix+0)
            or a
            ret z
            inc ix
            sub 32
            cp 95
            jr c, sf_ok
            ld a, '?' - 32
sf_ok:      ld l, a
            ld h, 0
            add hl, hl
            add hl, hl
            add hl, hl
            ld de, ntc_font
            add hl, de
            db #F9                      ; ld sp, hl (as a byte: NTC takes a block that has the instruction for a branch keyword and turns its rets into jp ntc_xn)
            ld h, b
            ld l, c
            pop de
            ld a, ({tm})
            or a
            jr nz, sf_rev
            ld (hl), e
            set 3, h
            ld (hl), d
            set 4, h
            pop de
            ld (hl), e
            res 3, h
            ld (hl), d
            set 5, h
            pop de
            ld (hl), e
            set 3, h
            ld (hl), d
            res 4, h
            pop de
            ld (hl), e
            res 3, h
            ld (hl), d
sf_n:       inc bc
            ld sp, ({sfsp})
            ei                          ; let an interrupt in (the music), once a character
            nop
            di
            jr sf_ch
sf_rev:     ld a, e
            cpl
            ld (hl), a
            set 3, h
            ld a, d
            cpl
            ld (hl), a
            set 4, h
            pop de
            ld a, e
            cpl
            ld (hl), a
            res 3, h
            ld a, d
            cpl
            ld (hl), a
            set 5, h
            pop de
            ld a, e
            cpl
            ld (hl), a
            set 3, h
            ld a, d
            cpl
            ld (hl), a
            res 4, h
            pop de
            ld a, e
            cpl
            ld (hl), a
            res 3, h
            ld a, d
            cpl
            ld (hl), a
            jr sf_n
; the text of the cell (cn, cvv) at cbuf, tp pointing at it: "C-4 1 F", or "C-41F" when compressed
scr_cbuild: ld hl, {cbuf}
            ld ({tp}), hl
            ld a, ({cn})
            ld c, '-'                   ; no note: "--- . ."
            or a
            jr z, ce_3
            ld c, '='                   ; a note off: "=== . ."
            cp 97
            jr nz, ce_nn
ce_3:       ld (hl), c
            inc hl
            ld (hl), c
            inc hl
            ld (hl), c
            ld de, #2E2E                ; ".."
            jr ce_t
ce_nn:      dec a                       ; 0-95: the octave and the note in it
            ld b, '0'
ce_o:       cp 12
            jr c, ce_o2
            sub 12
            inc b
            jr ce_o
ce_o2:      add a, a
            ld e, a
            ld d, 0
            push hl
            ld hl, ce_names
            add hl, de
            ld e, (hl)
            inc hl
            ld d, (hl)
            pop hl
            ld (hl), e
            inc hl
            ld (hl), d
            inc hl
            ld (hl), b
            ld a, ({cvv})
            ld c, a
            rrca
            rrca
            rrca
            rrca
            call ce_hex
            ld d, a
            ld a, c
            call ce_hex
            ld e, a
ce_t:       inc hl
            ld a, ({Cmp})
            or a
            jr nz, ce_t1
            ld (hl), ' '
            inc hl
ce_t1:      ld (hl), d
            inc hl
            or a
            jr nz, ce_t2
            ld (hl), ' '
            inc hl
ce_t2:      ld (hl), e
            inc hl
            ld (hl), 0
            ret
@ce_hex:    and 15
            add a, '0'
            cp '9' + 1
            ret c
            add a, 7
            ret
ce_names:   db "C-C#D-D#E-F-F#G-G#A-A#B-"
gr_end:
#endasm
End Sub

' Bar x, y, w, pix, attr: a bar w characters wide with its first pix pixels filled (0 - w * 8)
Public Sub Bar(ByVal x As Integer, ByVal y As Integer, ByVal w As Integer, ByVal pix As Integer, ByVal attr As Integer)
#asm
            ld ({spsave}), sp
            ld sp, (ntc_csp)
            ld a, ({y})
            ld l, a
            ld h, 0
            add hl, hl
            add hl, hl
            add hl, hl
            add hl, hl
            ld d, h
            ld e, l
            add hl, hl
            add hl, hl
            add hl, de
            ld a, ({x})
            ld e, a
            ld d, 0
            add hl, de
            ld de, #C000
            add hl, de
            ld a, ({pix})
            ld c, a
            ld b, 255
            ld a, ({w})
            call scr_barfill
            di
            ld sp, ({spsave})
#endasm
End Sub
