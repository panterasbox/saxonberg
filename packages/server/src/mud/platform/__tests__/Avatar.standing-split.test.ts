/**
 * Standing levels, and the read seam every surface goes through.
 *
 * Three things are pinned here, and they are pinned separately on
 * purpose:
 *
 *   1. **The level declaration** — `STOCK_LEVEL` says producer/capital
 *      are account-level and consumer per-character. Vocabulary, not
 *      arithmetic; it would still be true under a different formula.
 *   2. **The seam** — `InfluenceApi.standingForHost` is the one read
 *      every in-world surface goes through, and
 *      `standingForAccount` is the roster's entry point to the same
 *      function. Neither surface may grow its own arithmetic.
 *   3. **The formula** — sum, banded with the *configured* cutoffs, and
 *      neutral against splitting work across bodies.
 *
 * ⚠ An earlier revision of this file pinned the roll-up's **absence**:
 * it asserted that make standing did *not* aggregate, so that beginning
 * to aggregate would have to be a visible, intentional edit rather than
 * something that quietly started happening. That edit is this build,
 * and the assertions were inverted rather than deleted — which is why
 * each one still names the defect it guards.
 *
 * ⚠ The one thing deliberately NOT asserted is any particular band
 * *name* for a given scalar. Those cutoffs are AppSettings and the
 * polity may move them; pinning them here would make a governance
 * decision read as a regression.
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach } from 'vitest';
import { rememberDisciplines } from '../../lib/advancement/__tests__/discipline-fixtures';
import Avatar from '../agent/PrimaryAvatar';
import { User } from '../../lib/identity/User';
import { StuffApi } from '../../api/stuff';
import { ShadowApi } from '../../api/shadow';
import { Stuff } from '../../lib/stuff/Stuff';
import {
  asSystem,
  makeStuff,
  stampTemplatePathForTest,
} from '../../lib/security/__tests__/test-setup';
import { collectSubscribableFields } from '../../api/subscription';
import { ExecutionContextApi } from '../../api/execution-context';
import Extra from '../agent/Extra';
import { InfluenceApi, STOCK_LEVEL } from '../../api/influence';
import RenownStanding, {
  COMPACT_WIDE,
} from '../../lib/standing/RenownStanding';
import ProducerStanding, {
  PRODUCER_WIDE,
} from '../../lib/standing/ProducerStanding';

/**
 * Read a subscribable field as some viewer.
 *
 * ⚠ Resolves through `collectSubscribableFields` — the **prototype-chain
 * collector production uses** — not through `Avatar.subscribableFields`.
 * An earlier version of this helper read Avatar's own static, which
 * quietly asserted *where the descriptor is declared* instead of *that
 * the host has it*. That is the assertion that lets a descriptor sit on
 * a concrete class forever.
 */
/** The seam's figure, asserting it is shown HERE (front-page-sources D12). */
function here(host: Avatar, stock: 'producer' | 'consumer' = 'producer') {
  const answer = InfluenceApi.standingForHost(host as unknown as Stuff, stock);
  expect(answer.at).toBe('here');
  return answer.at === 'here' ? answer.standing : undefined;
}

/**
 * Run `fn` as `body` — how production reads these figures: the verbs run as
 * the giver, the dashboard subscription as its holder (privacy-holes D71).
 * A standing is the subject's own, so a read with nobody acting is refused.
 */
function as<T>(body: Avatar, fn: () => T): T {
  const actor = body as unknown as Stuff;
  return ExecutionContextApi.runRoot(actor, 'test', fn, { acting: { actor } });
}

function readField(name: string, host: Stuff, viewer: Stuff = host): unknown {
  const d = collectSubscribableFields(host).get(name);
  expect(d, `no subscribable field '${name}' on ${host.constructor.name}`).toBeDefined();
  return d!.read?.(host, viewer as never);
}

