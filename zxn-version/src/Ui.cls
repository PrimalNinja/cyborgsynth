' Ui - the screen, the keys and the editors. Cyborg Synthesizer for the Amstrad CPC.
' © 2026 Cyborg Unicorn Pty Ltd
'
' No command line: the function keys pick the view and the transport, the cursor keys move and turn
' the "knobs" (the instrument's values), the keyboard rows Z..M and Q..P are a piano.
Option Explicit

Public Const VPat = 0
Public Const VIns = 1
Public Const VOrd = 2
Public Const VHelp = 3
Public Const VFile = 4

Dim view As Integer             ' which screen
Dim edit As Integer             ' notes typed are written into the pattern
Dim curRow As Integer, curTrk As Integer
Dim fillR As Integer, fillN As Integer   ' the next row of the page still to be drawn, and how many
Dim paced As Integer                     ' the player's frame the main loop last went on at
Dim laid As Integer                      ' the chips the columns were laid out for
Dim bw As Integer               ' a meter's width in characters
Dim curIns As Integer, curVol As Integer, oct As Integer, stp As Integer
Dim ordPos As Integer           ' the cursor in the order
Dim ptn As Integer              ' the pattern shown
Dim pb As Integer               ' where that pattern's cells start
Dim parm As Integer             ' the instrument view's cursor
Dim livev As Integer            ' the voice of a note held on the keyboard (-1 none)
Dim livek As Integer            ' its key
Dim pk(28) As Byte              ' the piano: key number of each semitone from the octave's C
Dim rowLab(63) As String Max 2
Dim trkName(Song.NTRK - 1) As String Max 7
Dim tfirst As Integer           ' the first track shown (the ZXN+ version has 16, and room on the screen for 12)
Dim pname(15) As String Max 6
Dim pmax(15) As Byte
Dim repc(3) As Integer           ' key repeat counters for up, down, left, right
Dim shown As Integer            ' the pattern row the playhead was drawn at (-1 none)
Dim hexd As String Max 16
Dim ln As String Max 80          ' the line being built for the title, the state, the function keys and the info line (one at a time)
Dim status As String Max 40     ' a message on the bottom line
Dim fname As String Max 8
Dim quit As Integer

Public Sub Init()
    Dim i As Integer
    hexd = "0123456789ABCDEF"
    ' the piano
    pk(0) = 71 : pk(1) = 60 : pk(2) = 63 : pk(3) = 61 : pk(4) = 62 : pk(5) = 55
    pk(6) = 52 : pk(7) = 54 : pk(8) = 44 : pk(9) = 46 : pk(10) = 45 : pk(11) = 38
    pk(12) = 67 : pk(13) = 65 : pk(14) = 59 : pk(15) = 57 : pk(16) = 58 : pk(17) = 50
    pk(18) = 49 : pk(19) = 51 : pk(20) = 48 : pk(21) = 43 : pk(22) = 41 : pk(23) = 42
    pk(24) = 35 : pk(25) = 33 : pk(26) = 34 : pk(27) = 32 : pk(28) = 27
    For i = 0 To 63
        rowLab(i) = Mid$(hexd, (i \ 16) + 1, 1) + Mid$(hexd, (i And 15) + 1, 1)
    Next
    trkName(0) = "AY1 A" : trkName(1) = "AY1 B" : trkName(2) = "AY1 C"
    trkName(3) = "AY2 A" : trkName(4) = "AY2 B" : trkName(5) = "AY2 C"
    trkName(6) = "AY3 A" : trkName(7) = "AY3 B" : trkName(8) = "AY3 C"
    trkName(9) = "SID 1" : trkName(10) = "SID 2" : trkName(11) = "SID 3"
#If PLUS Then
    trkName(12) = "SID 4" : trkName(13) = "SID 5" : trkName(14) = "SID 6"
    trkName(15) = "DIGI "       ' (5 letters, as the others: it is drawn over SID 6)
#End If
    pname(0) = "WAVE" : pname(1) = "ATTACK" : pname(2) = "DECAY" : pname(3) = "SUSTAN"
    pname(4) = "RELEAS" : pname(5) = "PULSE" : pname(6) = "PWSWEP" : pname(7) = "VIBDEP"
    pname(8) = "VIBRAT" : pname(9) = "ARP 1" : pname(10) = "ARP 2" : pname(11) = "NOISE"
    pname(12) = "CUTOFF" : pname(13) = "RESON" : pname(14) = "FILTER" : pname(15) = "SLIDE"
    For i = 0 To 15
        pmax(i) = 15
    Next
    pmax(11) = 31
    pmax(14) = 3
    pmax(15) = 31
