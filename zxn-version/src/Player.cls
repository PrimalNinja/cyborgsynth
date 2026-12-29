' Player - the sequencer and the voices (12, or 16 in the ZXN+ version: Song.NTRK).
' All machine code, run 300 times a second from NTC's interrupt handler (a frame every 6th tick) whatever the editor is doing, the song
' playing or not (the piano keys play through it): the row, the notes, the voices, the chips and the soft SID (Engine: pl_event).
' Cyborg Synthesizer for the ZX Spectrum Next. © 2026 Cyborg Unicorn Pty Ltd
'
Option Class Interrupt Frame
Option Explicit

Public Playing As Integer       ' the song is playing
Public Ended As Integer         ' the song came to its end: the event sets it with Playing 0, and the screen's side calls Stop
Public PlayPos As Integer       ' where in the order Play started
Public LoopPat As Integer       ' keep repeating the pattern at Pos
Public Pos As Integer           ' where in the order
Public Row As Integer           ' the row that played last
Public Frames As Integer        ' frames run (a count the tests read)
Public Amp(Song.NTRK - 1) As Byte          ' each voice's level 0-15, for the meters
Public Mute(Song.NTRK - 1) As Byte         ' 1: the voice is muted

Dim vn(Song.NTRK - 1) As Byte              ' the note (1-96), 0 = none
Dim vi(Song.NTRK - 1) As Byte              ' the instrument
Dim vv(Song.NTRK - 1) As Byte              ' the volume
Dim vs(Song.NTRK - 1) As Byte              ' the envelope: 0 silent, 1 attack, 2 decay, 3 hold, 4 release
Dim vt(Song.NTRK - 1) As Byte              ' frames since the note began (stops at 255)
Dim vph(Song.NTRK - 1) As Byte             ' the vibrato's phase
Dim va(Song.NTRK - 1) As Byte              ' the arpeggio's step 0-2
Dim vmx(Song.NTRK - 1) As Byte             ' the AY mixer bits this voice sets
Dim vl(Song.NTRK - 1) As Integer           ' the envelope's level 0-4095
Dim vpw(Song.NTRK - 1) As Integer          ' the SID's pulse width 0-4095
Dim vtl(Song.NTRK - 1) As Byte             ' the chip register of the tone (AY: Ra index) or the SID voice's first register
Dim vam(Song.NTRK - 1) As Byte             ' the AY amplitude register's Ra index
Dim vnz(Song.NTRK - 1) As Byte             ' the AY noise register's Ra index
Dim vbit(Song.NTRK - 1) As Byte            ' the AY mixer bit of the channel (1, 2, 4)
Dim sflt(5) As Byte             ' each SID voice's filter mode
Dim ticks As Integer            ' frames into the row
Dim rowoff As Integer           ' the row's offset into the pattern's cells
Dim started As Integer
Dim first As Byte               ' 1 until the first row is played: it is row 0 of the position Play was given, not of the one after
Dim irq As Integer              ' the event is hooked in
Dim oldv As Integer             ' what NTC's interrupt handler called before the event (ntc_irqv)
Dim estk(255) As Byte           ' the event's own stack
Dim espv As Integer
Dim tcount As Integer
Dim prl As Byte                 ' the order number the plain player last wrote to the screen
Dim pph As Byte                 ' the event's phase: 6 ticks of 300 Hz make a 50 Hz frame, a slice of the work in each
Dim pvend As Byte
Dim cv As Integer, spsave As Integer, stg As Integer, nn As Integer, lvl As Integer
Dim pnote As Integer, pins As Integer, pvol As Integer, tt As Integer, ssign As Integer, tmpm As Integer

' ready the tables and the voices
Public Sub Init()
    Dim i As Integer, c As Integer
    Tables.Init
    Engine
    For i = 0 To Song.NTRK - 1
        vs(i) = 0
        vmx(i) = 0
        Mute(i) = 0
        If i < 9 Then
            c = (i \ 3) * 16
            vtl(i) = c + (i Mod 3) * 2
            vam(i) = c + 8 + (i Mod 3)
            vnz(i) = c + 6
            vbit(i) = 1
            If i Mod 3 = 1 Then vbit(i) = 2
            If i Mod 3 = 2 Then vbit(i) = 4
        ElseIf i < 12 Then
            vtl(i) = (i - 9) * 7
        Else
            vtl(i) = 32 + (i - 12) * 7      ' the second SID
        End If
    Next
    Playing = 0
    LoopPat = 0
    Pos = 0
    Row = 0
    ticks = 0
    rowoff = 0
    started = -1
    Sid.Start
    IrqOn
End Sub

' play from order position p (looping: stay on that pattern)
Public Sub Play(ByVal p As Integer, ByVal looping As Integer)
    Pos = p
    PlayPos = p
    Row = Song.ROWS - 1             ' the first row comes at the next frame
    rowoff = Song.ROWS * Song.NTRK
    ticks = Song.Speed
    LoopPat = looping
    first = 1
    Song.Ahead                      ' its pattern and the next one into the main memory
    Playing = -1
#asm
            ld (ntc_ip), sp             ; the player's own interrupt handler while a song plays (PlainRun, below): NTC's takes a frame for 312 lines,
            ld sp, (ntc_csp)            ; and with a 60 Hz display (262) a tick that came a little late near the frame's end lost it a whole frame
            call pr_on
            ld sp, (ntc_ip)
#endasm
End Sub

Public Sub Stop()
    Dim v As Integer
    Playing = 0
    Ended = 0
#asm
            ld (ntc_ip), sp
            ld sp, (ntc_csp)
            call pr_off
            ld sp, (ntc_ip)
#endasm
    For v = 0 To Song.NTRK - 1
        NoteOff v
    Next
End Sub

Public Sub NoteOn(ByVal v As Integer, ByVal note As Integer, ByVal iv As Integer)
    NoteOnA v, note, iv             ' (the event cannot run inside the machine code: NTC lets interrupts in between keywords)
    If v >= 9 Then FilterSet
End Sub

Public Sub NoteOff(ByVal v As Integer)
    If vs(v) <> 0 Then vs(v) = 4
End Sub

' the SID filter's routing and mode, from the instruments the SID voices play (machine code: pl_filter, in Engine)
Private Sub FilterSet()
#asm
            ld ({spsave}), sp
            ld sp, (ntc_csp)
            call pl_filter
            ld sp, ({spsave})
