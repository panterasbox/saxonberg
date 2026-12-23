/**
 * @internal — the logic singleton behind `AccessTokenApi` (the MCP build,
 * D1, D9). Registers at `/platform/idea/api/access-token`; methods admit
 * only the `AccessTokenApi` face. Extends `ApiLogic`, so it is itself
 * residency-exempt.
 *
 * A person's access tokens: issue one (its secret shown once, only its
 * sha256 stored), list their own, revoke one by name, and — at the door —
 * admit a raw secret for a need. Who is asking is always DERIVED from the
 * acting context, never a parameter, so "issue a token for somebody else"
 * is not a call that can be written. Every refusal is a `Refusal` whose
 * reason row (`reasons/token/`) words it.
 *
 * ⚠ The secret is never kept: it is returned once from `issue` and never
 * logged, never in a refusal's facts and never in an error message.
 */

import { createHash, randomBytes } from 'node:crypto';
import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { ExecutionContextApi } from '../../../api/execution-context';
import { DocumentApi } from '../../../api/document';
import { ModerationApi } from '../../../api/moderation';
import { PlayerApi } from '../../../api/player';
import { ConnectionApi } from '../../../api/connection';
import { CompactApi } from '../../../api/compact';
import { GrammarApi } from '../../../api/grammar';
import { CommandApi } from '../../../api/command';
import { MessageApi } from '../../../api/message';
import type { ContinuationClaim } from '../../../api/execution-context';
import { Refusal } from '../../../lib/errors';
import { Stuff } from '../../../lib/stuff/Stuff';
import { User } from '../../../lib/identity/User';
import type { StoredDocument } from '../../../lib/document/StoredDocument';
import {
  AccessToken,
  TOKEN_SCOPES,
  TOKEN_SCOPE_REFUSALS,
  type AccessTokenRecord,
  type AgentMark,
  type TokenScope,
} from '../../../lib/identity/AccessToken';

const AccessTokenApiCallers = SecurityPolicies.FromModule('/api/access-token#AccessTokenApi');

/** The branch the tokens are filed under (the transport pins it too). */
const ACCESS_TOKENS_BRANCH = '/platform/access-tokens';

/** The kind a token is filed as. */
const ACCESS_TOKEN_KIND = 'access-token';

/** What every secret begins with, so a person (and a scanner) can tell one. */
const SECRET_PREFIX = 'sbg_';

/** The seat that alone may issue the `illustrate` scope (images D15, D16). */
const PRIME_MINISTER = 'prime-minister';

/** A day, in real seconds. */
const DAY_S = 86_400;

/** How long a token lasts when `--expires` is not given: 30 real days. */
const DEFAULT_EXPIRY_S = 30 * DAY_S;

/** The longest a token may last: a year. */
const MAX_EXPIRY_S = 365 * DAY_S;

/** The gap between the columns of `token list`. */
const LIST_GAP = '   ';

/** `last used` is stamped at most once a minute per token (D9). */
const LAST_USED_GRAIN_MS = 60_000;

/** sha256 hex of a raw secret — what is stored and looked up. */
function hashSecret(raw: string): string {
  return createHash('sha256').update(raw, 'utf8').digest('hex');
}

/** A string, or null. */
function str(v: unknown): string | null {
  return typeof v === 'string' && v !== '' ? v : null;
}

/** A finite number, or null. */
function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/** The token over one filed document, or null for a document that is not one. */
function tokenOf(doc: StoredDocument | null): AccessToken | null {
  if (doc === null || doc.getKind() !== ACCESS_TOKEN_KIND) return null;
  const id = doc.getPath().slice(ACCESS_TOKENS_BRANCH.length + 1);
  const d = doc.getData();
  const playerId = str(d.playerId);
  const userId = str(d.userId);
  const name = str(d.name);
  const issuedAt = num(d.issuedAt);
  const expiresAt = num(d.expiresAt);
  if (playerId === null || userId === null || name === null || issuedAt === null || expiresAt === null) return null;
  const scopes = (Array.isArray(d.scopes) ? d.scopes : []).filter((s): s is TokenScope =>
    (TOKEN_SCOPES as readonly unknown[]).includes(s),
  );
  const record: AccessTokenRecord = {
    playerId,
    userId,
    name,
    scopes,
    extent: str(d.extent),
    issuedAt,
    expiresAt,
    lastUsedAt: num(d.lastUsedAt),
    revokedAt: num(d.revokedAt),
  };
  return new AccessToken(id, record);
}

/** Who is asking: a character with an account behind it. */
interface Holder {
  playerId: string;
  userId: string;
}