#If PLUS Then
    pmax(15) = 47
#End If
    view = VPat
    edit = 0
    curRow = 0
    curTrk = 0
    curIns = 0
    curVol = 15
    oct = 4
    stp = 1
    ordPos = 0
    parm = 0
    livev = -1
    livek = -1
    shown = -1
    fname = "SONG"
    status = ""
    quit = 0
    SetPattern
End Sub

' the pattern the order says is at the cursor
Private Sub SetPattern()
    ptn = Song.Ord(ordPos)
    pb = Song.Slot(ptn)
End Sub

Public Sub Run()
    Dim busy As Integer, wasBusy As Integer
    Screen.Colours
    Cls
    Kbd.Scan                            ' what is down at the start is not a key press: scan until it is the baseline
    Kbd.Scan
    Kbd.Scan
    DrawAll
    Do
        Pace
        Kbd.Scan
        busy = Not Kbd.Idle                 ' the keys are looked at only while one is down, and once more when the last goes up
        If busy Or wasBusy Then HandleKeys
        wasBusy = busy
        If Player.Playing Then Song.Ahead
        If Player.Ended Then SongEnd
        Follow
        If view = VPat Then
            Fill
            Screen.Meters
        End If
    Loop Until quit
End Sub

' wait for the next frame. While the song plays the player's event counts them .
Private Sub Pace()
    Do While Player.Frames = paced      ' (no wait when the drawing took the frame)
    Loop
    paced = Player.Frames
End Sub

' ---------------------------------------------------------------- drawing

' which tracks are shown: the three TurboSound AYs' and the soft SID's (always there on the Next). They sit side by side,
' 8 columns each, or 6 (and the cells without their spaces) when all 12 are there: no scrolling sideways
Private Function TrkOn(ByVal t As Integer) As Integer
    Dim r As Integer
    r = -1
    If t >= 9 Then
        r = Chips.HaveSid
    ElseIf t >= 3 Then
        r = (Chips.HaveAy = 3)
    End If
    TrkOn = r
End Function

' (ZXN+: the 12 tracks shown are tfirst and on)
Private Sub Layout()
    Dim t As Integer, n As Integer, w As Integer
    If Chips.HaveAy * 2 - Chips.HaveSid + 1 <> laid Then
        laid = Chips.HaveAy * 2 - Chips.HaveSid + 1
        n = 0
        For t = 0 To 11
            If TrkOn(t) Then
                Screen.Vt(n) = t + tfirst
                n = n + 1
            End If
        Next
        Screen.Nv = n
        w = 8
        Screen.Cmp = 0
        If n > 9 Then
            w = 6
            Screen.Cmp = -1
        End If
        bw = w - 1
        For t = 0 To n - 1
            Screen.Xc(t) = 3 + t * w
        Next
    End If
    If Not TrkOn(curTrk) Then curTrk = 0
End Sub

' the slot of a song track
Private Function SlotOf(ByVal t As Integer) As Integer
    Dim i As Integer, r As Integer
    r = 0
    For i = 0 To Screen.Nv - 1
        If Screen.Vt(i) = t Then r = i
    Next
    SlotOf = r
End Function

Private Sub DrawAll()
    Layout
    Cls
    Screen.Forget
    DrawTitle
    Select Case view
    Case VPat
        DrawPattern
    Case VIns
        DrawIns
    Case VOrd
        DrawOrd
    Case VHelp
        DrawHelp
    End Select
    DrawFKeys
End Sub

Private Sub DrawTitle()
#If PLUS Then
    ln = " CYBORG SYNTHESIZER ZXN+  " + Song.Title
#Else
    ln = " CYBORG SYNTHESIZER  " + Song.Title
#End If
    Screen.Text 0, 0, Left$(ln + Space$(80), 80), 1
    DrawState
End Sub

' the transport and mode on the title line
Private Sub DrawState()
    If Player.Playing Then
        ln = "PLAY"
    Else
        ln = "STOP"
    End If
    If edit Then
        ln = ln + " EDIT"
    Else
        ln = ln + "     "
    End If
    Screen.Text 68, 0, ln, 1
End Sub

