/**
 * ⭐ **A card's identity is its normalized command** (decision 6, AC 3).
 *
 * The table below is decision 6 read literally:
 *
 * | Sequence | Result |
 * |---|---|
 * | `who`, `who` | one card, brought forward |
 * | `who`, `who --wizards` | two cards |
 * | `look a`, `look b`, `look a` | two, with `a` back in front |
 * | `examine a`, `look a` | one — `examine` is a `look` SYNONYM |
 *
 * ⚠ Every expected key is composed **through the parser**, never
 * written as a literal. A literal would be a second, hand-maintained
 * definition of normalization, and the two would disagree silently.
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ExecutionContextApi } from '../execution-context';
import { CardApi } from '../card';
import { StuffApi } from '../stuff';
import { EventApi } from '../event';
import { ShadowApi } from '../shadow';
import { CommandLineApi } from '../command-line';
import { SubscriptionApi } from '../subscription';
import { makeHarness, makeContext, type Harness } from './card-harness';
import { ContainmentApi } from '../containment';
import Locale from '../../platform/place/Locale';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

/** The canonical text the parser round-trips `input` to. */
function canonical(input: string, canonicalVerb: string): string {
  const parsed = CommandLineApi.parsePipeline(input).commands[0]!;
  const formatted = CommandLineApi.format(parsed);
  const space = formatted.indexOf(' ');
  return space === -1 ? canonicalVerb : `${canonicalVerb}${formatted.slice(space)}`;
}

/**
 * ⭐⭐ **The normalized command is the card's REFRESH, not its identity.**
 *
 * It was the identity: two opens with the same key were one card,
 * touched and moved. That is an index, and the feed is a **log** — a
 * transcript does not dedupe, and neither does this. Asking twice gives
 * you two cards because you asked twice.
 *
 * The key still matters, and the canonicalisation with it: it is what a
 * card's refresh control re-issues, so `examine a` and `look a` must
 * both compose to `look a`.
 */
