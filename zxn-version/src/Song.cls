' Song - the song: patterns, the order they play in, the 16 instruments. Cyborg Synthesizer for the Amstrad CPC
' (c) 2026 Cyborg Unicorn Pty Ltd
'
' 12 tracks = 12 voices: 0-2 the first AY, 3-5 the second, 6-8 the third, 9-11 the SID. The ZXN+ version (PLUS) has 16: 12-14 are the second SID, 15 the digidrum.
' A pattern is 32 rows of 12 cells; a cell is a note (0 = none, 1-96 = C-0 to B-7, 97 = note off),
' an instrument and a volume (0-15 each, packed: instrument * 16 + volume). The order lists the patterns in play order.
Option Explicit

#If PLUS Then
Const FVER = 3              ' the newest song file version it knows: 1 = 16 patterns of 12 tracks, 2 = up to 64 of 12, 3 = up to 64 of the tracks it says (15 or 16)
Public Const NTRK = 16      ' the ZXN+ version: 9 AY voices, 6 SID voices and the digidrum
#Else
Public Const NTRK = 12
Const FVER = 2              ' the newest song file version it knows: 1 = 16 patterns of 12 tracks, 2 = up to 64 of 12, 3 = up to 64 of 15 (ZXN+)
#End If
Public Const NSLOT = 8      ' patterns in the main memory at a time (Cn, Cx)
Public Const ROWS = 32
Public Const PCELL = ROWS * NTRK    ' cells in a pattern
Public Const NPAT = 64      ' patterns at most: all of them are kept in the extra memory (8K pages 46-53), those played, shown or edited in the slots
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

Public Hdr(31) As Byte      ' a song file's first 32 bytes (the arrays Hdr, Ord, Ins follow each other in this order: Embed.Load copies the start of a song file over all three in one go; build.mjs checks it)
Public Ord(63) As Byte      ' the order
Public Ins(255) As Byte     ' the instruments: instrument * NFIELD + field
Public Cn(NSLOT * PCELL - 1) As Byte     ' the notes: ((slot * ROWS) + row) * NTRK + track
Public Cx(NSLOT * PCELL - 1) As Byte     ' the instrument * 16 + the volume
Public Slo(63) As Byte      ' where each pattern is: its slot, 255 = in the extra memory, 254 = nowhere (empty), 253 = on its way out
Public Sbase(NSLOT - 1) As Integer  ' where each slot's cells start
Dim spa(NSLOT - 1) As Byte  ' the pattern in each slot
Dim sst(NSLOT - 1) As Byte  ' 255 = the extra memory has a copy of it, 254 = not
Dim sdi(NSLOT - 1) As Byte  ' 1 = changed since
Dim skeep As Byte           ' the pattern the editor shows: it stays in its slot
Dim spv As Integer, sk As Integer
#If PLUS Then
Dim kpg As Integer, kad As Integer      ' Kit: the page and the address a K goes to
#End If
Public OrdLen As Integer    ' how many entries the order has
Public Speed As Integer     ' frames a row lasts (6 = 125 beats a minute at 4 rows a beat)
Public Title As String Max 24

' Hdr holds a song file's header: if it is one of ours, the order length, speed and title are taken from it (-1), else 0
Private Function ApplyHdr() As Integer
    Dim i As Integer
    ApplyHdr = 0
    If Hdr(0) = 67 And Hdr(1) = 89 And Hdr(2) = 83 And Hdr(3) = 89 And Hdr(4) >= 1 And Hdr(4) <= FVER Then
        OrdLen = Hdr(5)
        Speed = Hdr(6)
        Title = ""
        For i = 1 To Hdr(7)
            Title = Title + Chr$(Hdr(7 + i))
        Next
        ApplyHdr = -1
    End If
End Function

