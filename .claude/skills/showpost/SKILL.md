---
name: showpost
description: Post-production for the owner's weekly livestream — cut the night's clips from the OBS recording with tools/clips, the ranked cut list, YouTube chapters, clip titles and descriptions, Shorts candidates, the private-draft upload, and notes back into the docs. Use after a show, or when the owner types /showpost.
---

# Show post

Read `docs/shows/README.md` and the week's rundown (`docs/shows/YYYY-MM-DD.md`) first.

## Inputs

- **The broadcast log** — every chapter, mark, cut and signal of the night, each with its stream
  time and its recording time. `tools/clips` fetches it with the owner's control token and keeps a
  copy as `log.json`; `rodney log --last` in the game shows the same thing.
- **The OBS recording** on the owner's machine (`OBS_RECORDINGS_DIR` in
  `~/.config/saxonberg/clips.env`; setup in `packages/rodney/docs/obs-setup.md`).
- **The transcript** (Descript exports one; ask the owner for the file) — for titles and hooks.

## Produce

1. **Run `tools/clips`** (or `tools/clips --recording <file>` if the night's recording is not the
   newest that covers the log). It writes `<OBS_RECORDINGS_DIR>/<date>-clips/`: one horizontal clip
   and one 9:16 Short candidate per mark (the window: 60 s before the press to 15 s after),
   `vod.mp4` with every cut removed, `chapters.txt` on the cut timeline, and `edit-list.json`. A
   refusal names what is missing — fix that, never work around it.
2. **The cut list, ranked: human marks first, then signals.** Read `edit-list.json`'s `marks`, which
   are already in that order (`rodney mark` presses in the order pressed, then `signal: chat` and
   `signal: reactions`). Per mark: its number, label, window, and whether it has a clip. Report a
   skipped mark as skipped, with the tool's reason — *overlaps a cut* (removed footage never rides
   out in a clip) or *no recording time* (that clip has to come from the stream's own VOD). For the
   long clips (8–12 minutes, per segment), give in and out times trimmed to start at the hook and
   end at the payoff, on the chapters.
3. **YouTube chapters** are `chapters.txt` — on the cut timeline, `0:00` first. Check them against
   YouTube's rules (at least three, each at least ten seconds) and say so if they fail; do not
   invent a chapter.
4. **Shorts candidates:** the `.short.mp4` files, plus any 30–60 second moment inside a long clip —
   a single surprising fact or a one-line payoff, with times and a vertical-framing note.
5. **Per clip:** a title, a description of two or three sentences, and thumbnail text of three to
   five words. Brand line in every description: *Bobalu Smallberries, founder of Pantera's Box,
   home of Saxonberg.* Credit the AI plainly; the posture is unapologetic.
6. **Write `upload.json`** into the clips folder, before any upload:

   ```json
   {"vod": {"title": "…", "description": "…"},
    "clips": {"01-the-kiln-cracks.mp4": {"title": "…", "description": "…"},
              "01-the-kiln-cracks.short.mp4": {"title": "…", "description": "…"}}}
   ```

   A Short with no entry of its own takes its clip's. The VOD's description gets `chapters.txt`
   appended by the tool — do not paste the chapters in yourself.
7. **Run `tools/clips --upload`** once the owner has read the titles. It uploads `vod.mp4` and the
   clips to YouTube as **private drafts** — nothing publishes; the owner publishes. The uncut
   recording is never uploaded. The first run asks for Google's permission in the owner's browser,
   once.
8. **Notes back into the docs:** anything decided on air (The Fork's verdict, a Live Design
   result) goes to its slate; a media response to `docs/media-responses.md`.

Write the outputs into the rundown page under a **Post** heading, commit and merge it like
any design doc. The owner does the edit in Descript.