describe('standing splits by level', () => {
  let alice: Avatar;
  let bob: Avatar;

  beforeEach(async () => {
    StuffApi.clearAll();
    // A credit or a band read stands on the discipline dictionary (D11).
    await rememberDisciplines();
    ShadowApi._clearAllForTesting();
    RenownStanding._resetForTesting();

    // One account, two characters — the whole point of the split.
    const user = new User();
    user.playerIds = ['alice', 'bob'];

    alice = makeStuff(() => new Avatar()) as Avatar;
    stampTemplatePathForTest(alice, Avatar.getTemplatePath('alice'));
    alice.setPlayerId('alice');
    alice.setUser(user);

    bob = makeStuff(() => new Avatar()) as Avatar;
    stampTemplatePathForTest(bob, Avatar.getTemplatePath('bob'));
    bob.setPlayerId('bob');
    bob.setUser(user);
  });

  /*
   * The level declaration — vocabulary only. This is the part of
   * criterion 16 that can be asserted without inventing arithmetic.
   */
  it('declares make and fund as account-level, play as per-character', () => {
    expect(STOCK_LEVEL.producer).toBe('account');
    expect(STOCK_LEVEL.capital).toBe('account');
    expect(STOCK_LEVEL.consumer).toBe('character');
  });

  /** Seed a character's producer scalar directly into the warmed cache. */
  function seedProducer(host: Avatar, scalar: number): void {
    ProducerStanding._putForTesting(
      ProducerStanding.key(host.getTemplatePath()!, PRODUCER_WIDE),
      scalar,
    );
  }

  /*
   * ⭐ The roll-up. This test previously pinned the STUB — asserting
   * that make standing did *not* aggregate — precisely so that starting
   * to aggregate would be a visible, intentional edit rather than
   * something that quietly began happening. This is that edit.
   */
  it('sums the account characters into one make standing', () => {
    seedProducer(alice, 3);
    seedProducer(bob, 4);

    const viaSeam = as(alice, () => here(alice));
    expect(viaSeam?.scalar).toBe(7);

    // ⭐ And it is genuinely the ACCOUNT's figure, SHOWN on one body: bob
    // is not the account's Compact character, so his read names where
    // the figure lives and carries no number (front-page-sources D12).
    expect(as(bob, () => InfluenceApi.standingForHost(bob as unknown as Stuff, 'producer'))).toEqual({
      at: 'compact-character',
      subject: Avatar.getTemplatePath('alice'),
      playerId: 'alice',
    });
  });

  it('moves to the character the account designates, and the figure is unchanged', () => {
    seedProducer(alice, 3);
    seedProducer(bob, 4);
    alice.getUser()!.setCompactCharacter('bob');
    expect(as(bob, () => here(bob))?.scalar).toBe(7);
    expect(as(alice, () => InfluenceApi.standingForHost(alice as unknown as Stuff, 'producer')).at).toBe(
      'compact-character',
    );
    expect(as(alice, () => readField('makeStanding', alice as unknown as Stuff))).toEqual({ elsewhere: true });
    as(bob, () =>
      expect(readField('makeStanding', bob as unknown as Stuff)).toEqual({
        band: here(bob)!.band.name,
      }),
    );
  });

  it('a character-level stock is always shown here, on any body', () => {
    expect(as(bob, () => InfluenceApi.standingForHost(bob as unknown as Stuff, 'consumer')).at).toBe('here');
  });

  /*
   * ⭐⭐ **The split-brain defect, made into an assertion.**
   *
   * There are two entry points to this figure and they serve different
   * screens: `standingForHost` for everything in-world (the `standing`
   * verb, `profile`, the dashboard field), and `standingForAccount` for
   * the character-select roster — where no host exists at all, because
   * the player is not embodied. The previous attempt at this roll-up
   * computed them separately and they drifted.
   *
   * They now run one function, so agreement is structural rather than
   * maintained. This pins it anyway: the failure mode is somebody
   * "optimising" the roster path into its own arithmetic, and the
   * screens it breaks are the two nobody diffs against each other.
   */
  it('agrees between the host seam and the account entry point', () => {
    seedProducer(alice, 3);
    seedProducer(bob, 4);

    // What the roster computes: no host, only the account's subjects —
    // exactly what `Login.accountFigures` has in hand. The roster is
    // presented at connect, inside the connection's system root (D87).
    const subjects = alice.getAccountSubjects();
    const viaAccount = asSystem(() =>
      InfluenceApi.standingForAccount(subjects!.subject, subjects!.members, 'producer'),
    );
    // What every in-world surface computes, from a body.
    const viaHost = as(alice, () => here(alice));

    expect(viaAccount.scalar).toBe(viaHost?.scalar);
    expect(viaAccount.band.name).toBe(viaHost?.band.name);
    // ...and both name the ACCOUNT as the subject, not the character —
    // a figure that agrees numerically while claiming a different
    // subject is still two different claims.
    expect(viaAccount.subject).toBe(subjects!.subject);
    expect(viaHost?.subject).toBe(subjects!.subject);
  });

  /*
   * ⭐ The roll-up is the ACCOUNT's, so any of its characters reads it —
   * not only the one it is shown on — and a character of another account
   * is refused (privacy-holes D71: `requireReader` over the members).
   */
  it("reads the account's roll-up from any of its characters, never another account's", () => {
    seedProducer(alice, 3);
    seedProducer(bob, 4);
    const subjects = alice.getAccountSubjects()!;
    const roll = () =>
      InfluenceApi.standingForAccount(subjects.subject, subjects.members, 'producer');

    expect(as(bob, roll).scalar).toBe(7);

    const carol = makeStuff(() => new Avatar()) as Avatar;
    stampTemplatePathForTest(carol, Avatar.getTemplatePath('carol'));
    carol.setPlayerId('carol');
    const other = new User();
    other.playerIds = ['carol'];
    carol.setUser(other);
    expect(() => as(carol, roll)).toThrow('standing-not-yours');
  });

  /*
   * ⭐⭐ The property that decides SUM over max or mean: the account is
   * the subject, so how a person spreads their work across bodies must
   * not move their figure. Max and mean both penalise minting a second
   * character, which would make the level claim incoherent.
   */
  it('is unchanged by how the work is split across characters', () => {
    seedProducer(alice, 7);
    seedProducer(bob, 0);
    const together = as(alice, () => here(alice))!.scalar;

    seedProducer(alice, 3);
    seedProducer(bob, 4);
    const split = as(alice, () => here(alice))!.scalar;

    expect(split).toBe(together);
  });

  /*
   * ⚠ Defect 2 of the three recorded against the previous attempt:
   * `Band.fromScalar(total)` with no argument silently uses
   * `DEFAULT_BAND_THRESHOLDS` while every real producer band uses the
   * configured ones. The roll-up must band through the same cutoffs a
   * single-character read does.
   */
  it('bands the sum through the same cutoffs a single read uses', () => {
    seedProducer(alice, 5);
    seedProducer(bob, 0);
    const rolled = as(alice, () => here(alice));
    const single = as(alice, () =>
      InfluenceApi.standingOf(alice.getTemplatePath()!, 'producer'),
    );
    // Same scalar (bob contributes nothing) ⇒ same band, or the two
    // paths are using different threshold tables.
    expect(rolled?.scalar).toBe(single.scalar);
    expect(rolled?.band.name).toBe(single.band.name);
  });

  /*
   * The seam is what stops the three surfaces disagreeing — the defect
   * the first attempt shipped, where the dashboard was account-level
   * and `standing` / `profile` were not.
   */
  it('routes the dashboard field through the same seam the verbs use', () => {
    // ⚠ The wire carries the band NAME, not a serialized `Band` value
    // object — `{band: 'nascent'}`, matching `practisingCompetence`'s
    // already-plain band. The assertion is exactly as strong either way.
    const viaField = as(alice, () => readField('makeStanding', alice as unknown as Stuff)) as {
      band: string;
    };
    const viaSeam = as(alice, () => here(alice));
    expect(viaField.band).toBe(viaSeam!.band.name);
  });

  /*
   * Half two, and the one that makes half one mean something: PLAY is
   * per-character, so the two are computed against different subjects.
   * If `makeStanding` had simply become a constant, this would still
   * distinguish it from `playStanding`.
   */
  it('keeps play standing keyed per character, not per account', () => {
    // The play descriptor reads against the CHARACTER's own subject.
    // Different template paths ⇒ different subjects ⇒ independently
    // derivable figures, which is exactly what make standing gave up.
    expect(alice.getTemplatePath()).not.toBe(bob.getTemplatePath());

    const aPlay = as(alice, () => readField('playStanding', alice as unknown as Stuff));
    const bPlay = as(bob, () => readField('playStanding', bob as unknown as Stuff));
    expect(aPlay).toBeDefined();
    expect(bPlay).toBeDefined();

    // Renown stays per-character too — the other half of the split.
    // ⚠ It has to be MEASURED to read at all: an unmaterialized scope
    // projects as absent, never as a neutral zero. Seeding alice's
    // alone is what makes this an assertion about KEYING — bob shares
    // the account and still reads nothing.
    RenownStanding._putForTesting(
      RenownStanding.key(alice.getTemplatePath()!, COMPACT_WIDE),
      5
    );
    expect(as(alice, () => readField('renown', alice as unknown as Stuff))).toEqual({
      value: 5,
    });
    expect(as(bob, () => readField('renown', bob as unknown as Stuff))).toBeUndefined();
  });

  /*
   * ⭐⭐ Defect 3 of the three: the previous attempt read the runtime
   * `User`, found it unset, and quietly fell back to the per-character
   * figure with nothing saying so.
   *
   * ⚠ This is a deliberate BEHAVIOUR CHANGE. A body with no account —
   * a guest, or a directly-constructed one — used to report a make
   * band and now reports nothing at all. That is worse-looking and more
   * honest: the band it used to print was a per-character number under
   * an account-level label. The client hatches on the absence.
   */
  it('yields no make standing for a body with no account, and does not throw', () => {
    const loner = makeStuff(() => new Avatar()) as Avatar;
    stampTemplatePathForTest(loner, Avatar.getTemplatePath('loner'));
    loner.setPlayerId('loner');

    expect(() =>
      readField('makeStanding', loner as unknown as Stuff),
    ).not.toThrow();
    expect(readField('makeStanding', loner as unknown as Stuff)).toBeUndefined();
    expect(
      InfluenceApi.standingForHost(loner as unknown as Stuff, 'producer'),
    ).toEqual({ at: 'unresolved' });
  });

  /*
   * ⚠ Play must keep answering for an accountless body — the
   * `undefined` path is scoped to ACCOUNT-level stocks only, and a
   * character-level read has nothing to resolve.
   */
  it('still answers play standing for a body with no account', () => {
    const loner = makeStuff(() => new Avatar()) as Avatar;
    stampTemplatePathForTest(loner, Avatar.getTemplatePath('loner2'));
    loner.setPlayerId('loner2');
    expect(
      as(loner, () => InfluenceApi.standingForHost(loner as unknown as Stuff, 'consumer')).at,
    ).toBe('here');
  });

  /*
   * Criterion 14: the competence digest is a subscribable field and
   * derives on read. `undefined` here means "the fold has not landed
   * yet", which is a legitimate answer — what matters is that the
   * field is DECLARED, so the client can subscribe to it.
   */
  it('exposes the competence digest and the notify policy', () => {
    const names = [...collectSubscribableFields(alice as unknown as Stuff).keys()];
    expect(names).toContain('competenceDigest');
    expect(names).toContain('practisingCompetence');
  });

  /*
   * ⚠⚠ The competence descriptors live on `AdvancementMixin`, not on
   * `Avatar` — a descriptor gated on a mixin belongs to that mixin.
   * Declaring them on the concrete class quietly encoded "competence is
   * a player dashboard figure", which the advancement substrate has
   * never assumed: `ownerKey` is `getIdentityPath()`, so an NPC has
   * always been able to own a Transcript.
   */
  describe('competence is expressed uniformly for NPCs', () => {
    it('is NOT declared on Avatar itself', () => {
      const own = (
        Avatar as unknown as {
          subscribableFields: { name: string }[];
        }
      ).subscribableFields.map((f) => f.name);
      expect(own).not.toContain('competenceDigest');
      expect(own).not.toContain('practisingCompetence');
    });

    it('an NPC has the same competence fields a player does', () => {
      const dave = makeStuff(() => new Extra()) as unknown as Stuff;
      stampTemplatePathForTest(dave, '/obj/npc/dave-test');
      const names = [...collectSubscribableFields(dave).keys()];
      expect(names).toContain('competenceDigest');
      expect(names).toContain('practisingCompetence');
    });

    /*
     * The player/NPC asymmetry, both directions. A player's competence
     * is self-only; an NPC's is a fact about the world, because an NPC
     * never subscribes on its own behalf and a self-only gate would
     * make the field defined-but-unanswerable — a cosmetic move.
     */
    /*
     * ⚠ `undefined` from these descriptors is ambiguous by design — it
     * means BOTH "the gate withheld this" and "the derive-on-read fold
     * has not landed yet". A subscription treats them the same (omit
     * the field), but it means the gate cannot be observed through the
     * value until the fold has completed. So prime it first.
     */
    async function primeDigest(host: Stuff): Promise<void> {
      (host as unknown as { competenceDigestCached(): unknown }).competenceDigestCached(); // kick the async fold
      for (let i = 0; i < 20; i++) {
        if ((host as unknown as { competenceDigestCached(): unknown }).competenceDigestCached() !== undefined) return;
        await new Promise((r) => setTimeout(r, 10));
      }
      throw new Error('digest fold never landed');
    }

    it('reads an NPC for any viewer, but a player only for themselves', async () => {
      const dave = makeStuff(() => new Extra()) as unknown as Stuff;
      stampTemplatePathForTest(dave, '/obj/npc/dave-test-2');
      expect(dave.getPlayerId()).toBeNull();

      await primeDigest(dave);
      await primeDigest(bob as unknown as Stuff);

      // Alice may read Dave's competence — an NPC's skill is a fact
      // about the world.
      expect(
        readField('competenceDigest', dave, alice as unknown as Stuff),
      ).toEqual({ disciplines: [] });

      // …but not Bob's. A player's competence is their own.
      expect(
        readField(
          'competenceDigest',
          bob as unknown as Stuff,
          alice as unknown as Stuff,
        ),
      ).toBeUndefined();

      // Bob reads his own.
      expect(
        readField('competenceDigest', bob as unknown as Stuff),
      ).toEqual({ disciplines: [] });
    });
  });
});
