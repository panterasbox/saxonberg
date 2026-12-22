/**
 * AccessToken — **a grant a person issued: what it may do, where, until
 * when** (the MCP build, D1).
 *
 * A personal access token lets a person's own tools act as their
 * character: an MCP program beside their agent reads and writes the trees
 * and runs commands, exactly as the character could, never more (⚖ *a
 * token adds no trust*). The secret is shown once at `token issue` and
 * stored only as its sha256, which is the token's path
 * (`/platform/access-tokens/<hex>`) and its {@link AccessToken.getId}.
 *
 * This is the value over one `access-token` document, built only by the
 * access-token logic from the document's data. It answers its own
 * questions — `allows`, `covers`, `isExpired` — so no caller inspects a
 * scope list or compares paths, and it words itself for the `token`
 * verb's lines and the door's refusals.
 *
 * ⭐ **Real time, told in UTC.** A token's dates are real dates (it is an
 * out-of-fiction grant, like a session), never the game calendar. They
 * are told as *"12 January"* in UTC: the box runs in UTC, and a date that
 * moved with whichever server process words it would tell two people two
 * different days for one expiry.
 */

import { Refusal } from '../errors';

/**
 * The six things a token may be allowed — a closed vocabulary the engine
 * defines. `read` and `run` are asked at the door; each write scope by the
 * write funnel of its tree (content rows, the document tree, code);
 * `illustrate` by the commission and the approval (images D15), and only
 * the Prime Minister's seat may issue it.
 */
export const TOKEN_SCOPES = ['read', 'write:content', 'write:document', 'write:source', 'run', 'illustrate'] as const;

/** One of {@link TOKEN_SCOPES}. */
export type TokenScope = (typeof TOKEN_SCOPES)[number];

/**
 * The reason a token that lacks a scope is refused with — named for the
 * door (`read`, `run`), for the tree a write scope writes (D5), or for the
 * act (`illustrate`).
 */
export const TOKEN_SCOPE_REFUSALS: Readonly<Record<TokenScope, string>> = {
  read: 'token-scope-read',
  run: 'token-scope-run',
  'write:content': 'token-scope-content',
  'write:document': 'token-scope-documents',
  'write:source': 'token-scope-code',
  illustrate: 'token-scope-illustrate',
};

/**
 * How an act arrived through a token — planted on a root's acting claim
 * and read back by the record. Frozen: the token's name, what it allows,
 * and its `id` (the hash, the record's path; cms D22) — the id so a
 * continuation of the act can be re-admitted at each deferred step
 * (`AccessTokenApi.continues` reads THIS token again), never the secret,
 * which nothing keeps. The id opens no door: re-admission is gated to the
 * network's edge and the three deferred funnels, and the authorship record
 * already keeps it. So a funnel deep in the stack can answer *may this
 * agent write here* without reading the store again — and it answers with
 * the token's own rules ({@link AccessToken.allows},
 * {@link AccessToken.covers}), so no reader compares scopes or paths.
 *
 * ⭐ The mark answers from the live token value it was made from: a
 * revocation marks that value and an expiry is a clock compare, so work
 * the token started that runs on with no deferred step (a detached async
 * body) is refused at its next gated call (cms D9).
 */
export interface AgentMark {
  /** The token's id — its document's leaf (the sha256 of its secret), never the secret. */
  readonly id: string;
  readonly token: string;
  readonly scopes: readonly TokenScope[];
  readonly extent: string | null;
  /** Does the token allow `scope`? */
  allows(scope: TokenScope): boolean;
  /** Does the token reach `path` (segment-wise)? */
  covers(path: string): boolean;
  /**
   * Is the token held inside an extent narrower than everywhere? A read
   * of something at no path (a recalled frame, the console ring) is
   * outside every such extent (cms D8).
   */
  bounded(): boolean;
  /**
   * Why the token may not do `need` at `path`, or null when it may. A
   * `null` path asks the scope alone — a read that is not at a path
   * (`recall`, `query`), whose answer the extent then filters.
   */
  refusal(need: TokenScope | null, path: string | null): Refusal | null;
}

/** What one `access-token` document holds — never the secret. */
export interface AccessTokenRecord {
  playerId: string;
  userId: string;
  name: string;
  scopes: readonly TokenScope[];
  /** The path the token reaches within, or null for everywhere the character reaches. */
  extent: string | null;
  issuedAt: number;
  expiresAt: number;
  lastUsedAt: number | null;
  revokedAt: number | null;
}

/** Month names for a real date. */
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

/** A count and its unit, singular or plural. */
function counted(n: number, unit: string): string {
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
}

export class AccessToken {
  constructor(
    private readonly id: string,
    private readonly record: AccessTokenRecord,
  ) {}

  /**
   * When this value was seen revoked, or null — set by {@link markRevoked}
   * on the live value the token logic holds, so every mark made from it
   * refuses at once (cms D9). Not the record's `revokedAt`: the record is
   * read afresh at every door; this is what a mark closed over sees.
   */
  private revokedSeenAt: number | null = null;

  /** The token's id: the sha256 hex of its secret, and its document's leaf. */
  public getId(): string {
    return this.id;
  }

  public getName(): string {
    return this.record.name;
  }

  public getScopes(): readonly TokenScope[] {
    return this.record.scopes;
  }