describe('the normalized command is what a card re-issues', () => {
  beforeEach(() => {
    StuffApi.clearAll();
    ShadowApi._clearAllForTesting();
    EventApi._clearAllForTesting();
    SubscriptionApi._clearAllForTesting();
    CardApi._clearAllForTesting();
  });

  it('composes the key through the parser, canonicalising the verb', async () => {
    const h = await makeHarness();
    const ctx = makeContext(h, {
      commandText: 'examine   brass lamp',
      verbs: ['look', 'l', 'examine', 'exa'],
      opensCard: 'subject',
    });
    expect(CardApi.keyFor(ctx, 'subject')).toBe(
      canonical('examine   brass lamp', 'look'),
    );
  });

  it('⭐ `who` twice is TWO cards — you asked twice', async () => {
    const h = await makeHarness();
    const ctx = makeContext(h, {
      commandText: 'who',
      verbs: ['who'],
      opensCard: 'who',
    });
    const first = CardApi.open(ctx, 'who');
    const second = CardApi.open(ctx, 'who');
    expect(first).not.toBeNull();
    expect(second).not.toBe(first);
    expect(h.interactive.listCards().length).toBe(2);
    // Two opens on the wire, and nothing touched.
    expect(h.ofType('card-opened').length).toBe(2);
    expect(h.ofType('card-touched').length).toBe(0);
  });

  /**
   * ⚠ **The exception, and it is about what a surface IS.** An editor, a
   * git panel and a composer are one application each — a second Monaco
   * with its own unsaved buffer is not a second reading. Those declare
   * `singleton` and are the only cards that still dedupe.
   */
  it('⚠ an authoring surface is a SINGLETON — `cms` twice is one editor', async () => {
    const h = await makeHarness();
    const ctx = makeContext(h, {
      commandText: 'cms',
      verbs: ['cms'],
      opensCard: 'cms',
    });
    const first = CardApi.open(ctx, 'cms');
    const second = CardApi.open(ctx, 'cms');
    expect(second).toBe(first);
    expect(h.interactive.listCards().length).toBe(1);
    expect(h.ofType('card-touched').length).toBe(1);
  });

  it('⭐ `cms <path>` carries its target on the one card; a bare `cms` after it carries none (cms W2)', async () => {
    const h = await makeHarness();
    const target = { kind: 'cmsTarget' as const, open: { backend: 'content' as const, path: '/trade/glass' } };
    const first = CardApi.open(
      makeContext(h, { commandText: 'cms /trade/glass', verbs: ['cms'], opensCard: 'cms' }),
      'cms',
      { key: 'cms', payload: target },
    );
    expect(h.ofType('card-opened')[0]).toMatchObject({ payload: target });
    const again = CardApi.open(makeContext(h, { commandText: 'cms', verbs: ['cms'], opensCard: 'cms' }), 'cms', { key: 'cms' });
    expect(again).toBe(first);
    expect(h.interactive.listCards().length).toBe(1);
    const touched = h.ofType('card-touched');
    expect(touched).toHaveLength(1);
    expect(touched[0]).not.toHaveProperty('payload');
  });

  it('`who` and `who --wizards` are TWO cards', async () => {
    const h = await makeHarness();
    CardApi.open(
      makeContext(h, { commandText: 'who', verbs: ['who'], opensCard: 'who' }),
      'who',
    );
    CardApi.open(
      makeContext(h, {
        commandText: 'who --wizards',
        verbs: ['who'],
        opensCard: 'who',
      }),
      'who',
    );
    const open = h.interactive.listCards();
    expect(open.length).toBe(2);
    expect(new Set(open.map((c) => c.key)).size).toBe(2);
  });

  /** A look at a particular thing — a subject that is not the room. */
  async function thing(name: string): Promise<string> {
    const t = await StuffApi.create(() => new Locale());
    t.setShortDescription(name);
    return t.stuffId;
  }

  it('⭐ `look a` / `look b` / `look a` is TWO cards — a card is ABOUT its subject (#50)', async () => {
    const h = await makeHarness();
    const [a, b] = [await thing('a'), await thing('b')];
    const look = (text: string, subjectId: string): string | null =>
      CardApi.open(
        makeContext(h, {
          commandText: text,
          verbs: ['look', 'l', 'examine', 'exa'],
          opensCard: 'subject',
        }),
        'subject',
        { subjectId },
      );
    const a1 = look('look a', a);
    const b1 = look('look b', b);
    const a2 = look('look a', a);

    // ⭐ The second look at `a` TOUCHES its card — the new answer, brought
    // forward — rather than stacking a husk of the first below it.
    expect(a2).toBe(a1);
    expect(b1).not.toBe(a1);
    expect(h.interactive.listCards().length).toBe(2);
    const touches = h.ofType('card-touched');
    expect(touches.length).toBe(1);
    expect(touches[0]!.instanceId).toBe(a1);
    // A flowing card is a snapshot: the touch carries the fresh body.
    expect(touches[0]!.result).toBeDefined();
  });

  it('⭐ `examine a` and `look a` compose the SAME key — the synonym rung', async () => {
    const h = await makeHarness();
    const a = await thing('a');
    const open = (text: string): string | null =>
      CardApi.open(
        makeContext(h, {
          commandText: text,
          verbs: ['look', 'l', 'examine', 'exa'],
          opensCard: 'subject',
        }),
        'subject',
        { subjectId: a },
      );
    const first = open('examine a');
    const second = open('look a');
    // One subject, one card; one refresh command (the canonicalisation).
    expect(second).toBe(first);
    expect(h.interactive.listCards().map((c) => c.key)).toEqual(['look a']);
  });

  it('`look lamp` and `look brass lamp` at one lamp are ONE card — the subject is the identity now', async () => {
    const h = await makeHarness();
    const lamp = await thing('brass lamp');
    const look = (text: string): string | null =>
      CardApi.open(
        makeContext(h, {
          commandText: text,
          verbs: ['look', 'l', 'examine', 'exa'],
          opensCard: 'subject',
        }),
        'subject',
        { subjectId: lamp },
      );
    look('look lamp');
    look('look "brass lamp"');
    expect(h.interactive.listCards().length).toBe(1);
  });

  /**
   * ⭐ The gate. `opens_card:` is a DECLARATION the call is checked
   * against — so the vocabulary stays greppable while the call site
   * stays where the resolved operand is known.
   */
  it('refuses a card the running command did not declare', async () => {
    const h: Harness = await makeHarness();
    const ctx = makeContext(h, {
      commandText: 'who',
      verbs: ['who'],
      opensCard: 'who',
    });
    expect(() => CardApi.open(ctx, 'news')).toThrow(/did not declare/);
    const undeclared = makeContext(h, {
      commandText: 'who',
      verbs: ['who'],
    });
    expect(() => CardApi.open(undeclared, 'who')).toThrow(/it declares none/);
  });
});

