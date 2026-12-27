/**
 * ⭐ **Pinned or unpinned is the whole lifetime** (decision 2, AC 4).
 *
 * An unpinned card closes on its relevance window **and states the
 * reason**; a pinned card does not close. A card that vanishes without
 * a reason reads as a bug, and the player cannot tell a rule from a
 * defect.
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { CardApi } from '../card';
import { StuffApi } from '../stuff';
import { EventApi } from '../event';
import { ShadowApi } from '../shadow';
import { SubscriptionApi } from '../subscription';
import { ShellApi } from '../shell';
import { WorldClockApi } from '../worldclock';
import Avatar from '../../platform/agent/PrimaryAvatar';
import { CARDS } from '../../lib/connection/Cards';
import { makeHarness, makeContext, type Harness } from './card-harness';
import Interactive from '../../platform/idea/Interactive';
import { makeStuff } from '../../lib/security/__tests__/test-setup';
import type { User } from '../../lib/identity/User';

/**
 * ⚠ The sweep's FALLBACK, not the window. The window is the
 * `cards.window` setting (600 s by default), which is what every case
 * below actually moves — see `CardRegistry.sweep`.
 */
const FALLBACK = 60_000;
/** The schema default, in ms — what an untouched player's window is. */
const DEFAULT_WINDOW = 600_000;

function openWho(h: Harness, text = 'who'): string | null {
  return CardApi.open(
    makeContext(h, { commandText: text, verbs: ['who'], opensCard: 'who' }),
    'who',
  );
}

