/**
 * Office — the government-seat value-object, its two vocabularies, the
 * authored apparatus constant, and the small result types the office
 * substrate's surface speaks.
 *
 * An office is a *named seat with a single holder* — apparatus-defined,
 * authored-in-code (constitutional, not operator-editable data), and
 * distinct from a general-purpose `Group` (which any player mints) and
 * from a derived chamber population (which falls out of influence and is
 * never "filled"). It carries a branch and an origin the group model
 * lacks; every v1 office is singular (no cardinality vocabulary). A seat
 * is held or vacant, and what a vacancy means is the seat's kind
 * (`appointedBy`): an appointed seat's duties rest with whoever holds the
 * office that seats it; an elected seat (`appointedBy` null) has none.
 *
 * Module category: the "Named value-object / vocabulary / registry"
 * home — one module, one concept (the Office), with the vocabularies +
 * the authored `OFFICE_APPARATUS` constant + the surface's result types
 * (a sanctioned `const`/type export). No persistence, no Stuff.
 */

/**
 * The branch of government an office belongs to. Executive +
 * legislative only in v1 — there is no `judiciary` branch because there
 * is no judiciary office: the judge is the jury POOL (courts-slate — the
 * anti-office, a panel drawn by lot at the moment of need), not a seat,
 * and its rule is account tenure (`CompactApi.inJuryPool`). The
 * Governor of the Central Bank is `executive` (administering the economy
 * is an executive function — Art. V §9 / VIII §4).
 */
export type OfficeBranch = 'executive' | 'legislative';

export const OFFICE_BRANCHES: readonly OfficeBranch[] = [
  'executive',
  'legislative',
] as const;

/**
 * How an office came to exist. `constituted` offices are mandated by
 * the constitution (abolished only by amendment); `established` offices
 * were stood up at launch as ordinary law (the polity may later charter,
 * replace, or abolish them — Art. VIII §3); `statute` offices are created
 * by an act of the law pack (the Archivist, by the Archive statute).
 */
export type OfficeOrigin = 'constituted' | 'established' | 'statute';

export const OFFICE_ORIGINS: readonly OfficeOrigin[] = [
  'constituted',
  'established',
  'statute',
] as const;

/** A plain roster row for an office's authored identity. */
export interface OfficeRosterIdentity {
  key: string;
  displayName: string;
  branch: OfficeBranch;
  origin: OfficeOrigin;
  /**
   * The key of the office that seats this one, or `null` for an elected
   * seat (nobody appoints it; seating it is certifying its vote).
   */
  appointedBy: string | null;
}

/**
 * Office — an immutable value-object. Construct via the constructor or
 * {@link Office.from}; accessors only (no setters, no persistence). The
 * apparatus is the authored `OFFICE_APPARATUS` constant below; this
 * class never persists.
 */
export class Office {
  private readonly _key: string;
  private readonly _displayName: string;
  private readonly _branch: OfficeBranch;
  private readonly _origin: OfficeOrigin;
  private readonly _appointedBy: string | null;

  constructor(
    key: string,
    displayName: string,
    branch: OfficeBranch,
    origin: OfficeOrigin,
    appointedBy: string | null,
  ) {
    this._key = key;
    this._displayName = displayName;
    this._branch = branch;
    this._origin = origin;
    this._appointedBy = appointedBy;
  }

  /** Build from a plain shape (the authored-apparatus convenience). */
  public static from(shape: OfficeRosterIdentity): Office {
    return new Office(
      shape.key,
      shape.displayName,
      shape.branch,
      shape.origin,
      shape.appointedBy,
    );
  }

  /** Lookup an authored office in `OFFICE_APPARATUS` by key, or null. */
  public static byKey(key: string): Office | null {
    const trimmed = (key ?? '').trim();
    if (trimmed.length === 0) return null;
    return OFFICE_APPARATUS.find((o) => o.getKey() === trimmed) ?? null;
  }

  /** Stable slug — the join key to the handoff store + the verb arg. */
  public getKey(): string {
    return this._key;
  }

  /** Human-readable name (e.g. "Prime Minister"). */
  public getDisplayName(): string {
    return this._displayName;
  }

  public getBranch(): OfficeBranch {
    return this._branch;
  }

  public getOrigin(): OfficeOrigin {
    return this._origin;
  }

  /**
   * The key of the office that seats this one — whose holder also carries
   * this seat's duties while it is vacant — or `null` for an elected seat.
   */
  public getAppointedBy(): string | null {
    return this._appointedBy;
  }

  /** An elected seat: nobody appoints it, and vacant it has no duties. */
  public isElected(): boolean {
    return this._appointedBy === null;
  }

  /** The public-roster identity row (no holder — that joins at read). */
  public toRosterRow(): OfficeRosterIdentity {
    return {
      key: this._key,
      displayName: this._displayName,
      branch: this._branch,
      origin: this._origin,
      appointedBy: this._appointedBy,
    };
  }
}

