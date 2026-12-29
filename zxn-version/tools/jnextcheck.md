# jnextcheck.py

What it does: plays a song in the JNEXT emulator with no window and looks at every byte its DAC played: the share of the sound that is the ring played over again (a stutter), and the longest time between two of the player's ticks (3.3 ms is right). It is the check to trust for timing: JNEXT follows the Next's own logic for interrupts, the DMA and the wait states.

Build: JNEXT (github.com/jorgegv/jnext) without its GUI: `cmake -S jnext -B jnb -DCMAKE_BUILD_TYPE=Release -DENABLE_TESTS=OFF -DENABLE_DEBUGGER=OFF -DENABLE_QT_UI=OFF -DJNEXT_ENABLE_LTO=OFF -DJNEXT_WERROR=OFF`, then `make -C jnb`. It needs SDL3, zlib, libpng, curl and OpenSSL. JNEXT is not part of this project. Python needs numpy.

Run: `python3 tools/jnextcheck.py <jnext> build/CYBSYNTH.NEX IRONHRZN edit 60` (a song beside the NEX, or - for the one inside it; edit or plain; seconds; a last folder keeps the recordings and a screenshot).
