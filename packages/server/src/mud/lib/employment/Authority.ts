/**
 * PrincipalRef — *who may fill this position?*, as data.
 *
 * An organization's **appointing authority**. It replaces the old bare
 * `proprietorPath`, whose defect was the one the check-the-office doctrine
 * exists to prevent: a templatePath names a *specific entity*, so authority
 * under it can never be handed off. Name an **office** instead and staff
 * follows the seat — a handover moves who may appoint with no roster
 * migration, because the authority *is* the office.
 *
 * ⭐ **The appointing authority appoints; the position acts.** Holding an
 * organization's authority is the power to *fill* a position, never to
 * exercise it. A President has no press-secretary powers; they appoint a
 * press secretary. So nothing in this file is ever consulted by a
 * do-the-work check — see `mayPublishAs` for the other half.
 *
 * ## The seven kinds
 *
 * | kind | resolves through | the Prime Minister passes on a cold box? |
 * |---|---|---|
 * | `entity` | templatePath match — the shipped proprietor edge | no |
 * | `office` | `CompactApi.holdsOffice` | **yes — a vacant executive seat's duties are the PM's** (a vacant elected seat: nobody) |
 * | `seat` | `GovernmentApi.holdsSeat` | no |
 * | `committee` | `CompactApi.isCommitteeMember` | no — nobody sits on every committee (wizard-axis D18) |
 * | `owners` | the majority holder of an organization's cap table (`CapTableMixin`) | only if the majority holder's own authority does |
 * | `account` | the Compact character of the account a linked login names (`PlayerApi.compactCharacterOfLogin`) | no |
 * | `body-seat` | a body's own seat (`FloorApi.seatHolder`); while it is vacant, its `caretaker` | only if the caretaker does |
 *
 * ⚠ The last column is load-bearing, not trivia. Only `office` carries
 * the vacancy rule, so **an authority the Prime Minister cannot satisfy
 * on a cold box is one nobody can satisfy** until a human edits a group
 * by hand. That is why the Compact's own press office names a committee
 * rather than a group that could seed empty.
 *
 * ⭐ **A private body heads itself** (owner, 2026-12-06). The Compact's
 * offices are the Compact's own seats; a private organization names its
 * own head — its owners, a person (`account`), or none yet — and the
 * Prime Minister has no part in it.
 *
 * ⭐ `account` names a PERSON by one of their linked logins (a Twitch
 * handle, a Google email): the authority is that account's Compact
 * character, whichever login it signs in with. Bobalu Smallberries
 * Productions is headed this way (archive D52). ⚠ Name a public handle in
 * content, never an email: the repo is public.
 *
 * ⭐ `owners` (the institutions slate's cap table) is
 * *whoever holds a majority of this organization's table appoints*: a
 * player holding more than half the units — an identity match, so a sole
 * owner appoints themself — or an organization holding them, whose OWN
 * appointing authority is then asked (the Greywater Line's office appoints
 * the Hesper's master). No majority, nobody: an even split appoints no one
 * until somebody buys a majority (the slate's endorsements, which would
 * assemble one from a coalition, are not built). Authored bare —
 * `{kind: owners}` — it reads the organization's OWN table
 * (`getAppointingAuthority` fills in its path); `organization:` names
 * another's (a subsidiary appointed by whoever owns its parent).
 *
 * Types and constants only — the resolver lives in `EmploymentLogic`,
 * where the Api surfaces it can reach live.
 */

/** The discriminator of a {@link PrincipalRef}. */
export type PrincipalRefKind =
  | 'entity'
  | 'office'
  | 'seat'
  | 'committee'
  | 'owners'
  | 'account'
  | 'body-seat';

/** The blessed kind vocabulary (validation array). */
export const PRINCIPAL_REF_KINDS: readonly PrincipalRefKind[] = [
  'entity',
  'office',
  'seat',
  'committee',
  'owners',
  'account',
  'body-seat',
] as const;

/** A specific entity, by durable templatePath — the shipped proprietor edge. */
export interface EntityPrincipalRef {
  kind: 'entity';
  /** The entity's durable templatePath. */
  path: string;
}

/** A Compact office, by key — carries the vacancy rule (`CompactApi.holdsOffice`). */
export interface OfficePrincipalRef {
  kind: 'office';
  /** An office's key — its row at `/compact/offices/<key>` (e.g. `prime-minister`). */
  office: string;
}

/** A seat on a diegetic government, by government + seat key. */
export interface SeatPrincipalRef {
  kind: 'seat';
  /** The government's catalogue key (e.g. `terminus-city`). */
  government: string;
  /** The seat key within that government (e.g. `magistrate`). */
  seat: string;
}

