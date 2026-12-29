# Cyborg Synthesizer

Music makers for the web browser, the Amstrad CPC and the ZX Spectrum Next.

There are two products here. They share a name and an aim, but they work differently and each has its own folder:

- **The web version** is a live chiptune tracker for a PC, driven by typed commands.
- **The CPC and ZX Spectrum Next versions** are classic pattern trackers that run on the machines themselves, using real sound chips on the CPC and AY chips with software SIDs on the Next.

The web version came first, then the CPC, then the Next.

## Which one do I want?

| I have | Go to | Run |
|---|---|---|
| A PC, Mac or phone with a browser | [web-version](web-version) | `index.html` |
| An Amstrad CPC | [cpc-version/build](cpc-version/build) | `CYBSYNTH.DSK`, then `RUN"CYBSYNTH.BIN"` |
| A ZX Spectrum Next | [zxn-version/build](zxn-version/build) | `CYBSYNTH.NEX`, or `CYBSYNTHPLUS.NEX` for the most channels |

The files in `cpc-version` and `zxn-version` do not run on a PC by themselves: they need the real machine or an emulator.

## At a glance

| | Web | CPC | Next | Next, ZXN+ |
|---|---|---|---|---|
| Channels | up to 64 | 12 | 12 | 16 |
| Sound | made in the browser | 9 AY, 3 SID | 9 AY, 3 SID | 9 AY, 6 SID, 1 Digidrum |
| Extra hardware | none | PlayCity and Speak&SID, both optional | none | none |
| How you use it | typed commands, mouse and touch | keyboard, tracker screens | keyboard, tracker screens | keyboard, tracker screens |
| Song files | JSON | .CYS | .CYS | .CYS |

## The web version

Open `web-version/index.html` in Chrome, Edge or Firefox. There is nothing to install. Click the page once so the browser allows sound, then type `demo`.

Every action is a command, whether you type it or click it. That is deliberate: a completely new screen for it is coming, and it will send the same commands.

All the commands are in [web-version/README.md](web-version/README.md).

## The CPC and Next versions

Both have the same screens, instruments and songs. Write notes into 32 row patterns, put the patterns in order, and play the song while you edit it or with the editor switched off.

The user guides are [cpc-version/readme.txt](cpc-version/readme.txt) and [zxn-version/readme.txt](zxn-version/readme.txt).

## Which songs work where

| Song | Web | CPC | Next | Next, ZXN+ |
|---|---|---|---|---|
| Web song (JSON) | yes | no | no | no |
| 12 channel .CYS | no | yes | yes | yes |
| 16 channel .CYS (`YAADUMD6`, `YAADUMRX`) | no | no | no | yes |

Songs saved in ZXN+ are always 16 channel songs. On the CPC, songs with more than 16 patterns need 128K.

## Folders

    web-version/        the web version: open index.html
      examples/         songs to paste in
      tools/            its tests

    cpc-version/        the Amstrad CPC version
      readme.txt        the user guide
      README.md         notes for developers
      src/              the source, in NTC BASIC with Z80 assembler
      build/            what to run: the built program, discs and songs
      docs/             the work log
      tools/            the build, song makers and tests
      screenshots/

    zxn-version/        the ZX Spectrum Next versions, laid out the same way

## Building the CPC and Next versions

They need Node.js, sjasmplus and NTC BASIC:

    node cpc-version/tools/build.mjs <NTC folder>
    node zxn-version/tools/build.mjs <NTC folder>
    node zxn-version/tools/build.mjs <NTC folder> --plus

The last one builds ZXN+. More in [cpc-version/README.md](cpc-version/README.md) and [zxn-version/README.md](zxn-version/README.md). The web version needs no build.

© 2026 Cyborg Unicorn Pty Ltd