Private Sub DrawFKeys()
    Select Case view
    Case VPat
        ln = "CAPS+ P play R loop A pat I ins O song M mute S save L load H help"
    Case VIns
        ln = "CAPS+ P play A pat I ins O song  UP/DOWN pick  LEFT/RIGHT turn"
    Case VOrd
        ln = "CAPS+ P play A pat I ins  LEFT/RIGHT pattern  RETURN insert  DEL delete"
    Case VHelp
        ln = "any key: back"
    Case Else
        ln = ""
    End Select
    Screen.Text 0, 24, Left$(ln + Space$(80), 80), 1
End Sub

Private Sub DrawPattern()
    Dim t As Integer
    Screen.Text 0, 1, "   ", 0
    For t = 0 To Screen.Nv - 1
        DrawTrkName t
    Next
    StartFill
    Screen.MeterInit bw
    Screen.Meters
    DrawInfo
    shown = -1
End Sub

' the pattern's other half (or the next pattern) while playing: the row numbers and the cells; the info line only
' when the order position moved (newpos)
Private Sub FlipPage(ByVal newpos As Integer)
    StartFill
    If newpos Then                              ' the numbers of the info line only
        Screen.Text 4, 20, rowLab(ordPos), 0
        Screen.Text 14, 20, rowLab(ptn), 0
    End If
    Screen.Text 21, 20, rowLab(curRow), 0
End Sub

' the pattern's rows are drawn a slice a pass of the main loop, from the line before the cursor's (the old cursor line shows reversed) on:
' a whole page at once held the screen up for 50 ms while a song with 3 SID voices plays
Private Sub StartFill()
    fillR = (curRow And 16) + ((curRow - 1) And 15)
    fillN = 16
End Sub

Private Sub Fill()
    Dim n As Integer
    If fillN > 0 Then
        n = 16 - (fillR And 15)
        If n > fillN Then n = fillN
        Screen.Slice = -1                   ' (Grid gives up when the song's row moves, or at the next frame)
        Screen.Grid pb, fillR, n, curRow, curTrk
        Screen.Slice = 0
        fillR = (curRow And 16) + ((fillR + Screen.Drawn) And 15)
        fillN = fillN - Screen.Drawn
    End If
End Sub

Private Sub DrawTrkName(ByVal i As Integer)
    Dim v As Integer, m As Integer
    v = Screen.Vt(i)
    m = 0
    If Player.Mute(v) Then m = 1
    Screen.Text Screen.Xc(i), 1, trkName(v), m
End Sub

Private Sub DrawRow(ByVal r As Integer)
    Screen.Grid pb, r, 1, curRow, curTrk
End Sub

Private Sub DrawCell(ByVal r As Integer, ByVal t As Integer)
    Screen.Grid pb, r, 1, curRow, curTrk
End Sub

' the line under the meters
Private Sub DrawInfo()
    ln = "ORD " + rowLab(ordPos) + "/" + rowLab(Song.OrdLen - 1) + " PAT " + rowLab(ptn) + " ROW " + rowLab(curRow)
    ln = ln + "  INS " + Mid$(hexd, curIns + 1, 1) + " VOL " + Mid$(hexd, curVol + 1, 1) + " OCT " + Str$(oct) + " STEP " + Str$(stp) + " SPEED " + Str$(Song.Speed)
    Screen.Text 0, 20, Left$(ln + Space$(80), 80), 0
    Screen.Text 0, 22, Left$(status + Space$(80), 80), 0
End Sub

' the instrument screen: the 16 values of instrument curIns as bars
Private Sub DrawIns()
    Dim p As Integer
    Screen.Text 2, 2, "INSTRUMENT " + Mid$(hexd, curIns + 1, 1), 0
    Screen.Text 2, 3, "(AY: wave bit 0 square, bit 3 noise;  SID: all four bits)", 0
    For p = 0 To 15
        DrawParm p
    Next
    Screen.Text 2, 20, Left$(HelpOf(parm) + Space$(78), 78), 0
End Sub

Private Function HelpOf(ByVal p As Integer) As String Max 80
    Select Case p
    Case 0
#If PLUS Then
        HelpOf = "WAVE 1 pulse 2 saw 4 triangle 8 noise; SID: 3 = 303 saw, 7 = 303 square; AY: square"
#Else
        HelpOf = "WAVE 1 pulse 2 saw 4 triangle 8 noise (add them up: SID); AY: any of 1 2 4 is a square"
