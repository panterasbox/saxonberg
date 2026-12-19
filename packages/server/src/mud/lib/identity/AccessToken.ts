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
 * and read back by the record. Frozen: the token's name and what it
 * allows — never its id (the hash, the record's path) — so a funnel deep in the stack can answer
 * *may this agent write here* without reading the store again — and it
 * answers with the token's own rules ({@link AccessToken.allows},
 * {@link AccessToken.covers}), so no reader compares scopes or paths.
 */
export interface AgentMark {
  readonly token: string;
  readonly scopes: readonly TokenScope[];
  readonly extent: string | null;
  /** Does the token allow `scope`? */
  allows(scope: TokenScope): boolean;
  /** Does the token reach `path` (segment-wise)? */
  covers(path: string): boolean;
  /** Why the token may not do `need` at `path`, or null when it may. */
  refusal(need: TokenScope | null, path: string): Refusal | null;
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
    return this.record.revokedAt !== null;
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
    const extent = this.record.extent;
    if (extent === null || extent === '/') return true;
    return path === extent || path.startsWith(`${extent}/`);
  }

  /** The mark an act through this token carries (D4). */
  public toMark(): AgentMark {
    return Object.freeze({
      token: this.record.name,
      scopes: Object.freeze([...this.record.scopes]),
      extent: this.record.extent,
      allows: (scope: TokenScope) => this.allows(scope),
      covers: (path: string) => this.covers(path),
      refusal: (need: TokenScope | null, path: string) => this.refusal(need, path),
    });
  }

  /**
   * ⭐ Why this token may not do `need` at `path`, or null when it may (D5):
   * the scope first (`token-scope-<tree>`), then the extent
   * (`token-extent-path`). `need` null asks the extent alone (a read).
   * Only the token's own bounds — the character's gates run after, and a
   * token adds no trust.
   *
   * @nothing the token's scope and extent allow it: the character's own gates decide.
   */
  public refusal(need: TokenScope | null, path: string): Refusal | null {
    if (need !== null && !this.allows(need)) return new Refusal(TOKEN_SCOPE_REFUSALS[need], {});
    if (!this.covers(path)) return new Refusal('token-extent-path', { extent: this.extentWords() });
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
