' Chips - the sound chips: the Next's three TurboSound AYs, and the soft SID (Sid.cls: three voices made in software, six in the ZXN+ version, played by the DAC).
' Cyborg Synthesizer for the ZX Spectrum Next. © 2026 Cyborg Unicorn Pty Ltd
'
' The player stores register values in Ra (the three AYs, 16 registers each) and Rs (the SID, 32); Flush writes the AY registers that
' changed since they were last written. The SID registers are not written anywhere: Sid reads Rs.
Option Explicit

Public HaveAy As Integer        ' AY chips present: 3 (TurboSound)
Public HaveSid As Integer       ' a SID: always (the soft one)
Public Ra(47) As Byte           ' the AYs' registers: chip * 16 + register
Public Rs(63) As Byte           ' the SID's registers; from 32 on the second SID's (ZXN+)
Dim wa(47) As Byte              ' what the chips were last given
Dim spsv As Integer

' 28 MHz, TurboSound and the DAC on, the chips silent
Public Sub Init()
    HaveAy = 3
    HaveSid = -1
#asm
            ld bc, #243B
            ld a, 7                     ; NextReg 7: the CPU speed
            out (c), a
            inc b
            ld a, 3                     ; 28 MHz
            out (c), a
            dec b
            ld a, 8                     ; NextReg 8: TurboSound and the DACs on
            out (c), a
            inc b
            in a, (c)
            or %00001010
            out (c), a
            dec b
            ld a, 9                     ; NextReg 9: each AY mono (bits 7-5: its A, B and C together, not A left, B both, C right), so
            out (c), a                  ; that Flush can put a whole chip on one side; bit 3 (DivMMC's) is never written as 1
            inc b
            in a, (c)
            and %11110111
            or %11100000
            out (c), a
#endasm
    Silence
End Sub

' (the CPC's PlayCity switch: the Next always has its three AYs)
Public Sub TogglePlayCity()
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
    For i = 0 To 63
        Rs(i) = 0
    Next
    Rs(24) = 15                         ' the SID's volume
    Rs(56) = 15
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
; write what changed (also called from Player's event, with the interrupts off)
@ch_flush:  ld hl, {Ra}
            ld de, {wa}
            ld ixh, #FF                 ; the TurboSound chip select and where it is heard (bit 6 left, bit 5 right), as the CPC's three chips:
                                        ; #FF the first AY, the middle; #BE the second, right; #DD the third, left
fc_chip:    ld bc, #FFFD
            ld a, ixh
            out (c), a
            ld ixl, 14
            ld iyl, 0                   ; the register number
fc_reg:     ld a, (de)
            cp (hl)
            jr z, fc_nx
            ld a, (hl)
            ld (de), a
            ld bc, #FFFD
            ld a, iyl
            out (c), a                  ; the register
            ld b, #BF
            ld a, (hl)
            out (c), a                  ; the value
fc_nx:      inc hl
            inc de
            inc iyl
            dec ixl
            jr nz, fc_reg
            inc hl                      ; (registers 14 and 15 are not used)
            inc hl
            inc de
            inc de
            ld a, ixh
            ld ixh, #BE
            inc a
            jr z, fc_chip               ; it was #FF
            ld ixh, #DD
            cp #BF
            jr z, fc_chip               ; it was #BE
            ret
fdone:
#endasm
End Sub
