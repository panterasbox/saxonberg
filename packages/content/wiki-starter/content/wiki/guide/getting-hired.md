---
title: Getting hired
tags:
- guide
- work
- employment
related:
- guide:the-command-line
---
# Getting hired {#getting-hired}

Every job belongs to an employer: a shop, an office, a company, a guild. How
you get it depends on who decides.

- **Hires on the spot.** An employer run by somebody who isn't a player (the
  bar, a general store) hires whoever fits, at once: `job apply for <job>`.
- **Reviewed.** A person who hires wants to know who they're taking on. You
  apply through their **ad**, and they read it, talk to you if they like,
  and appoint you or decline.
- **Hires members of a guild.** Some jobs go only to members of a guild. You
  join the guild first. Then an employer that hires from it can appoint you
  from the guild's roster.

## Ads {#ads}

An ad is a form: a few lines about the work, some questions, and the jobs it
is for. One ad can cover several jobs at one employer, or the same job at
several employers. A job is on an ad only because its own employer put it
there.

`job ads` lists what you can apply to from where you stand, numbered. An ad
for work out of the fiction (a guild, a show) has no place to walk to, so it
is listed wherever you are. `job ad <number>` reads one: its jobs, who
reviews each, and its questions. A help-wanted notice names the ad to apply
through.

## Applying {#applying}

`job apply <number>` fills the ad in once. If it covers more than one job you
are asked which you want (or name them with `--for <job>`, as many as you
like). Then come the ad's questions, then any questions a job you picked asks
for itself. An optional question is skipped with an empty answer. Each
employer reads only the part of your application about its own jobs.

You hear back for every job you picked: **appointed**, **declined** (with the
employer's note, if they wrote one) or **withdrawn**. You're told at once if
you're online, or the next time you sign in. `job application` shows where
each stands. `job withdraw` takes one back, or all of them. You can only
have one application waiting on an ad at a time, and a decline is not a mark
against you: you may apply again.

## Hiring people {#hiring-people}

If you appoint for an employer, `house applications` lists what is waiting
for you and `house application <number>` reads one. `house appoint` fills
the seat and closes that application, while `house decline` turns it down
(add a note with `--note`). For a guild, `house roster at <guild>` shows its
members and the work each said they want. The employers who hire from the
guild can read it too.

Being admitted to a guild hires you nowhere, and being hired never enrolls
you in a guild. See `help job` and `help house` for every option.
