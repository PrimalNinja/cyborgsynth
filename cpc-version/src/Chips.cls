' Chips - the sound chips: the CPC's AY, the PlayCity's two AYs, the Speak&SID's SID.
' Cyborg Synthesizer for the Amstrad CPC. (c) 2026 Cyborg Unicorn Pty Ltd
'
' The player stores register values in Ra (the three AYs, 16 registers each) and Rs (the SID, 32);
' Flush writes the ones that changed since they were last written, in a few machine code loops.
Option Explicit

Public HaveAy As Integer        ' AY chips present: 1 (the CPC's own), 3 (with a PlayCity)
Public HaveSid As Integer       ' a SID answered
Public Ra(47) As Byte           ' the AYs' registers: chip * 16 + register
Public Rs(31) As Byte           ' the SID's registers
Dim wa(47) As Byte              ' what the chips were last given
Dim ws(31) As Byte
Dim force As Integer
Dim spsv As Integer

' Look for the chips (as BASIC5 does) and silence them. PlayCity and SID are found by what they answer.
Public Sub Init()
    Dim a As Integer, b As Integer, c As Integer, probe As Integer
    HaveAy = 1
    HaveSid = 0
    a = Inp(&HFBDE)
    If a < 2 Then HaveSid = -1
    b = Inp(&HFBEE)
    probe = (b = 255) Or HaveSid
    If probe Then
        Out &HF882, 7                   ' a timer, a constant follows
        Out &HF882, 0
        a = Inp(&HF882)
        b = Inp(&HF882)
        c = Inp(&HF882)
        Out &HF882, 3                   ' stopped
        If (a <> b) Or (b <> c) Then
            HaveAy = 3
            Out &HF880, &H7F            ' the chips' clock as the CPC's: 1 MHz
            Out &HF880, 1
        End If
    End If
    If HaveSid Then
        Out &HFBEE, 255
        Pause
        Out &HFBEE, 4
        Pause
    End If
    Silence
End Sub

' for emulators that give the PlayCity's AYs but no timer chip (JavaCPC, CPCEC): the probe above can't see
' them, so this switches the PlayCity on or off by hand (f. on the number pad)
Public Sub TogglePlayCity()
    Silence
    If HaveAy = 3 Then
        HaveAy = 1
    Else
        HaveAy = 3
        Out &HF880, &H7F
        Out &HF880, 1
    End If
    Silence
End Sub

Private Sub Pause()
    Dim i As Integer
    For i = 1 To 200
    Next
End Sub

' every register 0, the mixers off, everything written
Public Sub Silence()
    Dim i As Integer
    For i = 0 To 47
        Ra(i) = 0
        wa(i) = 1
    Next
    For i = 0 To 2
        Ra(i * 16 + 7) = &H3F
    Next
    For i = 0 To 31
        Rs(i) = 0
        ws(i) = 1
    Next
    Rs(24) = 15                         ' the SID's volume
    Flush
End Sub

' write what changed
Public Sub Flush()
#asm
            ld ({spsv}), sp
            ld sp, (ntc_csp)
            call ch_flush
            ld sp, ({spsv})
            jp fdone
; write what changed (also called from Player's frame event, with the interrupts off)
@ch_flush:  ld hl, {Ra}
            ld de, {wa}
            ld bc, #F782
            ld a, #82
            out (c), a                  ; PPI port A an output
            ld ixl, 14
            ld ixh, 0
fa0:        ld a, (de)                  ; ---- the CPC's own AY, through the PPI
            cp (hl)
            jr z, fa0n
            ld a, (hl)
            ld (de), a
            ld bc, #F400
            ld a, ixh
            out (c), a                  ; the register number
            ld bc, #F6C0
            out (c), c                  ; select
            ld bc, #F600
            out (c), c                  ; inactive
            ld bc, #F400
            ld a, (hl)
            out (c), a                  ; the value
            ld bc, #F680
            out (c), c                  ; write
            ld bc, #F600
            out (c), c                  ; inactive
fa0n:       inc hl
            inc de
            inc ixh
            dec ixl
            jr nz, fa0
            ld bc, #F600
            out (c), c                  ; inactive; port A stays an output (#82): the firmware's own keyboard scan, on every
                                        ; interrupt, puts register 14 on port A and relies on that (with port A left as an input
                                        ; it selected register 0 and read every key as down: Shift + Ctrl + Esc reset the machine)
            ld a, ({HaveAy})
            cp 3
            jr nz, fsid
            inc hl                      ; ---- the PlayCity's right chip
            inc hl
            inc de
            inc de
            ld ixl, 14
            ld ixh, 0
fa1:        ld a, (de)
            cp (hl)
            jr z, fa1n
            ld a, (hl)
            ld (de), a
            ld bc, #F984
            ld a, ixh
            out (c), a
            ld bc, #F884
            ld a, (hl)
            out (c), a
fa1n:       inc hl
            inc de
            inc ixh
            dec ixl
            jr nz, fa1
            inc hl                      ; ---- its left chip
            inc hl
            inc de
            inc de
            ld ixl, 14
            ld ixh, 0
fa2:        ld a, (de)
            cp (hl)
            jr z, fa2n
            ld a, (hl)
            ld (de), a
            ld bc, #F988
            ld a, ixh
            out (c), a
            ld bc, #F888
            ld a, (hl)
            out (c), a
fa2n:       inc hl
            inc de
            inc ixh
            dec ixl
            jr nz, fa2
fsid:       ld a, ({HaveSid})           ; ---- the SID
            or a
            jr z, fend
            ld hl, {Rs}
            ld de, {ws}
            ld ixl, 25
            ld ixh, 0
fs0:        ld a, (de)
            cp (hl)
            jr z, fs0n
            ld a, (hl)
            ld (de), a
            ld b, #FA
            ld a, #C0
            add a, ixh
            ld c, a
            ld a, (hl)
            out (c), a
fs0n:       inc hl
            inc de
            inc ixh
            dec ixl
            jr nz, fs0
fend:       ret
fdone:
#endasm
End Sub
