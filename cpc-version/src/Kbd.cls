' Kbd - the keyboard as keys held and keys just pressed, read once a frame. Key numbers are the CPC's own.
' Cyborg Synthesizer for the Amstrad CPC. © 2026 Cyborg Unicorn Pty Ltd
Option Explicit

Public Const KUp = 0
Public Const KRight = 1
Public Const KDown = 2
Public Const KEnterPad = 6
Public Const KLeft = 8
Public Const KCopy = 9
Public Const KReturn = 18
Public Const KShift = 21
Public Const KCtrl = 23
Public Const KSpace = 47
Public Const KEsc = 66
Public Const KTab = 68
Public Const KDel = 79
Public Const KClr = 16

' the function keys (the number pad)
Public Const KF0 = 15
Public Const KF1 = 13
Public Const KF2 = 14
Public Const KF3 = 5
Public Const KF4 = 20
Public Const KF5 = 12
Public Const KF6 = 4
Public Const KF7 = 10
Public Const KF8 = 11
Public Const KF9 = 3
Public Const KFDot = 7

Public Cur(9) As Byte           ' the keyboard's 10 lines: 1 bits are keys held
Public Hits(9) As Byte          ' the keys that went down since the last Scan
Dim prv(9) As Byte
Dim tmp As Integer

' read the keyboard (the CPC's matrix, through the AY's register 14)
Public Sub Scan()
#asm
            ld hl, {Cur}
            ld a, #40                   ; read, line 0
sc_ln:      ld e, a
            ld a, 6
            ld ({tmp}), a               ; (at most 6 tries to get the same value twice in a row)
sc_rd:      ld ix, sc_bk
            jp kb_rd
sc_bk:      cp d
            jr z, sc_ok
            ld a, ({tmp})
            dec a
            ld ({tmp}), a
            jr nz, sc_rd
sc_ok:      ld a, d
            cpl
            ld (hl), a
            inc hl
            ld a, e
            inc a
            cp #4A
            jr nz, sc_ln
            ld bc, #F782                ; PPI port A an output (the sound chips)
            out (c), c
            ld bc, #F600
            out (c), c
            ld hl, {Cur}
            ld de, {prv}
            ld ix, {Hits}
            ld b, 10
sc_h:       ld a, (de)
            cpl
            and (hl)
            ld (ix+0), a
            ld a, (hl)
            ld (de), a
            inc hl
            inc de
            inc ix
            djnz sc_h
            jp sc_end
; the keyboard line E (#40 + the line) read twice: D = the first read, A = the second. IX = where to go on (no call: SP is the thread here)
@kb_rd:     ld bc, #F782                ; PPI port A an output, whatever the firmware left it as
            out (c), c
            ld bc, #F40E
            out (c), c                  ; PSG register 14
            ld bc, #F6C0
            out (c), c                  ; select
            ld bc, #F600
            out (c), c                  ; inactive
            ld bc, #F792
            out (c), c                  ; PPI port A an input
            ld b, #F6
            ld a, e
            out (c), a                  ; read, this line
            ld b, #F4
            nop                         ; (the line settles)
            nop
            nop
            nop
            in d, (c)
            nop
            nop
            nop
            nop
            in a, (c)
            jp (ix)
sc_end:
#endasm
End Sub

' Held(key): True while the key is down
Public Function Held(ByVal key As Integer) As Integer
#asm
            pop hl
            ld e, (hl)
            inc hl
            ld d, (hl)
            pop hl
            ld ({tmp}), hl
            ld ix, ({tmp})
            ld a, d
            or a
            jr nz, hd_no
            ld a, e
            cp 80
            jr nc, hd_no
            ld c, a
            rrca
            rrca
            rrca
            and 31
            ld e, a
            ld d, 0
            ld hl, {Cur}
            add hl, de
            ld a, c
            and 7
            ld b, a
            inc b
            ld a, (hl)
hd_r:       rrca
            djnz hd_r
            ld de, 0
            jr nc, hd_set
            dec de
            jr hd_set
hd_no:      ld de, 0
hd_set:     ld (ix+0), e
            ld (ix+1), d
#endasm
End Function

' Hit(key): True when the key went down since the last Scan
Public Function Hit(ByVal key As Integer) As Integer
#asm
            pop hl
            ld e, (hl)
            inc hl
            ld d, (hl)
            pop hl
            ld ({tmp}), hl
            ld ix, ({tmp})
            ld a, d
            or a
            jr nz, ht_no
            ld a, e
            cp 80
            jr nc, ht_no
            ld c, a
            rrca
            rrca
            rrca
            and 31
            ld e, a
            ld d, 0
            ld hl, {Hits}
            add hl, de
            ld a, c
            and 7
            ld b, a
            inc b
            ld a, (hl)
ht_r:       rrca
            djnz ht_r
            ld de, 0
            jr nc, ht_set
            dec de
            jr ht_set
ht_no:      ld de, 0
ht_set:     ld (ix+0), e
            ld (ix+1), d
#endasm
End Function

' Idle: True when no key is down (after a Scan)
Public Function Idle() As Integer
#asm
            pop hl
            ld ({tmp}), hl
            ld ix, ({tmp})
            ld hl, {Cur}
            ld b, 10
            xor a
id_l:       or (hl)
            inc hl
            djnz id_l
            ld de, 0
            or a
            jr nz, id_set
            dec de
id_set:     ld (ix+0), e
            ld (ix+1), d
#endasm
End Function
