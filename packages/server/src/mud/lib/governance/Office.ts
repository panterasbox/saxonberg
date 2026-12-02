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
 * lacks; every v1 office is singular (no cardinality vocabulary, no
 * vacancy machinery — a vacated seat reverts to the founder default).
 *
 * Module category: the "Named value-object / vocabulary / registry"
 * home — one module, one concept (the Office), with the vocabularies +
 * the authored `OFFICE_APPARATUS` constant + the surface's result types
 * (a sanctioned `const`/type export). No persistence, no Stuff.
 */

/**
 * The branch of government an office belongs to. The Governor of the
 * Central Bank is `executive` (administering the economy is an executive
 * function — Art. V §9 / VIII §4). `judiciary` arrived with its first
 * office, the Magistrate (hiring review, 2026-12-02): it decides
 * moderation appeals, which judge the High Constable's own seat's acts —
 * so it cannot honestly sit in the branch it judges. A jury is still a
 * *selection from a pool*, not a seat, and that machinery is deferred to
 * the political-machinery build.
 */
export type OfficeBranch = 'executive' | 'legislative' | 'judiciary';

export const OFFICE_BRANCHES: readonly OfficeBranch[] = [
  'executive',
  'legislative',
  'judiciary',
] as const;

/**
 * How an office came to exist. `constituted` offices are mandated by
 * the constitution (abolished only by amendment); `founder-established`
 * offices are stood up by the founder's pool-of-one power and are
 * ordinary law (the polity may later charter, replace, or abolish them
 * — Art. VIII §3).
 */
export type OfficeOrigin = 'constituted' | 'founder-established';

export const OFFICE_ORIGINS: readonly OfficeOrigin[] = [
  'constituted',
  'founder-established',
] as const;

/** A plain roster row for an office's authored identity. */
export interface OfficeRosterIdentity {
  key: string;
  displayName: string;
  branch: OfficeBranch;
  origin: OfficeOrigin;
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

  constructor(
    key: string,
    displayName: string,
    branch: OfficeBranch,
    origin: OfficeOrigin,
  ) {
    this._key = key;
    this._displayName = displayName;
    this._branch = branch;
    this._origin = origin;
  }

