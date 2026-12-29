' Screen - the screen: text in any column and row with a plain or reversed look, the pattern cells and the bars.
' Cyborg Synthesizer for the ZX Spectrum Next (the tilemap in its 80 x 32 text mode: Mode 2). © 2026 Cyborg Unicorn Pty Ltd
'
' Written to the tilemap's memory directly (one byte a character at #E000, 80 a row). The tiles 128-222 are the font reversed
' (character code + 96), 224-232 the bar's fills.
Option Explicit

Public Vt(11) As Byte            ' the song track shown in each slot of the pattern view (the Ui fills it from the chips found)
Public Xc(11) As Byte            ' the screen column of each slot
Public Nv As Integer             ' slots shown
Public Slice As Integer          ' -1: Grid stops after the row it is on when the song's row has moved, or the player's next frame has come
Public Drawn As Integer          ' the rows the last Grid did
Dim fr0 As Byte, ro0 As Byte
Public Cmp As Integer            ' -1: cells 5 characters ("C-41F"), 0: 7 ("C-4 1 F")
Dim shd(383) As Byte             ' what each pattern cell on the screen shows (2 bytes): note + 128 if reversed, instrument/volume
Dim tx As Integer, ty As Integer, ta As Integer, tp As Integer, spsave As Integer
Dim mw As Integer                ' a level meter's width in characters
Dim mtab(15) As Byte             ' the bar's length in pixels for each level 0-15 (MeterInit)
Dim mo(15) As Byte               ' the length each slot's bar is showing, 255 = the screen does not show it
Dim scrr As Integer, grix As Integer, grsp As Integer
Dim grr As Byte, grt As Byte, grn As Byte, gcur As Byte

' the ink: bright green on black (the tilemap's palette, index 1)
Public Sub Colours()
#asm
            ld bc, #243B
            ld a, #43
            out (c), a
            inc b
            ld a, #30                   ; the tilemap's first palette
            out (c), a
            dec b
            ld a, #40
            out (c), a
            inc b
            ld a, 1                     ; index 1: the ink
            out (c), a
            dec b
            ld a, #41
            out (c), a
            inc b
            ld a, #1C                   ; green
            out (c), a
#endasm
End Sub

' the reversed font and the bar's tiles, made from the font NTC put in the tiles (call it after Mode 2, once)
Public Sub Font()
    Dim c As Integer, r As Integer, k As Integer, f As Integer, b As Integer
    For c = 32 To 126
        For r = 0 To 7
            Poke &HEC00 + (c + 96) * 8 + r, Peek(&HEC00 + c * 8 + r) Xor 255
        Next
    Next
    For k = 0 To 8
        f = 0
        b = 128
        For r = 1 To k
            f = f + b
            b = b \ 2
        Next
        Poke &HEC00 + (224 + k) * 8, 0
        Poke &HEC00 + (224 + k) * 8 + 1, 255
        For r = 2 To 5
            Poke &HEC00 + (224 + k) * 8 + r, f
        Next
        Poke &HEC00 + (224 + k) * 8 + 6, 255
        Poke &HEC00 + (224 + k) * 8 + 7, 0
    Next
End Sub

' Text x, y, s, attr: s drawn from column x (0-79), row y (0-31); attr 0 plain, 1 reversed
Public Sub Text(ByVal x As Integer, ByVal y As Integer, ByVal s As String Max 80, ByVal attr As Integer)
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
            ld a, ({ty})                ; #E000 + row * 80 + column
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
            ld a, ({tx})
            ld e, a
            ld d, #E0
            add hl, de
            ex de, hl
            ld c, 0                     ; the reversed characters are 96 on
            ld a, ({ta})
            or a
            jr z, tr_go
            ld c, 96
tr_go:      ld hl, {tx}                 ; at most to the end of the row
            ld a, 81
            sub (hl)
            ld b, a
            ld hl, ({tp})
tr_ch:      dec b
            jr z, tr_end
            ld a, (hl)
            or a
            jr z, tr_end
            inc hl
            cp 32
            jr c, tr_bad
            cp 127
            jr c, tr_ok
tr_bad:     ld a, '?'
tr_ok:      add a, c
            ld (de), a
            inc de
            jr tr_ch
tr_end:
#endasm
End Sub



' Forget: the screen is not showing the cells any more (after a clear): the next Grid draws every one
Public Sub Forget()
#asm
            ld hl, {shd}
            ld de, {shd} + 1
            ld bc, 383
            ld (hl), 255
            ldir
#endasm
End Sub

