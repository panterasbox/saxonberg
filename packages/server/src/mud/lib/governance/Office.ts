/**
 * Office — the government-seat value-object, its two vocabularies, and the
 * small result types the office substrate's surface speaks.
 *
 * ⭐ Offices are ROWS that cite law (archive plan D50): one `office`
 * document per seat at `<body>/offices/<key>` — the Compact's at
 * `/compact/offices/<key>`, a guild's at `/guild/<name>/offices/<key>`
 * (paths D10) — each naming the provision that creates it (`createdBy`),
 * read by `OfficeCatalogue`. Creating an office is a legislative act, so it
 * is never a code table. An office is identified by its PATH; its key (the
 * path's leaf) is the word a person types, unique only within its body.
 *
 * An office is a *named seat with a single holder*, and
 * distinct from a general-purpose `Group` (which any player mints) and
 * from a derived chamber population (which falls out of influence and is
 * never "filled"). It carries a branch and an origin the group model
 * lacks; every v1 office is singular (no cardinality vocabulary). A seat
 * is held or vacant, and what a vacancy means is the seat's kind
 * (`appointedBy`): an appointed seat's duties rest with whoever holds an
 * office that seats it — the Prime Minister's while none of them can
 * (standing plan R-G1: the Sergeant at Arms, seated by the Speakers); an
 * elected seat (no `appointedBy`) has none.
 *
 * Module category: the "Named value-object / vocabulary / registry"
 * home — one module, one concept (the Office), with the vocabularies +
 * the surface's result types (a sanctioned `const`/type export). No
 * persistence, no Stuff.
 */

/**
 * The branch of government an office belongs to, as the constitution draws
 * them. `judicial` holds the courts' officer — the Clerk of the Courts
 * (constitution V.5), who keeps the record and attests but decides nothing.
 * There is no judging office: the judge is the jury POOL (courts-slate — the
 * anti-office, a panel drawn by lot at the moment of need), and its rule is
 * account tenure (`CompactApi.inJuryPool`). The Governor of the Central Bank
 * is `executive` (administering the economy is an executive function —
 * Art. V §9 / VIII §4).
 */
export type OfficeBranch = 'executive' | 'legislative' | 'judicial';

export const OFFICE_BRANCHES: readonly OfficeBranch[] = [
  'executive',
  'legislative',
  'judicial',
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
  /** The office row's path (`/compact/offices/archivist`) — its identity. */
  path: string;
  displayName: string;
  branch: OfficeBranch;
  origin: OfficeOrigin;
  /**
   * The keys of the offices that seat this one — any one of their holders
   * may — or empty for an elected seat (nobody appoints it; seating it is
   * certifying its vote).
   */
  appointedBy: readonly string[];
}

/**
 * Office — an immutable value-object, built from an `office` row by
 * `OfficeCatalogue.parse`; accessors only (no setters, no persistence).
 */
export class Office {
  private readonly _key: string;
  private readonly _displayName: string;
  private readonly _branch: OfficeBranch;
  private readonly _origin: OfficeOrigin;
  private readonly _appointedBy: readonly string[];
  private readonly _createdBy: string;
  private readonly _keeps: readonly string[];
  private readonly _electedIn: string | null;
  private readonly _path: string;

  constructor(
    key: string,
    displayName: string,
    branch: OfficeBranch,
    origin: OfficeOrigin,
    appointedBy: readonly string[],
    createdBy: string,
    keeps: readonly string[] = [],
    electedIn: string | null = null,
    path: string = `/compact/offices/${key}`,
  ) {
    this._key = key;
    this._displayName = displayName;
    this._branch = branch;
    this._origin = origin;
    this._appointedBy = appointedBy;
    this._createdBy = createdBy;
    this._keeps = keeps;
    this._electedIn = electedIn;
    this._path = path;
  }

  /**
   * ⭐ The office row's path — its identity (paths D10): who holds it is
   * kept by this path, and two bodies' offices may share a key.
   */
  public getPath(): string {
    return this._path;
  }

  /**
   * The path the office belongs to — its row's folder's parent
   * (`/compact` for `/compact/offices/archivist`, `/guild/moderators` for
   * `/guild/moderators/offices/clerk`): where `appointedBy` resolves, and
   * what `office list --in` names.
   */
  public getBodyPath(): string {
    const folder = this._path.slice(0, this._path.lastIndexOf('/'));
    return folder.slice(0, folder.lastIndexOf('/')) || '/';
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
   * The keys of the offices that seat this one — any one of whose holders
   * may, and who carry this seat's duties while it is vacant (the Prime
   * Minister while none of them can) — or empty for an elected seat.
   */
  public getAppointedBy(): readonly string[] {
    return this._appointedBy;
  }

