/**
 * AccessTokenApi — **a person's access tokens** (the MCP build, D1): the
 * grants that let their own tools act as their character, never more.
 *
 * Issue one (its secret shown once; only its sha256 is stored, at
 * `/platform/access-tokens/<hex>`), list your own, revoke one by name — and,
 * at the backend's door, admit a raw secret for what a call needs. Who is
 * asking is always derived from the acting context, never a parameter
 * (`CmsApi`'s anti-spoof shape): there is no call that issues, lists or
 * revokes somebody else's token.
 *
 * Every refusal is a `Refusal` worded by its row under `reasons/token/`.
 *
 * This Api is a thin forwarding shell: the logic lives in the hot-reloadable
 * {@link AccessTokenLogic} singleton at `/platform/idea/api/access-token`.
 * Not Rodney's stream tokens (`StreamApi`), which stay the stream's own.
 */

import { fileURLToPath } from 'url';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { SecurityApi } from './security';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import { AccessTokenLogic, type AccessTokenIssueSpec } from '../platform/idea/api/AccessTokenLogic';
import type { AccessToken, TokenScope } from '../lib/identity/AccessToken';
import type { ContinuationClaim } from './execution-context';

export type { AccessTokenIssueSpec } from '../platform/idea/api/AccessTokenLogic';
export type { AgentMark, TokenScope } from '../lib/identity/AccessToken';

const LOGIC_PATH = '/platform/idea/api/access-token';

/**
 * ⚠ The `token` verb's three controllers, and nothing else: issuing,
 * listing and revoking act for whoever is acting, so authored code running
 * in a player's root must not reach them.
 */
const FromTokenVerb = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/platform/idea/cmd/shell/token/TokenIssueController'),
  SecurityPolicies.FromModule('/platform/idea/cmd/shell/token/TokenListController'),
  SecurityPolicies.FromModule('/platform/idea/cmd/shell/token/TokenRevokeController'),
);
/**
 * ⚠ The three deferred re-entry funnels, and nothing else (cms D9): a
 * scheduled callback's root, a world-clock firing (where a coroutine and a
 * `do` script resume), and an engagement's emission and completion. Each
 * asks from the ROOT it opens for the step, whose target is its Api class
 * (`ScheduleApi`, `WorldClockApi`, `SchedulerApi`) — a root only the
 * frame-mutator allowlist may open — or from inside its registry.
 */
const FromDeferredFunnels = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/api/schedule#ScheduleApi'),
  SecurityPolicies.FromModule('/api/worldclock#WorldClockApi'),
  SecurityPolicies.FromModule('/api/scheduler#SchedulerApi'),
  SecurityPolicies.FromTemplate('/platform/idea/registry/WorldClockRegistry'),
  SecurityPolicies.FromTemplate('/platform/idea/registry/SchedulerRegistry'),
);
const LOGIC_CLASS_FILE = fileURLToPath(new URL('../platform/idea/api/AccessTokenLogic', import.meta.url));

/** Resolve the HMR-able AccessTokenLogic singleton (sync). */
function logic(): AccessTokenLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(LOGIC_CLASS_FILE, 'AccessTokenLogic') as typeof AccessTokenLogic | null) ??
        AccessTokenLogic)(),
  );
}

export class AccessTokenApi {
  /**
   * Issue a token for the acting character: `name` unique among their
   * unrevoked tokens, `scopes` from the five words (default `read`), an
   * optional `extent` path, and `expires` as typed — a length of time
   * (`30d`, `2 weeks`, `1y`; default 30 days, at most a year). Returns the secret ONCE, with the token. Refused for
   * a character with no account behind it.
   */
  @CallSecurity(FromTokenVerb)
  static issue(spec: AccessTokenIssueSpec): Promise<{ secret: string; token: AccessToken }> {
    return logic().issue(spec);
  }

  /** The acting character's tokens — expired ones too, never revoked ones, never a secret. */
  @CallSecurity(FromTokenVerb)
  static mine(): Promise<AccessToken[]> {
    return logic().mine();
  }

  /**
   * `token list`'s lines: the acting character's tokens, one padded row
   * each (name, scopes, extent, expiry, last used), or the line that says
   * there are none. Never a secret.
   */
  @CallSecurity(FromTokenVerb)
  static listing(): Promise<string[]> {
    return logic().listing();
  }

  /** Revoke the acting character's token called `name`; it stops working at once. */
  @CallSecurity(FromTokenVerb)
  static revoke(name: string): Promise<AccessToken> {
    return logic().revoke(name);
  }

  /**
   * ⭐ **The one admission** (D2): the token a raw secret names, if it may
   * be used now for `need` — known, unrevoked, unexpired, its account and
   * character still there and not barred, and allowing `need`. Throws the
   * `Refusal` that says why not. Stamps `last used` (at most once a minute).
   * Asked only at the network's edge. `need` null admits any valid token —
   * the socket's sign-in, and a REST write, whose write scope its tree's
   * funnel asks (D5).
   */
  @CallSecurity(SecurityPolicies.NetworkBoundary)
  static admit(secret: string, need: TokenScope | null): Promise<AccessToken> {
    return logic().admit(secret, need);
  }

  /**
   * ⭐ The same admission again, for a connection already signed in on the
   * token whose id is `tokenId` (the MCP build, D6) — its hash, never the
   * secret, which nothing keeps: read afresh, so a token revoked
   * or expired since — or whose account or character has since been
   * barred — is refused at the next command. Asked only at the network's
   * edge, as {@link admit} is.
   */
  @CallSecurity(SecurityPolicies.NetworkBoundary)
  static readmit(tokenId: string, need: TokenScope | null): Promise<AccessToken> {
    return logic().readmit(tokenId, need);
  }

  /**
   * ⭐ May work a token began take its next deferred step (cms D9)? Asked
   * by the three deferred funnels before a continuation whose claim
   * carries an agent runs: the token is read afresh and asked only that
   * it still stands — no scope, since a token is never re-scoped and the
   * work was admitted under its door's scope. Revoked or expired, the
   * character is told the `Stopped:` line and the answer is false; barred
   * or its account gone, false with no new line. A claim with no agent answers true without a
   * read. Not {@link readmit} under a new name: it takes a continuation,
   * answers a boolean and tells the character why the work stopped.
   */
  @CallSecurity(FromDeferredFunnels)
  static continues(claim: ContinuationClaim): Promise<boolean> {
    return logic().continues(claim);
  }
}

SecurityApi.decorateApiClass(AccessTokenApi);
