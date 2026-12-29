' CYBORG SYNTHESIZER for the ZX Spectrum Next - a tracker with 12 voices: the three TurboSound AYs and three SIDs made in software.
' © 2026 Cyborg Unicorn Pty Ltd
' With PLUS defined (build.mjs --plus) it is the ZXN+ version: 15 voices, two of those SIDs' worth. It starts with its own song, YAADUMD6.
' No command line: Symbol Shift + a digit are the function keys, Caps Shift + 5 6 7 8 the cursor keys and the keyboard a piano. f0 is help.
Option Explicit
Option SaveNex "EMBSONG.BIN", 22      ' the first song, put in the NEX file by tools/gen_embed.mjs
Option SaveNex "EMBPAT0.BIN", 23      ' its patterns, where Song keeps patterns
#If PLUS Then
Option SaveNex "EMBPAT1.BIN", 24
Option SaveNex "EMBPAT2.BIN", 25
Option SaveNex "EMBPAT3.BIN", 26
#End If

Mode 2
Screen.Font
Screen.Colours
Kbd.Init
Chips.Init
Dim emb As Integer
Embed.Load
emb = Song.UseEmbedded()            ' NEONRAIN is in the NEX (tools/embed_song.mjs); the short built-in tune only when it is not
If emb = 0 Then
    Song.Clear
    Song.Demo
End If
#If NOFILES Then
#ElseIf PLUS Then
#Else
If Song.Load("NEONRAIN.CYS") <> 0 Then
    If emb = 0 Then
        Song.Clear
        Song.Demo
    End If
End If
#End If
Player.Init
Ui.Init
Ui.Run
End
