---
name: books
description: Keep the Compact's books — the beancount journal of what Saxonberg costs to run and what other people have given. Use when the owner asks to book an invoice, set or change a month's estimate, record support from Twitch, YouTube or Kick, or close (book) a month. Edits books/saxonberg.beancount, regenerates the export the front page reads, and gates it.
---

# The books

The Compact's books are one file, **`books/saxonberg.beancount`** (beancount, readable by Fava and
`bean-check`). The front page's **Fund** row reads the generated export
**`packages/server/books.json`** — never edit that by hand; `pnpm lint:books` fails when it disagrees
with the journal. ⭐ **The books are written only by merging the journal** (code review): every change
here goes on a branch and an MR like any other change.

The design is [budget-slate](../../../docs/slates/platform/budget-slate.md) § *The first books*; the
front page's use is `docs/subsystems/books.md`.

## What the front page shows from it

Fund reads one month (UTC; the owner, 2026-12-24):

- once **any** month is **booked** → the latest booked month; its running costs are the sum of its `Expenses:*` postings;
- until then, the **current** month's **estimate** → the estimate, and the page says *estimated*;
- neither → no costs row at all.

Against that: the month's **support** — money from other people, the `Income:Support:*` postings only.
The founder's own money is `Equity:Founder` and is **never** support. Fund never names who paid.

## The chart of accounts

```
Expenses:Infrastructure:Hosting      Lightsail
Expenses:Infrastructure:DNS          Route 53
Expenses:Infrastructure:Secrets      Secrets Manager (until removed)
Expenses:Infrastructure:Domains      registrar renewals
Expenses:Infrastructure:Email        Google Workspace
Expenses:Making:Claude               Claude
Expenses:Show:Video                  Descript — booked in full
Expenses:Show:Equipment              replacements only, in the month bought
Income:Support:Twitch                subs, bits
Income:Support:YouTube               memberships, Super Chat
Income:Support:Kick
Equity:Founder                       what the founder puts in personally
```

A new account is an `open` line dated on or before its first use. Ask the owner before adding one —
the chart is theirs.

## The format — what the exporter reads, and nothing else

`pnpm gen:books` reads a SUBSET of beancount and refuses anything else by line number:

- blank lines and `;` comments (a trailing `; …` on a line is fine);
- `YYYY-MM-DD open <Account> USD`;
- a transaction — `YYYY-MM-DD * ["payee"] "narration"`, then two or more indented postings, **every
  amount explicit**, USD only, at most two decimals, summing to zero. No tags, links, metadata or `!`;
- the three directives below.

Cash basis: a cost is booked in the **month it was paid**, at its invoice amount.

### The three directives

```beancount
2026-12-01 custom "estimate" "2026-12" 244.00 USD   ; the month's estimated running costs
2027-01-03 custom "booked" "2026-12"                ; the month is closed: its postings are its costs
```

and the transaction (below). A month has at most one estimate and at most one `booked` line; a month
cannot be booked before it begins.

## Book an invoice

The founder paid it, so the counter-posting is `Equity:Founder`:

```beancount
2026-12-05 * "AWS" "Lightsail, December"
  Expenses:Infrastructure:Hosting    12.08 USD
  Equity:Founder                    -12.08 USD
```

Date it the day it was paid. One transaction per invoice; an invoice with several lines (AWS: Lightsail,
Route 53, Secrets Manager) is one transaction with a posting per account and one `Equity:Founder` line
for the total.

## Record support

Money from other people — a Twitch, YouTube or Kick payout — is income the founder holds for the
Compact:

```beancount
2027-02-15 * "Twitch" "January payout"
  Income:Support:Twitch    -48.20 USD
  Equity:Founder            48.20 USD
```

## Set an estimate

One `custom "estimate"` line per month, dated the first of the month. To change it, edit that line —
never add a second.

## Close a month

When every invoice for the month is in, add `custom "booked" "YYYY-MM"`, dated the day you close it.
From then on the page shows the booked costs and drops *estimated*.

## Then, every time

```bash
pnpm gen:books          # writes packages/server/books.json
pnpm lint:books         # the export matches the journal
bean-check books/saxonberg.beancount   # only when beancount is installed locally
```

Stage **both** files by name, commit on a branch, push, and open the MR. The box picks the change up
at the restart a merged export causes.

## What does not go here

- Proposals, budgets or plans — the books record what was spent and given, nothing else.
- Anything inside the fiction: dollars never touch the game's ledger, and the books are never themed.
- Who gave: support is booked per platform, never per person.