describe('a card lives on one axis: pinned or not', () => {
  beforeEach(() => {
    StuffApi.clearAll();
    ShadowApi._clearAllForTesting();
    EventApi._clearAllForTesting();
    SubscriptionApi._clearAllForTesting();
    CardApi._clearAllForTesting();
  });

  it('an unpinned card ages out, and the close CARRIES ITS REASON', async () => {
    const h = await makeHarness();
    const id = openWho(h);
    expect(CardApi._getSizeForTesting()).toBe(1);

    // Inside the window: nothing goes.
    expect(CardApi._sweepNowForTesting(FALLBACK, Date.now())).toBe(0);
    expect(CardApi._getSizeForTesting()).toBe(1);

    // Past it: gone, with a reason.
    expect(
      CardApi._sweepNowForTesting(FALLBACK, Date.now() + DEFAULT_WINDOW + 1),
    ).toBe(1);
    expect(CardApi._getSizeForTesting()).toBe(0);

    const closed = h.ofType('card-closed');
    expect(closed.length).toBe(1);
    expect(closed[0]!.instanceId).toBe(id);
    expect(closed[0]!.reason).toBe('aged-out');
  });

  it('a pinned card does NOT close, however long it sits', async () => {
    const h = await makeHarness();
    openWho(h);
    h.interactive.setCardPinned('who', true);

    expect(
      CardApi._sweepNowForTesting(FALLBACK, Date.now() + DEFAULT_WINDOW * 100),
    ).toBe(0);
    expect(CardApi._getSizeForTesting()).toBe(1);
    expect(h.ofType('card-closed').length).toBe(0);
  });

  it('the catalogue default decides pinned-ness, and `auto` restores it', async () => {
    const h = await makeHarness();
    openWho(h);
    // `who` ships unpinned.
    expect(CARDS.who.pinnedByDefault).toBe(false);
    expect(h.interactive.listCards()[0]!.pinned).toBe(false);

    h.interactive.setCardPinned('who', true);
    expect(h.interactive.listCards()[0]!.pinned).toBe(true);
    expect(h.ofType('card-pinned').length).toBe(1);
    expect(h.ofType('card-pinned')[0]!.pinned).toBe(true);

    // `null` = hand the decision back to the catalogue.
    h.interactive.setCardPinned('who', null);
    expect(h.interactive.listCards()[0]!.pinned).toBe(
      CARDS.who.pinnedByDefault,
    );
  });

  /**
   * ⚠ Re-issuing no longer touches — the feed is a LOG, so asking twice
   * gives two cards, each with its own window. Touch survives for the
   * singleton surfaces, and there it still resets the clock.
   */
  it('touching a SINGLETON card resets its window', async () => {
    const h = await makeHarness();
    const ctx = makeContext(h, {
      commandText: 'cms',
      verbs: ['cms'],
      opensCard: 'cms',
    });
    CardApi.open(ctx, 'cms');
    const later = Date.now() + DEFAULT_WINDOW - 1;

    // Re-run just before it would lapse…
    CardApi.open(ctx, 'cms');
    // …and the sweep at the moment it WOULD have lapsed finds it fresh.
    expect(CardApi._sweepNowForTesting(FALLBACK, later)).toBe(0);
    expect(CardApi._getSizeForTesting()).toBe(1);
  });

  it('⭐ two asks are two cards, each with its own window', async () => {
    const h = await makeHarness();
    openWho(h);
    openWho(h);
    expect(CardApi._getSizeForTesting()).toBe(2);
  });

  it('a dismissed card ages out again — the override goes both ways', async () => {
    const h = await makeHarness();
    openWho(h);
    h.interactive.setCardPinned('who', true);
    expect(
      CardApi._sweepNowForTesting(FALLBACK, Date.now() + DEFAULT_WINDOW + 1),
    ).toBe(0);

    h.interactive.setCardPinned('who', false);
    expect(
      CardApi._sweepNowForTesting(FALLBACK, Date.now() + DEFAULT_WINDOW * 2),
    ).toBe(1);
    expect(h.ofType('card-closed')[0]!.reason).toBe('aged-out');
  });

  /**
   * ⚠⚠ Found by DRIVING. Two `who` cards can be open at once (`who` and
   * `who --here` are different commands, so different cards), and
   * resolving the pin by catalogue name first meant both cards' controls
   * sent `client-card pin who` — **two controls, identical labels,
   * acting on one thing.** The KEY is the card's identity and is unique
   * by construction, so it resolves first.
   */
  it('⚠⚠ setPinned resolves the KEY first, so two of a kind are distinct', async () => {
    const h = await makeHarness();
    openWho(h, 'who');
    openWho(h, 'who --here');
    expect(h.interactive.listCards().length).toBe(2);

    expect(h.interactive.setCardPinned('who --here', true)).toBe(true);
    const byKey = new Map(
      h.interactive.listCards().map((c) => [c.key, c.pinned]),
    );
    expect(byKey.get('who --here')).toBe(true);
    // ⭐ The OTHER one is untouched — which is the whole point.
    expect(byKey.get('who')).toBe(false);
  });

  it('the catalogue name still resolves — the form the verb\'s help shows', async () => {
    const h = await makeHarness();
    openWho(h, 'who');
    expect(h.interactive.setCardPinned('who', true)).toBe(true);
    expect(h.interactive.listCards()[0]!.pinned).toBe(true);
  });

  /**
   * ⭐ **The window is a per-player SETTING**, not a constant — which is
   * what lets a player shorten theirs to watch a card age out and say
   * so, without changing anybody else's.
   *
   * ⚠ A fact about TIME rather than about the world, which is what
   * makes it a legitimate duration at all: a clock on a world CONDITION
   * would end something still actionable.
   */
  it('⭐ `cards.window` overrides the sweep default, per player', async () => {
    const h = await makeHarness();
    openWho(h);
    // Five seconds, where the schema default is ten minutes.
    h.avatar.setSetting('cards.window', 5, h.avatar);

    // Still inside the player's own window.
    expect(CardApi._sweepNowForTesting(FALLBACK, Date.now() + 4_000)).toBe(0);
    // Past it — and well INSIDE the ten-minute default, which is what
    // proves the setting is the one being read.
    expect(CardApi._sweepNowForTesting(FALLBACK, Date.now() + 6_000)).toBe(1);
    expect(h.ofType('card-closed')[0]!.reason).toBe('aged-out');
  });

  it('⚠ a pinned card ignores the setting entirely', async () => {
    const h = await makeHarness();
    openWho(h);
    h.avatar.setSetting('cards.window', 5, h.avatar);
    h.interactive.setCardPinned('who', true);
    expect(
      CardApi._sweepNowForTesting(FALLBACK, Date.now() + 60_000),
    ).toBe(0);
  });

  /**
   * ⚠⚠ **A session must never fail because a card could not open.**
   *
   * `Avatar.enter` applies the mode's arrangement, so the card layer
   * now runs on the login path. A partial or holderless Interactive
   * must yield a missing card — which the player re-opens with one
   * command — and never a throw, which is a player who cannot log in.
   * Found when `Avatar.enter`'s own tests, which use a stub
   * Interactive, started failing on `getHolder is not a function`.
   */
  it('⚠⚠ a holderless Interactive yields no card, never a throw', async () => {
    // Since the Phase E move the methods live on Interactive itself, so
    // the fully-absent stub case is a plain TypeError the login path
    // already try/catches (`Avatar.enter`). The soft-fail guarantee that
    // remains object-level is the HOLDERLESS one: a real Interactive
    // with no holder yields a missing card, never a throw.
    const bare = makeStuff(
      () => new Interactive('sock-bare', 'sess-bare', ({ _id: 'u-bare' } as unknown as User)),
    );
    expect(() => bare.pushCard('who')).not.toThrow();
    expect(bare.pushCard('who')).toBeNull();
    expect(() => bare.applyCardArrangement([{ cardId: 'who' }, { cardId: 'news' }])).not.toThrow();
    expect(() => CardApi._sweepNowForTesting(FALLBACK)).not.toThrow();
  });

  it('an explicit close states its own reason', async () => {
    const h = await makeHarness();
    const id = openWho(h);
    expect(h.interactive.closeCard(id!, 'dismissed')).toBe(true);
    expect(h.ofType('card-closed')[0]!.reason).toBe('dismissed');
    // …and closing something that is not open is a no-op, not a throw.
    expect(h.interactive.closeCard(id!, 'dismissed')).toBe(false);
  });

  it('an arrangement closes what it does not name, saying `rearranged`', async () => {
    const h = await makeHarness();
    openWho(h);
    const { opened, closed } = h.interactive.applyCardArrangement([
      { cardId: 'news' },
    ]);
    expect(closed).toBe(1);
    expect(opened).toBe(1);
    const reasons = h.ofType('card-closed').map((e) => e.reason);
    expect(reasons).toEqual(['rearranged']);
  });

  it('an arrangement leaves a card it still names alone, pin and all', async () => {
    const h = await makeHarness();
    openWho(h);
    h.interactive.setCardPinned('who', true);
    const before = h.interactive.listCards()[0]!.instanceId;

    const { opened, closed } = h.interactive.applyCardArrangement([
      { cardId: 'who' },
    ]);
    expect({ opened, closed }).toEqual({ opened: 0, closed: 0 });
    const after = h.interactive.listCards()[0]!;
    expect(after.instanceId).toBe(before);
    expect(after.pinned).toBe(true);
  });

  /**
   * ⚠ An arrangement is a statement about a WORKSPACE; a card about a
   * particular thing is a statement about a MOMENT. Restoring one next
   * week would be restoring an answer to a question nobody is asking.
   */
  it('an arrangement never opens or closes a subject card', async () => {
    const h = await makeHarness();
    CardApi.open(
      makeContext(h, {
        commandText: 'look lamp',
        verbs: ['look', 'l', 'examine', 'exa'],
        opensCard: 'subject',
      }),
      'subject',
    );
    const { opened, closed } = h.interactive.applyCardArrangement([
      { cardId: 'subject' },
    ]);
    expect({ opened, closed }).toEqual({ opened: 0, closed: 0 });
    // The subject card is still there, untouched by the rearrange.
    expect(h.interactive.listCards().map((c) => c.cardId)).toEqual([
      'subject',
    ]);
  });
});