/** What `issue` is asked for — the verb's arguments, unparsed scopes and all. */
export interface AccessTokenIssueSpec {
  name: string;
  /** The scope words as typed, or null for the default (`read`). */
  scopes: readonly string[] | null;
  /** The path the token reaches within, or null for everywhere. */
  extent: string | null;
  /** How long it lasts, as typed (`30d`, `2 weeks`, `1y`), or null for the default (30 days). */
  expires: string | null;
}

@Unshadowable
export class AccessTokenLogic extends ApiLogic {
  /** When each token's `last used` was last written (D9) — a cache, never state. */
  private lastStamped: Map<string, number> = new Map();

  /**
   * ⭐ The live value of each token admitted since this singleton stood
   * (cms D9): every admission of one id answers the same value, so every
   * mark made from it — riding work the token began — sees `revoke` mark
   * it. An optimization for work with no deferred step (a detached async
   * body): `continues` reads the store at every step regardless. A
   * re-found singleton starts empty, and marks made before keep the value
   * they closed over (access-tokens.md § Work a token began).
   */
  private live: Map<string, AccessToken> = new Map();
  /** The work already told its `Stopped:` line (cms D9) — one line per mark. */
  private toldStop: WeakSet<AgentMark> = new WeakSet();

  /** See {@link AccessTokenApi.issue}. */
  @CallSecurity(AccessTokenApiCallers)
  public async issue(spec: AccessTokenIssueSpec): Promise<{ secret: string; token: AccessToken }> {
    // ⭐ A token never issues a token (D2) — the backstop behind the verb's
    // own refusal, for any caller that is not the verb.
    if (ExecutionContextApi.getActingAgent() !== null) {
      throw new Refusal('agent-refused', { verb: 'token' });
    }
    const expiresInS = this.expiryOf(spec.expires);
    const holder = this.holder();
    const name = spec.name.trim();
    const scopes = this.scopesOf(spec.scopes);
    // ⭐ The `illustrate` scope is the Prime Minister's seat's to issue
    // (images D15). Asked of the seat, not the character — and asked again
    // at every commission and approval (D16): a token keeps the scope after
    // its holder leaves the seat, and is refused at the act.
    if (scopes.includes('illustrate') && !(await CompactApi.holdsOffice(this.actingStuff(), PRIME_MINISTER))) {
      throw new Refusal('token-scope-seat', {});
    }
    // ⭐ An unrevoked token keeps its name, expired or not — it is still on
    // the list until it is revoked (G4).
    if ((await this.held(holder)).some((t) => t.getName() === name)) {
      throw new Refusal('token-name-taken', { name });
    }
    const extent = this.extentOf(spec.extent);
    const secret = SECRET_PREFIX + randomBytes(32).toString('base64url');
    const hash = hashSecret(secret);
    const issuedAt = Date.now();
    const record: AccessTokenRecord = {
      playerId: holder.playerId,
      userId: holder.userId,
      name,
      scopes,
      extent,
      issuedAt,
      expiresAt: issuedAt + expiresInS * 1000,
      lastUsedAt: null,
      revokedAt: null,
    };
    await DocumentApi.fileAccessToken(hash, record);
    return { secret, token: new AccessToken(hash, record) };
  }

  /** See {@link AccessTokenApi.mine}. */
  @CallSecurity(AccessTokenApiCallers)
  public async mine(): Promise<AccessToken[]> {
    return this.held(this.holder());
  }

  /** See {@link AccessTokenApi.revoke}. */
  @CallSecurity(AccessTokenApiCallers)
  public async revoke(name: string): Promise<AccessToken> {
    const holder = this.holder();
    const wanted = name.trim();
    const token = (await this.held(holder)).find((t) => t.getName() === wanted);
    if (token === undefined) throw new Refusal('token-not-held', { name: wanted });
    const at = Date.now();
    await DocumentApi.stampAccessToken(token.getId(), { field: 'revokedAt', at });
    this.lastStamped.delete(token.getId());
    // ⭐ Every mark made from the live value refuses from now on (cms D9).
    this.live.get(token.getId())?.markRevoked(at);
    this.live.delete(token.getId());
    // ⭐ It stops working NOW (D7): its open game connections close — a live
    // socket would still read what its body perceives. Each close is a
    // deliberate leave, so a body only the token held leaves the world.
    ConnectionApi.endTokenSessions(token.getId());
    return token;
  }