#End If
    Case 1
        HelpOf = "ATTACK 0 = at once ... 15 = slowest"
    Case 2
        HelpOf = "DECAY down to the sustain level, 0 = at once ... 15 = slowest"
    Case 3
        HelpOf = "SUSTAN level held while the key is down 0-15"
    Case 4
        HelpOf = "RELEAS fade after the note off, 0 = at once ... 15 = slowest"
    Case 5
#If PLUS Then
        HelpOf = "PULSE SID pulse width, 8 = half and half; the cutoff when WAVE is 3 or 7 (303)"
#Else
        HelpOf = "PULSE SID pulse width, 8 = half and half"
#End If
    Case 6
        HelpOf = "PWSWEP SID pulse width sweep: 8 = still, more = widening, less = narrowing"
    Case 7
        HelpOf = "VIBDEP vibrato depth, 0 = off"
    Case 8
        HelpOf = "VIBRAT vibrato speed"
    Case 9
        HelpOf = "ARP 1 arpeggio: semitones above the note (the chord's 2nd note), 0 = no arpeggio"
    Case 10
        HelpOf = "ARP 2 arpeggio: semitones above the note (the chord's 3rd note)"
    Case 11
        HelpOf = "NOISE noise period 0-31 when the wave has noise (AY: one noise generator a chip); SID, WAVE 0: drum 1-7"
    Case 12
#If PLUS Then
        HelpOf = "CUTOFF is for the standard version: ZXN+ has no filter"
#Else
        HelpOf = "CUTOFF SID filter cutoff"
#End If
    Case 13
#If PLUS Then
        HelpOf = "RESON is for the standard version: ZXN+ has no filter"
#Else
        HelpOf = "RESON SID filter resonance"
#End If
    Case 14
#If PLUS Then
        HelpOf = "FILTER is for the standard version: ZXN+ has no filter"
#Else
        HelpOf = "FILTER SID filter: 0 off  1 low pass  2 band pass  3 high pass"
#End If
    Case Else
#If PLUS Then
        HelpOf = "SLIDE start higher and fall: 1-15, 16-31 fast; SID 33-47: glide from the note before"
#Else
        HelpOf = "SLIDE the pitch starts higher and falls: how far, 0 = none; 16-31 fast, deeper on the SID"
#End If
    End Select
End Function

Private Sub DrawParm(ByVal p As Integer)
    Dim x As Integer, y As Integer, v As Integer, a As Integer, pix As Integer
    x = 2
    y = 5 + (p And 7) * 2
    If p >= 8 Then x = 42
    v = Song.Ins(curIns * 16 + p)
    a = 0
    If p = parm Then a = 1
    Screen.Text x, y, pname(p), a
    Screen.Text x + 7, y, Left$(Str$(v) + "  ", 3), 0
    pix = 0
    If v > 0 Then pix = (v * 64) \ pmax(p)
    Screen.Bar x + 11, y, 8, pix, 0
End Sub

Private Sub DrawOrd()
    Dim i As Integer, x As Integer, y As Integer, a As Integer
    Screen.Text 2, 2, "SONG ORDER  (a pattern number at each position)   SPEED " + Str$(Song.Speed) + " frames a row", 0
    For i = 0 To Song.OrdLen - 1
        DrawOrdPos i
    Next
    Screen.Text 2, 20, "LEFT/RIGHT pattern at position, RETURN adds a position, DEL removes it", 0
End Sub

Private Sub DrawOrdPos(ByVal i As Integer)
    Dim x As Integer, y As Integer, a As Integer
    x = 2 + (i And 15) * 4
    y = 5 + (i \ 16) * 2
    a = 0
    If i = ordPos Then a = 1
    Screen.Text x, y, rowLab(Song.Ord(i)), a
End Sub

Private Sub DrawHelp()
#If PLUS Then
    Screen.Text 2, 2, "CYBORG SYNTHESIZER ZXN+ for the ZX Spectrum Next", 0
    Screen.Text 2, 3, "16 voices: 3 TurboSound AYs (9) + 2 soft SIDs (6) + a digidrum channel (DAC)", 0
#Else
    Screen.Text 2, 2, "CYBORG SYNTHESIZER for the ZX Spectrum Next", 0
    Screen.Text 2, 3, "12 voices: 3 TurboSound AYs (9) + 3 soft SIDs made in software (DAC)", 0