#endasm
End Sub

' every frame, as an interrupt class (it keeps NTC's interrupt handler and its tick counting in the program, which the event hooks into)
Public Sub Tick()
    tcount = tcount + 1
    If tcount = 1 And tcount = 2 Then Update      ' (never: it keeps the voices' machine code, in Update's block, in the program)
End Sub

' ---- machine code ----------------------------------------------------------------------

' start a voice: NoteOnA voice, note, instrument * 16 + volume
Private Sub NoteOnA(ByVal v As Integer, ByVal note As Integer, ByVal iv As Integer)
#asm
            ld a, ({v})
            ld ({cv}), a
            ld a, ({note})
            ld ({pnote}), a
            ld a, ({iv})
            ld b, a
            rrca
            rrca
            rrca
            rrca
            and 15
            ld ({pins}), a
            ld a, b
            and 15
            ld ({pvol}), a
            ld ({spsave}), sp
            ld sp, (ntc_csp)
            call pl_noteon
            ld sp, ({spsave})
            jp fin
; start the voice (cv) with the note (pnote), instrument (pins) and volume (pvol): from the editor or from the event
@pl_noteon: ld hl, {vn}
            call idx
            ld a, ({pnote})
            ld (hl), a
            ld hl, {vi}
            call idx
            ld a, ({pins})
            ld (hl), a
            ld hl, {vv}
            call idx
            ld a, ({pvol})
            ld (hl), a
            IF {Song.NTRK} > 12
            ld a, ({cv})                ; the digidrum: the instrument is the sample
            cp 15
            jr nz, ns_nd
            ld hl, {vs}
            call idx
            ld (hl), 3
            ld a, ({pnote})
            ld b, a
            ld a, ({pvol})
            ld c, a
            ld a, ({pins})
            call nx_dig
            jp nsend