  /** The provision that creates this office (`constitution/IV.3`, `offices-act/S.3`). */
  public getCreatedBy(): string {
    return this._createdBy;
  }

  /**
   * The standing chambers whose ledger this seat keeps (`fund`, `make`) —
   * whose terms it posts, whose awards it files and reverses, whose lines it
   * lists (one standing, the owner 2026-12-11). Empty for most seats.
   */
  public getKeeps(): readonly string[] {
    return this._keeps;
  }

  /**
   * ⭐ The path of the body whose election seats this office
   * (`/compact/legislature` for a Speaker), or null — an office no body's
   * vote may seat (an appointed one, or an elected one whose election is not
   * built, as the Prime Minister's). The seat is the body's own, KEPT by its
   * election's record (paths D9): the office's holder is read from the
   * house of this body whose seat names the office. A body's seat naming an
   * office is valid only in the body named here (floor audit #1, D213):
   * otherwise anyone holding a path could declare a body that seats itself
   * in a Compact office by its own vote.
   */
  public getElectedIn(): string | null {
    return this._electedIn;
  }

  /** An elected seat: nobody appoints it, and vacant it has no duties. */
  public isElected(): boolean {
    return this._appointedBy.length === 0;
  }

  /** The public-roster identity row (no holder — that joins at read). */
  public toRosterRow(): OfficeRosterIdentity {
    return {
      key: this._key,
      path: this._path,
      displayName: this._displayName,
      branch: this._branch,
      origin: this._origin,
      appointedBy: this._appointedBy,
    };
  }
}

// ── Surface result types (the office substrate speaks these) ──

/**
 * Who holds an office, named by its path. `seated` = a holder in
 * `office_holders`, a body's kept seat (a Speaker), or, for the Prime
 * Minister's seat, the holder by rule; `vacant` = nobody, and `dutiesWith`
 * names the office whose holder carries the seat's duties (the first of its
 * `appointedBy` that can, else — under /compact — the Prime Minister's), by
 * its path, or a body's seat as `<body path>:<house key>` — `null` for an
 * elected seat, which has none; `unknown` = no office row is there. ⛔ No
 * arm carries a credential: offices seat characters.
 */
export type OfficeHolderResult =
  /** `byDefault`: the Prime Minister's seat resting on the founder default, no hand-off (*acting*). */
  | { kind: 'seated'; office: string; holderPlayerId: string; byDefault?: true }
  | { kind: 'vacant'; office: string; dutiesWith: string | null }
  | { kind: 'unknown'; office: string };

/** A public-roster row: authored identity joined with current holder. */
export interface OfficeRosterRow extends OfficeRosterIdentity {
  /** The character in the seat, or `null` while it is vacant. */
  holderPlayerId: string | null;
  /**
   * While vacant: the office carrying its duties (see {@link OfficeHolderResult}), or
   * `null` for an elected seat. Always `null` while seated.
   */
  dutiesWith: string | null;
  /** {@link dutiesWith} in words — the office's name, or a body seat's title. */
  dutiesWithName: string | null;
  /** Who seats it, in words (`Prime Minister`, `Guild Master`) — empty for an elected seat. */
  appointerNames: string[];
}

/**
 * ⭐ A body's roll of seats (`office list --in <body>`, paths D10): the
 * seats its houses keep (the Guild Master — elected) and the offices at its
 * `offices/` folder, each with its holder.
 */
export interface BodyOfficeRoster {
  /** The path offices are listed under (`/compact`, `/guild/moderators`). */
  path: string;
  /** What the roster is headed with (`Moderators' Guild`) — the body's or the polity's name. */
  name: string;
  /** The seats the body's houses keep, by title. */
  seats: Array<{ house: string; title: string; holderPlayerId: string | null }>;
  /** The offices under its `offices/` folder, in the roster's order. */
  offices: OfficeRosterRow[];
}

/**
 * The outcome of an `assign` handoff: done (`changed` false when the seat
 * was already theirs; `priorHolderId` the displaced holder, null when the
 * seat was vacant), or refused with a reason row's code and its facts. A
 * refusal's row words it; the controller passes it on.
 */
export type OfficeAssignResult =
  | {
      ok: true;
      changed: boolean;
      priorHolderId: string | null;
      /** The office through which the seat was filled, in words — set by the Compact's act, not the store. */
      appointer?: string;
      /**
       * The body the office belongs to, by name (`Moderators' Guild`), when it
       * is not the Compact's — the act's line names it.
       */
      body?: string;
    }
  | OfficeRefusal;

/**
 * The outcome of a `vacate`: done (`priorHolderId` the holder it emptied),
 * or refused.
 */
export type OfficeVacateResult =
  | {
      ok: true;
      priorHolderId: string;
      /** The office its duties now rest with, in words. */
      dutiesWith: string;
    }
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
