---
title: The Moderators' Handbook
tags:
- guide
- moderation
related:
- guide:keeping-the-peace
- guide:getting-hired
- guide:talking
---
# The Moderators' Handbook {#moderators-handbook}

Three parts: **the job** (read it before you apply), **the craft** (what you need to know to do it), and **your first
month** (read it when you're hired). It assumes you've read [[guide:new-here|New here]] and
[[guide:keeping-the-peace|Who keeps the peace here]].

## Part 1 — The job {#the-job}

**You keep conversations and places usable**, for one jurisdiction at a time, under its policy. Most of the work is
quiet: watching, a word to someone, a report. Acting is the smaller part.

- **You join the Moderators' Guild**, and a jurisdiction hires you from it — the Constabulary, the Saxonberg Post (its
  Help channel), the Compact's floor (the Sergeant at Arms' deputies). Your seat says where your ground is and what you may do there.
- **What you're paid** is the jurisdiction's: some seats pay zorkmids while you're clocked on; some are volunteer. A
  Constabulary or floor seat also earns **Make** for each report it resolves, paid once the resolution stands (see
  [[guide:standing|Standing]]). The guild pays nothing.
- **You must be 18 or over.** You'll see harassment and worse.
- **You keep a record.** Every act you take is in the public log under your seat, and anyone you hold can contest it
  in the court, where the jury pool decides. Your seat's reversal rate is public. That protects you as much as anyone.
- **You're placed by a person.** Whoever hires you sets where you start, and moves you up as they see your work.

## Part 2 — The craft {#the-craft}

### Your ground and your policy {#your-ground}

You act **only on your jurisdiction's ground, and only as its policy allows**. A seat that may only report, reports. If
something happens outside your ground, report it to whoever's ground it is — `conduct report` reaches them. The house
rules (`conduct`) are the floor everywhere; your jurisdiction may ask more of its own ground.

### Speech and action {#craft-speech-and-action}

Watch both. **What people say** — a line in a room or channel, a post, a name. **What people do** — following someone
who wants to be left alone, blocking a way, taking what isn't theirs, using the game to target a person. The same tools
act on both.

### Naming who, and where {#naming-who-and-where}

Every act names a person one of three ways — and **where is never guessed**:

- **by line** — `--msg <#>`: every line has a number in the margin of your screen; the act holds where that line was said.
- **by report** — `--report <#>`: an entry in your queue; the act holds where the reported line landed, and answers the
  report.
- **by name** — `Iffy`, and say where: `--in <channel>`, `--at <place>` (or `--at here`), or `--realm` if your seat
  reaches that far.

### The lightest thing that stops it {#the-lightest-thing}

Reach for the smallest act that ends the harm, and let it end by itself:

1. **A word** — often enough.
2. **`mod mute --msg <#> --emote-only`** — they can still wave and laugh, but not type words at anyone. The lightest
   hold.
3. **`mod mute --msg <#>`** — silent there, ten minutes unless you say otherwise (`--for 30m`).
4. **`mod eject Iffy --at here`** — out of the place or channel.
5. **`mod ban Iffy --at here`** — kept out for a day unless you say otherwise.
6. **`mod delete <#>`** — takes a line back everywhere it was delivered.

A busy room can be calmed without singling anyone out: `mod mute --slow 30 --at here` (slow mode: one line each per
30 seconds), or `mod mute --everyone --emote-only --at here`.

### A hold, never a sentence {#a-hold-never-a-sentence}

Everything you do on the spot is a **hold**: it ends by itself, and none lasts longer than two weeks. Anything longer —
a permanent ban, an account or a network ban — is a **sentence**, and only a jury enters one. If you think one is
deserved, take the hold and say so in the case.

### Act now, cite after {#act-now-cite-after}

Stop the harm first. Then say which rule it broke — `mod mute --entry <#> --rule <n>` — within ten minutes. Every act
without a rule is marked *uncited* in the record until you add one.

### The queue {#the-queue}

- `mod queue` — reports and automod's flags within your reach.
- `mod entry <#>` — one entry with its evidence. `--release` lets a line automod held go through.
- `mod dismiss <#>` — close a report with no act; `--false-positive` tells automod it was wrong.
- Act on a report with `--report <#>` so it's answered: `mod mute --report 12`.
- `mod dial` — move an automod setting within the bounds your seat allows.

### Homes {#homes}

A player's home is theirs alone — your seat reads nothing in it. If you have cause to think a home holds something
illegal, open that one home with the cause in quotes: `mod inspect <who> "<why>"` (`--for` sets how long; `--report
<#>` answers the flag that sent you). The player is told at once, the public log shows that a home was opened, and they
can contest it in the court. Close it when you're done: `mod inspect --entry <#> --lift`. A flag in your queue saying
the host filter matched something written into a home is cause to look, not a finding.

### What you never do {#what-you-never-do}

- **Never say who reported.** No tool shows it to you, and you never guess aloud.
- **Never decide a case about your own act.** A contested hold goes to the court (`court`), and the jury pool decides it.
- **Want more than a hold?** Ask the court in the same act: `mod mute <who> --for 3d --propose 30d`. The hold stands
  meanwhile; the person accepts it (`court plead`) or contests it.
- **Never act off your ground**, or beyond your seat.
- **Never read out private lines.** A report carries the lines said to the reporter, not other people's private talk.
- **Never open a home without a cause you'd stand behind in court.** The cause is on the record.

## Part 3 — Your first month {#your-first-month}

- **Probation is a month** — about four court days. At the end, whoever hired you reviews your work with you, and you
  stay or you don't.
- **Watch before you act.** Spend your first shifts in the queue and in the rooms; act when it's clear, ask when it
  isn't.
- **Hand it on.** If a case is too much — too ugly, too close to you, too big — pass it on. That's part of the job, not
  a failure at it.
- **Look after yourself.** Flagged material stays hidden until you choose to open it. Take breaks. Rotate off the worst
  of it.
- **Ask.** Your jurisdiction's lead, and the Help channel, are there for questions.