  public getExtent(): string | null {
    return this.record.extent;
  }

  public getExpiresAt(): number {
    return this.record.expiresAt;
  }

  public getLastUsedAt(): number | null {
    return this.record.lastUsedAt;
  }

  public getPlayerId(): string {
    return this.record.playerId;
  }

  public getUserId(): string {
    return this.record.userId;
  }

  public isRevoked(): boolean {
    return this.record.revokedAt !== null || this.revokedSeenAt !== null;
  }

  /**
   * ⭐ Mark this live value revoked (cms D9): the token logic calls it on
   * revoke, so a mark made from this value — riding work the token began —
   * is refused at its next gated call, with no store read.
   */
  public markRevoked(at: number): void {
    this.revokedSeenAt ??= at;
  }

  public isExpired(nowMs: number): boolean {
    return nowMs >= this.record.expiresAt;
  }

  /** Does the token allow `scope`? */
  public allows(scope: TokenScope): boolean {
    return this.record.scopes.includes(scope);
  }

  /**
   * Does the token reach `path`? Segment-wise: an extent of `/world/lot-7`
   * covers `/world/lot-7` and `/world/lot-7/bench`, never `/world/lot-70`.
   * A token with no extent reaches everything its character does.
   */
  public covers(path: string): boolean {
    if (!this.bounded()) return true;
    const extent = this.record.extent!;
    return path === extent || path.startsWith(`${extent}/`);
  }

  /** Is the token held inside an extent narrower than everywhere? */
  public bounded(): boolean {
    const extent = this.record.extent;
    return extent !== null && extent !== '/';
  }

  /** The mark an act through this token carries (D4). */
  public toMark(): AgentMark {
    return Object.freeze({
      id: this.id,
      token: this.record.name,
      scopes: Object.freeze([...this.record.scopes]),
      extent: this.record.extent,
      allows: (scope: TokenScope) => this.allows(scope),
      covers: (path: string) => this.covers(path),
      bounded: () => this.bounded(),
      refusal: (need: TokenScope | null, path: string | null) => this.refusal(need, path, Date.now()),
    });
  }

  /**
   * ⭐ Why this token may not do `need` at `path`, or null when it may (D5):
   * revoked or expired since it was admitted first (cms D9 — work it began
   * runs on after the door), then the scope (`token-scope-<tree>`), then the
   * extent (`token-extent-path`). `need` null asks the extent alone (a
   * read); `path` null the scope alone (a read at no path, cms D8). Only
   * the token's own bounds — the character's gates run after, and a token
   * adds no trust.
   *
   * @nothing the token's scope and extent allow it: the character's own gates decide.
   */
  public refusal(need: TokenScope | null, path: string | null, nowMs: number): Refusal | null {
    if (this.isRevoked()) return new Refusal('token-revoked', { name: this.getName() });
    if (this.isExpired(nowMs)) return new Refusal('token-expired', { name: this.getName(), date: this.expiryDate() });
    if (need !== null && !this.allows(need)) return new Refusal(TOKEN_SCOPE_REFUSALS[need], {});
    if (path !== null && !this.covers(path)) return new Refusal('token-extent-path', { extent: this.extentWords() });
    return null;
  }

  /**
   * ⭐ Why work this token began stops at its next step (cms D9), or null
   * while it may go on: revoked, or expired — the `Stopped:` rows, the
   * expiry told as the stop line has it (`Dec 30`, UTC). The scope, the
   * account and a ban are asked after, by the admission.
   *
   * @nothing the token is neither revoked nor expired: the work goes on to its other checks.
   */
  public stopRefusal(nowMs: number): Refusal | null {
    if (this.isRevoked()) return new Refusal('token-stopped-revoked', { name: this.getName() });
    if (this.isExpired(nowMs)) {
      const d = new Date(this.record.expiresAt);
      const day = `${MONTHS[d.getUTCMonth()]!.slice(0, 3)} ${d.getUTCDate()}`;
      return new Refusal('token-stopped-expired', { name: this.getName(), date: day });
    }
    return null;
  }

  /* ─────────────────────────── words ─────────────────────────── */

  /** `read, write:content, run`. */
  public scopeWords(): string {
    return this.record.scopes.join(', ');
  }

  /** The extent, or `everywhere`. */
  public extentWords(): string {
    return this.record.extent ?? 'everywhere';
  }

  /** The expiry date, `12 January` (UTC). */
  public expiryDate(): string {
    const d = new Date(this.record.expiresAt);
    return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  }

  /** `until 12 January`, or `expired 2 December` once it has. */
  public expiryWords(nowMs: number): string {
    return `${this.isExpired(nowMs) ? 'expired' : 'until'} ${this.expiryDate()}`;
  }

  /** `last used 3 minutes ago`, or `never used`. */
  public lastUsedWords(nowMs: number): string {
    const at = this.record.lastUsedAt;
    if (at === null) return 'never used';
    const minutes = Math.floor(Math.max(0, nowMs - at) / 60_000);
    if (minutes < 1) return 'last used less than a minute ago';
    if (minutes < 60) return `last used ${counted(minutes, 'minute')} ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 48) return `last used ${counted(hours, 'hour')} ago`;
    return `last used ${counted(Math.floor(hours / 24), 'day')} ago`;
  }
}
