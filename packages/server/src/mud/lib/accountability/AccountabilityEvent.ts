/**
 * AccountabilityEvent — one row of the append-only **harm-accountability
 * ledger**, one document per attribution act in the dedicated
 * `accountability_events` collection.
 *
 * A plain `Document` (not Stuff): the row IS the fact. This is the
 * `RenownEvent` / `AuthoringEvent` / `CombatAttributionEvent` shape — a
 * **dumb store, smart consumers**. Nothing stamps a "murderer" flag on a
 * `Creature`; instead the objective facts of a harm are appended — who
 * did it, on what terms, whether the victim consented, whether the victim
 * was a person (species Personhood), and (for a death) who fell to whom — and
 * culpability is **derived on read** by replaying the rows
 * (`AccountabilityLogic.blameFor`), exactly as `ProvenanceApi.authorOf`
 * derives authorship from the earliest authoring row. Re-legislating what
 * counts as a crime re-scores history without rewriting a single row.
 *
 * This substrate **generalizes combat's former `CombatAttributionEvent`**
 * (extracted here byte-identically): combat migrates onto it as its first
 * consumer, and its blame outcomes are unchanged. The one addition is the
 * `harm` kind — a single terminal row a non-combat producer (a sprung
 * player-trap) appends at the moment it hurts someone. The combat-specific
 * `lethality`/`stopCondition` are optional (harmless defaults for a
 * `harm` row; a snare has no "lethal terms").
 *
 * The row kinds:
 *   - `opened`   — a fight began: initiator, opponent, terms, consent,
 *                  and whether the opponent was a person.
 *   - `violated` — the crime marker: lethal terms were **imposed** on a
 *                  non-consenting person (the standalone signal a future
 *                  world-reaction / bounty consumer reads).
 *   - `death`    — a combatant was killed: victim, killer, and the terms
 *                  in force, so the reader derives lawful-vs-crime.
 *   - `harm`     — a non-combat harm landed (a sprung trap): actor, victim,
 *                  consent (default non-consented), and personhood. Its
 *                  crime rule is the terms-free `!consented && person`.
 *   - `abandonment` — a master sailed leaving somebody of hers in the water,
 *                  on purpose (river D30): initiator the master, opponent
 *                  the person left. Not terminal; blame never reads it.
 *
 * ⭐ **Durable ids are IDENTITIES** (`Stuff.getIdentityPath()`) — the same
 * key trait, transcript, chronicle, access, reactions and channels
 * attribute to. It is `getTemplatePath()` for every ordinary object, so
 * an NPC's key is unchanged; it differs exactly where identity is
 * *minted* or *projected*, which is where this ledger used to be wrong:
 *
 *   - a sandbox `SandboxAvatar` has **no template row at all**, so the former
 *     `getTemplatePath() ?? ''` filed every in-circle combatant under the
 *     empty string. `deriveBlame`'s circle filter — the thing that stops
 *     a staged killing minting a real crime row — had therefore never
 *     been exercised by a row it could match (issue #42);
 *   - five producers had **five different fallbacks** for the same
 *     concept (`?? ''`, `?? 'stuff:<id>'`, `?? stuffId`, a bare skip, and
 *     one that already read identity first).
 *
 * There is now one read — {@link AccountabilityEvent.partyIdOf} — and no
 * fallback. The empty string means exactly one thing on a row:
 * {@link AccountabilityEvent.NOBODY}, an act with no responsible party
 * (an environmental death). A **terminal** row may never carry an empty
 * `victim`; the append seam refuses one, so `blameFor('')` is
 * unreachable rather than merely unlikely.
 */

import { Document } from '../persistence/Document';
import { MixinApi } from '../../api/mixin';
import type { Stuff } from '../stuff/Stuff';
import { Collections } from '../persistence/Collections';
import type { Lethality, StopCondition } from '../combat/CombatTerms';
import type { FieldMeta } from '../mixin';
import { NarrativeApi } from '../../api/narrative';
import type { BeatOccurrence, BeatSource } from '../narrative/Beat';

/** The session prefix of a fouling (sanitation D20): `foul:<place>:<act>`. */
const FOUL_SESSION = 'foul:';

/**
 * The kind of attribution row. Closed vocabulary (five writers).
 * `abandonment` (river D30) is a master sailing with somebody of hers in
 * the water, deliberately (`course … --leaving-them`): a fact, not a harm —
 * it names the person left and is never terminal, so blame reads past it.
 */