  /** See {@link AccessTokenApi.admit}. */
  @CallSecurity(AccessTokenApiCallers)
  public async admit(secret: string, need: TokenScope | null): Promise<AccessToken> {
    if (!secret.startsWith(SECRET_PREFIX) || secret.length > 256) throw new Refusal('token-unknown', {});
    return this.admitById(hashSecret(secret), need);
  }

  /** See {@link AccessTokenApi.readmit}. */
  @CallSecurity(AccessTokenApiCallers)
  public async readmit(tokenId: string, need: TokenScope | null): Promise<AccessToken> {
    // The id is a document leaf: refuse anything that is not one.
    if (!/^[0-9a-f]{64}$/.test(tokenId)) throw new Refusal('token-unknown', {});
    return this.admitById(tokenId, need);
  }

  /**
   * See {@link AccessTokenApi.continues}. ⭐ Work a token began re-admits at
   * each deferred step (cms D9): read afresh, asking only that the token
   * still STANDS — not revoked, not expired, its account there and not
   * barred. It asks no scope: the work was admitted at its door under the
   * scope that door asked (`run` for a command, `illustrate` for a REST
   * commission, …), and a token is never re-scoped, so that scope still
   * holds while the token does. Demanding `run` here dropped every step of
   * work begun through another door. Refused revoked or expired, the
   * character the work runs as is told why — the `Stopped:` row — and the
   * step does not run; refused for a ban or a gone account, it stops with
   * no new line (ruling 13: the ban was told at the door). A claim with no
   * agent answers true and reads nothing. Never stamps `last used` (P24:
   * it asks; it does not write).
   */
  @CallSecurity(AccessTokenApiCallers)
  public async continues(claim: ContinuationClaim): Promise<boolean> {
    const mark = claim.agent;
    if (mark === null) return true;
    try {
      await this.admitById(mark.id, null, { stamp: false, stopping: true });
      return true;
    } catch (err) {
      if (!(err instanceof Refusal)) throw err;
      const told = err.reason === 'token-stopped-revoked' || err.reason === 'token-stopped-expired';
      // ⭐ Told once per piece of work (the mark one admission made): a `do`
      // script waiting on its own engagement stops at two steps, one line.
      const body = claim.actor.actor;
      if (told && body instanceof Stuff && !this.toldStop.has(mark)) {
        this.toldStop.add(mark);
        const worded = await CommandApi.wordReason(err.reason, err.facts);
        if (worded !== null) MessageApi.scene(body).topic(worded.topic).toSelf(worded.line).send();
      }
      return false;
    }
  }

  /** See {@link AccessTokenApi.listing}. */
  @CallSecurity(AccessTokenApiCallers)
  public async listing(): Promise<string[]> {
    const tokens = await this.held(this.holder());
    if (tokens.length === 0) return ['You have no tokens.'];
    const now = Date.now();
    const rows = tokens.map((t) => [t.getName(), t.scopeWords(), t.extentWords(), t.expiryWords(now), t.lastUsedWords(now)]);
    // Every column but the last (`last used`) is padded to its widest cell.
    const last = rows[0]!.length - 1;
    const widths = rows[0]!.map((_, col) => Math.max(...rows.map((r) => r[col]!.length)));
    return rows.map((r) => `  ${r.map((cell, col) => (col < last ? cell.padEnd(widths[col]!) : cell)).join(LIST_GAP)}`);
  }

  /* ─────────────────────────── internals ─────────────────────────── */

  /**
   * ⭐ The one admission, by the token's id (its document's leaf): read
   * afresh every time, so a revocation or an expiry since the last call
   * is seen at once.
   */
  private async admitById(
    id: string,
    need: TokenScope | null,
    opts: { stamp: boolean; stopping?: boolean } = { stamp: true },
  ): Promise<AccessToken> {
    const read = tokenOf(await DocumentApi.accessTokenAt(id));
    if (read === null) throw new Refusal('token-unknown', {});
    const now = Date.now();
    // At the door the refusal (`token-revoked`, `token-expired`); for work
    // the token began, the `Stopped:` row (cms D9).
    const ended = opts.stopping === true ? read.stopRefusal(now) : read.refusal(null, null, now);
    if (ended !== null) {
      if (read.isRevoked()) this.live.get(id)?.markRevoked(now);
      this.live.delete(id);
      throw ended;
    }
    // ⭐ One live value per id (cms D9): a token is never re-scoped, so the
    // value first admitted answers for every later admission — and every
    // mark made from it sees a revocation.
    const token = this.live.get(id) ?? read;
    this.live.set(id, token);
    // ⭐ Fail closed (D3): the account is gone, or the character is no longer
    // one of its characters — the game no longer knows whom it would admit.
    const user = await User.findById<User>(token.getUserId());
    if (user === null || !user.playerIds.includes(token.getPlayerId())) throw new Refusal('token-unknown', {});
    const barred = await ModerationApi.entryRefusal(`account:${token.getUserId()}`, token.getPlayerId());
    if (barred !== null) throw barred;
    if (need !== null && !token.allows(need)) throw new Refusal(TOKEN_SCOPE_REFUSALS[need], {});
    if (opts.stamp) await this.stampUse(read, now);
    return token;
  }

