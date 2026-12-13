# Note to alpha-places (build-4) from the one-clock build

The world clock moves from 12× to **4.25×** (one-clock W2). alpha-places' requirements (G6) once put the booth's
show-out, about 6 game minutes after arriving (`showOutAfterS: 360`), at *"near 30 real seconds"*. That figure was
12× arithmetic (360 / 12). At 4.25× the same game wait is about **85 real seconds** (360 / 4.25, i.e. 30 × 12 / 4.25).

It was only ever a prose number, and build-4's commit `e5c2a12224` (*the booth's waits in game time only*) has
already removed it. Nothing in the one-clock build changes alpha-places' drive: the booth's waits are game seconds
and keep their game length; a drive that waits on them waits about 2.8× longer in real time.