/**
 * What a row records. ⭐ `yielded` and `spared` (tropes D5) record how a
 * fight ENDED — a person yielding, a victor declining the finishing stroke —
 * so the ledger holds the fight's choices, not only its harm; `deriveBlame`
 * reads only `death` / `harm`, so they never move blame.
 */
export type AccountabilityKind =
  | 'opened'
  | 'violated'
  | 'death'
  | 'harm'
  | 'abandonment'
  | 'yielded'
  | 'spared';

/**
 * The derived verdict of the accountability ledger for a victim — who is
 * culpable and whether it was a crime. Derived on read by replaying the
 * append-only rows (never a stamped stat); `null` when the victim has no
 * attributed terminal harm (`death` or `harm`).
 */
export interface BlameVerdict {
  sessionId: string;
  /** Durable id of the party who struck the killing/harming blow. */
  killer: string;
  /** Durable id of the party who opened the fight / set the trap. */
  initiator: string;
  /** Durable id of the harmed party. */
  victim: string;
  /** Unlawful — harm to a non-consenting person (see the kind rule). */
  crime: boolean;
  /**
   * Durable id of the party bearing **command responsibility** — the
   * captain whose recorded directive began the killing act — or `''`.
   * Derived, never stamped: a crime row carrying `directedBy` names the
   * commander alongside the striker, so credit and blame can diverge
   * (an unlawful directed Master-Apprentice kill: the apprentice holds
   * the deed, the master holds the responsibility). Legitimacy consumers
   * (guard/law/court) read this; the engine only records the facts.
   */
  commandResponsible: string;
  /**
   * The standing institution that fielded the **killer**, or `''`.
   *
   * ⚠ **Crime-gated, exactly like `commandResponsible`** — this is a
   * BLAME question, and naming somebody's employer on a lawful duel is
   * noise.
   */
  killerFor: string;
  /**
   * The standing institution that fielded the **victim**, or `''`.
   *
   * ⭐⭐ **NOT crime-gated, and that asymmetry is the interesting part.**
   * A lawful duel that kills a guard is no crime against the watch, but
   * it is still *a guard the watch lost*. The actor-side party is about
   * blame; the victim-side party is about **loss**, and a casualty list
   * accumulates whether or not anybody did anything wrong. Gate it on
   * crime and a body of people could only ever count its murdered, never
   * its fallen — the wrong instrument.
   */
  victimFor: string;
}

/**
 * The fields a caller supplies to append one attribution row — the
 * `AccountabilityApi.record` call shape. `kind`, `sessionId`,
 * `initiator`, and `opponent` are required; `victim`/`killer` default to
 * `''` (set only on terminal rows); `lethality`/`stopCondition` default to
 * harmless non-combat values (only combat rows set them); `at`/`realAt`
 * default to the game-time witness / wall clock (resolved by the append
 * seam when omitted).
 */
export interface AccountabilityFields {
  kind: AccountabilityKind;
  /** The producing session's id (groups a fight's rows; a trap's is its own). */
  sessionId: string;
  /** Durable id of the party who opened the fight / set the trap. */
  initiator: string;
  /** Durable id of the other party. */
  opponent: string;
  /** Durable id of the harmed party (terminal rows only). */
  victim?: string;
  /** Durable id of the finisher (terminal rows only). */
  killer?: string;
  /** Combat-only: the terms' lethality (absent for a `harm` row). */
  lethality?: Lethality;
  /** Combat-only: the terms' stop condition (absent for a `harm` row). */
  stopCondition?: StopCondition;
  /** Whether the victim consented to being harmed by this actor. */
  consented: boolean;
  /**
   * Whether the victim was a PERSON — their kind composes Personhood
   * (species D5; this field was `sentient` until the species build) — vs.
   * a beast, whose killing is a cull.
   */
  person: boolean;
  /** Address-prefix scope where it happened, or `null` = global. */
  locality?: string | null;
  /**
   * The killer's side's formation path in force at the terminal act
   * (`''` when none applied) — a recorded FACT for legitimacy consumers,
   * never consulted by the crime rule itself.
   */
  formationPath?: string;
  /** The killer's assigned formation role at the terminal act (`''`). */
  killerRole?: string;
  /**
   * Durable id of the captain whose recorded directive began the killing
   * act (`''` when unbidden). A directed formation implies command
   * responsibility — `deriveBlame` surfaces it on a crime verdict.
   */
  directedBy?: string;
  /**
   * The standing institution that fields the actor (`''` when none).
   *
   * ⚠ **Not `directedBy`.** That is *episodic* — a captain's recorded
   * directive began THIS act. This is *standing* — the actor is fielded
   * by X, order or no order. A guard acting for the watch was not
   * ordered by the watch on this occasion, and conflating the two would
   * make every institutional act read as a command.
   */
  killerFor?: string;
  /** The standing institution that fields the victim (`''` when none). */
  victimFor?: string;
  /**
   * The harm was done by a thing left lying underfoot, and this is the floor
   * it lay on: one somebody keeps, or one nobody does. Absent for every other
   * harm.
   */
  leftOn?: 'kept' | 'unkept';
  /** Game-time SECONDS witness. */
  at?: number;
  /** Real-time epoch MILLISECONDS — the ordering key for earliest-row. */
  realAt?: number;
}