' the song Embed.Load put in Hdr, Ord, Ins (its patterns are in the extra memory) from the NEX file (tools/gen_embed.mjs): -1 when it is there, else 0
Public Function UseEmbedded() As Integer
    Dim i As Integer
    Setup
    For i = 0 To 63                     ' (its patterns are in the NEX file as the extra memory keeps them)
        If i < Embed.NPATS Then
            Slo(i) = 255
        Else
            Slo(i) = 254
        End If
    Next
    For i = 0 To NSLOT - 1              ' the slots hold nothing: as if patterns not used were in them
        spa(i) = 63
        sdi(i) = 0
    Next
    UseEmbedded = ApplyHdr()
End Function

' the slots: patterns 0 .. NSLOT - 1 in them (whatever Cn and Cx hold counts as changed), the others empty
Public Sub Setup()
    Dim i As Integer
    For i = 0 To 63
        Slo(i) = 254
    Next
    For i = 0 To NSLOT - 1
        Slo(i) = i
        spa(i) = i
        sst(i) = 254
        sdi(i) = 1
        Sbase(i) = i * PCELL
    Next
    skeep = 0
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
; pattern A to the extra memory (B = 1) or from it (B = 0), from / to slot so_vi: 8 patterns in an 8K page (46-53), notes then instruments / volumes.
; The page is seen at #E000 (MMU slot 7: only the screen is there, and nothing that the interrupts use)
so_copy:    ld (so_pt), a
            ld a, b
            ld (so_dir), a
            ld a, (so_pt)
            rrca
            rrca
            rrca
            and 7
            add a, 46
            call so_mmu
            ld a, (so_pt)               ; #E000 + (pattern And 7) * PCELL * 2
            and 7
            ld b, a
            ld hl, #E000
            ld de, {PCELL} * 2
            jr z, so_c1
so_c0:      add hl, de
            djnz so_c0
so_c1:      ex de, hl                   ; DE = there
            call so_addr1               ; HL = the notes in the slot (DE kept)
            call so_half
            ei                          ; let an interrupt in (the music)
            nop
            di
            push de
            ld de, {Cx} - {Cn} - {PCELL}
            add hl, de
            pop de
            call so_half
            ld a, 11                    ; the screen back (page 11)
so_mmu:     ld b, a                     ; MMU slot 7 = page A
            push bc
            ld bc, #243B
            ld a, #57
            out (c), a
            inc b
            pop af
            out (c), a
            dec b
            ld a, (ntc_zxsel)           ; the NextReg that was selected
            out (c), a
so_mmx:     ret
so_addr1:   push de
            call so_addr
            pop de
so_ad1x:    ret
so_half:    ld bc, {PCELL}              ; HL (slot) <-> DE (page): both move on by PCELL
            ld a, (so_dir)
            or a
            jr z, so_h1
            ldir
so_hx1:     ret
so_h1:      ex de, hl
            ldir
            ex de, hl
so_hx2:     ret
so_over:
#endasm
End Sub

#If PLUS Then
' 32 rows of t bytes at a made into 32 rows of NTRK: from the last row back, the added tracks empty
Private Sub Spread(ByVal a As Integer, ByVal t As Integer)
    Dim e As Integer
    e = 0
    If a >= VarPtr(Cx) Then e = 15
#asm
            ld ({spv}), sp
            ld sp, (ntc_csp)
            ld hl, ({t})                ; HL = the last byte of what was read: a + 32 * t - 1
            add hl, hl
            add hl, hl
            add hl, hl
            add hl, hl
            add hl, hl
            dec hl
            ld de, ({a})
            add hl, de
            ex de, hl
            ld bc, 32 * {NTRK} - 1
            add hl, bc
            ex de, hl                   ; DE = the last byte of the wide rows
            ld c, 32
sp_r:       ld a, ({t})
            ld b, a
            ld a, {NTRK}
            sub b
            ld b, a
            ld a, ({e})
sp_f:       ld (de), a
            dec de
            djnz sp_f
            push bc
            ld bc, ({t})
            lddr
            pop bc
            dec c
            jr nz, sp_r
            ld sp, ({spv})
#endasm
End Sub
#End If

