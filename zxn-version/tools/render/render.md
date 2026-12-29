# ay.c, ayraw.c

What they do: render 50 Hz frames of the three AYs' registers (48 bytes a frame) to raw 44.1 kHz float stereo, to hear what a register stream should sound like. ayraw.c leaves the DC in and mixes nothing across, to model an emulator's clipping.
Build: gcc -O3 ay.c -o ay -lm. Run: ay frames.bin COUNT CLOCKHZ YMMASK out.raw (YMMASK: a bit a chip, 1 = the YM volume curve).
