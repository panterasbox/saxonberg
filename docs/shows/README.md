# The show — format and weekly process

The weekly livestream: **Bobalu Smallberries**, founder of **Pantera's Box**, home of
**Saxonberg**. Three distinct layers: the person and the show · the org · the project.
Saturdays, 10 a.m. (tentative), about two hours, on Twitch and YouTube
([broadcast-ready-slate](../slates/platform/broadcast-ready-slate.md) for the tooling).

Weekly rundowns live beside this file as `YYYY-MM-DD.md`.

## Why the show exists **[DECIDED 2026-11-11 — the owner]**

*"I also have zero interest in being a full time livestreamer, this is merely a way for me
to make content for the project and this is the medium I feel I'm strongest in. the
livestream is a way to funnel people into the platform as well which includes its funding
model."*

- **It is a recording session that happens to be live.** Starting from zero audience at a
  low-traffic hour, nearly everyone will meet the show through **clips on YouTube**. Design
  for the clips; the live chat is a bonus.
- **The owner's style:** a degree in Film and TV, improvisational comedy on stage, and
  speech and debate in high school. *"the show should follow a strict format just so it's
  easy to slot things into place and I know what to expect from week to week without having
  to hyperscrutinize all the content."* So the structure is fixed, the content improvised:
  long-form improv's shape, extemp's prepared case, television's rundown.

## ⭐⭐⭐ The posture: unapologetically AI-built **[DECIDED — the owner]**

*"this project is unapologetically AI built, almost to an 'in your face' degree. from the
creation of the git repo we've used claude for everything, the entire human interface for
the game is also the AI interface … all the pedagogy and the real systems, none of that could
have been built without AI. I'm just not that smart or knowledgeable about every single domain
this game touches. No one is. So you'd need either a massive org designing the thing, or one
guy with AI. There really is no in between, this game is a game that could have only been
made with AI. Maybe the first of its kind … So if the livestream inherits that posture, I'm
totally okay with it."*

- **The AI is the workbench, not the cast.** The owner, 2026-11-11: *"don't get too cute with
  the role of the agent in this production. you're not exactly built for performance just stick
  to what you're good at."* The agent prepares (digest, research, case cards, diagrams,
  illustrations, staging) and works visibly on screen as a tool; the owner performs.
- **The answer to "AI slop" is receipts, not apology.** Show the rigor: the lenses, the
  verified figures, the real science, the agent corrected on air. Every commit is co-authored
  by Claude; the show leans into it.
- **The claim, phrased so it holds:** *this game could only have been made with an AI or a
  massive org.* "First of its kind" is said as *maybe*.

## The rundown — fixed every week, one theme

> **Reshaped 2026-12-11** (the owner). The show is a design-philosophy conversation more than a report — *"I dont
> really want to spend too much time talking about releases at least not just as report."* And **every show has one
> theme** that the segments play around — *"a central theme for each broadcast and we go into some philosophy and some
> architecture but they all play around one theme."* A theme is a concept from the [concept bank](./concepts.md), seen
> from both sides: power of the pen is *"political theory and an anthropological case about access to resources and
> scarcity but it's also architecture and infrastructure and computer science."* About two hours — *"I dont really want
> to stream more than 2 hours a week hopefully."*

| time | segment | what fills it | clips as |
|---|---|---|---|
| 0:00 | **Pre-show** | standby screen, music, warm-up | not clipped |
| 0:05 | **Cold open** | the theme in one line, a 60-second bit | a Short |
| 0:07 | **This Week** | **one** thing shown in the game (a staged scene) — not a report; the week's full notes live in the game | devlog clip |
| 0:12 | ⭐⭐ **The Big Idea** | **the theme as philosophy** — what it means, the disciplines it reaches, the strongest objection; talked through with chat, extemporaneous from a case card | the long clip of the week |
| 0:40 | ⭐ **Under the Hood** | **the theme as architecture** — how the engine actually does it, on screen, for people who have never seen it: what a mixin is, the three trees, the security gate, the record | developer clip |
| 0:55 | **Break** | standby or b-roll | not clipped |
| 1:00 | ⭐ **The Fork** | one design decision **on the theme**; the owner argues both sides from case cards, then the verdict and the lens that decided it | the signature segment |
| 1:12 | **The Real Science** | one real-world fact behind a system — on the theme where one fits — sourced | Shorts + a long clip |
| 1:22 | **The Floor** | **once the courts and houses run:** the bills on the floor, the docket, unban requests, Court Day — the polity's week, live; the content is the community's. Until then, **Live Design**: a prompt from chat, designed live | varies |
| 1:40 | **Mailbag** | questions from chat, Reddit, Discord | grab bag |
| 1:50 | **Close** | callbacks to the cold open, next week's theme, the offering's status when one is open ([giving-slate § Offerings](../slates/society/giving-slate.md)) | not clipped |