/**
 * ⭐⭐ **Three knobs, so lifetime reads as configurable rather than
 * hardwired** — a duration, a keep-count, and a per-kind override of the
 * duration. The vocabulary is deliberately small: players will say what
 * they actually want to set, and this is enough to show them it is
 * theirs to set.
 */
describe('the lifetime knobs', () => {
  beforeEach(() => {
    StuffApi.clearAll();
    ShadowApi._clearAllForTesting();
    EventApi._clearAllForTesting();
    SubscriptionApi._clearAllForTesting();
    CardApi._clearAllForTesting();
  });

  it('⭐ `cards.keep` bounds the feed like scrollback — oldest goes first', async () => {
    const h = await makeHarness();
    h.avatar.setSetting('cards.keep', 3, h.avatar);
    for (let i = 0; i < 6; i++) openWho(h);
    expect(CardApi._getSizeForTesting()).toBe(6);

    // The sweep enforces the cap even though nothing has aged out.
    CardApi._sweepNowForTesting(FALLBACK, Date.now());
    expect(CardApi._getSizeForTesting()).toBe(3);
  });

  it('⚠ a PINNED card never counts against the cap and never falls off', async () => {
    const h = await makeHarness();
    h.avatar.setSetting('cards.keep', 3, h.avatar);
    const first = openWho(h);
    h.interactive.setCardPinned(first!, true);
    for (let i = 0; i < 5; i++) openWho(h);

    CardApi._sweepNowForTesting(FALLBACK, Date.now());
    const survivors = h.interactive.listCards().map((c) => c.instanceId);
    expect(survivors).toContain(first);
  });

  it('⭐ `cards.window.<kind>` overrides the duration for one kind', async () => {
    const h = await makeHarness();
    h.avatar.setSetting('cards.window', 5, h.avatar);
    // …but `who` cards get an hour.
    h.avatar.setSetting('cards.window.who', 3600, h.avatar);
    openWho(h);

    // The override is a real setting and reads back as the player's own.
    expect(h.avatar.getOwnSetting<number>('cards.window.who')).toBe(3600);
    // Well past the general window, comfortably inside the per-kind one.
    expect(
      CardApi._sweepNowForTesting(FALLBACK, Date.now() + 60_000),
    ).toBe(0);
    expect(CardApi._getSizeForTesting()).toBe(1);
  });

  it('⚠ a suffix that is not a real card kind is not a setting at all', async () => {
    const h = await makeHarness();
    expect(() =>
      h.avatar.setSetting('cards.window.nonsense', 10, h.avatar),
    ).toThrow();
  });
});