export default class AccountabilityEvent extends Document implements BeatSource {
  static collectionName = Collections.AccountabilityEvents;

  /**
   * The party id meaning **nobody** — an act with no responsible party.
   * An environmental death (cold, hunger, a fall) writes it for
   * `initiator` / `opponent` / `killer` deliberately, which is why those
   * fields cannot simply be required. It is never legal on a terminal
   * row's `victim`: a harm with no victim is not a harm.
   */
  static readonly NOBODY = '';

  /**
   * ⭐ **The one read every producer keys on.** A subject's durable party
   * id is its {@link Stuff.getIdentityPath} — identical to its template
   * path for every ordinary object, the minted path for an Avatar, and
   * the *projected real* identity for a sandbox vessel that has no
   * template row of its own.
   *
   * `null` when the subject has neither a minted identity nor a template
   * row (a bare test fixture). ⚠ **Callers must not substitute the empty
   * string for it** — that is `NOBODY`, which is a different claim. A
   * producer that cannot resolve a party skips the row.
   */
  static partyIdOf(subject: { getIdentityPath(): string | null }): string | null {
    return subject.getIdentityPath();
  }

  /**
   * ⭐ **The second attribution: the standing party that fields this
   * subject**, or {@link AccountabilityEvent.NOBODY}.
   *
   * Every attribution has a **person** and a **party**, and the
   * single-party case collapses into the existing field rather than
   * needing a parallel ledger:
   *
   * | the subject is | `killer`/`victim` carries | `killerFor`/`victimFor` |
   * |---|---|---|
   * | **`Cast`** — a person who also belongs to something | the person | the institution |
   * | **a person `Extra`** — a role | the role's own row | the institution |
   * | **an animal `Extra`** — a wolf | the row path | `NOBODY` |
   *
   * ⚠ An `Extra` keeps its **own** identity (two dead sentries must not
   * collapse into one corpse), so this is genuinely a *second*
   * attribution rather than a projection that overwrites the first —
   * which is what an earlier draft of the design got wrong.
   *
   * The read itself is {@link Employed.institutionPath} — authored
   * `institution:`, else the employer, else nobody. It lives on
   * `EmployedMixin` because both of its tiers are authored-or-employment;
   * see that mixin's doc for why it is not a mixin of its own.
   *
   * @internal a FIELD DERIVATION on the record class that owns the field — the
   * `partyFor` column, defaulted to NOBODY. Its four callers are all
   * producers of this record.
   *
   * ⚠ Not an Api method: its subject is a world object, so
   * `AccountabilityApi.partyForOf(subject)` would be the very shape
   * `lint:object-verbs` holds at zero. An author asking who answers for
   * somebody reaches employment, not the ledger's default.
   */
  static partyForOf(subject: Stuff): string {
    return MixinApi.isEmployed(subject)
      ? (subject.institutionPath() ?? AccountabilityEvent.NOBODY)
      : AccountabilityEvent.NOBODY;
  }
  /**
   * The epistemic wire mark the persistence layer stamps on a row written
   * from circle context (sandbox.md's PASS(mark) row).
   *
   * Declared here for one reason: `Document.fromDocument` only reads
   * DECLARED persistent fields, so without this the mark was written to
   * Mongo and then silently dropped on the way back — recorded, and
   * unreadable by the one consumer that needs it.
   *
   * Kept OFF field-side rows by the `toDocument` override below, so an
   * ordinary row's document is byte-identical to what it was before.
   */
  circleScope: string | null = null;