  /** Build from a plain shape (the authored-apparatus convenience). */
  public static from(shape: OfficeRosterIdentity): Office {
    return new Office(
      shape.key,
      shape.displayName,
      shape.branch,
      shape.origin,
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

  /** The public-roster identity row (no holder — that joins at read). */
  public toRosterRow(): OfficeRosterIdentity {
    return {
      key: this._key,
      displayName: this._displayName,
      branch: this._branch,
      origin: this._origin,
    };
  }
}

/**
 * The authored apparatus — the twelve singular offices. Constitutional
 * data, authored in code (not a seedable collection, not YAML). Four
 * `constituted` seats (Art. IV legislature + House names, Art. V
 * executive/PM) plus eight `founder-established` seats (ordinary law per
 * Art. VIII §3): the Central-Bank Governor, the High Constable (the
 * realm's enforcement seat — the Constabulary's appointing authority and,
 * ex officio, its head chair; moderation, out of the fiction), and — the
 * economic bootstrap's three, named per `docs/compact/governance/glossary.md` — the
 * Minister of Finance (the Treasury: appropriation, the Arrival Note's
 * counterparty, escheat's recipient), the Minister of Trade (the
 * Ministry of Trade: holds `/trade` and `/stuff` — the physics of trade
 * and the commons, a seat and never a committee) and the Registrar of
 * Corporations (owns every corpo's `<key>-committee` group and seats it).
 *
 * ⭐ Three more arrived at the hiring review (2026-12-02, the owner:
 * *"things should only check real offices and institutions and those get
 * filled by the founder tentatively until there's a userbase"*). Two are
 * **caretaker** seats over an organization the founder runs until there
 * is somebody to hand it to — the Guild Master of the Moderators' Guild
 * (its appointing authority) and the Owner of Bobalu Smallberries
 * Productions (the show's company's) — and one is the Magistrate, who
 * decides moderation appeals (`judiciary`). Nothing asks whether a
 * person is the founder; it asks the office, and the founder holds it by
 * default like every other seat here.
 *
 * The Governor's branch is `executive` (monetary policy is an executive
 * function — Art. V §9 / VIII §4) and it carries no constitutional
 * independence (that would be a legislative choice, unmade); the
 * independence the bootstrap gives it is in code — only this seat
 * writes the `reserve.*` Schedule rows. No jury exists in v1 (deferred).
 */
export const OFFICE_APPARATUS: readonly Office[] = [
  Office.from({
    key: 'prime-minister',
    displayName: 'Prime Minister',
    branch: 'executive',
    origin: 'constituted',
  }),
  Office.from({
    key: 'speaker-producer-house',
    displayName: 'Speaker of the Producer House',
    branch: 'legislative',
    origin: 'constituted',
  }),
  Office.from({
    key: 'speaker-capital-house',
    displayName: 'Speaker of the Capital House',
    branch: 'legislative',
    origin: 'constituted',
  }),
  Office.from({
    key: 'speaker-consumer-house',
    displayName: 'Speaker of the Consumer House',
    branch: 'legislative',
    origin: 'constituted',
  }),
  Office.from({
    key: 'central-bank-governor',
    displayName: 'Governor of the Central Bank',
    branch: 'executive',
    origin: 'founder-established',
  }),
  Office.from({
    key: 'minister-of-finance',
    displayName: 'Minister of Finance',
    branch: 'executive',
    origin: 'founder-established',
  }),
  Office.from({
    key: 'minister-of-trade',
    displayName: 'Minister of Trade',
    branch: 'executive',
    origin: 'founder-established',
  }),
  Office.from({
    key: 'registrar-of-corporations',
    displayName: 'Registrar of Corporations',
    branch: 'executive',
    origin: 'founder-established',
  }),
  Office.from({
    key: 'high-constable',
    displayName: 'High Constable',
    branch: 'executive',
    origin: 'founder-established',
  }),
  Office.from({
    key: 'guild-master',
    displayName: "Guild Master of the Moderators' Guild",
    branch: 'executive',
    origin: 'founder-established',
  }),
  Office.from({
    key: 'show-owner',
    displayName: 'Owner of Bobalu Smallberries Productions',
    branch: 'executive',
    origin: 'founder-established',
  }),
  Office.from({
    key: 'magistrate',
    displayName: 'Magistrate',
    branch: 'judiciary',
    origin: 'founder-established',
  }),
] as const;

// ── Surface result types (the office substrate speaks these) ──

/**
 * Who holds an office. `explicit` = a handed-off holder (a row in
 * `office_holders`); `founder` = the computed default (no row), held by
 * the founder account's **Compact character** — `holderPlayerId` is that
 * character, or `null` while the founder has never signed in or has no
 * character (front-page-sources D7); `unknown` = the key isn't an
 * authored office. ⛔ No arm carries a credential: offices seat
 * characters, and the founder's email or handle is never a label (D9).
 */
export type OfficeHolderResult =
  | { kind: 'explicit'; officeKey: string; holderPlayerId: string }
  | { kind: 'founder'; officeKey: string; holderPlayerId: string | null }
  | { kind: 'unknown'; officeKey: string };

/** A public-roster row: authored identity joined with current holder. */
export interface OfficeRosterRow extends OfficeRosterIdentity {
  /**
   * The character in the seat: the explicit handed-off holder, or — on the
   * founder default — the founder's Compact character. `null` only on a
   * default seat whose founder has no character yet.
   */
  holderPlayerId: string | null;
  /** True when no handoff exists and the seat rests on the founder. */
  isFounderDefault: boolean;
}

/**
 * The outcome of an `assign` handoff: done (`changed` false when the seat
 * was already theirs; `priorHolderId` the displaced explicit holder, null
 * when the seat was on the founder default), or refused — the office key
 * names no office (`no-such-name`), or the character is not its account's
 * Compact character (`office-needs-compact-character`, D10). A refusal's
 * row words it; the controller passes it on.
 */
export type OfficeAssignResult =
  | { ok: true; changed: boolean; priorHolderId: string | null }
  | {
      ok: false;
      reason: 'no-such-name';
      facts: { what: string; noun: string; offered: string };
    }
  | {
      ok: false;
      reason: 'office-needs-compact-character';
      facts: { name: string };
    };
