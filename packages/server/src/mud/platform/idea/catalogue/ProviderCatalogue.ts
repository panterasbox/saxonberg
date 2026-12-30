/**
 * ProviderCatalogue — the singleton that serves the `provider` documents:
 * every outside site a person may link an account from, one row each at
 * `/platform/providers/<key>` (account links, standing plan D32). What a
 * provider IS: `lib/identity/LinkProvider.ts`.
 *
 * ⭐ WHICH SITES EXIST — and nothing else. Which accounts linked them is
 * `account_links` (`AccountLink`). Read by the auth spine: a link copies
 * its row's purposes, the generic OAuth strategy is configured from a row's
 * `oauth` block, and the account page's list names each site by its row.
 * Loaded on use, through the base class's `ensure` / `all`.
 *
 * @internal login machinery, read by the auth spine only.
 */

import { DocumentCatalogue } from '../../../lib/document/DocumentCatalogue';
import {
  LinkProvider,
  type LinkProviderEmails,
  type LinkProviderOAuth,
} from '../../../lib/identity/LinkProvider';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';

/** Where the provider rows live; the leaf is the provider's key. */
const PROVIDERS = '/platform/providers';

/** A key: a slug, never a path. */
const KEY = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** A required non-empty string field of a block, or a thrown error naming it. */
function text(block: Record<string, unknown>, field: string, where: string): string {
  const v = block[field];
  if (typeof v !== 'string' || v.trim() === '') throw new Error(`${where}: ${field} must be a non-empty string`);
  return v.trim();
}

/** An optional string field, or null. */
function optText(block: Record<string, unknown>, field: string, where: string): string | null {
  if (block[field] === undefined) return null;
  return text(block, field, where);
}

export default class ProviderCatalogue extends DocumentCatalogue<LinkProvider> {
  /** The outside services an account can link, as their documents say; nothing a player types changes them. */
  static boundaryRole: BoundaryRole = 'commons';

  protected readonly kind = 'provider';

  /** The provider keyed `key`, or null for a key no row names. */
  public async byKey(key: string): Promise<LinkProvider | null> {
    const k = (key ?? '').trim();
    if (!KEY.test(k)) return null;
    try {
      return await this.ensure(`${PROVIDERS}/${k}`);
    } catch {
      // @quiet no row at that path is the honest "no such provider"
      return null;
    }
  }

  /** Validate a provider row at `path` (the installer's validator too); throws naming what is wrong. */
  public parse(data: Record<string, unknown>, path: string): LinkProvider {
    const key = path.slice(path.lastIndexOf('/') + 1);
    const where = `provider '${path}'`;
    if (!KEY.test(key)) throw new Error(`${where}: the leaf must be a key (a slug)`);
    const name = text(data, 'name', where);
    const { purposes, oauth } = data;
    if (!Array.isArray(purposes) || purposes.length === 0 || !purposes.every((p) => typeof p === 'string' && KEY.test(p))) {
      throw new Error(`${where}: purposes must list what a link is for (login · broadcast · contribution …)`);
    }
    return new LinkProvider(key, name, purposes as string[], oauth === undefined ? null : this.parseOAuth(oauth, where));
  }

  private parseOAuth(raw: unknown, where: string): LinkProviderOAuth {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(`${where}: oauth must be a map`);
    const o = raw as Record<string, unknown>;
    const at = `${where} oauth`;
    const scope = o.scope;
    if (!Array.isArray(scope) || !scope.every((s) => typeof s === 'string' && s !== '')) {
      throw new Error(`${at}: scope must list the scopes it asks for`);
    }
    let emails: LinkProviderEmails | null = null;
    if (o.emails !== undefined) {
      if (o.emails === null || typeof o.emails !== 'object' || Array.isArray(o.emails)) {
        throw new Error(`${at}: emails must be a map (url, field, verifiedBy)`);
      }
      const e = o.emails as Record<string, unknown>;
      emails = { url: text(e, 'url', `${at} emails`), field: text(e, 'field', `${at} emails`), verifiedBy: text(e, 'verifiedBy', `${at} emails`) };
    }
    return {
      authorize: text(o, 'authorize', at),
      token: text(o, 'token', at),
      userinfo: text(o, 'userinfo', at),
      scope: scope as string[],
      id: text(o, 'id', at),
      handle: text(o, 'handle', at),
      name: optText(o, 'name', at),
      profileUrl: optText(o, 'profileUrl', at),
      avatarUrl: optText(o, 'avatarUrl', at),
      emails,
    };
  }
}
