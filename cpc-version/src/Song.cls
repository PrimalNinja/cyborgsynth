' Song - the song: patterns, the order they play in, the 16 instruments. Cyborg Synthesizer for the Amstrad CPC
' (c) 2026 Cyborg Unicorn Pty Ltd
'
' 12 tracks = 12 voices: 0-2 the CPC's AY, 3-5 the PlayCity's right chip, 6-8 its left chip, 9-11 the SID.
' A pattern is 32 rows of 12 cells; a cell is a note (0 = none, 1-96 = C-0 to B-7, 97 = note off),
' an instrument and a volume (0-15 each, packed: instrument * 16 + volume). The order lists the patterns in play order.
Option Explicit

Public Const NTRK = 12
Public Const NSLOT = 16     ' patterns in the main memory at a time (Cn, Cx)
Public Const ROWS = 32
Public Const PCELL = ROWS * NTRK    ' cells in a pattern
Public Const NPAT = 64      ' patterns at most: a CPC with 128K or more keeps them in the extra memory (banks 4-7), those played, shown or edited in the slots
Public Const NORD = 64
Public Const NINS = 16
Public Const NFIELD = 16

' the instrument's fields
Public Const FWAVE = 0      ' bit 0 pulse / square, 1 saw, 2 triangle, 3 noise (the AY has square and noise only)
Public Const FATT = 1       ' attack 0-15 (0 = at once)
Public Const FDEC = 2       ' decay 0-15
Public Const FSUS = 3       ' sustain level 0-15
Public Const FREL = 4       ' release 0-15
Public Const FPW = 5        ' SID pulse width 0-15 (8 = half)
Public Const FPWS = 6       ' SID pulse width sweep 0-15 (8 = none)
Public Const FVDEP = 7      ' vibrato depth 0-15
Public Const FVRAT = 8      ' vibrato rate 0-15
Public Const FARP1 = 9      ' arpeggio: semitones above the note, 0 = none
Public Const FARP2 = 10     ' arpeggio: a second step
Public Const FNOIS = 11     ' noise period 0-31 (low = hissy)
Public Const FFCUT = 12     ' SID filter cutoff 0-15
Public Const FFRES = 13     ' SID filter resonance 0-15
Public Const FFMOD = 14     ' SID filter: 0 off, 1 low pass, 2 band pass, 3 high pass
Public Const FSLID = 15     ' slide: how far the pitch falls at the start, in semitones, 0 = none

Public Cn(6143) As Byte     ' the notes: ((slot * ROWS) + row) * NTRK + track
Public Cx(6143) As Byte     ' the instrument * 16 + the volume
Public Ord(63) As Byte      ' the order
Public Ins(255) As Byte     ' the instruments: instrument * NFIELD + field
Public Slo(63) As Byte      ' where each pattern is: its slot, 255 = in the extra memory, 254 = nowhere (empty), 253 = on its way out
Public Sbase(NSLOT - 1) As Integer  ' where each slot's cells start
Public Room As Integer      ' patterns there is room for: 64, or 16 without extra memory
Dim spa(NSLOT - 1) As Byte  ' the pattern in each slot
Dim sst(NSLOT - 1) As Byte  ' 255 = the extra memory has a copy of it, 254 = not
Dim sdi(NSLOT - 1) As Byte  ' 1 = changed since
Dim skeep As Byte           ' the pattern the editor shows: it stays in its slot
Dim spv As Integer, sk As Integer
Public OrdLen As Integer    ' how many entries the order has
Public Speed As Integer     ' frames a row lasts (6 = 125 beats a minute at 4 rows a beat)
Public Title As String Max 24
Public Hdr(31) As Byte      ' a song file's first 32 bytes

' the slots: patterns 0 .. NSLOT - 1 in them (whatever Cn and Cx hold counts as changed), the others empty
Public Sub Setup()
#asm
            ld hl, {Slo}                ; Slo: 0-15 the slots, then 254
            xor a
se_1:       ld (hl), a
            inc hl
            inc a
            cp 16
            jr nz, se_1
            ld b, 48
