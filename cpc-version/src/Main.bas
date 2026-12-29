' CYBORG SYNTHESIZER for the Amstrad CPC - a tracker with 12 voices: the CPC's AY, the PlayCity's two AYs and the SID.
' © 2026 Cyborg Unicorn Pty Ltd
' No command line: function keys, cursor keys and the keyboard as a piano. Press f0 for help.
Option Explicit
Option ROM Enable All              ' the firmware's disc ROMs (AMSDOS) back on after RUN, for the file dialogs: Save and Load

Screen.Font
Mode 2
Screen.Colours
Chips.Init
Song.Clear
Song.Demo
If Song.Load("NEONRAIN.CYS") = 0 Then
    Mode 2
    Screen.Colours
Else
    Song.Clear
    Song.Demo
End If
Player.Init
Ui.Init
Ui.Run
End
