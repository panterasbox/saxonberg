/**
 * gen-books / check-books — the journal subset the exporter reads, every
 * refusal by line number, the per-month sums (support is Income:Support:*
 * alone, never the founder), and the gate firing on a hand-edited or stale
 * export (requirements drive step 17).
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { BooksJournalError, EXPORT, JOURNAL, emitBooks, parseJournal } from '../gen-books';
import { checkBooks } from '../check-books';

const CHART = `; the chart
2026-12-01 open Expenses:Infrastructure:Hosting USD ; Lightsail
2026-12-01 open Expenses:Making:Claude USD
2026-12-01 open Income:Support:Twitch USD
2026-12-01 open Equity:Founder USD
`;

/** The refusal's line number, or a failure when the journal parses. */
function refusedAt(text: string): { line: number; message: string } {
  try {
    parseJournal(text);
  } catch (err) {
    expect(err).toBeInstanceOf(BooksJournalError);
    return { line: (err as BooksJournalError).line, message: (err as Error).message };
  }
  throw new Error('the journal parsed');
}

describe('parseJournal — what it reads', () => {
  it('⭐ per month: costs are every Expenses posting, support is Income:Support only, the founder is never support', () => {
    const books = parseJournal(`${CHART}
2026-12-01 custom "estimate" "2026-12" 244.00 USD

2026-12-05 * "AWS" "Lightsail, December"
  Expenses:Infrastructure:Hosting   12.08 USD
  Equity:Founder                   -12.08 USD

2026-12-09 * "Claude"
  Expenses:Making:Claude   200 USD
  Equity:Founder          -200 USD

2026-12-20 * "Twitch" "payout"
  Income:Support:Twitch   -5.5 USD
  Equity:Founder           5.5 USD

2027-01-02 custom "booked" "2026-12"
`);
    expect(books.months).toEqual({
      '2026-12': { costsCents: 21208, supportCents: 550, estimateCents: 24400, booked: true },
    });
    expect(books._generated).toMatch(/DO NOT EDIT/);
  });

  it('months come out sorted, whatever order the journal names them in', () => {
    const books = parseJournal(`${CHART}
2027-01-01 custom "estimate" "2027-01" 250 USD
2026-12-01 custom "estimate" "2026-12" 244 USD
`);
    expect(Object.keys(books.months)).toEqual(['2026-12', '2027-01']);
  });

  it('the shipped journal parses: the chart, December\'s estimate, no bookings', () => {
    const books = parseJournal(readFileSync(JOURNAL, 'utf-8'));
    expect(books.months['2026-12']).toEqual({ costsCents: 0, supportCents: 0, estimateCents: 24400, booked: false });
  });
});