se_2:       ld (hl), 254
            inc hl
            djnz se_2
            ld hl, {spa}                ; the slots: pattern n in slot n, no copy, changed
            ld de, {sst}
se_3:       ld (hl), b
            inc hl
            ld a, 254
            ld (de), a
            inc de
            inc b
            bit 4, b
            jr z, se_3
            ld hl, {sdi}
            ld de, {Sbase}
            xor a
            ld c, a                     ; AC = where the slot starts
se_4:       ld (hl), 1
            inc hl
            ex de, hl
            ld (hl), c
            inc hl
            ld (hl), a
            inc hl
            ex de, hl
            ld (se_a), a
            ld a, c
            add a, #80                  ; + 384
            ld c, a
            ld a, (se_a)
            adc a, 1
            djnz se_4
            xor a
            ld ({skeep}), a
            ld hl, #4000                ; is there extra memory? A byte of bank 4 written: without it, it is the main memory's that changes
            ld a, (hl)
            ld e, a
            cpl
            ld bc, #7FC4
            out (c), c
            ld (hl), a
            ld c, #C0
            out (c), c
@so_rm:     ld a, (hl)
            ld (hl), e
            cp e
            ld hl, 64
            jr z, so_r1
            ld l, 16
so_r1:      ld ({Room}), hl
            jr se_e
se_a:       db 0
se_e:
#endasm
End Sub

' pattern p brought into a slot, to be shown: where its cells start in Cn and Cx. It stays there until another one is asked for
Public Function Slot(ByVal p As Integer) As Integer
    skeep = p
    Need p
    Slot = Sbase(Slo(p))
End Function

' pattern p was changed
Public Sub Edited(ByVal p As Integer)
    sdi(Slo(p)) = 1
End Sub

' the pattern playing and the one after it in the order brought into slots (the player only looks in the slots)
Public Sub Ahead()
#asm
            ld ({spv}), sp
            ld sp, (ntc_csp)
            push ix
            push iy
            call so_ahead
            pop iy
            pop ix
            ld sp, ({spv})
#endasm
End Sub

Private Sub Need(ByVal p As Integer)
#asm
            ld ({spv}), sp
            ld sp, (ntc_csp)
            push ix
            push iy
            ld a, ({p})
            call so_need
            pop iy
            pop ix
            ld sp, ({spv})
            jp so_over
; Ahead, on the real stack, interrupts off (they are let in between the pieces)
@so_ahead:  ld a, ({Player.Pos})
            call so_ord
            call so_need
            ld a, ({Player.Pos})
            inc a
            ld hl, {OrdLen}
            cp (hl)
            jr c, so_a1
            xor a
so_a1:      call so_ord
            jp so_need
so_ord:     ld e, a                     ; A = the pattern at order position A
            ld d, 0
            ld hl, {Ord}
            add hl, de
            ld a, (hl)
so_orx:     ret
; pattern A into a slot, if it is not in one
@so_need:   ld (so_p), a
            call so_slo
            ld a, (hl)
            cp 254
so_nrx:     ret c
            ld (so_st), a
            ; a slot to use: the next one round that does not hold the pattern shown, playing or next
            ld a, ({Player.Pos})
            call so_ord
            ld (so_k0), a
            ld a, ({Player.Pos})
            inc a
            ld hl, {OrdLen}
            cp (hl)
            jr c, so_n1
            xor a
so_n1:      call so_ord
            ld (so_k1), a
so_v:       ld a, (so_vi)
            inc a
            cp {NSLOT}
            jr c, so_v1
            xor a
so_v1:      ld (so_vi), a
            ld e, a
            ld d, 0
            ld hl, {spa}
            add hl, de
            ld a, (hl)                  ; the pattern in it
            ld hl, {skeep}
            cp (hl)
            jr z, so_v
            ld hl, so_k0
            cp (hl)
            jr z, so_v
            ld hl, so_k1
            cp (hl)
            jr z, so_v
            ; it goes: to the extra memory if it was changed
            ld (so_c), a
            call so_slo
            ld (hl), 253
            ld a, (so_vi)
            ld e, a
            ld d, 0
            ld hl, {sst}
            add hl, de
            ld b, (hl)
            ld hl, {sdi}
            add hl, de
            ld a, (hl)
            or a
            jr z, so_g1
            ld a, (so_c)
            ld b, 1
            call so_copy
            ld b, 255