#End If
    Screen.Text 2, 5, "PIANO   Z S X D C V G B H N J M = octave, Q 2 W 3 E R 5 T 6 Y 7 U I = above", 0
    Screen.Text 2, 6, "        SYM+N M octave   SYM+Y U instrument   SYM+J H volume", 0
    Screen.Text 2, 8, "CURSOR  CAPS+5 6 7 8 move, CAPS+1 next track, SYM+CAPS+UP/DOWN order", 0
    Screen.Text 2, 9, "EDIT    SPACE entry on/off, CAPS+C note off, CAPS+0 clears a cell", 0
    Screen.Text 2, 11, "PLAY    CAPS+P play / stop, CAPS+R loop (both follow); CAPS+ENTER plain player", 0
    Screen.Text 2, 12, "VIEWS   CAPS+A pattern  I instrument  O order  M mute track  H help", 0
    Screen.Text 2, 13, "FILES   CAPS+S save  CAPS+L load  (NAME.CYS, current SD folder)", 0
    Screen.Text 2, 14, "NEW     CAPS+N twice = an empty song", 0
    Screen.Text 2, 16, "SYM = Symbol Shift, CAPS = Caps Shift  (PC: Ctrl = SYM, Shift = CAPS)", 0
End Sub

' the meters under the pattern: each visible track's level
' the song has come to its end: stop, and back to where it was started from
Private Sub SongEnd()
    Player.Stop
    If view = VPat Then
        ordPos = Player.Pos
        curRow = 0
        SetPattern
        DrawAll
    Else
        DrawState
    End If
End Sub

' while the song plays, the screen follows it
Private Sub Follow()
    Dim r As Integer
    If Player.Playing Then
        If view = VPat Then
            If Player.Pos <> ordPos Or ((Player.Row And 16) <> (curRow And 16)) Then
                r = 0
                If Player.Pos <> ordPos Then r = 1
                ordPos = Player.Pos
                SetPattern
                curRow = Player.Row
                FlipPage r
            ElseIf Player.Row <> curRow Then
                r = curRow
                curRow = Player.Row
                DrawRow r
                DrawRow curRow
                Screen.Text 21, 20, rowLab(curRow), 0       ' only the row number of the info line
            End If
        End If
    End If
End Sub

' ---------------------------------------------------------------- the plain player

' <--- NEW  CAPS+ENTER: the song plays from the order position and nothing is drawn but a banner and the order number, so nothing
' takes the processor from the player. CAPS+SPACE (Esc) or the end of the song stops it.
Private Sub RealPlay()
    If Player.Playing Then Player.Stop
    Cls
    Screen.Text 0, 10, Space$(80), 1
    Screen.Text 27, 11, "  PLAYING  -  ESC TO STOP  ", 1
    Screen.Text 0, 12, Space$(80), 1
    Screen.Text 24, 16, "ESC = CAPS+SPACE", 0
    Screen.Text 36, 14, "ORD " + Mid$(hexd, (ordPos \ 16) + 1, 1) + Mid$(hexd, (ordPos And 15) + 1, 1), 0
    Player.Play ordPos, 0
    Player.PlainRun                     ' <--- the assembler player owns the machine until Esc or the song's end
    ordPos = Player.Pos
    curRow = Player.Row                 ' (at the song's end: where it was started from, row 0)
    Player.Stop
    SetPattern
    DrawAll
End Sub

' ---------------------------------------------------------------- the keys

' a key that repeats when held: the first press at once, then after 12 frames every 3
Private Function Rep(ByVal n As Integer, ByVal key As Integer) As Integer
    Dim r As Integer
    r = 0
    If Kbd.Held(key) Then
        repc(n) = repc(n) + 1
        If repc(n) = 1 Then r = -1
        If repc(n) > 12 Then
            If (repc(n) Mod 3) = 0 Then r = -1
        End If
    Else
        repc(n) = 0
    End If
    Rep = r
End Function

