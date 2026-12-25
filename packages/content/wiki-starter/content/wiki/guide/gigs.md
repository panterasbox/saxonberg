---
title: Gigs and job boards
tags:
- guide
- work
- money
related:
- guide:getting-hired
- guide:the-command-line
---
# Gigs and job boards {#gigs}

A **gig** is a piece of work posted to a job board, with the reward held in
escrow so the money is real: carry this there, watch that place for two
hours, clean this room. Whoever posts says what has to be true, and the game
checks it when you turn the gig in.

## When a house is short of something {#orders}

A house that runs low posts an **order**: so much of a good, brought to its
receiving bench, for a price. Anyone can fill it, and how you came by the
goods is your business. Buy them, grow them or make them.

If the goods can be had from a supplier, the house also keeps one
**courier** gig open for as long as it needs anything fetched. You don't
claim either one. Buy what's wanted from that supplier, set it on the
bench, and `job complete <#>` the order at the board. You're paid for the
goods, and the courier's pay comes with it. Bring goods from anywhere else
and you're paid for the goods alone.

## Numbers belong to the board {#numbers}

Each board numbers its own gigs: *gig 3* is the third posted at that board.
A gig is kept under its board, so two boards can each have a gig 3.

- `job` — what's open on the board where you stand.
- `job claim <#>` — take an exclusive gig. The reward is locked to you when
  you claim. A claim left too long lapses and the gig reopens under the
  same number.
- `job claim <#> on <board>` — name the board when more than one is in
  reach.
- `job fulfill`, then `job complete <#>` at the board, to be paid.
  `job abandon <#>` walks away from a claim.

## A board's rules {#rules}

A board belongs to whoever holds the place it stands in, and they set its
rules:

- **Who it's for.** A board may be kept for the members of one group. To
  anyone else it shows only who it's for, and they can't post or claim
  there. Leaving the group never stops you finishing a gig you already
  claimed.
- **A posting fee.** A board may charge a fee to post, paid to its holder.

Most boards are open to everyone and free.

See `help job`.
