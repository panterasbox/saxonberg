/**
 * AccountLink — **one outside account a person has linked to theirs**
 * (account links, standing plan D31): a Google sign-in, a Twitch or Kick
 * channel, a stepped-up YouTube channel, a GitLab identity. One record
 * shape for every provider, one collection (`account_links`), replacing
 * the three per-provider profile collections and the three foreign keys
 * `User` used to carry.
 *
 * ⭐ **The account holds nothing; a link holds its account.** Login
 * resolves `(provider, externalId)` → this row → `User.findById(userId)`,
 * and the rule *two accounts may never claim one outside identity* is the
 * unique index on `(provider, externalId)`. What a link is FOR is its
 * `purposes` (`login`, `broadcast`, `contribution`), copied from the
 * provider's row (`ProviderCatalogue`) when the link is made, and what the
 * rest of the game reads is *this account's links with purpose X*.
 *
 * ⭐ **One grant per link, encrypted at rest.** The OAuth tokens the site
 * issued (`accessToken`, `refreshToken`) run through the
 * `EncryptedStringMarshaller`, and every write goes through this Document
 * — never a raw save — so a plaintext token in the collection is a bug.
 * A link no purpose needs a token for (Google sign-in, GitLab's emails)
 * keeps the token fields empty.
 *
 * ⚠ A re-sign-in never narrows a grant: {@link takeGrant} keeps the stored
 * tokens when the new ones carry fewer scopes (a plain Twitch sign-in asks
 * for the identity scope only, and must not cost a streamer their chat and
 * follower scopes).
 *
 * A Document — plain persisted state, NOT a Stuff.
 */

import { Document } from '../persistence/Document';
import type { FieldMeta } from '../mixin';
import { Collections } from '../persistence/Collections';
import { PersistApi } from '../../api/persist';
import { EncryptedStringMarshaller } from '../../platform/idea/persistence/EncryptedStringMarshaller';

/**
 * The purposes the game reads a link for (account-links-slate § 1). A
 * link's `purposes` are its provider row's words — open — and these are the
 * ones some code asks about.
 */
export type LinkPurpose = 'login' | 'broadcast' | 'contribution';

/** A token set a site issued, as the auth spine hands it over. */
export interface LinkGrant {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  scopes: string[];
}

/**
 * One outside account linked to an account — see the module header.
 *
 * @internal only the auth spine and the logic singletons that read a
 * person's outside accounts reach it — login machinery, never author
 * surface (as `User`).
 */
export class AccountLink extends Document {
  static collectionName = Collections.AccountLinks;

  static fieldMeta: FieldMeta = {
    userId: { persistent: true },
    provider: { persistent: true },
    externalId: { persistent: true },
    handle: { persistent: true },
    displayName: { persistent: true },
    givenName: { persistent: true },
    profileUrl: { persistent: true },
    avatarUrl: { persistent: true },
    emails: { persistent: true },
    channelId: { persistent: true },
    purposes: { persistent: true },
    accessToken: { persistent: true, marshaller: EncryptedStringMarshaller.templatePath },
    refreshToken: { persistent: true, marshaller: EncryptedStringMarshaller.templatePath },
    expiresAt: { persistent: true },
    scopes: { persistent: true },
  };

  /** The account (`users._id`) this link belongs to. */
  userId: string = '';

  /** The provider's key — a `provider` document's leaf (`twitch`, `gitlab`). */
  provider: string = '';

  /** The site's stable id for the outside account; `(provider, externalId)` is unique. */
  externalId: string = '';

  /**
   * The name the site knows the account by, as a person types it: a Twitch
   * login, a Kick channel slug, a GitLab username, a Google email. Stored
   * lower-cased where the site matches without case (Twitch, Kick).
   */
  handle: string = '';

  /** The site's display name. */
  displayName: string = '';

  /** A given name, where the site has one (Google) — the name suggester's seed. */
  givenName: string = '';