  static fieldMeta: FieldMeta = {
    kind: { persistent: true },
    sessionId: { persistent: true },
    initiator: { persistent: true },
    opponent: { persistent: true },
    victim: { persistent: true },
    killer: { persistent: true },
    lethality: { persistent: true },
    stopCondition: { persistent: true },
    consented: { persistent: true },
    person: { persistent: true },
    locality: { persistent: true },
    formationPath: { persistent: true },
    killerRole: { persistent: true },
    directedBy: { persistent: true },
    killerFor: { persistent: true },
    victimFor: { persistent: true },
    leftOn: { persistent: true },
    at: { persistent: true },
    realAt: { persistent: true, clock: false }, // real time, a record
    circleScope: { persistent: true },
    actId: { persistent: true },
    causeId: { persistent: true },
    witnesses: { persistent: true },
  };

  /** ⭐ The act this row is part of (tropes D1); `''` for system work. */
  actId = '';
  /** The act {@link actId} follows from, or `null`. */
  causeId: string | null = null;
  /**
   * ⭐ Who SAW it (tropes D8) — identity paths of everyone in the harmer's
   * place who perceived the harmer as the row was written (light and
   * concealment decide it, the rule every surface uses), minus the row's
   * own parties. Computed by the one writer, so a look-back after a
   * restart reads the same audience. `[]` with no live harmer.
   */
  witnesses: string[] = [];
  kind: AccountabilityKind = 'opened';
  /** The producing session's id — indexed (a fight's whole chain). */
  sessionId = '';
  /** Durable id of who opened the fight / set the trap. */
  initiator = '';
  /** Durable id of the other party. */
  opponent = '';
  /** Durable id of the harmed party — indexed (blame for a victim). */
  victim = '';
  /** Durable id of the finisher. */
  killer = '';
  lethality: Lethality = 'non-lethal';
  stopCondition: StopCondition = 'yield';
  /** Whether the victim consented to being harmed by this actor. */
  consented = true;
  /** Whether the victim was a person (species Personhood). */
  person = false;
  /** Address-prefix scope, or `null` = global. */
  locality: string | null = null;
  /** The killer's side's formation path at the terminal act, or `''`. */
  formationPath = '';
  /** The killer's assigned formation role at the terminal act, or `''`. */
  killerRole = '';
  /** Durable id of the directing captain, or `''` (unbidden). */
  directedBy = '';
  /** The standing institution fielding the actor, or `''`. */
  killerFor = '';
  /** The standing institution fielding the victim, or `''`. */
  victimFor = '';
  /** The floor a thing left underfoot lay on, `''` for every other harm. */
  leftOn: '' | 'kept' | 'unkept' = '';
  /** Game-time SECONDS witness. */
  at = 0;
  /** Real-time epoch MILLISECONDS — earliest-row ordering key. */
  realAt = 0;

  /**
   * The replay reader (pure): derive the blame verdict for a victim from
   * their attribution rows — the **earliest** terminal row (`death` or
   * `harm`) is the authoritative one (the `ProvenanceApi.authorOf`
   * earliest-row rule). Crime branches on the row's `kind`, which is why
   * combat stays byte-identical:
   *   - `death` — a crime when a person was killed under lethal
   *     terms they did not consent to (the unchanged combat rule).
   *   - `harm`  — a crime when a non-consenting person was harmed (there
   *     is no "lethal terms" concept for a snare).
   * `null` when there is no terminal row.
   */
  /**
   * Keep `circleScope` off field-side rows.
   *
   * The persistence layer stamps the mark itself when a write happens from
   * circle context; this class never sets it. Emitting an explicit `null`
   * for ordinary rows would change every document in the collection for no
   * reason, so it is stripped when absent and an ordinary row's shape stays
   * exactly what it was.
   */
  protected override toDocument(): Record<string, unknown> {
    const doc = super.toDocument();
    if (doc.circleScope == null) delete doc.circleScope;
    return doc;
  }

