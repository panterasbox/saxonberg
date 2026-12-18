/**
 * LinkProvider — **an outside site a person may link an account from**,
 * as its `provider` document says (account links, standing plan D32):
 * its name, what a link of it is for, and — for a site that speaks
 * standard OAuth with a userinfo endpoint — the whole configuration the
 * generic strategy needs. Built by `ProviderCatalogue.parse`; accessors
 * only (no setters, no persistence).
 *
 * ⭐ A site whose row carries no {@link LinkProviderOAuth} has bespoke
 * sign-in code (Google, Twitch, Kick) or is a step-up on another site's
 * (YouTube); the row still names it and says what it is for. A new
 * standard-OAuth site is a row and no code (GitLab, the first).
 */

import type { LinkPurpose } from './AccountLink';

/** Where a site lists an account's verified emails, and how to read the answer. */
export interface LinkProviderEmails {
  /** The endpoint, called with the link's own access token. */
  readonly url: string;
  /** The field of each entry that holds the address. */
  readonly field: string;
  /** A field that must be set on an entry for its address to count as verified. */
  readonly verifiedBy: string;
}

/** A standard-OAuth site's configuration — the generic strategy's whole input. */
export interface LinkProviderOAuth {
  readonly authorize: string;
  readonly token: string;
  readonly userinfo: string;
  readonly scope: readonly string[];
  /** The userinfo field holding the site's stable id. */
  readonly id: string;
  /** The userinfo field holding the handle a person types. */
  readonly handle: string;
  readonly name: string | null;
  readonly profileUrl: string | null;
  readonly avatarUrl: string | null;
  readonly emails: LinkProviderEmails | null;
}

export class LinkProvider {
  private readonly _key: string;
  private readonly _name: string;
  private readonly _purposes: readonly string[];
  private readonly _oauth: LinkProviderOAuth | null;

  constructor(key: string, name: string, purposes: readonly string[], oauth: LinkProviderOAuth | null) {
    this._key = key;
    this._name = name;
    this._purposes = purposes;
    this._oauth = oauth;
  }

  /** The provider's key — its document's leaf, and a link's `provider`. */
  public getKey(): string {
    return this._key;
  }

  /** The site's name as a person reads it (`GitLab`). */
  public getName(): string {
    return this._name;
  }

  /**
   * What a link of this site is for. Open words, as a row writes them: the
   * game reads the purposes it has code for (`LinkPurpose`), and a purpose
   * nothing reads yet is carried, not refused.
   */
  public getPurposes(): readonly string[] {
    return this._purposes;
  }

  /** Whether a link of this site is for `purpose`. */
  public isFor(purpose: LinkPurpose): boolean {
    return this._purposes.includes(purpose);
  }

  /** The generic strategy's configuration, or null for a bespoke or step-up site. */
  public getOAuth(): LinkProviderOAuth | null {
    return this._oauth;
  }
}
