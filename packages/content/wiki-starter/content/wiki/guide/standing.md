---
title: Standing — Play, Make and Fund
tags:
- guide
- standing
- compact
related:
- guide:you-and-your-character
- guide:the-floor
- guide:linking-your-accounts
- guide:who-you-become
---
# Standing — Play, Make and Fund {#standing}

Standing is your voice in the Compact. It comes in three kinds, one for each house of the legislature, and each is
earned a different way. All of it belongs to your **account**, summed across your characters, and it shows on your
Compact character, the one that votes. Type `standing` to see where you stand.

Every number below, the amounts, the caps, how fast standing fades, when the week opens, is **written in the law**,
not in the game's code. The Standing Act is the source, and when the legislature changes it the game changes with it.
`standing terms play` and `standing terms make` print the law's current terms, each with the provision it comes from.

## Play — what you do here {#play}

Play is **consumer standing**, and it's read from how you take part. Nobody awards it and no office keeps it.

- **Membership.** Your account's first arrival pays a little Play, once. It never fades.
- **Milestones.** The first time your account walks into certain places (the law names them), you're paid once for
  each.
- **Conduct.** The community's readings of deeds (see [[guide:who-you-become|Who you become]]) include some the law
  pays for: keeping your word, helping a stranger, seeing hard work through, getting to know someone, settling a
  dispute. Each pays up to a weekly cap, and all of them together pay up to an overall cap each week.
- **Debt.** A few readings record a **debt** instead: breaking your word, a slight. You're told once. Play you earn
  while you owe pays the debt first. A debt never reduces the standing you already have, never touches membership,
  and fades with time like everything else.
- **Nothing is paid when everyone in a deed is you.** Two of your own characters keeping a promise to each other earn
  nothing.

Play is private: only you can open your Play lines.

## Make — what you build and keep running {#make}

Make is **labor standing**, paid to people who work for the realm or the game.

- **Draw as content author.** Each week, the places, things and pages you wrote earn Make for being **played**: so
  much for each stretch of play by another player that touched your work. Your own play in your own work earns
  nothing, and nor does conversation. Authorship of the game's packs is read from their history, so contributors who
  link a GitLab account (see [[guide:linking-your-accounts|Linking your accounts]]) are credited for what they wrote.
- **Draw as developer.** Code that carries out a clause of the law, checked by a passing test, earns Make each time
  play runs it.
- **Moderation pay.** A moderator whose report is resolved earns Make for it, but only once the resolution
  **stands**. Until a hold ends or its court case is final, the pay is **pledged**: written down, counted toward
  nobody. If the hold is lifted, the pledge is released and nothing is paid.
- **The merit award.** The Prime Minister may award Make for good work. It's pledged by the executive, minted at the
  week's close, and the executive's outstanding pledges can never pass the ceiling the law sets.

The draw is computed by a **provisional meter** while the realm is in alpha; every draw receipt says so.

## Fund — what you put in {#fund}

Fund is **capital standing**, bought rather than earned, under the posted terms of its office. `standing terms fund`
reads them.

## Fading {#fading}

Make and Play halve over a half-life the law sets, in real time, from the moment each line is written. So standing
reflects what you've done lately, not what you did once. Membership and Fund don't fade.

## Reading your standing {#reading}

- `standing` — each kind, its figure and its band.
- `standing --ledger` — every line, newest first. Each line has a number like `#p-0012`.
- `standing receipt <#line>` — open one line: its parts, the acts behind them, and the arithmetic. A draw's receipt
  names the places and clauses it paid for.
- `standing awards` — the **award log**, public: every Make award of the week, with its provision and recipient.
  `--week <date>` reads another week.
- `standing pledges` — the **pledge book**, public: Make promised and not yet paid, by body, beside its ceiling.
- `standing --held` — what was credited to your linked outside accounts but earns no standing: support from a
  stream, or a week's draw held for an author's email address.

The week runs in real time from the opening the law names; the realm closes each week, writes the draws, and pays the
pledges that became final.

<help verb="standing"/>