/**
 * ⭐ The sweep looks at a feed only when one of its cards could end (sweep-2
 * K13). So whatever brings an end NEARER has to be heard — each case here
 * looks once first, which files the feed ten minutes out, then changes what
 * decides it.
 */
describe('a feed is looked at when it is due', () => {
  const sweep = (inMs: number): number => CardApi._sweepNowForTesting(FALLBACK, Date.now() + inMs);

  beforeEach(() => {
    StuffApi.clearAll();
    ShadowApi._clearAllForTesting();
    EventApi._clearAllForTesting();
    SubscriptionApi._clearAllForTesting();
    CardApi._clearAllForTesting();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('⭐ until then it is not read at all', async () => {
    const h = await makeHarness();
    openWho(h);
    sweep(0);
    const read = vi.spyOn(ShellApi, 'resolveSetting');
    sweep(DEFAULT_WINDOW - 1_000);
    expect(read).not.toHaveBeenCalled();
    expect(sweep(DEFAULT_WINDOW + 1_000)).toBe(1);
  });

  it('a touched card only puts the look off', async () => {
    const h = await makeHarness();
    openWho(h);
    sweep(0);
    const at = Date.now();
    vi.spyOn(WorldClockApi, 'wallNowMs').mockReturnValue(at + 300_000);
    h.interactive.touchCard('who');
    expect(CardApi._sweepNowForTesting(FALLBACK, at + DEFAULT_WINDOW + 1_000)).toBe(0);
    expect(CardApi._sweepNowForTesting(FALLBACK, at + 300_000 + DEFAULT_WINDOW + 1_000)).toBe(1);
  });

  it('⭐ a shorter window, for every kind or for one, and taking a longer one back', async () => {
    const h = await makeHarness();
    openWho(h);
    h.avatar.setSetting('cards.window.who', 3600, h.avatar);
    sweep(0);
    expect(sweep(DEFAULT_WINDOW + 1_000)).toBe(0);
    h.avatar.unsetSetting('cards.window.who', h.avatar);
    expect(sweep(DEFAULT_WINDOW - 1_000)).toBe(0);
    h.avatar.setSetting('cards.window', 5, h.avatar);
    expect(sweep(6_000)).toBe(1);
  });

  it('a smaller keep-count; a new card over it', async () => {
    const h = await makeHarness();
    for (let i = 0; i < 5; i++) openWho(h);
    expect(sweep(0)).toBe(0);
    h.avatar.setSetting('cards.keep', 4, h.avatar);
    expect(sweep(0)).toBe(1);
    openWho(h);
    expect(sweep(0)).toBe(1);
  });

  it('an unpinned card, which was in no look while pinned', async () => {
    const h = await makeHarness();
    openWho(h);
    h.interactive.setCardPinned('who', true);
    expect(sweep(DEFAULT_WINDOW * 3)).toBe(0);
    h.interactive.setCardPinned('who', false);
    expect(sweep(DEFAULT_WINDOW + 1_000)).toBe(1);
  });

  it("another holder's settings rule from the next look", async () => {
    const h = await makeHarness();
    openWho(h);
    sweep(0);
    const other = await StuffApi.create(() => new Avatar());
    other.setSetting('cards.window', 5, other);
    vi.spyOn(other, 'onEnvelope').mockImplementation(() => {});
    h.interactive.transferTo(other);
    expect(sweep(6_000)).toBe(1);
  });
});