  static deriveBlame(rows: AccountabilityEvent[]): BlameVerdict | null {
    // A killing staged inside a private circle is not evidence about
    // anyone. The write-path policy table classifies this collection
    // PASS(mark): the row persists carrying its `circleScope`, and readers
    // may lens the mark — so a holodeck death stays a true thing that
    // happened to you, while being structurally unable to convict you.
    //
    // Without this, anyone who could open a circle could manufacture a
    // crime row against a real identity, because the mark was recorded and
    // never consulted. Derive-on-read is exactly the right place to fix
    // that: it re-legislates every row ever written without rewriting one.
    const field = rows.filter((r) => !r.circleScope);
    const terminal = field.filter(
      (r) => r.kind === 'death' || r.kind === 'harm',
    );
    if (terminal.length === 0) return null;
    const first = [...terminal].sort((a, b) => a.realAt - b.realAt)[0]!;
    const crime =
      first.kind === 'death'
        ? first.lethality === 'lethal' && !first.consented && first.person
        : !first.consented && first.person;
    return {
      sessionId: first.sessionId,
      killer: first.killer,
      initiator: first.initiator,
      victim: first.victim,
      crime,
      // Command responsibility: a directed unlawful act names the
      // commander alongside the striker (credit/blame divergence). The
      // crime rule itself is untouched — this is an additional derived
      // fact, not a new culpability condition.
      commandResponsible: crime ? (first.directedBy ?? '') : '',
      // Blame is crime-gated; loss is not. See the field docs — this is
      // the whole reason the pair is two fields and not one.
      killerFor: crime ? (first.killerFor ?? '') : '',
      victimFor: first.victimFor ?? '',
    };
  }

    /** ⭐ Saved: hand the matcher this row (tropes D15) — it reads the stored copy. */
  protected override afterSave(): void {
    NarrativeApi.recorded(this).catch((err: unknown) => console.error("narrative: a row was not read", err));
  }

  /**
   * ⭐ What this row was, as a beat (tropes D13): a fight `opened` and a
   * `harm` are `harm` — and, done by something left underfoot, `hazard-left`
   * and `tripped` too; a `death` with a killer is a `kill`; `yielded`,
   * `spared` and `abandonment` are `yield`, `spare` and `abandon`. A
   * `violated` row is no beat. The row's `witnesses` ride along (D8).
   */
  occurrences(): BeatOccurrence[] {
    const make = (beat: string, roles: Record<string, string>): BeatOccurrence =>
      Object.freeze({
        beat,
        roles: Object.freeze(roles),
        params: Object.freeze({
          sessionId: this.sessionId,
          consented: this.consented,
          lethality: this.lethality,
          person: this.person,
          // ⭐ A home fouled (sanitation D20) — the one harm a trope reads by
          // what it was: its session is the fouler's own act in that place.
          ...(this.sessionId.startsWith(FOUL_SESSION) ? { foul: true } : {}),
          ...(this.leftOn !== '' ? { kept: this.leftOn === 'kept' } : {}),
        }),
        witnesses: Object.freeze([...this.witnesses]),
        actId: this.actId,
        causeId: this.causeId,
        at: this.at,
        where: this.locality,
        durable: true,
      });
    switch (this.kind) {
      case 'opened':
        return this.initiator && this.opponent
          ? [make('harm', { harmer: this.initiator, harmed: this.opponent })]
          : [];
      case 'harm':
        if (!this.killer || !this.victim) return [];
        return [
          make('harm', { harmer: this.killer, harmed: this.victim }),
          // ⭐ Negligence is two beats besides: one left it, one met it.
          ...(this.leftOn === ''
            ? []
            : [
                make('hazard-left', { leaver: this.killer, met: this.victim }),
                make('tripped', { tripper: this.victim, leaver: this.killer }),
              ]),
        ];
      case 'death':
        return this.killer && this.victim ? [make('kill', { killer: this.killer, killed: this.victim })] : [];
      case 'yielded':
        return this.initiator && this.opponent
          ? [make('yield', { yielder: this.initiator, victor: this.opponent })]
          : [];
      case 'spared':
        return this.initiator && this.opponent
          ? [make('spare', { sparer: this.initiator, spared: this.opponent })]
          : [];
      case 'abandonment':
        return this.initiator && this.opponent
          ? [make('abandon', { abandoner: this.initiator, charge: this.opponent })]
          : [];
      default:
        return [];
    }
  }
}
