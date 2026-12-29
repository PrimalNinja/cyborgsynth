' Player - the sequencer and the 12 voices.
' While the song plays it is all machine code, run by the firmware's fast ticker event (300 a second, a frame every 6th) whatever the
' editor is doing: the row, the notes, the voices and the chips (Engine: pl_event). Stopped, the editor's own frame tick
' (Tick, an interrupt class) keeps the voices going for the piano keys.
' Cyborg Synthesizer for the Amstrad CPC. © 2026 Cyborg Unicorn Pty Ltd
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
Public Amp(11) As Byte          ' each voice's level 0-15, for the meters
Public Mute(11) As Byte         ' 1: the voice is muted

Dim vn(11) As Byte              ' the note (1-96), 0 = none
Dim vi(11) As Byte              ' the instrument
Dim vv(11) As Byte              ' the volume
Dim vs(11) As Byte              ' the envelope: 0 silent, 1 attack, 2 decay, 3 hold, 4 release
Dim vt(11) As Byte              ' frames since the note began (stops at 255)
Dim vph(11) As Byte             ' the vibrato's phase
Dim va(11) As Byte              ' the arpeggio's step 0-2
Dim vmx(11) As Byte             ' the AY mixer bits this voice sets
Dim vl(11) As Integer           ' the envelope's level 0-4095
Dim vpw(11) As Integer          ' the SID's pulse width 0-4095
Dim vtl(11) As Byte             ' the chip register of the tone (AY: Ra index) or the SID voice's first register
Dim vam(11) As Byte             ' the AY amplitude register's Ra index
Dim vnz(11) As Byte             ' the AY noise register's Ra index
Dim vbit(11) As Byte            ' the AY mixer bit of the channel (1, 2, 4)
Dim sflt(2) As Byte             ' each SID voice's filter mode
Dim ticks As Integer            ' frames into the row
Dim rowoff As Integer           ' the row's offset into the pattern's cells
Dim started As Integer
Dim first As Byte               ' 1 until the first row is played: it is row 0 of the position Play was given, not of the one after
Dim irq As Integer              ' the frame event is running the song: the editor's tick leaves the voices alone
Dim fblk(15) As Byte            ' the ticker event's block (in the central 32K, as the firmware wants)
Dim prl As Byte                 ' the order number the plain player last drew
Dim pph As Byte                 ' the event's phase: 6 ticks of 300 Hz make a 50 Hz frame, a slice of the work in each
Dim pvend As Byte
Dim cv As Integer, spsave As Integer, stg As Integer, nn As Integer, lvl As Integer
Dim pnote As Integer, pins As Integer, pvol As Integer, tt As Integer, ssign As Integer, tmpm As Integer

' ready the tables and the voices
Public Sub Init()
    Tables.Init
    Engine