Private Sub HandleKeys()
    Dim shift As Integer
    shift = Kbd.Held(Kbd.KShift)
    ' the views
    If Kbd.Hit(Kbd.KF3) Then SetView VPat
    If Kbd.Hit(Kbd.KF4) Then SetView VIns
    If Kbd.Hit(Kbd.KF5) Then SetView VOrd
    If Kbd.Hit(Kbd.KF0) Then SetView VHelp
    ' the transport
    If Kbd.Hit(Kbd.KF1) Then
        If Player.Playing Then
            Player.Stop
        Else
            Player.Play ordPos, 0
        End If
        DrawState
    End If
    If Kbd.Hit(Kbd.KF2) Then
        If Player.Playing Then
            Player.Stop
        Else
            Player.Play ordPos, -1
        End If
        DrawState
    End If
    If Kbd.Hit(Kbd.KEnterPad) Then RealPlay         ' <--- NEW  CAPS+ENTER: the plain player
    If Kbd.Hit(Kbd.KF7) Then FileDialog -1
    If Kbd.Hit(Kbd.KF8) Then FileDialog 0
    If Kbd.Hit(Kbd.KF9) Then NewSong
    If Kbd.Hit(Kbd.KFDot) Then
        Chips.TogglePlayCity
        DrawAll
    End If
    Piano
    Select Case view
    Case VPat
        KeysPat shift
    Case VIns
        KeysIns
    Case VOrd
        KeysOrd
    Case VHelp
        If Kbd.Hit(Kbd.KSpace) Or Kbd.Hit(Kbd.KReturn) Or Kbd.Hit(Kbd.KEsc) Then SetView VPat
    End Select
    ' the instrument, the volume and the octave: in every view
    If Kbd.Hit(17) And curIns > 0 Then
        curIns = curIns - 1
        InsChanged
    End If
    If Kbd.Hit(19) And curIns < 15 Then
        curIns = curIns + 1
        InsChanged
    End If
End Sub

Private Sub InsChanged()
    If view = VIns Then
        DrawIns
    Else
        DrawInfo
    End If
End Sub

Private Sub SetView(ByVal v As Integer)
    If v <> view Then
        view = v
        DrawAll
    End If
End Sub

' the piano keys: play the track's voice, and write the note when editing
Private Sub Piano()
    Dim i As Integer, n As Integer, ix As Integer
    ' a note held ends when its key goes up
    If livev >= 0 Then
        If Not Kbd.Held(livek) Then
            Player.NoteOff livev
            livev = -1
        End If
    End If
    If view <> VHelp Then
        For i = 0 To 28
            If Kbd.Hit(pk(i)) Then
                n = oct * 12 + i + 1
                If n < 97 Then
                    livev = curTrk
                    livek = pk(i)
                    Player.NoteOn curTrk, n, curIns * 16 + curVol
                    If edit And view = VPat Then
                        ix = pb + curRow * Song.NTRK + curTrk
                        Song.Cn(ix) = n
                        Song.Cx(ix) = curIns * 16 + curVol
                        Song.Edited ptn
                        DrawCell curRow, curTrk
                        MoveRow stp
                    End If
                End If
            End If
        Next
    End If
    If Kbd.Hit(39) And oct > 0 Then
        oct = oct - 1
        DrawInfo
    End If
    If Kbd.Hit(31) And oct < 7 Then
        oct = oct + 1
        DrawInfo
    End If
    If Kbd.Hit(25) And curVol > 0 Then
        curVol = curVol - 1
        DrawInfo
    End If
    If Kbd.Hit(24) And curVol < 15 Then
        curVol = curVol + 1
        DrawInfo
    End If
End Sub

' the cursor down or up by n rows (staying in the pattern)
Private Sub MoveRow(ByVal n As Integer)
    Dim r As Integer, o As Integer
    o = curRow
    r = curRow + n
    If r < 0 Then r = 0
    If r > 31 Then r = 31
    If r <> o Then
        curRow = r
        If (r And 16) <> (o And 16) Then
            DrawPattern
        Else
            DrawRow o
            DrawRow r
            DrawInfo
        End If
    End If
End Sub

Private Sub MoveTrk(ByVal n As Integer)
    Dim t As Integer, o As Integer
    o = curTrk
    t = SlotOf(curTrk) + n
#If PLUS Then
    If t < 0 And tfirst > 0 Then ShiftTrk -1
    If t > Screen.Nv - 1 And tfirst < Song.NTRK - 12 Then ShiftTrk 1
#End If
    If t < 0 Then t = 0
    If t > Screen.Nv - 1 Then t = Screen.Nv - 1
    t = Screen.Vt(t)
    curTrk = t
    If t <> o Then
        DrawCell curRow, o
        DrawCell curRow, t
    End If
End Sub

#If PLUS Then
' the tracks shown move by one: all the columns again
Private Sub ShiftTrk(ByVal n As Integer)
    Dim i As Integer
    tfirst = tfirst + n
    For i = 0 To Screen.Nv - 1
        Screen.Vt(i) = tfirst + i
        DrawTrkName i
    Next
    Screen.MeterInit bw
    StartFill