Public Sub Clear()
    Dim i As Integer
    Setup
    For i = 0 To NSLOT * PCELL - 1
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
    Dim i As Integer
    For i = 0 To NINS - 1
        Define i, 1, 0, 0, 12, 4, 8, 8, 0, 0, 0, 0, 0, 8, 0, 0, 0
    Next
    ' wave att dec sus rel pw pws vdep vrat arp1 arp2 nois fcut fres fmod slide
    Define 0, 1, 0, 8, 12, 4, 8, 8, 2, 8, 0, 0, 0, 8, 0, 0, 0       ' lead: square, a little vibrato
    Define 1, 2, 0, 6, 10, 3, 8, 8, 0, 0, 0, 0, 0, 8, 2, 1, 0       ' bass: saw, low pass
    Define 2, 1, 0, 6, 0, 5, 4, 12, 0, 0, 0, 0, 0, 8, 0, 0, 0       ' pluck: narrow pulse, sweeping
    Define 3, 8, 0, 4, 0, 4, 8, 8, 0, 0, 0, 0, 6, 8, 0, 0, 0        ' hat: noise
    Define 4, 8, 0, 6, 0, 5, 8, 8, 0, 0, 0, 0, 20, 8, 0, 0, 12      ' kick: noise falling
    Define 5, 4, 0, 7, 10, 4, 8, 8, 3, 7, 0, 0, 0, 8, 0, 0, 0       ' tri: soft
    Define 6, 1, 0, 3, 12, 3, 8, 8, 0, 0, 3, 7, 0, 8, 0, 0, 0       ' arp: minor chord
    Define 7, 1, 0, 3, 12, 3, 8, 8, 0, 0, 4, 7, 0, 8, 0, 0, 0       ' arp: major chord
    Define 8, 2, 4, 6, 11, 5, 8, 8, 4, 6, 0, 0, 0, 8, 6, 1, 0       ' pad: slow saw
    Define 9, 8, 0, 7, 0, 6, 8, 8, 0, 0, 0, 0, 3, 8, 0, 0, 0        ' snare: noise
End Sub

Public Sub Define(ByVal n As Integer, ByVal wave As Integer, ByVal att As Integer, ByVal dec As Integer, ByVal sus As Integer, ByVal rel As Integer, ByVal pw As Integer, ByVal pws As Integer, ByVal vd As Integer, ByVal vr As Integer, ByVal a1 As Integer, ByVal a2 As Integer, ByVal nz As Integer, ByVal fc As Integer, ByVal fr As Integer, ByVal fm As Integer, ByVal sl As Integer)
    Dim b As Integer
    b = n * NFIELD
    Ins(b + FWAVE) = wave
    Ins(b + FATT) = att
    Ins(b + FDEC) = dec
    Ins(b + FSUS) = sus
    Ins(b + FREL) = rel
    Ins(b + FPW) = pw
    Ins(b + FPWS) = pws
    Ins(b + FVDEP) = vd
    Ins(b + FVRAT) = vr
    Ins(b + FARP1) = a1
    Ins(b + FARP2) = a2
    Ins(b + FNOIS) = nz
    Ins(b + FFCUT) = fc
    Ins(b + FFRES) = fr
    Ins(b + FFMOD) = fm
    Ins(b + FSLID) = sl
End Sub

' a short tune to start with: Am F C G, with bass on the SID, lead on the CPC's AY, arpeggios and drums on the PlayCity
' (the disc's NEONRAIN.CYS, made by tools/make_demo.mjs, is the long one: Main loads it, and falls back on this)
Public Sub Demo()
    Dim r As Integer, c As Integer, root(3) As Integer, ch(3) As Integer, bs(3) As Integer, p As Integer, k As Integer
    Title = "DEMO TUNE"
    root(0) = 46 : root(1) = 42 : root(2) = 49 : root(3) = 44      ' the chords' roots (A3 F3 C4 G3)
    bs(0) = 34 : bs(1) = 30 : bs(2) = 37 : bs(3) = 32              ' the bass (A2 F2 C3 G2)
    For p = 0 To 1
        For c = 0 To 3
            r = c * 8
            Put p, r, 9, bs(c), 1, 15
            Put p, r + 4, 9, bs(c), 1, 12
            If c = 0 Then
                Put p, r, 3, root(c), 6, 12
            Else
                Put p, r, 3, root(c), 7, 12
            End If
            Put p, r, 6, 37, 4, 15
            Put p, r + 4, 7, 37, 3, 8
            Put p, r + 2, 7, 37, 3, 6
            Put p, r + 6, 7, 37, 3, 6
            Put p, r + 4, 8, 37, 9, 13
            Put p, r, 0, root(c) + 12, 0, 13
            Put p, r + 3, 0, root(c) + 15 - p * 3, 0, 11
            Put p, r + 6, 0, root(c) + 19 - p * 2, 0, 12
        Next
    Next
    Put 1, 31, 0, 97, 0, 0
    OrdLen = 4
    Ord(0) = 0 : Ord(1) = 1 : Ord(2) = 0 : Ord(3) = 1