so_g1:      ld a, (so_c)
            call so_slo
            ld (hl), b
            ; the new one in
            ld a, (so_st)
            cp 254
            jr z, so_e
            ld a, (so_p)
            ld b, 0
            call so_copy
            jr so_in
so_e:       call so_addr                ; empty: no notes, volume 15
            ld bc, {PCELL} - 1
            push hl
            ld (hl), 0
            ld d, h
            ld e, l
            inc de
            ldir
            pop hl
            ld de, {Cx} - {Cn}
            add hl, de
            ld bc, {PCELL} - 1
            ld (hl), 15
            ld d, h
            ld e, l
            inc de
            ei                          ; let an interrupt in (the music)
            nop
            di
            ldir
so_in:      ld a, (so_vi)
            ld e, a
            ld d, 0
            ld hl, {spa}
            add hl, de
            ld a, (so_p)
            ld (hl), a
            ld hl, {sdi}
            add hl, de
            ld (hl), 0
            ld hl, {sst}
            add hl, de
            ld a, (so_st)
            ld (hl), a
            ld a, (so_p)
            call so_slo
            ld a, (so_vi)
            ld (hl), a
so_nx2:     ret
so_slo:     ld e, a                     ; HL = Slo + A
            ld d, 0
            ld hl, {Slo}
            add hl, de
so_slx:     ret
so_addr:    ld a, (so_vi)               ; HL = the notes of slot so_vi
            add a, a
            ld e, a
            ld d, 0
            ld hl, {Sbase}
            add hl, de
            ld e, (hl)
            inc hl
            ld d, (hl)
            ld hl, {Cn}
            add hl, de
