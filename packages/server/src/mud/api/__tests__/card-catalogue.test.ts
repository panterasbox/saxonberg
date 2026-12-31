/**
 * The card catalogue's totality gate.
 *
 * ⭐ **A new card cannot ship without choosing its lifetime.** `CARDS`
 * is a `Record<CardId, CardDefinition>` with REQUIRED `pinnedByDefault`
 * and `live`, so the compiler refuses a row that omits either. These
 * tests cover what the compiler cannot: that the runtime list and the
 * type union agree, and that the count is what we think it is.
 *
 * ⚠ Every count is asserted as a NUMBER, not as `> 0`. A guard that can
 * pass by matching nothing is not a guard (testing.md check 1).
 */

import '../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import { CARD_IDS, INSPECTION_CARD_IDS, type CardId } from '@saxonberg/types';
import {
  CARDS,
  CARDS_BY_NAME,
  SHELF_SUBSCRIPTION,
} from '../../lib/connection/Cards';

describe('the card catalogue', () => {
  // + the image's label and the set (images D14).
  // − the rulebook: one reading card (cms D16).
  it('ships exactly twenty-one cards, and the list and the map agree', () => {
    expect(CARD_IDS.length).toBe(21);
    expect(Object.keys(CARDS).length).toBe(21);
    // + the `receipt` (standing plan W9), + `notifications` and `log` (the inbox build), + the `book`.
    expect([...CARD_IDS].sort()).toEqual(Object.keys(CARDS).sort());
  });

  it('every row declares BOTH axes', () => {
    for (const id of CARD_IDS) {
      const def = CARDS[id];
      expect(typeof def.pinnedByDefault, `${id}.pinnedByDefault`).toBe(
        'boolean',
      );
      expect(typeof def.live, `${id}.live`).toBe('boolean');
      expect(def.command.length, `${id}.command`).toBeGreaterThan(0);
      expect(def.label.length, `${id}.label`).toBeGreaterThan(0);
    }
  });

  it('the two axes are independent — neither implies the other', () => {
    const pinnedAndStatic = CARD_IDS.filter(
      (id) => CARDS[id].pinnedByDefault && !CARDS[id].live,
    );
    const pinnedAndLive = CARD_IDS.filter(
      (id) => CARDS[id].pinnedByDefault && CARDS[id].live,
    );
    const unpinnedAndStatic = CARD_IDS.filter(
      (id) => !CARDS[id].pinnedByDefault && !CARDS[id].live,
    );
    // ⚠ `subject` is unpinned: with a card per thing you look at, an
    // inspection card that pinned itself would make "kept" meaningless
    // within a minute and put a floor under the sweep.
    // + `terminal` and `settings` (client-surface D6/D10), + the `map`
    // navigator (pinned: it is where you are, not a moment), + the
    // `stream` controls (broadcast-ready D10), + `illustration` (images
    // D14: a statement typed into its form must not age out).
    expect(pinnedAndStatic.length).toBe(10);
    // The stock sheet is a pinned instrument (B40): pinned and live.
    // + what reached you (the inbox build): a list worked through, kept current.
    expect(pinnedAndLive).toEqual(['stock', 'notifications']);
    // + `illustration-set` (a reading, like `who`).
    // + the `receipt` (standing plan W9): a reading — unpinned, static.
    // − the rulebook: one reading card (cms D16). + the `book`. + `log` (the inbox build): a reading.
    expect(unpinnedAndStatic.length).toBe(7);
    const unpinnedAndLive = CARD_IDS.filter(
      (id) => !CARDS[id].pinnedByDefault && CARDS[id].live,
    );
    // ⭐ `which` (the which build): live while kept, born unpinned.
    expect(unpinnedAndLive).toEqual(['subject', 'which']);
  });

  /**
   * ⚠ The liveness axis must ship EXERCISED. A catalogue where every row
   * is static leaves `live` a field nothing reads, and a declaration
   * nothing reads is indistinguishable from a broken one.
   */
  it('at least one row is live, and it is `subject` (the stock sheet joins it)', () => {
    const live = CARD_IDS.filter((id) => CARDS[id].live);
    expect(live).toEqual(['subject', 'stock', 'which', 'notifications']);
    // A live card's source must be MQL — there is nothing else to wake.
    expect(CARDS.subject.source.kind).toBe('mql');
    expect(CARDS.stock.source.kind).toBe('mql');
  });

  /**
   * ⚠⚠ **The catalogue may not grow a second inspection row.**
   *
   * `place` was one, and every difference it carried turned out to be a
   * lifetime or a layout decision rather than an identity: liveness is
   * decided by attention and layout by `StuffKind`. Two ids for one
   * concept is how a command view ends up declaring `opens_card:
   * [place, subject]` — *this verb opens one of two kinds of card* about
   * a target that is by construction exactly one kind of thing.
   */
  it('⚠ inspection is ONE card, whatever kind of thing you looked at', () => {
    const inspection = CARD_IDS.filter((id) => {
      const src = CARDS[id].source;
      return src.kind === 'mql' && src.needsSubject === true;
    });
    expect(inspection).toEqual(['subject']);
    expect(CARDS.subject.command).toBe('look <subject>');
  });

  it('the authoring cards declare they cannot degrade to prose', () => {
    const noProse = CARD_IDS.filter((id) => CARDS[id].noProse === true);
    expect(noProse.sort()).toEqual(['cms', 'git', 'map', 'prompt', 'stream', 'studio', 'terminal']);
  });

  it('every payload row names a producer, and every producer is distinct', () => {
    const producers: string[] = [];
    for (const id of CARD_IDS) {
      const src = CARDS[id].source;
      if (src.kind === 'payload') producers.push(src.producer);
    }
    // The navigator left the payload tier (navigation-server D1): its body is a subscription.
    // − the rulebook (cms D16): its producer is the reading card's second payload.
    // + the reading page.
    expect(producers.length).toBe(12);
    expect(new Set(producers).size).toBe(12);
  });

  it('⭐ one reading card: `wiki` is a singleton carrying a page or a reference entry (cms D16)', () => {
    const wiki = CARDS.wiki;
    expect(wiki.label).toBe('the wiki');
    expect(wiki.singleton).toBe(true);
    expect(wiki.source).toMatchObject({ kind: 'payload', producer: 'wikiPage', alsoCarries: ['helpTopic'] });
  });

  it('exactly one row takes a subject, and it resolves behind the gate', () => {
    const needsSubject = CARD_IDS.filter((id) => {
      const src = CARDS[id].source;
      return src.kind === 'mql' && src.needsSubject === true;
    });
    /*
     * ⭐ ONE row takes a subject, and the four things you can inspect
     * are `StuffKind`s of that subject rather than four rows. It was
     * briefly two — a room card bound to the relative `here` followed
     * the viewer out of the room and rewrote itself, and binding it to
     * its subject made it identical to this one.
     */
    /*
     * ⭐⭐ **The client's `INSPECTION_CARD_IDS` and the catalogue's
     * `needsSubject` rows are the same set, and this is what keeps them
     * that way.** The feed's `Look` tab filters on the shared constant;
     * a new inspection card added here and not there would simply not
     * appear in the one tab that is about inspection.
     */
    expect([...needsSubject].sort()).toEqual([...INSPECTION_CARD_IDS].sort());
    /*
     * ⚠⚠ The query is the inert marker `$subject`, never an
     * `#<stuffId>` MQL seed. That seed is authoring-tier and ungated,
     * so a card built on it would answer for anything whose id the
     * viewer had ever seen on a frame.
     */
    const src = CARDS.subject.source;
    expect(src.kind === 'mql' && src.query).toBe('$subject');
    for (const id of CARD_IDS) {
      const s = CARDS[id].source;
      if (s.kind !== 'mql') continue;
      expect(s.query.startsWith('#'), `${id} must not seed on a raw id`).toBe(
        false,
      );
    }
  });

  it('CARDS_BY_NAME rejects a name that is not in the catalogue', () => {
    expect(CARDS_BY_NAME['who']).toBeDefined();
    expect(CARDS_BY_NAME['inspect']).toBeUndefined();
    expect(CARDS_BY_NAME['self']).toBeUndefined();
  });

  /**
   * ⭐⭐ `self` is the widget shelf's subscription and it is NOT a card:
   * it has no pinned-ness and no lifetime, and forcing it to declare
   * them would make the required-fields gate above meaningless.
   */
  it('the shelf subscription is not a card', () => {
    expect((CARD_IDS as readonly string[]).includes('self')).toBe(false);
    expect(SHELF_SUBSCRIPTION.query).toBe('me');
    expect(SHELF_SUBSCRIPTION.cardinality).toBe('one');
    expect(Array.isArray(SHELF_SUBSCRIPTION.fields)).toBe(true);
    expect(
      (SHELF_SUBSCRIPTION as unknown as Record<string, unknown>)
        .pinnedByDefault,
    ).toBeUndefined();
    expect(
      (SHELF_SUBSCRIPTION as unknown as Record<string, unknown>).live,
    ).toBeUndefined();
  });

  it('the retired chrome rows are gone from the vocabulary', () => {
    for (const retired of ['inspect', 'location', 'agent', 'instrument', 'manifest', 'help']) {
      expect(
        (CARD_IDS as readonly string[]).includes(retired),
        `${retired} should have been retired`,
      ).toBe(false);
    }
    // …and the union really is the twenty-one we expect, by name.
    expect([...CARD_IDS].sort()).toEqual(
      (
        [
          // ⭐ The page a reader has open.
          'book',
          'cms',
          'git',
          // ⭐ An image's label and a set of them (images D14).
          'illustration',
          'illustration-set',
          // ⭐ This session's log, and what reached you (the inbox build).
          'log',
          'map',
          'news',
          'notifications',
          'prompt',
          // ⭐ One standing line opened (standing plan W9).
          'receipt',
          'settings',
          'stock',
          // ⭐ The stream controls (broadcast-ready D10).
          'stream',
          'studio',
          'subject',
          'survey',
          'terminal',
          'who',
          'wiki',
          'which',
        ] as CardId[]
      ).sort(),
    );
  });
});