/**
 * The authored apparatus — the twelve singular offices. Constitutional
 * data, authored in code (not a seedable collection, not YAML).
 *
 * - Four **elected** seats (`appointedBy: null`), `constituted`: the Prime
 *   Minister (Art. V) and the three Speakers (Art. IV). Nobody appoints
 *   them; seating one is certifying its vote (the elections build). The
 *   PM's seat is held by rule until then (`OfficeRegistry.holderOf`).
 * - Seven **executive** seats `established` at launch (ordinary law per
 *   Art. VIII §3), each appointed by the Prime Minister: the Central-Bank
 *   Governor (monetary policy is an executive function — Art. V §9 / VIII
 *   §4; only this seat writes the `reserve.*` Schedule rows), the Minister
 *   of Finance (the Treasury), the Minister of Trade (holds `/trade` and
 *   `/stuff`, a seat and never a committee), the Registrar of Corporations,
 *   the High Constable (the Constabulary's appointing authority), the
 *   Guild Master of the Moderators' Guild and the Owner of Bobalu
 *   Smallberries Productions.
 * - One executive seat by **statute**, appointed by the Prime Minister: the
 *   Archivist (custody of the archive's copies and one half of its key;
 *   never restores — constitution Art. VI.5).
 *
 * A vacant appointed seat's duties rest with the holder of `appointedBy`;
 * a vacant elected seat has no duties. The judge is not an office: it is
 * the jury pool (`CompactApi.inJuryPool`).
 */
const PM = 'prime-minister';
export const OFFICE_APPARATUS: readonly Office[] = [
  Office.from({
    key: PM,
    displayName: 'Prime Minister',
    branch: 'executive',
    origin: 'constituted',
    appointedBy: null,
  }),
  Office.from({
    key: 'speaker-producer-house',
    displayName: 'Speaker of the Producer House',
    branch: 'legislative',
    origin: 'constituted',
    appointedBy: null,
  }),
  Office.from({
    key: 'speaker-capital-house',
    displayName: 'Speaker of the Capital House',
    branch: 'legislative',
    origin: 'constituted',
    appointedBy: null,
  }),
  Office.from({
    key: 'speaker-consumer-house',
    displayName: 'Speaker of the Consumer House',
    branch: 'legislative',
    origin: 'constituted',
    appointedBy: null,
  }),
  Office.from({
    key: 'central-bank-governor',
    displayName: 'Governor of the Central Bank',
    branch: 'executive',
    origin: 'established',
    appointedBy: PM,
  }),
  Office.from({
    key: 'minister-of-finance',
    displayName: 'Minister of Finance',
    branch: 'executive',
    origin: 'established',
    appointedBy: PM,
  }),
  Office.from({
    key: 'minister-of-trade',
    displayName: 'Minister of Trade',
    branch: 'executive',
    origin: 'established',
    appointedBy: PM,
  }),
  Office.from({
    key: 'registrar-of-corporations',
    displayName: 'Registrar of Corporations',
    branch: 'executive',
    origin: 'established',
    appointedBy: PM,
  }),
  Office.from({
    key: 'high-constable',
    displayName: 'High Constable',
    branch: 'executive',
    origin: 'established',
    appointedBy: PM,
  }),
  Office.from({
    key: 'guild-master',
    displayName: "Guild Master of the Moderators' Guild",
    branch: 'executive',
    origin: 'established',
    appointedBy: PM,
  }),
  Office.from({
    key: 'show-owner',
    displayName: 'Owner of Bobalu Smallberries Productions',
    branch: 'executive',
    origin: 'established',
    appointedBy: PM,
  }),
  Office.from({
    key: 'archivist',
    displayName: 'Archivist',
    branch: 'executive',
    origin: 'statute',
    appointedBy: PM,
  }),
] as const;

// ── Surface result types (the office substrate speaks these) ──

/**
 * Who holds an office. `seated` = a holder in `office_holders` (or, for
 * the Prime Minister's seat, the holder by rule); `vacant` = nobody, and
 * `dutiesWith` names the office whose holder carries the seat's duties
 * (its `appointedBy`) — `null` for an elected seat, which has none;
 * `unknown` = the key isn't an authored office. ⛔ No arm carries a
 * credential: offices seat characters.
 */
export type OfficeHolderResult =
  | { kind: 'seated'; officeKey: string; holderPlayerId: string }
  | { kind: 'vacant'; officeKey: string; dutiesWith: string | null }
  | { kind: 'unknown'; officeKey: string };

/** A public-roster row: authored identity joined with current holder. */
export interface OfficeRosterRow extends OfficeRosterIdentity {
  /** The character in the seat, or `null` while it is vacant. */
  holderPlayerId: string | null;
  /**
   * While vacant: the office carrying its duties (`appointedBy`), or
   * `null` for an elected seat. Always `null` while seated.
   */
  dutiesWith: string | null;
}

/**
 * The outcome of an `assign` handoff: done (`changed` false when the seat
 * was already theirs; `priorHolderId` the displaced holder, null when the
 * seat was vacant), or refused with a reason row's code and its facts. A
 * refusal's row words it; the controller passes it on.
 */
export type OfficeAssignResult =
  | { ok: true; changed: boolean; priorHolderId: string | null }
  | OfficeRefusal;

/**
 * The outcome of a `vacate`: done (`priorHolderId` the holder it emptied),
 * or refused.
 */
export type OfficeVacateResult =
  | { ok: true; priorHolderId: string }
  | OfficeRefusal;

/**
 * Why an office act was refused — each `reason` is a reason row
 * (`content/reasons/<reason>.yaml`) worded over its `facts`.
 */
export type OfficeRefusal =
  | {
      ok: false;
      reason: 'no-such-name';
      facts: { what: string; noun: string; offered: string };
    }
  | { ok: false; reason: 'office-needs-compact-character'; facts: { name: string } }
  | { ok: false; reason: 'office-elected'; facts: { office: string } }
  | { ok: false; reason: 'office-not-appointer'; facts: { appointer: string } }
  | { ok: false; reason: 'office-two-hands'; facts: Record<string, never> }
  | { ok: false; reason: 'office-already-vacant'; facts: { office: string } };