so_adx:     ret
so_p:       db 0
so_st:      db 0
so_vi:      db 0
so_c:       db 0
so_k0:      db 0
so_k1:      db 0
so_dir:     db 0
so_pt:      db 0
so_bk:      db 0
; pattern A to the extra memory (B = 1) or from it (B = 0), from / to slot so_vi: 21 patterns in each of the banks 4-7, notes then instruments /
; volumes. The bank is seen at #4000-#7FFF, where some of the slots are too: 32 bytes at a time by way of Hdr (above #8000), interrupts off only
; while the bank is there (so_bank; this code is below #4000: build.mjs checks it)
so_copy:    ld (so_pt), a
            ld a, b
            ld (so_dir), a
            ld a, (so_pt)
            ld b, #C4
so_c0:      cp 21
            jr c, so_c1
            sub 21
            inc b
            jr so_c0
so_c1:      ld c, a
            ld a, b
            ld (so_bk), a
            ld a, c                     ; #4000 + 768 * the pattern in the bank
            add a, a
            add a, c
            add a, #40
            ld d, a
            ld e, 0
            push de
            call so_addr                ; HL = the notes in the slot
            pop de
            call so_half
            push de
            ld de, {Cx} - {Cn} - {PCELL}
            add hl, de
            pop de
so_half:    ld b, {PCELL} / 32
so_h0:      push bc
            ld a, (so_dir)
            or a
            jr z, so_h1
            push de
            ld de, {Hdr}
            ld bc, 32
            ldir
            pop de
            push hl
            ld hl, {Hdr}
            call so_bank
            pop hl
            jr so_h2
so_h1:      push hl
            ex de, hl
            ld de, {Hdr}
            call so_bank
            pop de                      ; the slot; HL = the bank, 32 on
            push hl
            ld hl, {Hdr}
            ld bc, 32
            ldir
            ex de, hl
            pop de
so_h2:      pop bc
            ei                          ; let an interrupt in (the music)
            nop
            di
            djnz so_h0
so_hx:      ret
@so_bank:   ld a, (so_bk)
            ld b, #7F
            out (c), a
            ld bc, 32
            ldir
            ld bc, #7FC0
            out (c), c
@so_bx:     ret
so_over:
#endasm
End Sub

Public Sub Clear()
    Dim i As Integer
    Setup
    For i = 0 To 6143
        Cn(i) = 0
        Cx(i) = 15
    Next
    For i = 0 To 63
        Ord(i) = 0
    Next
    OrdLen = 1
    Speed = 6
    Title = "UNTITLED"
    Defaults
End Sub

' the 16 starting instruments
Public Sub Defaults()
#asm
            ld hl, df_t
            ld de, {Ins}
            ld bc, 160
            ldir
            ld a, 6
df_1:       ld hl, df_g
            ld c, 16
            ldir
            dec a
            jr nz, df_1
            jp df_e
            ; wave att dec sus rel pw pws vdep vrat arp1 arp2 nois fcut fres fmod slide
df_t:       db 1, 0, 8, 12, 4, 8, 8, 2, 8, 0, 0, 0, 8, 0, 0, 0   ; lead: square, a little vibrato
            db 2, 0, 6, 10, 3, 8, 8, 0, 0, 0, 0, 0, 8, 2, 1, 0   ; bass: saw, low pass
            db 1, 0, 6, 0, 5, 4, 12, 0, 0, 0, 0, 0, 8, 0, 0, 0   ; pluck: narrow pulse, sweeping
            db 8, 0, 4, 0, 4, 8, 8, 0, 0, 0, 0, 6, 8, 0, 0, 0   ; hat: noise
            db 8, 0, 6, 0, 5, 8, 8, 0, 0, 0, 0, 20, 8, 0, 0, 12   ; kick: noise falling
            db 4, 0, 7, 10, 4, 8, 8, 3, 7, 0, 0, 0, 8, 0, 0, 0   ; tri: soft
            db 1, 0, 3, 12, 3, 8, 8, 0, 0, 3, 7, 0, 8, 0, 0, 0   ; arp: minor chord
            db 1, 0, 3, 12, 3, 8, 8, 0, 0, 4, 7, 0, 8, 0, 0, 0   ; arp: major chord
            db 2, 4, 6, 11, 5, 8, 8, 4, 6, 0, 0, 0, 8, 6, 1, 0   ; pad: slow saw
            db 8, 0, 7, 0, 6, 8, 8, 0, 0, 0, 0, 3, 8, 0, 0, 0   ; snare: noise
df_g:       db 1, 0, 0, 12, 4, 8, 8, 0, 0, 0, 0, 0, 8, 0, 0, 0   ; the rest
df_e:
#endasm
End Sub

' a short tune to start with: Am F C G, with bass on the SID, lead on the CPC's AY, arpeggios and drums on the PlayCity
' (the disc's NEONRAIN.CYS, made by tools/make_demo.mjs, is the long one: Main loads it, and falls back on this)
Public Sub Demo()
    Title = "DEMO TUNE"
    OrdLen = 4
    Ord(0) = 0 : Ord(1) = 1 : Ord(2) = 0 : Ord(3) = 1
#asm
            ld ({spv}), sp
            ld sp, (ntc_csp)
            ld hl, {Cn}
            ld c, 0                     ; 8 chords of 8 rows (96 cells): 4 in pattern 0, 4 in pattern 1
dm_1:       push hl
            ld a, c
            and 3
            ld e, a
            ld d, 0
            ld hl, dm_r
            add hl, de
            ld a, (hl)
            ld (dm_n), a
            ld de, dm_t
            bit 2, c
            jr z, dm_0
            ld de, dm_u
dm_0:       ld b, 11
dm_2:       pop hl
            push hl
            ld a, (de)
            inc de
            add a, l
            ld l, a
            jr nc, dm_3
            inc h
dm_3:       ld a, (de)
            inc de
            or a
            jp p, dm_4
            and 127
            push hl
            ld hl, dm_n
            add a, (hl)
            pop hl