End Sub

Private Sub Put(ByVal p As Integer, ByVal r As Integer, ByVal t As Integer, ByVal n As Integer, ByVal i As Integer, ByVal v As Integer)
    Dim ix As Integer
    ix = p * PCELL + r * NTRK + t
    Cn(ix) = n
    Cx(ix) = i * 16 + v
End Sub

' the patterns the song has: up to the last one that is in the order or holds something
Private Function Count() As Integer
    Dim i As Integer, n As Integer
    n = NSLOT - 1
    For i = 0 To OrdLen - 1
        If Ord(i) > n Then n = Ord(i)
    Next
    For i = NSLOT To 63
        If Slo(i) <> 254 And i > n Then n = i
    Next
    Count = n + 1
End Function

' Save the song as NAME.CYS: a 32 byte header, the order (64), the instruments (256), then
'  version 1 (12 tracks, up to 16 patterns): the notes of 16 patterns (6144), then their instrument / volume bytes (6144);
'  version 2 (more patterns, or more tracks): 16 bytes (the number of patterns, the number of tracks, 0s), then for each pattern its notes and its
'  instrument / volume bytes (32 rows * the tracks, each).
' Gives 0 or a FileSystem error (less than 0).
Public Function Save(ByVal name As String Max 12) As Integer
    Dim h As Integer, r As Integer, i As Integer, n As Integer, b As Integer
    n = Count()
    Hdr(0) = 67 : Hdr(1) = 89 : Hdr(2) = 83 : Hdr(3) = 89       ' CYSY
    Hdr(4) = FVER
    If n <= 16 And NTRK = 12 Then Hdr(4) = 1
    Hdr(5) = OrdLen
    Hdr(6) = Speed
    Hdr(7) = Len(Title)
    For i = 1 To Len(Title)
        Hdr(7 + i) = Asc(Mid$(Title, i, 1))
    Next
    h = FileSystem.Open(name, FileSystem.ForWrite)
    r = h
    If h >= 0 Then
        r = FileSystem.Write(h, VarPtr(Hdr), 32)
        If r >= 0 Then r = FileSystem.Write(h, VarPtr(Ord), 64)
        If r >= 0 Then r = FileSystem.Write(h, VarPtr(Ins), 256)
        If Hdr(4) = 1 Then
            For i = 0 To 31
                If r >= 0 Then
                    b = Slot(i And 15)
                    If i < 16 Then
                        r = FileSystem.Write(h, VarPtr(Cn) + b, PCELL)
                    Else
                        r = FileSystem.Write(h, VarPtr(Cx) + b, PCELL)
                    End If
                End If
            Next
        Else
            For i = 8 To 31
                Hdr(i) = 0
            Next
            Hdr(8) = n
            Hdr(9) = NTRK
            If r >= 0 Then r = FileSystem.Write(h, VarPtr(Hdr) + 8, 16)
            For i = 0 To n - 1
                If r >= 0 Then
                    b = Slot(i)
                    r = FileSystem.Write(h, VarPtr(Cn) + b, PCELL)
                    If r >= 0 Then r = FileSystem.Write(h, VarPtr(Cx) + b, PCELL)
                End If
            Next
        End If
        i = FileSystem.Close(h)
        If r >= 0 And i < 0 Then r = i
        If r >= 0 Then r = 0
    End If
    Save = r