/** The committee holding title over a path. */
export interface CommitteePrincipalRef {
  kind: 'committee';
  /** The parcel path whose title-holding group *is* the committee. */
  parcel: string;
}

/** Whoever holds a majority of an organization's cap table. */
export interface OwnersPrincipalRef {
  kind: 'owners';
  /**
   * The organization whose table decides, by identity path. Omitted when
   * authored — the organization's own (`getAppointingAuthority` fills it).
   */
  organization?: string;
}

/** Who may fill an organization's positions. */
/**
 * A person, by one of their linked logins: the Compact character of the
 * account that login belongs to (archive D52). One login is enough —
 * accounts link their logins, so any of them finds the same person.
 */
export interface AccountPrincipalRef {
  kind: 'account';
  /** A Twitch login (public; the one to name in content). */
  twitch?: string;
  /** A Google email — for configuration, never for a public row. */
  google?: string;
}

/**
 * ⭐ A body's own seat (bodies plan B12, D150 — the owner's G-B3: *the
 * elected Guild Master takes over admissions*): held by whoever holds the
 * seat of house `house` of the body at `body` (`FloorApi.seatHolder` — its
 * election's record); **while the seat is vacant, by whoever satisfies
 * `caretaker`** (a guild's charter: the appointing authority carries the
 * duties only until the first election). The caretaker is required and is
 * never itself a body seat.
 */
export interface BodySeatPrincipalRef {
  kind: 'body-seat';
  /** The body's path (`/guild/moderators`). */
  body: string;
  /** The house whose seat it is (its key). */
  house: string;
  /** Who acts while the seat is vacant. */
  caretaker: Exclude<PrincipalRef, BodySeatPrincipalRef>;
}

export type PrincipalRef =
  | EntityPrincipalRef
  | OfficePrincipalRef
  | SeatPrincipalRef
  | CommitteePrincipalRef
  | OwnersPrincipalRef
  | AccountPrincipalRef
  | BodySeatPrincipalRef;

/**
 * Coerce a seed / hydrated blob into a {@link PrincipalRef}, or `null`
 * when it names nothing resolvable.
 *
 * ⚠ **A bare string normalizes to `{kind: 'entity', path}`** — the legacy
 * `proprietorPath` shape, same value under the new type, so every shipped
 * seed keeps working with no seed edit. Anything else unrecognized returns
 * `null`, and the resolver fails closed on it: an authority nobody can
 * satisfy refuses rather than admits.
 */
export class Authority {
  private constructor() {}

  public static fromData(raw: unknown): PrincipalRef | null {
    if (typeof raw === 'string') {
      return raw.length > 0 ? { kind: 'entity', path: raw } : null;
    }
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as Record<string, unknown>;
    switch (r.kind) {
      case 'entity':
        return typeof r.path === 'string' && r.path.length > 0
          ? { kind: 'entity', path: r.path }
          : null;
      case 'office':
        return typeof r.office === 'string' && r.office.length > 0
          ? { kind: 'office', office: r.office }
          : null;
      case 'seat':
        return typeof r.government === 'string' &&
          r.government.length > 0 &&
          typeof r.seat === 'string' &&
          r.seat.length > 0
          ? { kind: 'seat', government: r.government, seat: r.seat }
          : null;
      case 'committee':
        return typeof r.parcel === 'string' && r.parcel.length > 0
          ? { kind: 'committee', parcel: r.parcel }
          : null;
      case 'account': {
        const twitch = typeof r.twitch === 'string' && r.twitch.trim() !== '' ? r.twitch.trim() : undefined;
        const google = typeof r.google === 'string' && r.google.trim() !== '' ? r.google.trim() : undefined;
        return twitch || google
          ? { kind: 'account', ...(twitch ? { twitch } : {}), ...(google ? { google } : {}) }
          : null;
      }
      case 'owners':
        return typeof r.organization === 'string' && r.organization.length > 0
          ? { kind: 'owners', organization: r.organization }
          : { kind: 'owners' };
      case 'body-seat': {
        // ⚠ No caretaker, or a caretaker that is itself a body seat (or
        // names nothing), is no authority: it fails closed.
        const caretaker = Authority.fromData(r.caretaker);
        if (caretaker === null || caretaker.kind === 'body-seat') return null;
        return typeof r.body === 'string' && r.body.startsWith('/') && typeof r.house === 'string' && /^[a-z]+$/.test(r.house)
          ? { kind: 'body-seat', body: r.body, house: r.house, caretaker }
          : null;
      }
      default:
        return null;
    }
  }

  /** The plain-data round-trip form (a `PrincipalRef` is already data). */
  public static serialize(ref: PrincipalRef): PrincipalRef {
    return { ...ref };
  }
}