dm_4:       ld (hl), a
            push bc
            ld bc, {Cx} - {Cn}
            add hl, bc
            pop bc
            ld a, (de)
            inc de
            ld (hl), a
            djnz dm_2
            pop hl
            ld de, 96
            add hl, de
            inc c
            bit 3, c
            jr z, dm_1
            ld a, #6C                   ; the first chord is minor: instrument 6
            ld ({Cx} + 3), a
            ld ({Cx} + {PCELL} + 3), a
            ld a, 97                    ; and off at the end
            ld ({Cn} + {PCELL} * 2 - 12), a
            xor a
            ld ({Cx} + {PCELL} * 2 - 12), a
            ld sp, ({spv})
            jr dm_e
dm_n:       db 0
dm_r:       db 34, 30, 37, 32           ; the bass notes (A2 F2 C3 G2)
            ; for each note: row * 12 + track, the note (+ 128: above the chord's bass note), instrument * 16 + volume
dm_t:       db 9, 128, 31, 57, 128, 28, 3, 140, 124, 6, 37, 79, 55, 37, 56, 31, 37, 54, 79, 37, 54, 56, 37, 157, 0, 152, 13, 36, 155, 11, 72, 159, 12
dm_u:       db 9, 128, 31, 57, 128, 28, 3, 140, 124, 6, 37, 79, 55, 37, 56, 31, 37, 54, 79, 37, 54, 56, 37, 157, 0, 152, 13, 36, 152, 11, 72, 157, 12
dm_e:
#endasm
End Sub

' the patterns the song has: up to the last one that is in the order or holds something
Private Function Count() As Integer
    Dim n As Integer
    n = 0
#asm
            ld a, ({OrdLen})
            ld b, a
            ld c, {NSLOT} - 1
            ld hl, {Ord}
cn_1:       ld a, (hl)
            inc hl
            cp c
            jr c, cn_2
            ld c, a
cn_2:       djnz cn_1
            ld hl, {Slo} + 63           ; the last that is anywhere
            ld b, 63
cn_3:       ld a, (hl)
            cp 254
            jr nz, cn_4
            dec hl
            djnz cn_3
cn_4:       ld a, b
            cp c
            jr nc, cn_5
            ld a, c
cn_5:       inc a
            ld ({n}), a
#endasm
    Count = n
End Function

' Save the song as NAME.CYS: a 32 byte header, the order (64), the instruments (256), then
'  version 1 (12 tracks, up to 16 patterns): the notes of 16 patterns (6144), then their instrument / volume bytes (6144);
'  version 2 (more patterns; version 3 is the same with 15 tracks, for ZXN+): 16 bytes (the number of patterns, the number of tracks, 0s), then for each pattern its notes and its
'  instrument / volume bytes (32 rows * the tracks, each).
' Gives 0 or a FileSystem error (less than 0).
Public Function Save(ByVal name As String Max 12) As Integer
    Dim h As Integer, r As Integer, i As Integer, n As Integer, b As Integer
    n = Count()
#asm
            ld hl, sv_id
            ld de, {Hdr}
            ld bc, 4
            ldir
            ld hl, {Title}
            ld de, {Hdr} + 8
            ld b, 24
sv_1:       ld a, (hl)                  ; the title, the rest of its 24 bytes 0
            ld (de), a
            inc de
            or a
            jr z, sv_2
            inc hl
sv_2:       djnz sv_1
            jr sv_e
@sv_id:     db "CYSY"
sv_e:
#endasm
    Hdr(4) = 2
    If n <= 16 Then Hdr(4) = 1
    Hdr(5) = OrdLen
    Hdr(6) = Speed
    Hdr(7) = Len(Title)
    h = FileSystem.Open(name, FileSystem.ForWrite)
    r = h
    If h >= 0 Then
        r = FileSystem.Write(h, VarPtr(Hdr), 32)
        If r >= 0 Then r = FileSystem.Write(h, VarPtr(Ord), 64)
        If r >= 0 Then r = FileSystem.Write(h, VarPtr(Ins), 256)
        If Hdr(4) = 1 Then
            For i = 0 To 31
                b = VarPtr(Cn) + Slot(i And 15)
                If i > 15 Then b = b + 6144
                If r >= 0 Then r = FileSystem.Write(h, b, PCELL)
            Next
        Else
            For i = 2 To 15
                Hdr(i) = 0
            Next
            Hdr(0) = n
            Hdr(1) = NTRK
            If r >= 0 Then r = FileSystem.Write(h, VarPtr(Hdr), 16)
            For i = 0 To n - 1
                b = VarPtr(Cn) + Slot(i)
                If r >= 0 Then r = FileSystem.Write(h, b, PCELL)
                If r >= 0 Then r = FileSystem.Write(h, b + 6144, PCELL)
            Next
        End If
        i = FileSystem.Close(h)
        If r >= 0 And i < 0 Then r = i
        If r >= 0 Then r = 0
    End If
    Save = r
End Function

' 32 rows of the open file to the address a (when r, the last read's answer, is no error): 384, or an error
Private Function Cells(ByVal h As Integer, ByVal a As Integer, ByVal r As Integer) As Integer
    If r >= 0 Then
        r = FileSystem.Read(h, a, PCELL)
        If r >= 0 And r <> PCELL Then r = -100
    End If
    Cells = r