describe('parseJournal — what it refuses, by line', () => {
  const cases: Array<[string, string, number, RegExp]> = [
    ['an unknown directive', `${CHART}2026-12-01 balance Equity:Founder 0 USD\n`, 6, /not a line the books read/],
    ['an option', `option "title" "x"\n`, 1, /not a date/],
    ['an impossible date', `2026-02-30 open Equity:Founder USD\n`, 1, /not a calendar date/],
    ['an account outside the five roots', `2026-12-01 open Bank:Checking USD\n`, 1, /not an account name/],
    ['an account opened twice', `${CHART}2026-12-02 open Equity:Founder USD\n`, 6, /already open/],
    ['an account in another currency', `2026-12-01 open Equity:Founder EUR\n`, 1, /USD alone/],
    ['a posting to an unopened account', `${CHART}2026-12-05 * "x"\n  Expenses:Show:Video 1 USD\n  Equity:Founder -1 USD\n`, 7, /not open/],
    ['a posting before its account opens', `2026-12-10 open Equity:Founder USD\n2026-12-10 open Expenses:A USD\n2026-12-05 * "x"\n  Expenses:A 1 USD\n  Equity:Founder -1 USD\n`, 4, /after this transaction/],
    ['an elided amount', `${CHART}2026-12-05 * "x"\n  Expenses:Making:Claude 200 USD\n  Equity:Founder\n`, 8, /states its amount/],
    ['an unbalanced transaction', `${CHART}2026-12-05 * "x"\n  Expenses:Making:Claude 200 USD\n  Equity:Founder -199.99 USD\n`, 6, /do not balance \(off by 0\.01 USD\)/],
    ['one posting', `${CHART}2026-12-05 * "x"\n  Expenses:Making:Claude 0 USD\n`, 6, /two postings or more/],
    ['three decimals', `${CHART}2026-12-05 * "x"\n  Expenses:Making:Claude 1.005 USD\n  Equity:Founder -1.005 USD\n`, 7, /at most two decimals/],
    ['another currency on a posting', `${CHART}2026-12-05 * "x"\n  Expenses:Making:Claude 1 EUR\n  Equity:Founder -1 EUR\n`, 7, /in USD/],
    ['a pending flag', `${CHART}2026-12-05 ! "x"\n  Expenses:Making:Claude 1 USD\n  Equity:Founder -1 USD\n`, 6, /not a line the books read/],
    ['a tag on a transaction', `${CHART}2026-12-05 * "x" #aws\n  Expenses:Making:Claude 1 USD\n  Equity:Founder -1 USD\n`, 6, /no tags, links/],
    ['posting metadata', `${CHART}2026-12-05 * "x"\n  invoice: "123"\n  Expenses:Making:Claude 1 USD\n  Equity:Founder -1 USD\n`, 7, /metadata is not read/],
    ['an indented line outside a transaction', `${CHART}  Expenses:Making:Claude 1 USD\n`, 6, /outside a transaction/],
    ['an unclosed quote', `${CHART}2026-12-05 * "x\n`, 6, /unclosed quote/],
    ['an estimate with no amount', `2026-12-01 custom "estimate" "2026-12"\n`, 1, /an estimate is/],
    ['an estimate of nothing', `2026-12-01 custom "estimate" "2026-12" 0 USD\n`, 1, /more than nothing/],
    ['two estimates for a month', `2026-12-01 custom "estimate" "2026-12" 1 USD\n2026-12-02 custom "estimate" "2026-12" 2 USD\n`, 2, /already has an estimate/],
    ['a malformed month', `2026-12-01 custom "estimate" "2026-13" 1 USD\n`, 1, /"YYYY-MM"/],
    ['a month booked twice', `2026-12-31 custom "booked" "2026-12"\n2027-01-02 custom "booked" "2026-12"\n`, 2, /already booked/],
    ['a month booked before it begins', `2026-11-30 custom "booked" "2026-12"\n`, 1, /before it begins/],
    ['a booking with an amount', `2026-12-31 custom "booked" "2026-12" 5 USD\n`, 1, /a booking is/],
    ['a custom directive the books do not read', `2026-12-31 custom "proposal" "2026-12"\n`, 1, /not a directive the books read/],
  ];
  it.each(cases)('%s', (_name, text, line, reason) => {
    const refused = refusedAt(text);
    expect(refused.line).toBe(line);
    expect(refused.message).toMatch(reason);
    expect(refused.message).toMatch(new RegExp(`^books/saxonberg\\.beancount:${line}: `));
  });
});

describe('check-books — the gate (drive step 17)', () => {
  const journal = `${CHART}2026-12-01 custom "estimate" "2026-12" 244.00 USD\n`;
  const exported = emitBooks(parseJournal(journal));

  it('agrees with a fresh export', () => {
    expect(checkBooks(journal, exported)).toEqual([]);
  });

  it('⭐ fails on a hand-edited export', () => {
    expect(checkBooks(journal, exported.replace('24400', '10000'))).toEqual([
      expect.stringMatching(/does not match books\/saxonberg\.beancount/),
    ]);
  });

  it('fails on a stale export (the journal moved, the export did not)', () => {
    expect(checkBooks(`${journal}2026-12-31 custom "booked" "2026-12"\n`, exported)).toHaveLength(1);
  });

  it('fails on a missing export, and on a journal outside the subset', () => {
    expect(checkBooks(journal, null)).toEqual([expect.stringMatching(/missing/)]);
    expect(checkBooks(`${journal}garbage\n`, exported)).toEqual([expect.stringMatching(/saxonberg\.beancount:7:/)]);
  });

  it('the committed export matches the committed journal', () => {
    expect(checkBooks(readFileSync(JOURNAL, 'utf-8'), readFileSync(EXPORT, 'utf-8'))).toEqual([]);
  });
});