End Sub
#End If

Private Sub KeysPat(ByVal shift As Integer)
    Dim ix As Integer
    If Rep(0, Kbd.KUp) Then
        If shift Then
            MoveOrd -1
        Else
            MoveRow -1
        End If
    End If
    If Rep(1, Kbd.KDown) Then
        If shift Then
            MoveOrd 1
        Else
            MoveRow 1
        End If
    End If
    If Rep(2, Kbd.KLeft) Then MoveTrk -1
    If Rep(3, Kbd.KRight) Then MoveTrk 1
    If Kbd.Hit(Kbd.KTab) Then MoveTrk 1
    If Kbd.Hit(Kbd.KSpace) Then
        edit = Not edit
        DrawState
    End If
    If Kbd.Hit(Kbd.KCopy) Then
        ix = pb + curRow * Song.NTRK + curTrk
        Song.Cn(ix) = 97
        Song.Edited ptn
        DrawCell curRow, curTrk
        MoveRow stp
    End If
    If Kbd.Hit(Kbd.KDel) Then
        ix = pb + curRow * Song.NTRK + curTrk
        Song.Cn(ix) = 0
        Song.Cx(ix) = 15
        Song.Edited ptn
        DrawCell curRow, curTrk
        MoveRow stp
    End If
    If Kbd.Hit(Kbd.KF6) Then
        Player.Mute(curTrk) = 1 - Player.Mute(curTrk)
        If Player.Mute(curTrk) Then Player.NoteOff curTrk
        DrawTrkName SlotOf(curTrk)
    End If
End Sub

Private Sub MoveOrd(ByVal n As Integer)
    Dim p As Integer
    p = ordPos + n
    If p < 0 Then p = 0
    If p > Song.OrdLen - 1 Then p = Song.OrdLen - 1
    If p <> ordPos Then
        ordPos = p
        SetPattern
        If view = VPat Then DrawPattern
    End If
End Sub

Private Sub KeysIns()
    Dim o As Integer, v As Integer, ix As Integer, t As Integer
    o = parm
    If Rep(0, Kbd.KUp) And parm > 0 Then parm = parm - 1
    If Rep(1, Kbd.KDown) And parm < 15 Then parm = parm + 1
    If parm <> o Then
        DrawParm o
        DrawParm parm
        Screen.Text 2, 20, Left$(HelpOf(parm) + Space$(78), 78), 0
    End If
    ix = curIns * 16 + parm
    v = Song.Ins(ix)
    If Rep(2, Kbd.KLeft) And v > 0 Then
        Song.Ins(ix) = v - 1
        DrawParm parm
    End If
    If Rep(3, Kbd.KRight) And v < pmax(parm) Then
        Song.Ins(ix) = v + 1
        DrawParm parm
    End If
    If Kbd.Hit(Kbd.KTab) Then
        t = SlotOf(curTrk) + 1
        If t >= Screen.Nv Then t = 0
        curTrk = Screen.Vt(t)
        Screen.Text 2, 22, "audition on track " + trkName(curTrk), 0
    End If
End Sub

Private Sub KeysOrd()
    Dim i As Integer, p As Integer
    If Rep(0, Kbd.KUp) Then MoveOrdCursor -1
    If Rep(1, Kbd.KDown) Then MoveOrdCursor 1
    If Rep(2, Kbd.KLeft) And Song.Ord(ordPos) > 0 Then
        Song.Ord(ordPos) = Song.Ord(ordPos) - 1
        SetPattern
        DrawOrdPos ordPos
    End If
    If Rep(3, Kbd.KRight) And Song.Ord(ordPos) < Song.NPAT - 1 Then
        Song.Ord(ordPos) = Song.Ord(ordPos) + 1
        SetPattern
        DrawOrdPos ordPos
    End If
    If Kbd.Hit(Kbd.KReturn) And Song.OrdLen < 64 Then
        For i = Song.OrdLen To ordPos + 2 Step -1
            Song.Ord(i) = Song.Ord(i - 1)
        Next
        Song.OrdLen = Song.OrdLen + 1
        If ordPos + 1 < Song.OrdLen Then Song.Ord(ordPos + 1) = Song.Ord(ordPos)
        DrawOrd
    End If
    If Kbd.Hit(Kbd.KDel) And Song.OrdLen > 1 Then
        For i = ordPos To Song.OrdLen - 2
            Song.Ord(i) = Song.Ord(i + 1)
        Next
        Song.OrdLen = Song.OrdLen - 1
        If ordPos > Song.OrdLen - 1 Then ordPos = Song.OrdLen - 1
        SetPattern
        DrawAll
    End If
    ' the speed
    If Kbd.Hit(25) And Song.Speed > 1 Then
        Song.Speed = Song.Speed - 1
        DrawOrd
    End If
    If Kbd.Hit(24) And Song.Speed < 31 Then
        Song.Speed = Song.Speed + 1
        DrawOrd
    End If