End Function

' Load NAME.CYS: 0, or a FileSystem error, -100 when it is not one of ours, -101 when it needs more memory than there is, -102 when it is one for the Next's ZXN+ version (15 tracks)
Public Function Load(ByVal name As String Max 12) As Integer
    Dim h As Integer, r As Integer, i As Integer, n As Integer, b As Integer
    h = FileSystem.Open(name, FileSystem.ForReadRaw)       ' (raw: a byte of 26 is data, not the end of a text file)
    r = h
    If h >= 0 Then
        r = FileSystem.Read(h, VarPtr(Hdr), 32)
        n = 0
#asm
            ld hl, {Hdr}
            ld de, sv_id
            ld b, 4
ld_1:       ld a, (de)
            cp (hl)
            jr nz, ld_2
            inc hl
            inc de
            djnz ld_1
            ld a, (hl)
            ld ({n}), a                 ; the version
ld_2:
#endasm
        If r <> 32 Then n = 0
        If n = 3 Then
            r = -102
        ElseIf n = 1 Or n = 2 Then
            OrdLen = Hdr(5)
            Speed = Hdr(6)
#asm
            ld hl, {Hdr} + 8
            ld de, {Title}
            ld bc, 24
            ldir
            xor a
            ld (de), a
            ld hl, {Hdr} + 7            ; the length
            ld l, (hl)
            ld h, a
            ld de, {Title}
            add hl, de
            ld (hl), a
#endasm
            r = FileSystem.Read(h, VarPtr(Ord), 64)
            If r >= 0 Then r = FileSystem.Read(h, VarPtr(Ins), 256)
            Setup
            If n = 1 Then
                For i = 0 To 31
                    b = VarPtr(Cn) + Slot(i And 15)
                    If i > 15 Then b = b + 6144
                    r = Cells(h, b, r)
                Next
            Else
                If r >= 0 Then r = FileSystem.Read(h, VarPtr(Hdr), 16)
                n = Hdr(0)
                If r >= 0 And (n < 1 Or Hdr(1) <> NTRK) Then r = -100
                If r >= 0 And n > Room Then r = -101
                For i = 0 To n - 1
                    If r >= 0 Then
                        b = VarPtr(Cn) + Slot(i)
                        r = Cells(h, b, r)
                        r = Cells(h, b + 6144, r)
                        Edited i
                    End If
                Next
            End If
            If r >= 0 Then r = 0
        ElseIf r >= 0 Then
            r = -100
        End If
        i = FileSystem.Close(h)
        If r = -101 Then Clear          ' (its order names patterns there is no room for)
    End If
    Load = r
End Function