/**
 * ⚠⚠ **The room card is NOT a singleton, and it is not its own kind.**
 *
 * It was both, and each had a reason that has since expired. It was a
 * singleton because `look dave's bar` resolves to the ROOM, so keyed on
 * the sentence it minted a second card that sat pinned under the first
 * forever — and the log model removes that premise, because two looks
 * are two cards exactly as two looks at a lamp are.
 *
 * It was its own `place` kind because it was the live one — and
 * liveness moved onto attention, at which point the two rows were
 * identical and the second id was pure surface area.
 *
 * ⭐ What survives is the KEY, and it now derives from the command like
 * every other card's rather than being forced to bare `look`. That is
 * the more honest of the two: a card about Dave's Bar refreshes by
 * asking for Dave's Bar, where the forced key asked for *wherever you
 * are now* — the same relative-reference trap that made the lounge card
 * become a bar card.
 */
describe('the room card', () => {
  it('⭐ is ONE card with the `here` role — a second look at the room is the same card (#53/#92)', async () => {
    const h = await makeHarness();
    const room = await StuffApi.create(() => new Locale());
    room.setShortDescription("Dave's Bar");
    ContainmentApi.move(h.avatar, room);
    const lookRoom = (text: string): string | null =>
      CardApi.open(
        makeContext(h, {
          commandText: text,
          verbs: ['look', 'l', 'examine', 'exa'],
          opensCard: 'subject',
        }),
        'subject',
        { subjectId: room.stuffId },
      );
    const first = lookRoom('look');
    const second = lookRoom("look dave's bar");

    expect(second).toBe(first);
    const cards = h.interactive.listCards().filter((c) => c.cardId === 'subject');
    expect(cards.length).toBe(1);
    expect(cards[0]!.role).toBe('here');
    // The room card is live — it fills a role.
    expect(cards[0]!.live).toBe(true);
  });

  it('⭐ Chat and Post: the arrival look (a FORCED command) opens no room card; a typed look does (W12b)', async () => {
    const h = await makeHarness();
    const room = await StuffApi.create(() => new Locale());
    room.setShortDescription("Dave's Bar");
    ContainmentApi.move(h.avatar, room);
    h.avatar.setClientState('cockpit.mode', 'chat');
    const look = (): string | null =>
      CardApi.open(
        makeContext(h, { commandText: 'look', verbs: ['look'], opensCard: 'subject' }),
        'subject',
        { subjectId: room.stuffId },
      );
    const ctx = makeContext(h, { commandText: 'look', verbs: ['look'], opensCard: 'subject' });
    const stack = vi.spyOn(ExecutionContextApi, 'getCommandStack').mockReturnValue([{ context: ctx, forced: true }]);
    expect(look()).toBeNull();
    expect(h.interactive.listCards().filter((c) => c.cardId === 'subject')).toHaveLength(0);
    // Explore still gets its room card on arrival.
    h.avatar.setClientState('cockpit.mode', 'explore');
    expect(look()).not.toBeNull();
    stack.mockRestore();
    // And in Chat a look the player TYPES opens (or keeps) it.
    h.avatar.setClientState('cockpit.mode', 'chat');
    expect(look()).not.toBeNull();
  });

  it('⭐ walking REBINDS the room card — never a second one (AC 4)', async () => {
    const h = await makeHarness();
    const bar = await StuffApi.create(() => new Locale());
    bar.setShortDescription("Dave's Bar");
    const street = await StuffApi.create(() => new Locale());
    street.setShortDescription('the street');
    const lookHere = (subjectId: string): string | null =>
      CardApi.open(
        makeContext(h, { commandText: 'look', verbs: ['look'], opensCard: 'subject' }),
        'subject',
        { subjectId },
      );
    ContainmentApi.move(h.avatar, bar);
    const first = lookHere(bar.stuffId);
    ContainmentApi.move(h.avatar, street);
    const second = lookHere(street.stuffId);
    expect(second).toBe(first);
    const rebound = h.ofType('card-touched').find((t) => t.subjectId === street.stuffId);
    expect(rebound?.role).toBe('here');
    expect(h.interactive.listCards().filter((c) => c.cardId === 'subject')).toHaveLength(1);
  });

  it('⭐ a KEPT room card stays behind: pinned, resized or trayed, the next room gets a new card', async () => {
    for (const keep of ['pin', 'grow', 'minimize'] as const) {
      const h = await makeHarness();
      const bar = await StuffApi.create(() => new Locale());
      const street = await StuffApi.create(() => new Locale());
      const lookHere = (subjectId: string): string | null =>
        CardApi.open(
          makeContext(h, { commandText: 'look', verbs: ['look'], opensCard: 'subject' }),
          'subject',
          { subjectId },
        );
      ContainmentApi.move(h.avatar, bar);
      const first = lookHere(bar.stuffId)!;
      if (keep === 'pin') h.interactive.setCardPinned(first, true);
      else h.interactive.arrangeCard(first, keep);
      ContainmentApi.move(h.avatar, street);
      const second = lookHere(street.stuffId);
      expect(second, keep).not.toBe(first);
      const cards = h.interactive.listCards().filter((c) => c.cardId === 'subject');
      expect(cards, keep).toHaveLength(2);
      // The kept one is an ordinary card about the bar now; the new one is the room card.
      expect(cards.find((c) => c.instanceId === first)?.role, keep).toBeUndefined();
      expect(cards.find((c) => c.instanceId === second)?.role, keep).toBe('here');
      // …and the client heard the old one step down.
      const stepped = h.ofType('card-arranged').filter((a) => a.instanceId === first).at(-1);
      expect(stepped?.role, keep).toBeUndefined();
    }
  });

  /**
   * ⚠⚠ **The guard that keeps `place` from growing back.**
   *
   * The old version of this test asserted the opposite — that
   * `LookController` opened `'place'` with a forced key. Both call
   * sites now open the ONE inspection card and let the key derive, and
   * this asserts it at the source, because the failure mode of a
   * re-split is not a broken test: it is a second card id that quietly
   * works, and a command view that has to name two.
   */
  it('⚠ both look paths open the ONE inspection card', () => {
    const read = (name: string): string =>
      readFileSync(
        join(
          dirname(fileURLToPath(import.meta.url)),
          '..',
          '..',
          'platform',
          'idea',
          'cmd',
          'perception',
          name,
        ),
        'utf8',
      );
    for (const name of ['LookController.ts', 'SenseController.ts']) {
      const src = read(name);
      expect(src).toContain("CardApi.open(context, 'subject'");
      // No second inspection id, and no forced key resurrecting one.
      expect(src).not.toMatch(/CardApi\.open\(context, 'place'/);
      expect(src).not.toMatch(/key:\s*CARDS\./);
    }
  });
});