End Sub

Private Sub MoveOrdCursor(ByVal n As Integer)
    Dim o As Integer, p As Integer
    o = ordPos
    p = ordPos + n * 16
    If p >= 0 And p < Song.OrdLen Then
        ordPos = p
        SetPattern
        DrawOrdPos o
        DrawOrdPos p
    End If
End Sub

' ---------------------------------------------------------------- files

' ask for a file name and save (saving) or load the song
Private Sub FileDialog(ByVal saving As Integer)
    Dim k As Integer, n As String Max 8, fresh As Integer, go As Integer, w As Integer, r As Integer, c As String Max 1, nm As String Max 12
    n = fname
    go = 0
    fresh = -1
    Player.Stop
    DrawState
    w = 0
    Do                                  ' wait until every key is up (at most 2 seconds), and forget what was typed
        Frame
        Kbd.Scan
        k = Inkey
        w = w + 1
    Loop Until Kbd.Idle() Or w > 100
    Screen.Text 2, 21, Left$("                                                                          ", 76), 0
    Do
        If saving Then
            Screen.Text 2, 21, "SAVE as: " + n + "_     (RETURN saves, ESC cancels)    ", 0
        Else
            Screen.Text 2, 21, "LOAD: " + n + "_     (RETURN loads, ESC cancels)        ", 0
        End If
        Do
            Frame
            Kbd.Scan
            k = Inkey
        Loop Until k <> 0 Or Kbd.Hit(Kbd.KEsc) Or Kbd.Hit(Kbd.KReturn)
        If Kbd.Hit(Kbd.KEsc) Then
            go = -1
        ElseIf k = 13 Or Kbd.Hit(Kbd.KReturn) Then
            go = 1
        ElseIf k = 127 Then
            If Len(n) > 0 Then n = Left$(n, Len(n) - 1)
        Else
            If k >= 97 And k <= 122 Then k = k - 32
            If (k >= 65 And k <= 90) Or (k >= 48 And k <= 57) Then
                If fresh Then n = ""
                fresh = 0
                If Len(n) < 8 Then n = n + Chr$(k)
            End If
        End If
    Loop Until go <> 0
    status = ""
    If go = 1 And Len(n) > 0 Then
        fname = n
        nm = n + ".CYS"
        If saving Then
            Player.FileBegin
            r = Song.Save(nm)
            Player.FileEnd
            SetPattern
            If r = 0 Then
                status = "SAVED " + nm
            Else
                status = "SAVE FAILED " + Str$(r)
            End If
        Else
            Player.FileBegin
            r = Song.Load(nm)
#If PLUS Then
            If r = 0 Then Song.Kit n + ".KIT"        ' its own digidrums, if it has any
#End If
            Player.FileEnd
            If r = 0 Then
                ordPos = 0
                curRow = 0
                SetPattern
                status = "LOADED " + nm
            ElseIf r = -2 Then
                status = nm + " NOT FOUND"
            ElseIf r = -101 Then
                status = nm + " IS A SONG FOR ZXN+"
            Else
                status = "LOAD FAILED " + Str$(r)
            End If
            If r <> 0 Then SetPattern
        End If
    End If
    Mode 2                              ' the firmware's disc calls put its mode and colours back
    Screen.Colours
    DrawAll
End Sub

' f9 twice: an empty song
Dim sure As Integer
Private Sub NewSong()
    If sure Then
        sure = 0
        Player.Stop
        Song.Clear
#If PLUS Then
        Song.Kit ""
#End If
        ordPos = 0
        curRow = 0
        curTrk = 0
        SetPattern
        status = "NEW SONG"
        DrawAll
    Else
        sure = -1
        status = "PRESS CAPS+N AGAIN TO CLEAR THE SONG"
        DrawInfo
    End If
End Sub