#asm
            ld hl, in_t
            ld de, {vtl}
            ld bc, 12
            ldir
            ld de, {vam}
            ld c, 12
            ldir
            ld de, {vnz}
            ld c, 12
            ldir
            ld de, {vbit}
            ld c, 12
            ldir
            jr in_e
            ; for each voice: vtl, vam, vnz, vbit (the last three for the AYs' only)
in_t:       db 0, 2, 4, 16, 18, 20, 32, 34, 36, 0, 7, 14
            db 8, 9, 10, 24, 25, 26, 40, 41, 42, 0, 0, 0
            db 6, 6, 6, 22, 22, 22, 38, 38, 38, 0, 0, 0
            db 1, 2, 4, 1, 2, 4, 1, 2, 4, 0, 0, 0
in_e:
#endasm
    started = -1                    ' (everything else starts as 0)
End Sub

' play from order position p (looping: stay on that pattern). plain = -1: the plain player's start, no firmware ticker (PlainRun owns the interrupt)
Public Sub Play(ByVal p As Integer, ByVal looping As Integer, ByVal plain As Integer)
    Pos = p
    PlayPos = p
    Row = Song.ROWS - 1             ' the first row comes at the next frame
    rowoff = Song.ROWS * Song.NTRK
    ticks = Song.Speed
    LoopPat = looping
    first = 1
    Song.Ahead                      ' its pattern and the next one into the main memory
    Playing = -1
    If plain = 0 Then IrqOn
End Sub

Public Sub Stop()
    Dim v As Integer
    IrqOff
    Playing = 0
    Ended = 0
    For v = 0 To 11
        NoteOff v
    Next
End Sub

Public Sub NoteOn(ByVal v As Integer, ByVal note As Integer, ByVal iv As Integer)
    If irq = 0 Then                 ' (while the song plays the event owns the voices and the chips)
        NoteOnA v, note, iv
        If v >= 9 Then
            FilterSet
            Chips.Flush
        End If
    End If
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

' every frame, as an interrupt class: the voices for the piano keys, while the song is not playing
Public Sub Tick()
    If started And (irq = 0) Then
        Frames = Frames + 1
        Update
        Chips.Flush
    End If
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
            ld hl, {vt}                 ; the time, the vibrato's phase and the arpeggio's step start at 0 (idx leaves A = cv + the
            call idx                    ; address's low byte, not 0: stored, the slide and the noise sweep hardly ever ran and the
            ld (hl), 0                  ; vibrato and the arpeggio began anywhere, changing with every build)
            ld hl, {vph}
            call idx
            ld (hl), 0
            ld hl, {va}
            call idx
            ld (hl), 0
            call insptr                 ; ix = the instrument
            ld hl, {vpw}
            call idx2
            ld (hl), 0
            inc hl
            ld a, (ix+5)
            ld (hl), a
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
            ld a, (ix+12)               ; this instrument's cutoff and resonance
            add a, a
            add a, a
            add a, a
            add a, a
            ld ({Chips.Rs}+22), a
            ld a, (ix+13)
            add a, a
            add a, a
            add a, a
            add a, a
            ld ({Chips.Rs}+23), a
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
            cp 12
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
            ld de, 12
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
            pop iy
            pop ix
            ld a, ({cv})
            cp 9
            call nc, pl_filter          ; a SID voice: the filter again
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
            cp 12
            jp nz, pr_t
pr_done:    ret
; ---- the SID filter's routing and mode from the instruments the three SID voices play
@pl_filter: ld hl, {sflt}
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
            ld a, ({Chips.Rs}+23)
            and 240
            add a, d
            ld ({Chips.Rs}+23), a
            ld a, e
            add a, 15
            ld ({Chips.Rs}+24), a
            ret
; ---- the event, 300 times a second from the firmware (asynchronous, far address, both ROMs off, the firmware's own stack).
; A frame is 6 of its ticks and each tick does a slice of the frame, with the interrupts off, short enough (under 3.3 ms)
; that no tick is lost: 0 the sequencer, 1-3 the voices four at a time, 4 the mixers, 5 the chips.
@pl_event:  push af
            push bc
            push de
            push hl
            push ix
            push iy
            ld a, i
            push af                     ; the interrupt state, to give back
            di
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
            ld a, 4
            call pl_vr
            jr pe_x
pe_2:       ld a, 8
            call pl_vr
            jr pe_x
pe_3:       ld a, 12
            call pl_vr
            jr pe_x
pe_4:       call pl_mix
pe_x:       pop af
            jp po, pe_n
            pop iy
            pop ix
            pop hl
            pop de
            pop bc
            pop af
            ei
            ret
pe_n:       pop iy
            pop ix
            pop hl
            pop de
            pop bc
            pop af
            ret
eng_over:
#endasm
End Sub

' put the event in: KL NEW FAST TICKER (300 Hz; the frame flyback event ran slow here), class &80 (asynchronous, far address), ROM select &FF (both ROMs off)
Private Sub IrqOn()
    If irq = 0 Then
        irq = -1
#asm
            ld a, 5
            ld ({pph}), a               ; the next tick is the first of a frame
            ld hl, {fblk}
            ld de, pl_event
            ld b, #80
            ld c, #FF
            ld iy, #BCE0                ; KL NEW FAST TICKER
            ld ix, io_back
            jp ntc_fwcall
io_back:
#endasm
    End If
End Sub

' take the event out: KL DEL FAST TICKER
Private Sub IrqOff()
    If irq <> 0 Then
#asm
            ld hl, {fblk}
            ld iy, #BCE6                ; KL DEL FAST TICKER
            ld ix, ioff_back
            jp ntc_fwcall
ioff_back:
#endasm
        irq = 0
    End If
End Sub

' PlainRun: the plain player, 100% assembler: no firmware and no NTC BASIC. NTC's thread is not running while this does: it goes to the real stack
' (ntc_csp, as NTC.md says for any #asm that calls). The player puts its OWN interrupt handler at &0038 (the three bytes there are kept and put
' back at the end) and the gate array's 300 Hz interrupt (every 52 lines, held until the Z80 takes it) runs the event, pl_event, directly: the
' firmware's interrupt, its fast ticker and its keyboard scan are not in it. The loop between is HALT; with the interrupts off the keyboard's
' line 8 (Esc) is read every tick (the held interrupt waits the few microseconds), and when the song has ended or Esc is down it gives the machine back. The order number is drawn by
' Screen's scr_ord when it changes. It returns, interrupts off, to NTC's thread.
Public Sub PlainRun()
#asm
            ld (ntc_ip), sp
            ld sp, (ntc_csp)
            ld a, 255
            ld ({prl}), a
            ld a, 5
            ld ({pph}), a               ; the next tick is the first of a frame
            di
            ld hl, #0038                ; what is at &0038 (RAM: the program runs with the lower ROM off) kept
            ld de, pr_sv
            ld bc, 3
            ldir
            ld a, #C3                   ; jp pr_isr
            ld (#0038), a
            ld hl, pr_isr
            ld (#0039), hl
pr_loop:    ei
            halt
            ld hl, ({Playing})
            ld a, h
            or l
            jr z, pr_end                ; the song has ended
            di
            ld e, #48                   ; keyboard line 8 (Esc is key 66: line 8, bit 2), as Kbd.Scan reads it
            ld ix, pr_kb
            jp kb_rd
pr_kb:      ld bc, #F782                ; PPI port A an output again (the sound chips)
            out (c), c
            ld bc, #F600
            out (c), c
            cp d
            jr nz, pr_nokey             ; (not steady: not this time)
            bit 2, d
            jr z, pr_end                ; Esc is down (a 0 bit)
pr_nokey:   ld a, ({Pos})
            ld hl, {prl}
            cp (hl)
            jp z, pr_loop
            ld (hl), a
            call scr_ord
            di
            push ix
            call so_ahead               ; the pattern after this one into the main memory
            pop ix
            jp pr_loop
pr_isr:     call pl_event               ; (it keeps every register and leaves the interrupts off, as they are in an interrupt)
            ei
            reti
pr_sv:      db 0, 0, 0
pr_end:     di
            ld hl, pr_sv                ; &0038 as it was
            ld de, #0038
            ld bc, 3
            ldir
            ld sp, (ntc_ip)
#endasm
End Sub
