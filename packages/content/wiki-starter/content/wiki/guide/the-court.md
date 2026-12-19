---
title: The court and polls
tags:
- guide
- moderation
- court
related:
- guide:keeping-the-peace
- moderators-guild:handbook
---
# The court and polls {#the-court}

A moderator can only **hold** someone: a mute or a ban that ends by itself. Anything longer is a **sentence**, and
only the court gives one. The court is the **jury pool**: every member whose account is old enough. Until the Prime Minister sets the jury tenure (`court.juryTenure`, a number of days), old enough means as old as the oldest account; it grows as the realm does.

## When a moderator asks for more {#a-case}

A moderator who thinks a hold isn't enough asks the court in the same act. The hold starts at once, and a **case**
opens asking the court to make it a sentence. If it's you, you're told at once, or the next time you sign in. Then
you choose:

- `court plead <#>` — accept the proposed sentence. The case closes; there's no hearing.
- `court contest <#> <your statement>` — say why it's wrong. Your statement goes on the record, and the court will
  decide.

Do neither and the case waits. When the hold ends, the case **lapses**, on the record, and nothing more happens.

Held with no case at all? You can still contest it: `court contest --entry <#> <your statement>`, using the entry
number in the notice you were given.

## What the court decides {#the-verdict}

The jury pool reads the case and the statement, then **upholds** it (the proposal becomes the sentence), **lifts** it
(the hold ends now) or **varies** it (a different sentence). Every contested case has an **advisory jury**: a poll
anyone can vote in once, its tallies hidden until it closes. It's kept under the case, so it's poll 1 there:
`poll vote 1 <answer#> --in cases/<n>`. The court sees the result beside its verdict. It's advice, not a ruling.

## Who sees what {#who-sees-what}

- **Contesting is public.** Once you contest, the docket (`court`) names you by handle. Until then, everyone but you,
  the moderator and the court reads *a player*.
- **Private lines stay private.** A line said privately is shown only to you and the court.
- **The public log** (`conduct log`) records every outcome under the moderator's seat, never you, and shows each
  seat's **reversal rate**: how often its holds were lifted or changed. That's how moderators are kept honest.

Read the docket with `court`, and one case with `court case <#>`. A case is kept under its court, at
`/compact/court/cases/<n>`, and numbered by that court. Only you and the jury pool read the whole case; everyone else
reads what the docket shows.

## Polls {#polls}

A poll is a question put to a vote that decides nothing; it's how a room says what it thinks.

Every poll is kept under what asked it, and numbered there. Most are **the show's** (`/compact/executive/show/polls/<n>`);
a case's jury is under the case. Without `--in`, a poll verb means the show's.

- `poll` — the open polls. `poll <#>` reads one, open or closed.
- `poll vote <#> <answer#>` — one vote per account; you can change it until it closes. Nobody sees who voted what.
- `poll ask "<question>" <answer> <answer>…` — only the show's host asks one. The show belongs to the Office of the
  Prime Minister, so its host is whoever holds the Prime Minister's seat.

See `help court` and `help poll` for everything they take.
