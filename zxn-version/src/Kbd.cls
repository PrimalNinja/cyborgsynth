' Kbd - the keyboard: which keys are down and which went down since the last Scan, by the Amstrad CPC's key numbers (line * 8 + bit),
' so the editor's key handling is the same on the Next; Scan fills them in from the Spectrum's matrix.
' Cyborg Synthesizer for the ZX Spectrum Next. © 2026 Cyborg Unicorn Pty Ltd
'
' The Spectrum has no cursor, function or Tab keys: Caps Shift + 5 6 7 8 are the cursors, Caps Shift + 1 Tab, + 0 Delete,
' + Space Esc, + 9 Clr, + C Copy; Caps Shift + P R A I O M S L N H are f1 f2 f3 f4 f5 f6 f7 f8 f9 f0; Symbol Shift alone is Shift; Symbol Shift + J - (key 25),
' + H ^ (24), + N , (39), + M . (31), + Y [ (17), + U ] (19).
' The piano's letters and digits count only without Caps Shift or Symbol Shift.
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

' the function keys by their CPC numbers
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

Public Cur(9) As Byte           ' the keys as the CPC's matrix has them: 1 bits are keys held
Public Hits(9) As Byte          ' the keys that went down since the last Scan
Dim rows(7) As Byte             ' the Spectrum's half rows, 1 = down
Dim map(79) As Byte             ' each CPC key: the Spectrum key (half row * 8 + bit), 255 = none
Dim mmod(79) As Byte            ' and what it needs: 1 Caps Shift, 2 Symbol Shift, 4 no Caps Shift, 8 no Symbol Shift
Dim tmp As Integer, ixs As Integer, iys As Integer, lns As Integer

Public Sub Init()
    Dim i As Integer
    For i = 0 To 79
        map(i) = 255
        mmod(i) = 0
    Next
    ' the cursors, and the keys they stand for on the Caps Shift
    Mk 0, 35, 1                ' up    (7)
    Mk 1, 34, 1                ' right (8)
    Mk 2, 36, 1                ' down  (6)
    Mk 8, 28, 1                ' left  (5)
    Mk 9, 3, 1                 ' copy  (C)
    Mk 16, 33, 1               ' clr   (9)
    Mk 66, 56, 1               ' esc   (Space)
    Mk 68, 24, 1               ' tab   (1)
    Mk 79, 32, 1               ' del   (0)
    Mk 6, 48, 1                ' pad enter: Caps Shift + Enter  <--- NEW
    Mk 18, 48, 4               ' return (without Caps Shift)  <--- CHANGED
    Mk 47, 56, 0               ' space
    Mk 21, 57, 0               ' shift: the Symbol Shift
    ' f0 - f9: Caps Shift + a letter (a PC grabs Ctrl + digit): P play, R repeat (loop), A, I, O the views, M mute, S save, L load, N new, H help
    Mk 15, 52, 1               ' f0  help   H
    Mk 13, 40, 1               ' f1  play   P
    Mk 14, 19, 1               ' f2  loop   R
    Mk 5, 8, 1                 ' f3  pattern A
    Mk 20, 42, 1               ' f4  instrument I
    Mk 12, 41, 1               ' f5  order  O
    Mk 4, 58, 1                ' f6  mute   M
    Mk 10, 9, 1                ' f7  save   S
    Mk 11, 49, 1               ' f8  load   L
    Mk 3, 59, 1                ' f9  new    N
    ' the punctuation: Symbol Shift + a letter
    Mk 24, 52, 2               ' ^   H
    Mk 25, 51, 2               ' -   J
    Mk 31, 58, 2               ' .   M
    Mk 39, 59, 2               ' ,   N
    Mk 17, 44, 2               ' [   Y
    Mk 19, 43, 2               ' ]   U
    ' the letters
    Mk 71, 1, 12               ' Z
    Mk 63, 2, 12               ' X
    Mk 62, 3, 12               ' C
    Mk 55, 4, 12               ' V
    Mk 69, 8, 12               ' A
    Mk 60, 9, 12               ' S
    Mk 61, 10, 12              ' D
    Mk 53, 11, 12              ' F
    Mk 52, 12, 12              ' G
    Mk 67, 16, 12              ' Q
    Mk 59, 17, 12              ' W
    Mk 58, 18, 12              ' E
    Mk 50, 19, 12              ' R
    Mk 51, 20, 12              ' T
    Mk 27, 40, 12              ' P
    Mk 34, 41, 12              ' O
    Mk 35, 42, 12              ' I
    Mk 42, 43, 12              ' U
    Mk 43, 44, 12              ' Y
    Mk 36, 49, 12              ' L
    Mk 37, 50, 12              ' K
    Mk 45, 51, 12              ' J
    Mk 44, 52, 12              ' H
    Mk 38, 58, 12              ' M
    Mk 46, 59, 12              ' N
    Mk 54, 60, 12              ' B
    ' the digits
    Mk 64, 24, 12              ' 1
    Mk 65, 25, 12              ' 2
    Mk 57, 26, 12              ' 3
    Mk 56, 27, 12              ' 4
    Mk 49, 28, 12              ' 5
    Mk 48, 36, 12              ' 6
    Mk 41, 35, 12              ' 7
    Mk 40, 34, 12              ' 8
    Mk 33, 33, 12              ' 9
    Mk 32, 32, 12              ' 0
End Sub

Private Sub Mk(ByVal cpc As Integer, ByVal sp As Integer, ByVal md As Integer)
    map(cpc) = sp
    mmod(cpc) = md
End Sub

' read the keyboard: the Spectrum's half rows (port #FE, each with its address line low), then the CPC's matrix from them
Public Sub Scan()
#asm
            ld ({ixs}), ix
            ld ({iys}), iy
            ld hl, {rows}
            ld bc, #FEFE
            ld e, 8
rr_l:       in a, (c)
            cpl
            and #1F
            ld (hl), a
            inc hl
            rlc b
            dec e
            jr nz, rr_l
            ld e, 1                     ; what a key must not ask for now: Caps Shift when it is up (1), no Caps Shift when it is down (4),
            ld a, ({rows})
            and 1
            jr z, sc_c
            ld e, 4
sc_c:       ld a, ({rows} + 7)          ; Symbol Shift when it is up (2), no Symbol Shift when it is down (8)
            and 2
            ld a, 2
            jr z, sc_s
            ld a, 8
sc_s:       or e
            ld ({tmp}), a
            ld a, 10
            ld ({lns}), a
            ld ix, {map}
            ld iy, {Cur}
sc_ln:      ld b, 8                     ; a line of the CPC's: 8 keys, C = their bits
sc_key:     ld a, (ix+0)
            cp 255
            jr z, sc_no                 ; no such key
            ld l, a
            ld a, ({tmp})
            and (ix+{mmod}-{map})
            jr nz, sc_no
            ld a, l
            rrca
            rrca
            rrca
            and 31
            ld l, a
            ld h, 0
            ld de, {rows}
            add hl, de
            ld d, (hl)                  ; the key's half row
            ld a, (ix+0)
            and 7
            ld e, a
            inc e
            ld a, d
sc_bit:     rrca
            dec e
            jr nz, sc_bit
            jr sc_put                   ; carry: down
sc_no:      or a
sc_put:     rr c
            inc ix
            djnz sc_key
            ld a, (iy+0)
            cpl
            and c
            ld (iy+{Hits}-{Cur}), a     ; down now and not at the last Scan
            ld (iy+0), c
            inc iy
            ld hl, {lns}
            dec (hl)
            jr nz, sc_ln
            ld ix, ({ixs})
            ld iy, ({iys})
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