' Grid base, first, nrows, crow, ctrk: the pattern's rows first .. first + nrows - 1 (rows 0-31 of the pattern at
' array index base), the Nv tracks in Vt, on screen rows 2-17 ((row And 15) + 2) at the columns in Xc, and the rows' numbers in
' columns 0 and 1. Only the cells that are not already showing it are drawn (what the screen shows is kept in shd). The cell (crow, ctrk)
' and the number of its row are drawn reversed.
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
            ld de, {Song.NTRK}
            call gr_mul                 ; row * the tracks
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
            ld l, a
            ld h, 0
            add hl, hl
            add hl, hl
            add hl, hl
            ld d, h
            ld e, l
            add hl, hl
            add hl, de                  ; IY = what the row shows: shd + (row And 15) * 24
            ld de, {shd}
            add hl, de
            push hl
            pop iy
            ld a, c
            and 15
            add a, 2                    ; the screen address of the row: #E000 + ((row And 15) + 2) * 80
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
            ld de, #E000
            add hl, de
            ld ({scrr}), hl
            ld e, 0                     ; the row's number
            ld a, ({gcur})
            inc a
            jr z, gr_ln
            ld e, 96
gr_ln:      ld a, c
            rrca
            rrca
            rrca
            rrca
            call gr_hex
            ld a, c
            call gr_hex
            ld ix, {Vt}
            ld a, ({Nv})
            ld ({grt}), a
gr_cell:    ld e, (ix+0)                ; the song track of this slot
            ld d, 0
            ld hl, ({grix})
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
            ld e, 0                     ; E = 96 for a reversed cell
            bit 7, c
            jr z, gr_pl
            ld e, 96
gr_pl:      ld a, c
            and 127
            ld c, '-'                   ; no note: "--- . ."
            jr z, gr_3
            ld c, '='                   ; a note off: "=== . ."
            cp 97
            jr nz, gr_note
gr_3:       ld a, c
            call gr_ch
            ld a, c
            call gr_ch
            ld a, c
            call gr_ch
            call gr_sp
            ld a, '.'
            call gr_ch
            call gr_sp
            ld a, '.'
            call gr_ch
            jr gr_next
gr_note:    dec a                       ; 0-95: the octave and the note in it
            ld d, '0'
gr_oct:     cp 12
            jr c, gr_nm
            sub 12
            inc d
            jr gr_oct
gr_nm:      add a, a
            push bc
            push hl
            ld l, a
            ld h, 0
            ld bc, gr_names
            add hl, bc
            ld b, (hl)
            inc hl
            ld c, (hl)
            pop hl
            ld a, b
            call gr_ch
            ld a, c
            call gr_ch
            ld a, d
            call gr_ch
            pop bc
            call gr_sp
            ld a, b
            rrca
            rrca
            rrca
            rrca
            call gr_hex
            call gr_sp
            ld a, b
            call gr_hex
gr_next:    inc iy
            inc iy
            inc ix
            ld hl, {grt}
            dec (hl)
            jp nz, gr_cell
            ei                          ; let an interrupt in (the music), once a row
            nop
            di
            ld hl, ({grix})
            ld de, {Song.NTRK}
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
            or a
            jr nz, gr_stop
gr_more:    ld hl, {grn}
            dec (hl)
            jp nz, gr_row
gr_stop:
            pop iy
            pop ix
            ld sp, ({spsave})
            jp gr_end
gr_mul:     ld b, l                     ; HL = L * DE
            ld hl, 0
            ld a, b
            or a
gr_mu1:     jr z, gr_mux
            add hl, de
            dec b
            jr gr_mu1
gr_mux:     ret
gr_hex:     and 15                      ; A's low digit in hexadecimal
            add a, '0'
            cp '9' + 1
            jr c, gr_ch
            add a, 7
gr_ch:      add a, e                    ; the character A, at HL
            ld (hl), a
            inc hl
            ret
gr_sp:      ld a, ({Cmp})               ; the space between a cell's parts, when it has them
            or a
            ret nz
            ld a, ' '
            jr gr_ch
gr_names:   db "C-C#D-D#E-F-F#G-G#A-A#B-"
gr_end:
#endasm
End Sub

' MeterInit w: the level meters (row 18, under each pattern track) are w characters wide, and none is on the screen yet
Public Sub MeterInit(ByVal w As Integer)
    Dim i As Integer
    If w <> mw Then
        mw = w
        For i = 0 To 15
            mtab(i) = i * w * 8 / 15
        Next
    End If
#asm
            ld hl, {mo}
            ld b, 16
mi_l:       ld (hl), 255
            inc hl
            djnz mi_l
#endasm
End Sub

' Meters: draws the level meter of every slot (Player.Amp of its track) that has changed
Public Sub Meters()
#asm
            ld de, 0
mt_slot:    ld hl, {Vt}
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
            jr z, mt_next
            ld (hl), c
            ld hl, {Xc}
            add hl, de
            ld l, (hl)
            ld h, 0
            ld a, c
            ld bc, #E000 + 18 * 80
            add hl, bc
            ld c, a
            ld a, ({mw})
            ld b, a
mt_ch:      ld a, c
            cp 9
            jr c, mt_f
            ld a, 8
mt_f:       ld d, a                     ; this character's pixels
            add a, 224
            ld (hl), a
            inc hl
            ld a, c
            sub d
            ld c, a
            djnz mt_ch
            ld d, 0
mt_next:    inc e
            ld a, ({Nv})
            cp e
            jr nz, mt_slot
#endasm
End Sub

' Bar x, y, w, pix, attr: a bar w characters wide with its first pix pixels filled (0 - w * 8)
Public Sub Bar(ByVal x As Integer, ByVal y As Integer, ByVal w As Integer, ByVal pix As Integer, ByVal attr As Integer)
#asm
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
            ld d, #E0
            add hl, de
            ld a, ({w})
            ld b, a
            ld a, ({pix})
            ld c, a
ba_ch:      ld a, c
            cp 9
            jr c, ba_f
            ld a, 8
ba_f:       ld d, a                     ; this character's pixels
            add a, 224
            ld (hl), a
            inc hl
            ld a, c
            sub d
            ld c, a
            djnz ba_ch
#endasm
End Sub
