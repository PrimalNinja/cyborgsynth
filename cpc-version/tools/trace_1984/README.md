# trace_1984

A patch for the 1984 emulator's `src/cpc.c` that prints what the firmware and the program do on the Z80 and PPI buses. It was used to find why the cpcfw build reset the machine and read phantom keys (see the findings below).

- `1984_trace.patch`: a diff made on top of `../playcity_audio/1984_audio_dump.patch`, which is made on top of the 1984 PlayCity drop (20261209-0352) `src/cpc.c`. Apply both, in that order: `patch src/cpc.c < ../playcity_audio/1984_audio_dump.patch`, then `patch src/cpc.c < 1984_trace.patch`. Then build 1984 as usual.
- All switches are environment variables, and each one is off unless set:
  - `PCRING=1`: when the CPU reaches PC 0 after frame 800, prints the last 256 PCs with their SPs to stderr (lines `R pc sp`).
  - `SCANCNT=1`: prints `SCANS f<frame> <n>` every 100 frames: how many times the firmware's keyboard scan loop (OS 6128 `#1D62`) ran. 100 is one a frame.
  - `KROW=<frame>`: from that frame, prints the first 150 reads of PPI port A that are not an idle keyboard row (`KR` lines: PC, PSG BDIR/BC1, the PSG's selected register, the keyboard row, the value).
  - `KSEL=<frame>`: from that frame, prints the first 60 PSG register selects (`KS` lines: register, PC, port, SP).
- Run: start 1984 with `--pilot` as in `../play_1984.py` with the variables set; the output is on stderr.

What it found (cpcfw build, 20261210):
- The machine reset about 30 seconds into the tune: the last PCs were in the firmware's keyboard scan (`#1DB8`...: the Shift + Ctrl + Esc check ends in `RST 0`).
- `KROW` showed every key row read as `00` (all keys down) with the PSG's register 0 selected, not 14.
- `KSEL` showed the firmware's own scan selecting register 0: its sequence writes 14 to PPI port A first, and Chips.Flush had left port A an input (control word `#92`), so the write was ignored. Its idle state is port A an output (`#82`).