  /** The account's page on the site, when known. */
  profileUrl: string = '';

  /** The account's picture on the site, when known (Google's is a portrait's fallback). */
  avatarUrl: string = '';

  /** The site's VERIFIED email addresses — only ones the site vouches for. */
  emails: string[] = [];

  /**
   * The account's own broadcast channel id on the site, where it differs
   * from `externalId` (Kick's broadcaster id); empty otherwise.
   */
  channelId: string = '';

  /** What this link is for, copied from the provider's row when it was made. */
  purposes: string[] = [];

  /** OAuth access token. Plaintext in memory; encrypted at rest. */
  accessToken: string = '';

  /** OAuth refresh token. Plaintext in memory; encrypted at rest. */
  refreshToken: string = '';

  /** Access-token expiry as epoch ms. */
  expiresAt: number = 0;

  /** The OAuth scopes the stored grant carries. */
  scopes: string[] = [];

  /** The link for one outside identity, or null. */
  public static async of(provider: string, externalId: string): Promise<AccountLink | null> {
    if (!provider || !externalId) return null;
    return (await this.find<AccountLink>({ provider, externalId }))[0] ?? null;
  }

  /** Every link an account holds — of one provider, when named. */
  public static async forUser(userId: string, provider?: string): Promise<AccountLink[]> {
    if (!userId) return [];
    return this.find<AccountLink>(provider ? { userId, provider } : { userId });
  }

  /** The links of one provider known by `handle` (lower-cased as stored). */
  public static async byHandle(provider: string, handle: string): Promise<AccountLink[]> {
    const h = handle.trim().toLowerCase();
    if (!provider || !h) return [];
    return this.find<AccountLink>({ provider, handle: h });
  }

  /** The links holding `email` as a verified address — of one provider, when named. */
  public static async byEmail(email: string, provider?: string): Promise<AccountLink[]> {
    const e = email.trim().toLowerCase();
    if (!e) return [];
    return this.find<AccountLink>(provider ? { provider, emails: e } : { emails: e });
  }

  /** Whether this link is for `purpose`. */
  public isFor(purpose: LinkPurpose): boolean {
    return this.purposes.includes(purpose);
  }

  /** Whether the stored grant carries `scope`. */
  public hasScope(scope: string): boolean {
    return this.scopes.includes(scope);
  }

  /**
   * Take a grant the site has just issued — at a sign-in, a link or a
   * re-consent. A grant that carries every scope the stored one does
   * replaces it; a narrower one (a plain sign-in after a streamer's
   * re-consent) is dropped and the stored tokens kept. Does not save.
   */
  public takeGrant(grant: LinkGrant): void {
    const narrower = this.scopes.some((s) => !grant.scopes.includes(s));
    if (narrower && this.refreshToken !== '') return;
    this.accessToken = grant.accessToken;
    this.refreshToken = grant.refreshToken;
    this.expiresAt = grant.expiresAt;
    this.scopes = [...grant.scopes];
  }

  /**
   * Write back a refreshed token set — the token refresh's target. Only the
   * grant's own fields are written (keyed on the link's identity), never
   * the whole row from a possibly stale read; the marshaller re-encrypts
   * the rotated tokens on the way.
   */
  public async applyRefreshedToken(grant: LinkGrant): Promise<void> {
    this.accessToken = grant.accessToken;
    this.refreshToken = grant.refreshToken;
    this.expiresAt = grant.expiresAt;
    this.scopes = [...grant.scopes];
    if (!this._id) {
      await this.save();
      return;
    }
    const write = await this.toBatchWrite({
      key: ['provider', 'externalId'],
      fields: ['accessToken', 'refreshToken', 'expiresAt', 'scopes'],
      insert: false,
    });
    await PersistApi.saveMany(this.getCollectionName(), [write]);
  }

  public toString(): string {
    return `[AccountLink ${this.provider}:${this.handle || this.externalId} (${this._id ?? '(unsaved)'})]`;
  }
}