End Function

' one pattern's bytes (32 rows of t tracks) from the file to the address a (spread out when this version has more tracks): 0, or an error
Private Function Cells(ByVal h As Integer, ByVal a As Integer, ByVal t As Integer) As Integer
    Dim r As Integer
    r = FileSystem.Read(h, a, t * 32)
    If r >= 0 Then
        If r <> t * 32 Then
            r = -100
        Else
            r = 0
#If PLUS Then
            If t < NTRK Then Spread a, t
#End If
        End If
    End If
    Cells = r
End Function

#If PLUS Then
' The song's own digidrums, NAME.KIT (tools/make_kit.mjs): into the 8K pages 32-43, a K at a time through the soft SID's work page (#CC00: the
' player's interrupts are off while files are read). Without one, or with a name of nothing, the built in kit
Public Sub Kit(ByVal name As String Max 12)
    Dim h As Integer, r As Integer, i As Integer, ok As Integer
    ok = 18
    If Len(name) > 0 Then
        h = FileSystem.Open(name, FileSystem.ForRead)
        If h >= 0 Then
            i = 0
            Do
                r = FileSystem.Read(h, &HCC00, 1024)
                If i = 0 And r > 255 Then
                    If Peek(&HCC40) = 67 And Peek(&HCC41) = 89 And Peek(&HCC42) = 75 And Peek(&HCC43) = 84 Then ok = 32      ' CYKT
                End If
                If ok = 32 And r > 0 Then
                    kpg = 32 + i \ 8
                    kad = &HE000 + (i And 7) * 1024
#asm
                    ld ({spv}), sp
                    ld sp, (ntc_csp)
                    di
                    ld de, ({kad})
                    ld a, ({kpg})
                    call nx_kput
                    ei
                    ld sp, ({spv})
#endasm
                End If
                i = i + 1
            Loop Until r < 1024 Or i = 96 Or ok = 18
            i = FileSystem.Close(h)
        End If
    End If
    kpg = ok
#asm
            ld a, ({kpg})
            ld (dg_kit), a
#endasm
End Sub
#End If

' Load NAME.CYS: 0, or a FileSystem error, -100 when it is not one of ours, -101 when it has more voices than this version, or -2 when there is no such file
Public Function Load(ByVal name As String Max 12) As Integer
    Dim h As Integer, r As Integer, i As Integer, n As Integer, t As Integer, b As Integer
    h = FileSystem.Open(name, FileSystem.ForRead)
    r = h
    If h >= 0 Then
        r = FileSystem.Read(h, VarPtr(Hdr), 32)
        If r = 32 And Hdr(4) = 3 And FVER = 2 Then r = -101
        If r = 32 And ApplyHdr() Then
            r = FileSystem.Read(h, VarPtr(Ord), 64)
            If r >= 0 Then r = FileSystem.Read(h, VarPtr(Ins), 256)
            Setup
            If Hdr(4) = 1 Then
                For i = 0 To 31
                    If r >= 0 Then
                        b = Slot(i And 15)
                        If i < 16 Then
                            r = Cells(h, VarPtr(Cn) + b, 12)
                        Else
                            r = Cells(h, VarPtr(Cx) + b, 12)
                        End If
                        Edited i And 15
                    End If
                Next
            Else
                If r >= 0 Then r = FileSystem.Read(h, VarPtr(Hdr), 16)
                n = Hdr(0)
                t = Hdr(1)
                If r >= 0 And (n < 1 Or n > NPAT Or t < 1 Or t > NTRK) Then r = -100
                For i = 0 To n - 1
                    If r >= 0 Then
                        b = Slot(i)
                        r = Cells(h, VarPtr(Cn) + b, t)
                        If r >= 0 Then r = Cells(h, VarPtr(Cx) + b, t)
                        Edited i
                    End If
                Next
            End If
            If r >= 0 Then r = 0
        ElseIf r >= 0 Then
            r = -100
        End If
        i = FileSystem.Close(h)
    End If
    Load = r
End Function