  /**
   * The acting character, with the account behind it. Anyone else — a
   * guest, an NPC, nobody — holds no tokens.
   */
  private holder(): Holder {
    const actor: unknown = ExecutionContextApi.getActor();
    if (!(actor instanceof Stuff) || !PlayerApi.isAvatarStuff(actor) || actor.getIsGuest()) {
      throw new Refusal('token-no-account', {});
    }
    const user: User | undefined = actor.getUser();
    const playerId: string | null = actor.getPlayerId();
    if (user === undefined || user.anonymous || user._id === undefined || user._id === '' || !playerId) {
      throw new Refusal('token-no-account', {});
    }
    return { playerId, userId: user._id };
  }

  /**
   * Whoever is acting, as the seat check asks it — the acting AUTHOR (the
   * command's giver, or the session a REST boundary named), as the
   * commission and approval ask it (`IllustrationLogic`) — or null (the
   * seat check fails closed on null).
   */
  private actingStuff(): Stuff | null {
    const actor: unknown = ExecutionContextApi.getActingAuthor();
    return actor instanceof Stuff ? actor : null;
  }

  /**
   * The holder's unrevoked tokens, expired ones included: the live ones
   * first, soonest to expire first, then the expired ones.
   */
  private async held(holder: Holder): Promise<AccessToken[]> {
    const now = Date.now();
    return (await DocumentApi.accessTokensOf(holder.playerId))
      .map((doc) => tokenOf(doc))
      .filter((t): t is AccessToken => t !== null && !t.isRevoked() && t.getUserId() === holder.userId)
      .sort(
        (a, b) =>
          Number(a.isExpired(now)) - Number(b.isExpired(now)) ||
          a.getExpiresAt() - b.getExpiresAt() ||
          a.getName().localeCompare(b.getName()),
      );
  }

  /** The scope words, checked against the vocabulary, in its order; `read` when none were given. */
  private scopesOf(words: readonly string[] | null): TokenScope[] {
    if (words === null) return ['read'];
    const asked = new Set<TokenScope>();
    for (const word of words) {
      const scope = TOKEN_SCOPES.find((s) => s === word.trim());
      if (scope === undefined) throw new Refusal('token-scope-unknown', { scope: word.trim() });
      asked.add(scope);
    }
    return TOKEN_SCOPES.filter((s) => asked.has(s));
  }

  /**
   * `--expires` as real seconds — a length of time (`30d`, `2 weeks`,
   * `1y`), 30 days when not given, a year at most.
   */
  private expiryOf(text: string | null): number {
    if (text === null) return DEFAULT_EXPIRY_S;
    const seconds = GrammarApi.parseDuration(text);
    if (seconds === null || seconds <= 0) throw new Refusal('token-expires-unreadable', { text });
    if (seconds > MAX_EXPIRY_S) throw new Refusal('token-expires-max', {});
    return seconds;
  }

  /** An extent as a rooted path with no trailing slash, or null for everywhere. */
  private extentOf(extent: string | null): string | null {
    if (extent === null) return null;
    const bare = extent.trim().replace(/\/+$/, '');
    if (bare === '') return extent.trim() === '' ? null : '/';
    return bare.startsWith('/') ? bare : `/${bare}`;
  }

  /**
   * Write `last used`, at most once a minute per token (D9). The cache
   * keeps only the stamps still inside their minute — an older one throttles
   * nothing (the record's own `lastUsedAt` answers) — so it holds the tokens
   * used in the last minute, never every token ever used.
   */
  private async stampUse(token: AccessToken, now: number): Promise<void> {
    for (const [id, at] of this.lastStamped) {
      if (now - at >= LAST_USED_GRAIN_MS) this.lastStamped.delete(id);
    }
    const last = this.lastStamped.get(token.getId()) ?? token.getLastUsedAt() ?? 0;
    if (now - last < LAST_USED_GRAIN_MS) return;
    this.lastStamped.set(token.getId(), now);
    await DocumentApi.stampAccessToken(token.getId(), { field: 'lastUsedAt', at: now });
  }
}