In News and Playtest ride in The Floor's slot on a week with no floor business.

### Chat during prepared segments

The owner speaks best extemporaneously, and chat can throw a train of thought — *"that's more of a me problem to
overcome not something I'd want to impose on the stream."* So nothing tells chat to wait:

- **Chat is always open**, and the owner takes what they want when they want it.
- **Every prepared segment ends with a chat beat** — a minute or two to take what came in — so a question has a known
  landing place without anyone being told to hold it.
- **The show's crew** (the stream-moderation seat) **queues the good questions** as they come, so the owner pulls them
  when ready rather than reading the scroll mid-thought.
- **Mailbag** is the long answer slot.

**The rules:**

- **Any segment may go dark; the order never changes.** Nothing for Under the Hood this week
  means it is skipped, not reshuffled.
- **Every segment has one shape:** a hook in the first fifteen seconds, one idea, the payoff
  visible on screen. A segment that needs "as I said earlier" will not clip.
- **Long clips run 8–12 minutes; Shorts 30–60 seconds**, cut from inside a segment, one per
  segment where possible.
- **The callback close:** return to the cold open's bit at the end.
- **Cue cards, never a script:** three beats per segment.

## The weekly process

| when | who | what |
|---|---|---|
| **Thursday night** | the agent | **The week digest:** merged MRs, slates, design conversations, Reddit and media notes → 2–3 candidates per segment |
| **Friday** (the owner works from home) | together, ~1 hour | **The booking meeting:** the owner picks one item per segment |
| **Friday after** | the agent | **The assets** (below), and the rundown page `docs/shows/YYYY-MM-DD.md` |
| **Saturday** | the owner | **The show.** `rodney next` per segment (a chapter in the broadcast log); `rodney mark` on a moment worth a clip, `rodney cut` on anything that must come out of the VOD |
| **After the show** | the agent | **Post** (`/showpost`): `tools/clips` cuts every mark from the OBS recording and writes the VOD with the cuts removed and its chapters; the ranked cut list (human marks first, then signals), clip titles, descriptions and thumbnail text, Shorts candidates, `upload.json`, then `tools/clips --upload` (private drafts); notes back into the docs |
| **After that** | the owner | **The edit** in Descript |

`/showprep` runs Thursday night through Friday; `/showpost` runs after the show.

### The assets, per segment

- a **title card** ([slide-generator.py](../compact/manifesto/slide-generator.py), the
  manifesto videos' generator);
- **diagrams** pre-drawn for the whiteboard;
- **illustrations** in the house style ([media.md](../subsystems/media.md));
- This Week: a **staged demo scene** in the game, set with the drive tooling;
- The Big Idea: a **case card** from the concept's sources — the thesis in one line, where it bears in the game, the
  disciplines and real-world echoes, the strongest objection; three beats, never lines;
- Under the Hood: **the architecture of the same theme**, pitched at someone who has never seen the code — a diagram
  for the whiteboard, the files to open on screen, three beats;
- The Real Science: a **one-pager**, every fact verified and sourced;
- The Fork: **case cards**, three points for each side, for the owner to argue both;
- the **lower-third text** and the **chapter titles**, preloaded so the chapter button
  advances to the next segment.

## The broadcast log and the clips **[SHIPPED — the broadcast build]**

- **The log:** `rodney next` records a chapter named for the item it moves to; `rodney mark
  [label]` marks a clippable moment (60 s before the press to 15 s after); `rodney cut [label]`
  marks something to remove from the VOD; the game adds **signals** on its own (a chat burst, a
  spike of in-game reactions). Each entry carries its stream time and its OBS recording time
  (Rodney reports OBS — `VITE_OBS_WS_URL`). `rodney log` reads it on air, `rodney log --last`
  after. Stream Deck buttons run them through pblive with the control token.
- **`tools/clips`** (the owner's machine; `packages/rodney/docs/obs-setup.md`): fetches the log,
  cuts each mark from the local recording as a horizontal clip and a 9:16 Short candidate, and
  writes `vod.mp4` with every cut removed and `chapters.txt` on the cut timeline. A mark whose
  window overlaps a cut gets no clip. `--upload` sends the VOD (chapters in its description) and
  the clips to YouTube as private drafts; the uncut recording never leaves the machine.
- **The cut list** `/showpost` writes ranks human marks first, then signals.

## Tooling owed **[LEAN — builds, not yet slated]**

- **The whiteboard:** a browser source (served by Rodney) that renders whatever the agent
  writes to it, so diagrams draw live on stream.
- **Local recording with separate tracks** (screen and camera; OBS's Source Record plugin),
  so reframing for vertical Shorts is easy.
- **Editing:** Descript stays the editor. An auto-clipper (Opus Clip, Vizard, Eklipse) is a
  second opinion for Shorts; the broadcast log drives the cuts. Check the tools' current state
  before adopting one; the market moves fast.