ns_nd:
            ENDIF
            ld hl, {vt}                 ; the time, the vibrato's phase and the arpeggio's step start at 0 (idx leaves A = cv + the
            call idx                    ; address's low byte, not 0: the old code stored that, so the slide, the noise sweep, the
            ld (hl), 0                  ; vibrato's start and the arpeggio began from garbage)
            ld hl, {vph}
            call idx
            ld (hl), 0
            ld hl, {va}
            call idx
            ld (hl), 0
            call insptr                 ; ix = the instrument
            IF {Song.NTRK} > 12
            ld a, (ix+0)                ; a 303 wave (3, 7) whose cutoff sweeps: the knob goes on from where it is, note after note
            and 11
            cp 3
            jr nz, ns_pw
            ld a, (ix+6)
            cp 8
            jr nz, ns_pk
ns_pw:
            ENDIF
            ld hl, {vpw}
            call idx2
            ld (hl), 0
            inc hl
            ld a, (ix+5)
            ld (hl), a
            IF {Song.NTRK} > 12
ns_pk:
            ENDIF
            ld a, (ix+1)
            or a
            jr nz, ns_slow
            ld de, 4095
            ld c, 2
            jr ns_set
ns_slow:    ld de, 0
            ld c, 1
ns_set:     ld hl, {vl}
            call idx2
            ld (hl), e
            inc hl
            ld (hl), d
            ld hl, {vs}
            call idx
            ld (hl), c
            ld a, ({cv})
            cp 9
            jp c, nsend
            ; ---- a SID voice: its wave (gate off), attack/decay, sustain/release, the filter
            ld hl, {vtl}
            call idx
            ld a, (hl)                  ; the voice's first register
            ld e, a
            ld d, 0
            ld hl, {Chips.Rs}
            add hl, de
            push hl
            call sidwave
            pop hl
            inc hl
            inc hl
            inc hl
            inc hl
            IF {Song.NTRK} > 12
            ld b, a
            ld a, (ix+15)               ; SLIDE 33-47: it glides from the note before, whose gate stays
            cp 33
            ld a, 0
            jr c, ns_gl
            ld a, (hl)
            and 1
ns_gl:      or b
            ENDIF
            ld (hl), a                  ; control: the wave, gate off
            inc hl
            ld a, (ix+1)
            add a, a
            add a, a
            add a, a
            add a, a
            or (ix+2)
            ld (hl), a                  ; attack, decay
            inc hl
            ld a, (ix+3)                ; sustain, scaled by the volume
            add a, a
            add a, a
            add a, a
            add a, a
            ld c, a
            ld a, ({pvol})
            or c
            ld e, a
            ld d, 0
            push hl
            ld hl, tab_vtab
            add hl, de
            ld a, (hl)
            pop hl
            add a, a
            add a, a
            add a, a
            add a, a
            or (ix+4)
            ld (hl), a                  ; sustain, release
            ld a, ({cv})
            sub 9
            ld e, a
            ld d, 0
            ld hl, {sflt}
            add hl, de
            ld a, (ix+14)
            ld (hl), a
            or a
            jr z, nsend
            ld a, (ix+12)               ; this instrument's cutoff (0-15) to the SID's 8 bits: 5/4 of it (0-18, 30 Hz to 0.9 kHz: where the soft SID's
            push bc                     ; filter works well; the old x 16 put most instruments above 4 kHz, where the filter was switched off)
            ld c, a
            srl a
            srl a
            add a, c
            pop bc
            ld e, a
            ld hl, {Chips.Rs} + 22
            IF {Song.NTRK} > 12
            ld a, ({cv})
            cp 12
            jr c, ns_s1
            ld hl, {Chips.Rs} + 32 + 22 ; the second SID's
ns_s1:
            ENDIF
            ld (hl), e
            inc hl
            ld a, (ix+13)               ; and its resonance
            add a, a
            add a, a
            add a, a
            add a, a
            ld (hl), a
nsend:      ret
; HL = HL + cv
idx:        ld a, ({cv})
            add a, l
            ld l, a
            ret nc
            inc h
            ret
; HL = HL + cv * 2
idx2:       ld a, ({cv})
            add a, a
            add a, l
            ld l, a
            ret nc
            inc h
            ret
; ix = Song.Ins + instrument of voice cv * 16
insptr:     ld hl, {vi}
            call idx
            ld a, (hl)
            ld l, a
            ld h, 0
            add hl, hl
            add hl, hl
            add hl, hl
            add hl, hl
            ld de, {Song.Ins}
            add hl, de
            push hl
            pop ix
            ret
; A = the SID control bits (no gate) for the instrument's wave (ix+0)
sidwave:    ld b, (ix+0)
            xor a
            bit 0, b
            jr z, sw1
            or #40
sw1:        bit 1, b
            jr z, sw2
            or #20
sw2:        bit 2, b
            jr z, sw3
            or #10
sw3:        bit 3, b
            ret z
            or #80
            ret
fin:
#endasm
End Sub

' the 12 voices for this frame, written into the chips' register copies (Chips.Ra, Chips.Rs)
Private Sub Update()
#asm
            ld ({spsave}), sp
            ld sp, (ntc_csp)
            call pl_update
            ld sp, ({spsave})
            jp ufin
; the 12 voices for this frame, from the editor's tick
@pl_update: xor a
            ld ({cv}), a
vloop:      call voice
            ei                          ; let an interrupt in after each voice: Update takes longer than a tick (3.3 ms),
            nop                         ; and a tick that comes while the interrupts are off is lost, and the song slows
            di
            ld a, ({cv})
            inc a
            ld ({cv}), a
            cp {Song.NTRK}
            jr nz, vloop
            call pl_mix
            ret
; the voices cv .. A-1 (the event does a few at a time)
@pl_vr:     ld ({pvend}), a
pvl:        call voice
            ld a, ({cv})
            inc a
            ld ({cv}), a
            ld hl, {pvend}
            cp (hl)
            jr nz, pvl
            ret
; the mixers: each AY's register 7 from its three voices
@pl_mix:    ld hl, {vmx}
            ld de, {Chips.Ra}+7
            ld b, 3
mxl:        ld a, (hl)
            inc hl
            or (hl)
            inc hl
            or (hl)
            inc hl
            ld (de), a
            ld a, e
            add a, 16
            ld e, a
            jr nc, mxn
            inc d
mxn:        djnz mxl
            ret

; ---- helpers
; HL = HL + cv
idx:        ld a, ({cv})
            add a, l
            ld l, a
            ret nc
            inc h
            ret
; HL = HL + cv * 2
idx2:       ld a, ({cv})
            add a, a
            add a, l
            ld l, a
            ret nc
            inc h
            ret
; HL = HL + A
addhl:      add a, l
            ld l, a
            ret nc
            inc h
            ret
; HL = A * E (8 x 8 bits); clobbers A, C, D
mul8:       ld hl, 0
            ld d, 0
            ld c, 8
mm1:        add hl, hl
            rlca
            jr nc, mm2
            add hl, de
mm2:        dec c
            jr nz, mm1
            ret
; HL = (A * E) >> B
mulsh:      call mul8
            ld a, b
            or a
            ret z
msh:        srl h
            rr l
            djnz msh
            ret
; BC = Tables.Rate(A)
getrate:    ld l, a
            ld h, 0
            add hl, hl
            ld bc, tab_rate
            add hl, bc
            ld c, (hl)
            inc hl
            ld b, (hl)
            ret
; ix = the voice's instrument
insptr:     ld hl, {vi}
            call idx
            ld a, (hl)
            ld l, a
            ld h, 0
            add hl, hl
            add hl, hl
            add hl, hl
            add hl, hl
            ld de, {Song.Ins}
            add hl, de
            push hl
            pop ix
            ret
; A = the SID control bits (no gate) for the instrument's wave (ix+0)
sd_nf:      db 0                        ; a drum's control byte this frame, #FF = not a drum
dr_s:       db 0, 7, 14, 17, 22, 29, 32, 38   ; where each drum starts
dr_t:                                   ; control, pitch (the high byte) for each frame: the C64 player's drums
            db #81, #30, #11, #0E, #11, #0A, #11, #07, #11, #05, #10, #04, #10, #03   ; kick
            db #81, #34, #11, #10, #81, #28, #81, #24, #80, #22, #80, #20, #80, #20   ; snare
            db #81, #F8, #80, #F8, #80, #F8   ; hat
            db #81, #13, #81, #13, #81, #04, #80, #13, #80, #13   ; clap
            db #81, #D0, #81, #E0, #81, #E8, #80, #E8, #80, #E8, #80, #E8, #80, #E8   ; crash
            db #81, #58, #11, #3C, #10, #3C   ; rim
            db #11, #1E, #11, #1A, #11, #16, #11, #13, #10, #10, #10, #0E   ; tom
            db 0, 0
sidwave:    ld b, (ix+0)
            xor a
            bit 0, b
            jr z, sw1
            or #40
sw1:        bit 1, b
            jr z, sw2
            or #20
sw2:        bit 2, b
            jr z, sw3
            or #10
sw3:        bit 3, b
            ret z
            or #80
            ret

; ---- one voice
voice:      ld hl, {vs}
            call idx
            ld a, (hl)
            ld ({stg}), a
            IF {Song.NTRK} > 12
            ld b, a
            ld a, ({cv})
            cp 15
            jr nz, vo_n
            ld a, b                     ; the digidrum: it plays by itself (nx_dig). A note off or a mute stops it
            and 3
            jr z, vo_o
            ld hl, {Mute}
            call idx
            ld a, (hl)
            or a
            jr nz, vo_o
            ld a, (dg_on)
            or a
            jr z, vo_o
            ld hl, {vv}
            call idx
            ld c, (hl)
            jr vo_a
vo_o:       xor a
            ld (dg_on), a
            ld c, a
            ld hl, {vs}
            call idx
            ld (hl), c
vo_a:       ld hl, {Amp}
            call idx
            ld (hl), c
vo_r:       ret
vo_n:       ld a, b
            ENDIF
            or a
            jp z, vsilent
            call insptr
            ; ---- the envelope: DE = the level
            ld hl, {vl}
            call idx2
            ld e, (hl)
            inc hl
            ld d, (hl)
            ld a, ({stg})
            cp 1
            jr z, e_att
            cp 2
            jr z, e_dec
            cp 3
            jp z, e_done
            ; release
            ld a, (ix+4)
            call getrate
            ex de, hl
            or a
            sbc hl, bc
            ex de, hl
            jr c, e_rend
            ld a, d
            or e
            jr nz, e_done
e_rend:     ld de, 0
            xor a
            ld ({stg}), a
            jr e_done
e_att:      ld a, (ix+1)
            call getrate
            ex de, hl
            add hl, bc
            ex de, hl
            ld a, d
            cp 16
            jr c, e_done
            ld de, 4095
            ld a, 2
            ld ({stg}), a
            jr e_done
e_dec:      ld a, (ix+2)
            call getrate
            ex de, hl
            or a
            sbc hl, bc
            jr c, e_dhit
            ex de, hl
            ld a, (ix+3)
            ld h, a
            ld l, 255
            or a
            sbc hl, de                  ; the sustain level - the level
            jr c, e_done                ; the level is above it still
e_dhit:     ld a, (ix+3)
            ld d, a
            ld e, 255
            ld a, 3
            ld ({stg}), a
e_done:     ld ({lvl}), de
            ld hl, {vl}
            call idx2
            ld (hl), e
            inc hl
            ld (hl), d
            ld hl, {vs}
            call idx
            ld a, ({stg})
            ld (hl), a
            ; ---- the note after the arpeggio -> nn
            ld hl, {vn}
            call idx
            ld a, (hl)
            dec a
            ld ({nn}), a
            ld a, (ix+9)
            or (ix+10)
            jr z, noarp
            ld hl, {va}
            call idx
            ld a, (hl)
            ld b, a
            inc a
            cp 3
            jr c, ar1
            xor a
ar1:        ld (hl), a
            ld a, b
            cp 1
            jr nz, ar2
            ld a, ({nn})
            add a, (ix+9)
            ld ({nn}), a
            jr noarp
ar2:        cp 2
            jr nz, noarp
            ld a, ({nn})
            add a, (ix+10)
            ld ({nn}), a
noarp:      ld a, ({nn})
            cp 96
            jr c, nn_ok
            ld a, 95
            ld ({nn}), a
nn_ok:      ld hl, {vt}                 ; the time, kept for the slide, moved on
            call idx
            ld a, (hl)
            ld ({tt}), a
            inc a
            jr z, tt_sat
            ld (hl), a
            jr tt_sat
; the slide: A = the instrument's field. C = how many semitones, A = the time: 0-15 falls over 16 frames, 16-31 is the same over 4
sl_get:     ld c, a
            ld a, ({tt})
            bit 4, c
sl_rz:      ret z
            res 4, c
            cp 4
            jr c, sl_1
            ld a, 4
sl_1:       add a, a
            add a, a
sl_rx:      ret
tt_sat:     ld a, ({cv})
            cp 9
            jp nc, sidv
            ; ======== an AY voice: DE = the period
            ld a, ({nn})
            ld l, a
            ld h, 0
            add hl, hl
            ld de, tab_per
            add hl, de
            ld e, (hl)
            inc hl
            ld d, (hl)
            ld a, (ix+15)               ; the slide: p - ((p >> 4) * s * (16 - t)) >> 4
            or a
            jr z, ay_nosl
            IF {Song.NTRK} > 12
            cp 32                       ; (the glide is the SID's)
            jr nc, ay_nosl
            ENDIF
            call sl_get                 ; C = s, A = t
            cp 16
            jr nc, ay_nosl
            ld b, a
            ld a, 16
            sub b                       ; A = 16 - t
            push de                     ; the period
            ld e, c
            call mul8                   ; HL = s * (16 - t)
            ld ({tmpm}), hl
            pop de
            push de
            ld b, d
            ld c, e
            srl b
            rr c
            srl b
            rr c
            srl b
            rr c
            srl b
            rr c                        ; C = p >> 4
            ld e, c
            ld a, ({tmpm})
            ld b, 4
            call mulsh                  ; HL = the amount
            pop de
            ex de, hl
            or a
            sbc hl, de
            ex de, hl                   ; DE = p - the amount
ay_nosl:    ld a, (ix+7)                ; the vibrato: p +- ((p >> 6) * |tri| * depth) >> 6
            or a
            jr z, ay_novib
            push de
            call vibmag                 ; A = |tri| * depth, ssign = 1 when negative
            ld c, a
            pop de
            push de
            ld h, d
            ld l, e
            add hl, hl
            add hl, hl                  ; p << 2: H = p >> 6
            ld e, h
            ld a, c
            ld b, 6
            call mulsh
            pop de
            ld a, ({ssign})
            or a
            jr nz, ay_vneg
            add hl, de
            ex de, hl
            jr ay_novib
ay_vneg:    ex de, hl
            or a
            sbc hl, de
            ex de, hl
ay_novib:   ld a, d                     ; keep 1 .. 4095
            cp #80
            jr c, ay_c1
            ld de, 1
ay_c1:      ld a, d
            cp 16
            jr c, ay_c2
            ld de, 4095
ay_c2:      ld a, d
            or e
            jr nz, ay_c3
            ld e, 1
ay_c3:      push de
            ld hl, {vtl}
            call idx
            ld a, (hl)
            ld hl, {Chips.Ra}
            call addhl
            pop de
            ld (hl), e
            inc hl
            ld (hl), d
            ; the mixer bits, the noise
            ld hl, {vbit}
            call idx
            ld b, (hl)                  ; the channel's bit
            ld c, 0                     ; the bits this voice sets
            ld a, (ix+0)
            and 7
            jr nz, ay_t
            ld c, b                     ; no tone: tone off
ay_t:       ld a, (ix+0)
            and 8
            jr nz, ay_n
            ld a, b                     ; no noise: noise off (bit * 8)
            add a, a
            add a, a
            add a, a
            add a, c
            ld c, a
            jr ay_nz
ay_n:       ld a, ({tt})                ; the noise period, falling with the slide
            ld e, (ix+15)
            bit 4, e
            jr z, ay_n0
            res 4, e
            add a, a                    ; (the fast ones: four times the time)
            jr c, ay_n3
            add a, a
            jr nc, ay_n0
ay_n3:      ld a, 16
ay_n0:      cp 16
            jr c, ay_n1
            ld a, 16
ay_n1:
            push bc
            ld b, 3
            call mulsh
            pop bc
            ld a, l
            add a, (ix+11)
            cp 32
            jr c, ay_n2
            ld a, 31
ay_n2:      ld d, a
            push bc
            ld hl, {vnz}
            call idx
            ld a, (hl)
            ld hl, {Chips.Ra}
            call addhl
            ld (hl), d
            pop bc
ay_nz:      ld hl, {vmx}
            call idx
            ld (hl), c
            ; the amplitude: Vtab(level * 16 + volume), muted = 0
            ld a, ({lvl}+1)
            add a, a
            add a, a
            add a, a
            add a, a
            ld c, a
            ld hl, {vv}
            call idx
            ld a, (hl)
            or c
            ld e, a
            ld d, 0
            ld hl, tab_vtab
            add hl, de
            ld a, (hl)
            ld c, a
            ld hl, {Mute}
            call idx
            ld a, (hl)
            or a
            jr z, ay_a1
            ld c, 0
ay_a1:      ld hl, {Amp}
            call idx
            ld (hl), c
            ld hl, {vam}
            call idx
            ld a, (hl)
            ld hl, {Chips.Ra}
            call addhl
            ld (hl), c
            ret
            ; ======== a SID voice: DE = the frequency
sidv:       ld a, ({nn})
            ld l, a
            ld h, 0
            add hl, hl
            ld de, tab_sfq
            add hl, de
            ld e, (hl)
            inc hl
            ld d, (hl)
            ld a, (ix+15)               ; the slide: f + (f >> 8) * s * (16 - t)
            or a
            jr z, sd_nosl
            IF {Song.NTRK} > 12
            cp 32
            jr nc, sd_nosl
            ENDIF
            call sl_get                 ; C = s, A = t
            cp 16
            jr nc, sd_nosl
            ld b, a
            ld a, 16
            sub b
            push de
            ld e, c
            call mul8                   ; HL = s * (16 - t)
            pop de
            ld a, l
            push de
            ld e, d
            ld b, 0
            call mulsh                  ; HL = (f >> 8) * m
            pop de
            bit 4, (ix+15)              ; a fast one falls twice as far (up to 19 semitones)
            jr z, sd_s0
            add hl, hl
            jr c, sd_s9
sd_s0:      add hl, de
            jr nc, sd_s1
sd_s9:      ld hl, #FFFF
sd_s1:      ex de, hl
sd_nosl:    ld a, (ix+7)                ; the vibrato: f +- (f >> 8) * |tri| * depth >> 4
            or a
            jr z, sd_novib
            push de
            call vibmag
            pop de
            push de
            ld e, d
            ld b, 4
            call mulsh
            pop de
            ld a, ({ssign})
            or a
            jr nz, sd_vneg
            add hl, de
            jr nc, sd_v1
            ld hl, #FFFF
sd_v1:      ex de, hl
            jr sd_novib
sd_vneg:    ex de, hl
            or a
            sbc hl, de
            ex de, hl
sd_novib:   ld a, #FF
            ld (sd_nf), a
            ld a, (ix+0)                ; a drum: WAVE 0, NOISE 1-7. Its wave and pitch are read for each frame, the note does not matter
            or a
            jr nz, sd_nn
            ld a, (ix+11)
            dec a
            cp 7
            jr nc, sd_nn
            ld hl, dr_s
            call addhl
            ld a, ({tt})
            add a, (hl)                 ; the frame's place in the table
            jr c, sd_de
            inc hl
            cp (hl)
            jr c, sd_dn
sd_de:      ld a, 38                    ; past its last frame: silent
sd_dn:      add a, a
            ld hl, dr_t
            call addhl
            ld a, (hl)
            ld (sd_nf), a
            inc hl
            ld d, (hl)
            ld e, 0
sd_nn:      push de
            ld hl, {vtl}
            call idx
            ld a, (hl)
            ld hl, {Chips.Rs}
            call addhl
            pop de
            ld (hl), e
            inc hl
            ld (hl), d
            ; the pulse width sweeps
            ld a, (ix+6)
            cp 8
            jr z, sd_pw
            sub 8
            ld l, a
            ld h, 0
            jr nc, sd_p1
            ld h, #FF
sd_p1:      add hl, hl
            add hl, hl                  ; (sweep - 8) * 4
            ex de, hl
            push de
            ld hl, {vpw}
            call idx2
            ld c, (hl)
            inc hl
            ld b, (hl)
            pop de
            ld h, b
            ld l, c
            add hl, de                  ; + the step
            ld a, h                     ; keep 128 .. 3968
            cp #80
            jr c, sd_p2
            ld hl, 128
sd_p2:      ld a, h
            cp 15
            jr c, sd_p3
            jr nz, sd_p4
            ld a, l
            cp #81
            jr c, sd_p3
sd_p4:      ld hl, 3968
sd_p3:      ex de, hl
            ld hl, {vpw}
            call idx2
            ld (hl), e
            inc hl
            ld (hl), d
sd_pw:      ld hl, {vpw}
            call idx2
            ld e, (hl)
            inc hl
            ld d, (hl)
            ld hl, {vtl}
            call idx
            ld a, (hl)
            add a, 2
            ld hl, {Chips.Rs}
            call addhl
            ld (hl), e
            inc hl
            IF {Song.NTRK} > 12
            ld a, (ix+15)               ; SLIDE 33-47: the soft SID's glide, 1-15, in the bits a pulse width does not use
            sub 32
            jr nc, sd_gl
            xor a
sd_gl:      add a, a
            add a, a
            add a, a
            add a, a
            or d
            ld d, a
            ENDIF
            ld (hl), d
            inc hl                      ; the control register: wave + gate
            call sidwave
            ld c, a
            ld a, ({stg})
            cp 4
            jr z, sd_g
            or a
            jr z, sd_g
            ld hl, {Mute}
            call idx
            ld a, (hl)
            or a
            jr nz, sd_g
            inc c                       ; gate on
sd_g:       ld a, (sd_nf)
            inc a
            jr z, sd_g0
            dec a
            ld b, a
            ld a, c
            and 1
            ld c, b                     ; a drum: its own wave and gate, while the voice's is on
            jr nz, sd_g0
            res 0, c
sd_g0:      ld hl, {vtl}
            call idx
            ld a, (hl)
            add a, 4
            ld hl, {Chips.Rs}
            call addhl
            ld (hl), c
            ; the meter
            ld a, ({lvl}+1)
            add a, a
            add a, a
            add a, a
            add a, a
            ld c, a
            ld hl, {vv}
            call idx
            ld a, (hl)
            or c
            ld e, a
            ld d, 0
            ld hl, tab_vtab
            add hl, de
            ld c, (hl)
            ld hl, {Amp}
            call idx                    ; (idx leaves A = cv + the address's low byte)
            ld (hl), c
            ret
            ; ======== silent
vsilent:    ld hl, {Amp}
            call idx
            ld (hl), 0
            ld a, ({cv})
            cp 9
            jr nc, vs_sid
            ld hl, {vam}
            call idx
            ld a, (hl)
            ld hl, {Chips.Ra}
            call addhl
            ld (hl), 0
            ld hl, {vbit}
            call idx
            ld a, (hl)                  ; tone and noise off: bit * 9
            ld c, a
            add a, a
            add a, a
            add a, a
            add a, c
            ld c, a
            ld hl, {vmx}
            call idx
            ld (hl), c
            ret
vs_sid:     ld hl, {vtl}
            call idx
            ld a, (hl)
            add a, 4
            ld hl, {Chips.Rs}
            call addhl
            ld a, (hl)
            and #FE                     ; the gate off
            ld (hl), a
            ret
; the vibrato: A = |triangle| * depth, ssign = 1 if the triangle is negative; the phase moves on
vibmag:     ld hl, {vph}
            call idx
            ld a, (hl)
            ld c, a
            add a, (ix+8)               ; the phase moves on by the rate
            and 63
            ld (hl), a
            ld a, c
            ld hl, tab_tri
            call addhl
            ld a, (hl)                  ; the triangle, -16 .. 16
            ld c, 0
            bit 7, a
            jr z, vm1
            neg
            ld c, 1
vm1:        ld e, a
            ld a, c
            ld ({ssign}), a
            ld a, (ix+7)
            call mul8                   ; HL = |tri| * depth (at most 240)
            ld a, l
            ret
ufin:
#endasm
End Sub

' ---- the song, run by the firmware's fast ticker event -----------------------------------------------

' Engine: only its machine code matters (it jumps over it when called): the sequencer, the filter, the event
' and the calls that put the event in and take it out. Init calls it once so that the compiler keeps it.
Public Sub Engine()
#asm
            jp eng_over
; ---- the sequencer: the next row, and the cells of every track (what DoRow did in BASIC)
@pl_row:    ld hl, ({Row})
            inc hl
            ld ({Row}), hl
            ld hl, ({rowoff})
            ld de, {Song.NTRK}
            add hl, de
            ld ({rowoff}), hl
            ld hl, ({Row})
            ld de, 32
            or a
            sbc hl, de
            jr c, pr_ok                 ; still in the pattern
            ld hl, 0
            ld ({Row}), hl
            ld ({rowoff}), hl
            ld hl, ({LoopPat})
            ld a, h
            or l
            jr nz, pr_ok                ; looping the pattern: stay
            ld hl, {first}
            ld a, (hl)
            ld (hl), h                  ; (not 0, not 1: played)
            dec a
            jr z, pr_ok                 ; the first row
            ld hl, ({Pos})
            inc hl
            ld ({Pos}), hl
            ld de, ({Song.OrdLen})
            or a
            sbc hl, de
            jr c, pr_ok
            ld hl, 0                    ; the end of the song: it stops, back at the position it was started from (Row is 0 already)
            ld ({Playing}), hl
            dec hl
            ld ({Ended}), hl
            ld hl, ({PlayPos})
            ld ({Pos}), hl
            jp pr_done
pr_ok:      ld hl, ({Pos})
            ld de, {Song.Ord}
            add hl, de
            ld l, (hl)                  ; the pattern
            ld h, 0
            ld de, {Song.Slo}
            add hl, de
            ld a, (hl)                  ; the slot it is in
            cp 253
            jp nc, pr_done              ; (not there: Song.Ahead keeps it from happening)
            add a, a
            ld l, a
            ld h, 0
            ld de, {Song.Sbase}
            add hl, de
            ld a, (hl)
            inc hl
            ld h, (hl)
            ld l, a
            ld de, ({rowoff})
            add hl, de
            ld de, {Song.Cn}
            add hl, de
            push hl
            pop ix                      ; the row's notes
            ld de, {Song.Cx} - {Song.Cn}
            add hl, de
            push hl
            pop iy                      ; the row's instrument / volume bytes
            xor a
            ld ({cv}), a
pr_t:       ld a, (ix+0)
            or a
            jr z, pr_nx
            cp 97
            jr z, pr_off
            ld a, ({cv})
            ld e, a
            ld d, 0
            ld hl, {Mute}
            add hl, de
            ld a, (hl)
            or a
            jr nz, pr_nx                ; muted
            ld a, (ix+0)
            ld ({pnote}), a
            ld a, (iy+0)
            ld b, a
            rrca
            rrca
            rrca
            rrca
            and 15
            ld ({pins}), a
            ld a, b
            and 15
            ld ({pvol}), a
            push ix
            push iy
            call pl_noteon
            ld a, ({cv})
            cp 9
            call nc, pl_filter          ; a SID voice: the filter again
            pop iy
            pop ix
            jr pr_nx
pr_off:     ld a, ({cv})                ; note off: the envelope goes to release
            ld e, a
            ld d, 0
            ld hl, {vs}
            add hl, de
            ld a, (hl)
            or a
            jr z, pr_nx
            ld (hl), 4
pr_nx:      inc ix
            inc iy
            ld a, ({cv})
            inc a
            ld ({cv}), a
            cp {Song.NTRK}
            jp nz, pr_t
pr_done:    ret                         ; (labelled: NTC turns a lone ret in this block into a jump to the thread)
; ---- the SID filter's routing and mode from the instruments the three SID voices play
@pl_filter: ld hl, {sflt}
            ld ix, {Chips.Rs}
            IF {Song.NTRK} > 12
            call pf_sid
            ld hl, {sflt} + 3           ; the second SID
            ld ix, {Chips.Rs} + 32
            ENDIF
pf_sid:
            ld d, 0                     ; the routing
            ld e, 0                     ; the mode
            ld c, 1
            ld b, 3
pf_l:       ld a, (hl)
            or a
            jr z, pf_n
            ld a, d
            or c
            ld d, a
            ld a, e
            or a
            jr nz, pf_n                 ; the first voice with a mode decides
            ld a, (hl)
            cp 1
            jr nz, pf_2
            ld e, 16
            jr pf_n
pf_2:       cp 2
            jr nz, pf_3
            ld e, 32
            jr pf_n
pf_3:       cp 3
            jr nz, pf_n
            ld e, 64
pf_n:       inc hl
            sla c
            djnz pf_l
            ld a, (ix+23)
            and 240
            add a, d
            ld (ix+23), a
            ld a, e
            add a, 15
            ld (ix+24), a
pf_done:    ret
; ---- the event, 300 times a second from NTC's interrupt handler (it calls it once for every tick, the missed ones too, on the real stack,
; with C = 1 for a frame's first tick). The registers it keeps (AF and HL in the alternates, as the handler has them) are saved here, and
; the event runs on its own stack, with the interrupts off. A frame is 6 ticks and each does a slice of the frame's work: 0 the
; sequencer, 1-3 the voices a third at a time, 4 the mixers, 5 the chips; the soft SID's samples are made in every tick.
@pl_event:  push bc
            push de
            push hl
            push ix
            push iy
            ex af, af'
            push af
            ex af, af'
            exx
            push bc
            push de
            push hl
            exx
            ld ({espv}), sp
            ld sp, {estk} + 256
            call nx_tick                ; the soft SID
            ld a, ({pph})
            inc a
            cp 6
            jr c, pe_s
            xor a
pe_s:       ld ({pph}), a
            or a
            jr z, pe_0
            dec a
            jr z, pe_1
            dec a
            jr z, pe_2
            dec a
            jr z, pe_3
            dec a
            jr z, pe_4
            call ch_flush               ; 5: what changed, to the chips
            jr pe_x
pe_0:       ld hl, ({Frames})
            inc hl
            ld ({Frames}), hl
            ld hl, ({Playing})
            ld a, h
            or l
            jr z, pe_x
            ld hl, ({ticks})
            inc hl
            ld ({ticks}), hl
            ld de, ({Song.Speed})
            or a
            sbc hl, de
            jr c, pe_x                  ; not yet a row
            ld hl, 0
            ld ({ticks}), hl
            call pl_row
            jr pe_x
pe_1:       xor a
            ld ({cv}), a
            ld a, {Song.NTRK} / 3
            call pl_vr
            jr pe_x
pe_2:       ld a, {Song.NTRK} * 2 / 3
            call pl_vr
            jr pe_x
pe_3:       ld a, {Song.NTRK}
            call pl_vr
            jr pe_x
pe_4:       call pl_mix
pe_x:       ld sp, ({espv})
            exx
            pop hl
            pop de
            pop bc
            exx
            ex af, af'
            pop af
            ex af, af'
            pop iy
            pop ix
            pop hl
            pop de
            pop bc
            ld hl, ({oldv})             ; what the handler called before: the interrupt classes' counting
            ld a, h
            or l
            jr z, pe_ret
            jp (hl)
pe_ret:     ret
eng_over:
#endasm
End Sub

' hook the event into NTC's interrupt handler (ntc_irqv: what it calls for each tick), in front of what was there
Private Sub IrqOn()
    If irq = 0 Then
        irq = -1
        pph = 5
#asm
            di
            ld hl, (ntc_irqv)
            ld ({oldv}), hl
            ld hl, pl_event
            ld (ntc_irqv), hl
            ld hl, ntc_irq              ; the Next's held interrupt: NextReg #C0 bit 0 (hw IM2 mode) latches the line interrupt until the Z80
            ld (irq_vt + 1), hl         ; takes it, but only with the Z80 in IM 2 (in IM 1 it gives no interrupt at all). So: IM 2, its 16
            ld hl, #D400                ; vectors (#D400, free RAM under the tilemap) all at NTC's handler, which ends with reti
            ld b, 16
irq_vt:     ld de, 0
irq_vl:     ld (hl), e
            inc hl
            ld (hl), d
            inc hl
            djnz irq_vl
            ld a, #D4
            ld i, a
            im 2
            ld bc, #243B
            ld a, #C4                   ; the line interrupt only (bit 1)
            out (c), a
            inc b
            ld a, 2
            out (c), a
            dec b
            ld a, #C0                   ; hw IM2 mode, vector base 0
            out (c), a
            inc b
            ld a, 1
            out (c), a
            dec b
            ld a, (ntc_zxsel)
            out (c), a                  ; (interrupts stay off: SP is the thread here, NTC lets them in at its next safe point)
#endasm
    End If
End Sub

' FileBegin / FileEnd: round a song file's load or save. The DOS call puts the ROM over #0000-#3FFF and uses #5C00, where the event's code is, and
' may page over #C000-#FFFF, where the DAC's ring and the vectors are. So the event is unhooked, the DMA stopped with the DAC at its middle, and
' the interrupts are NTC's usual ones (IM 1, the pulse: the SD driver wants them) until the file is done.
Public Sub FileBegin()
    IrqOff
#asm
            im 1
            ld bc, #243B
            ld a, #C0                   ; hw IM2 mode off
            out (c), a
            inc b
            xor a
            out (c), a
            dec b
            ld a, (ntc_zxsel)
            out (c), a
            ld a, #83                   ; the DMA off
            out (#6B), a
            ld bc, #00DF
            ld a, 128
            out (c), a
#endasm
End Sub

Public Sub FileEnd()
#asm
            ld hl, #D000                ; the ring (NXRING, Sid.cls) silent, and the DMA on it again
            ld de, #D001
            ld bc, 1023
            ld (hl), 128
            ldir
            ld hl, nx_dma
            ld bc, (nx_dma_end - nx_dma) * 256 + #6B
            otir
#endasm
    IrqOn
End Sub

' take the event out
Private Sub IrqOff()
    If irq <> 0 Then
#asm
            di
            ld hl, ({oldv})
            ld (ntc_irqv), hl
#endasm
        irq = 0
    End If
End Sub

' PlainRun: the plain player, 100% assembler and nothing of NTC's in its clock. NTC's thread is not running while this does (it goes to the real
' stack, ntc_csp, as the NTC.md says for any #asm that calls). The player points the 16 interrupt vectors (#D400, IM 2: see IrqOn) at its OWN
' handler, pr_isr, and sets the Next's line interrupt itself (NextReg #22 / #23: every 52 raster lines, 6 to a frame, 300 a second; the
' handler sets the next line each time, and gives its reti before the event: the Next holds an interrupt that comes after it until it is
' taken, so an event that runs over makes the next tick late, never lost. The handler runs the player's event (pl_event) once for each interrupt. The loop in between is HALT: it wakes on each
' tick, looks at the song, the CAPS+SPACE keys and the order number (its two characters written straight to the text screen at row 14,
' column 40) and halts again, with the interrupts on all the time. At the end the vectors, NTC's line chain and the song's event hook are
' put back, interrupts off, return to NTC.
Public Sub PlainRun()
#asm
            ld (ntc_ip), sp
            ld sp, (ntc_csp)
            ld a, 255
            ld ({prl}), a
            di
            call pr_on                  ; the player's own interrupt handler (Play has put it in already: from line 0 again)
pr_loop:    ei
            halt                        ; one tick
            ld hl, ({Playing})
            ld a, h
            or l
            jp z, pr_end                ; the song has ended
            ld bc, #FEFE
            in a, (c)
            bit 0, a
            jr nz, pr_nokey             ; no CAPS
            ld bc, #7FFE
            in a, (c)
            bit 0, a
            jp z, pr_end                ; CAPS+SPACE
pr_nokey:   ld a, ({Pos})
            ld hl, {prl}
            cp (hl)
            jp z, pr_loop
            ld (hl), a
            ld c, a
            rrca
            rrca
            rrca
            rrca
            call pr_hex
            ld (#E000 + 14 * 80 + 40), a
            ld a, c
            call pr_hex
            ld (#E000 + 14 * 80 + 41), a
            di
            push ix
            call so_ahead               ; the pattern after this one into the main memory
            pop ix
            jp pr_loop
; the handler: the next line is set first (so the event's length does not matter), then the event - once for each line passed (a tick that comes
; more than 52 lines late finds its next line gone by: it would not come round for a whole frame)
pr_isr:     call pr_ack                 ; the interrupt is over for the Next at once (its reti), with the Z80's still off: see pr_ack
            push af
            push bc
            push de
            push hl
            ld a, 1
pr_more:    push af
            call pr_adv
            call pr_late
            pop de                      ; (D = the ticks to run; the flags of pr_late are kept)
            ld a, d
            jr nc, pr_run
            inc a
            cp 7
            jr c, pr_more
pr_run:     push af
            ld a, (ntc_zxsel)           ; the NextReg the code it came in on had selected
            ld bc, #243B
            out (c), a
            pop af
pr_ev:      push af
            call pl_event               ; (a tick that comes while this runs is held by the Next, and taken after the ei)
            pop af
            dec a
            jr nz, pr_ev
            pop hl
            pop de
            pop bc
            pop af
            ei
pr_ret:     ret
; A line interrupt that comes between the Next's taking of one and its reti is not held: the reti clears it, and the line comes round again only
; a frame later (seven ticks lost, the ring played again: im2_peripheral.vhd, im2_isr_serviced). So the reti comes first
pr_ack:     reti
; carry set: the raster has passed the line pr_nl already (it is up to 200 lines behind the raster, not ahead of it)
pr_late:    ld bc, #243B                ; DE = the raster line now (#1E bit 8, #1F: read again until bit 8 holds)
pr_rd:      ld a, #1E
            out (c), a
            inc b
            in d, (c)
            dec b
            ld a, #1F
            out (c), a
            inc b
            in e, (c)
            dec b
            ld a, #1E
            out (c), a
            inc b
            in a, (c)
            dec b
            cp d
            jr nz, pr_rd
            and 1
            ld d, a
            ex de, hl
            ld de, (pr_nl)
            or a
            sbc hl, de                  ; now - the line, from 0 to the lines of a frame
            jr nc, pr_lt
            ld de, (pr_lns)
            add hl, de
pr_lt:      ld de, 200
            or a
            sbc hl, de
            ret
pr_adv:     ld hl, (pr_nl)              ; the next tick's line: 52 on, less the frame's lines when that is past the last one, and set
            ld de, 52
            add hl, de
            push hl
            ld de, (pr_lns)
            or a
            sbc hl, de
            jr c, pr_nw                 ; under it: the line as it is
            ex (sp), hl                 ; wrapped (HL = the difference)
pr_nw:      pop hl
            ld (pr_nl), hl
pr_set:     ld bc, #243B                ; the line interrupt at line HL (NextReg #23: bits 0-7, #22: bit 8 | 6 = the ULA's off, the line interrupt on)
            ld a, #23
            out (c), a
            inc b
            out (c), l
            dec b
            ld a, #22
            out (c), a
            inc b
            ld a, h
            or 6
            out (c), a
            ret
pr_nl:      dw 0
pr_lns:     dw 312                      ; the lines of a frame: 312 (a tick every 52: 300 a second at 50 Hz), 262 with a 60 Hz display (302 a second)
pr_ov:      dw 0
pr_mine:    db 0                        ; 1 = the handler is in
pr_end:     di
            call pr_off
            jp pr_fin
; the handler in: the 16 vectors (#D400, IM 2) at pr_isr, the line interrupt at line 0. Interrupts off, on the real stack
@pr_on:     ld de, pr_isr
            call pr_vec
            ld hl, pr_mine
            ld a, (hl)
            ld (hl), 1
            or a
            jr nz, pr_o1
            ld hl, ({oldv})             ; the event does not chain to NTC's interrupt classes while it is in
            ld (pr_ov), hl
pr_o1:      ld hl, 312
            ld bc, #243B
            ld a, 5                     ; NextReg 5 bit 2: a 60 Hz display
            out (c), a
            inc b
            in a, (c)
            and 4
            jr z, pr_o2
            ld hl, 262
pr_o2:      ld (pr_lns), hl
            ld hl, 0
            ld ({oldv}), hl
            ld a, 5
            ld ({pph}), a               ; the next tick is a frame's first
            ld (pr_nl), hl
            call pr_set                 ; the line interrupt at line 0 (HL = 0), the ULA's frame interrupt off
            jr pr_sl
; and out: NTC's handler back, if it was in
@pr_off:    ld hl, pr_mine
            ld a, (hl)
            or a
            ret z
            ld (hl), 0
            ld de, ntc_irq
            call pr_vec
            ld hl, (pr_ov)
            ld ({oldv}), hl
            ld hl, 0
            ld (ntc_zxline), hl         ; NTC's line chain from line 0 again
            call pr_set
pr_sl:      ld a, (ntc_zxsel)
            ld bc, #243B
            out (c), a
            ret
pr_vec:     ld hl, #D400
            ld b, 16
pr_vl:      ld (hl), e
            inc hl
            ld (hl), d
            inc hl
            djnz pr_vl
            ret
pr_hex:     and 15
            add a, 48
            cp 58
            ret c
            add a, 7
            ret
pr_fin:     ld sp, (ntc_ip)
#endasm
End Sub
