' TEST main for tools/plainrun.py: no editor, no file load: the demo tune, then the plain player at once, then (after Esc) a marker.
Option Explicit
Mode 2
Chips.Init
Song.Clear
Song.Demo
Player.Init
Ui.Init
If Player.Pos = 12345 Then Ui.Run       ' (never: keeps Ui's code in, as the plain player calls its assembler)
Player.Play 0, 0, -1
Player.PlainRun
Player.Stop
Dim k As Integer
k = 0
Do
    k = k + 1
Loop
End
