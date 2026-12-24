/**
 * AuthRoutes - Authentication route handlers
 *
 * Provides Express routes for OAuth authentication:
 * - /auth/google, /auth/twitch - initiate login OAuth
 * - /auth/{provider}/callback - login callback handlers
 * - /auth/{provider}/link, /link/callback - authenticated linking (the
 *   three sign-in sites, and every generic `provider` row — GitLab)
 * - /auth/{provider}/unlink - authenticated unlinking (POST)
 * - /auth/status - check auth status (and `ageAsked`, front-page D14)
 * - /auth/age - answer the age question for an older account (POST)
 * - /auth/logout - logout user
 */

import type { Express, Request, Response } from 'express';
import passport from 'passport';
import type {
  AuthProvider,
  AuthStatusResponse,
  PassportTwitchProfileWithTokens,
} from '@saxonberg/types';
import type { ProviderProfile } from '../../backend/Application';
import { Backend } from '../../backend/Backend';
import { CmsSession } from '../../backend/CmsSession';
import { AccessApi } from '../../mud/api/access';
import { ConnectionApi } from '../../mud/api/connection';
import { AppApi } from '../../mud/api/app';
import { AppSettingKeys } from '../../mud/lib/config/AppSettings';
import { ExecutionContextApi } from '../../mud/api/execution-context';
import type { Stuff } from '../../mud/lib/stuff/Stuff';
import { AuthMiddleware } from './AuthMiddleware';
import {
  PassportConfig,
  TWITCH_IDENTITY_SCOPE,
  KICK_IDENTITY_SCOPE,
} from './PassportConfig';
import { AccountLink } from '../../mud/lib/identity/AccountLink';
import { User } from '../../mud/lib/identity/User';
import {
  TWITCH_SCOPE_READ_CHAT,
  TWITCH_SCOPE_WRITE_CHAT,
  TWITCH_SCOPE_READ_MODERATED,
  TWITCH_SCOPE_BAN,
  TWITCH_SCOPE_READ_FOLLOWERS,
} from '@saxonberg/types';

/**
 * AuthRoutes - Handles authentication routes.
 */
export class AuthRoutes {
  /**
   * ⭐ The incremental Twitch scopes a signed-in account may ask for, at
   * `/auth/twitch/reauth?scope=` or `/auth/twitch/link?scope=` — every one
   * requested must be on this list. The chat pair (the relay), the two
   * moderation scopes (moderation-go-live D10), and the follower read a
   * streamer grants at Link Twitch (broadcast D10).
   */
  private static readonly TWITCH_EXTRA_SCOPES: ReadonlySet<string> = new Set<string>([
    TWITCH_SCOPE_READ_CHAT,
    TWITCH_SCOPE_WRITE_CHAT,
    TWITCH_SCOPE_READ_MODERATED,
    TWITCH_SCOPE_BAN,
    TWITCH_SCOPE_READ_FOLLOWERS,
  ]);

  /** The scopes a request asked for (space-separated), or null when any is off the list. */
  private static requestedTwitchScopes(req: Request): string[] | null {
    const requested = String(req.query.scope ?? '').split(/\s+/).filter(Boolean);
    return requested.every((s) => AuthRoutes.TWITCH_EXTRA_SCOPES.has(s)) ? requested : null;
  }

  /** The Twitch scopes this user's Twitch link already holds ([] when none or unreadable). */
  private static async grantedTwitchScopes(userId: string): Promise<string[]> {
    try {
      const [link] = await AccountLink.forUser(userId, 'twitch');
      return link?.scopes ?? [];
    } catch (err) {
      console.error('AuthRoutes: Twitch scope preload failed:', err);
      return [];
    }
  }
  /**
   * ⭐ The ONE end of a successful sign-in (stream arrival D2): back to the
   * client with `via=<provider>`, so the client can remember the method
   * that WORKED (it only orders the buttons next time). The client keeps
   * where the visitor was — the carrier, the program, the sound choice — in
   * its own tab storage, which survives the provider's round trip; nothing
   * about it rides the redirect, so there is no return-to to open.
   * `TestAuthRoutes`' `test-return` calls this same method.
   */
  public static finishSignIn(res: Response, provider: 'google' | 'twitch' | 'kick', popup = false): void {
    res.redirect(`${process.env.CLIENT_URL ?? ''}/?auth=success&via=${provider}${popup ? '&popup=1' : ''}`);
  }

  /**
   * ⭐ The start of a sign-in (front-page D13, D16): keep `?over13=1` (the
   * page asked the age question and the answer was 13 or older) and
   * `?popup=1` (the provider opened in a popup) on the session, so the
   * callback can mint a marked account and answer the popup. Only the
   * mark is kept — never a year or a month, never an under-13 answer
   * (that answer never leaves the browser).
   */
  private static beginSignIn(req: Request, _res: Response, next: () => void): void {
    req.session.signIn = { over13: req.query.over13 === '1', popup: req.query.popup === '1' };
    next();
  }

  /**
   * ⭐ The callback of a sign-in, one for the three sites: the strategy's
   * verify mints (or finds) the account; a sign-in that would mint one with
   * no answer to the age question comes back `?auth=age` (nothing was
   * kept), any other failure `?auth=failure`, a success the shared
   * {@link finishSignIn}. A popup's flag rides every answer.
   */
  private static callback(provider: 'google' | 'twitch' | 'kick') {
    return (req: Request, res: Response, next: (err?: unknown) => void): void => {
      // Read before the log-in: passport regenerates the session on it.
      const popup = req.session.signIn?.popup === true;
      const tail = popup ? '&popup=1' : '';
      passport.authenticate(provider, (err: unknown, user: Express.User | false, info?: { message?: string }) => {
        // The verify has read the mark; the start is spent either way.
        delete req.session.signIn;
        if (err) {
          next(err);
          return;
        }
        if (!user) {
          const why = info?.message === Backend.AGE_UNASKED ? 'age' : 'failure';
          res.redirect(`${process.env.CLIENT_URL ?? ''}/?auth=${why}${tail}`);
          return;
        }
        req.logIn(user, (loginErr) => {
          if (loginErr) {
            next(loginErr);
            return;
          }
          console.info(`AuthRoutes: ${provider} sign-in callback success`);
          AuthRoutes.finishSignIn(res, provider, popup);
        });
      })(req, res, next);
    };
  }

  /**
   * Setup authentication routes on Express app.
   *
   * @param app - Express application
   */
  public static setup(app: Express): void {
    // Initiate Google OAuth flow
    app.get(
      '/auth/google',
      AuthRoutes.requireConfigured('google', 'auth'),
      AuthRoutes.beginSignIn,
      passport.authenticate('google', {
        scope: ['profile', 'email'],
      })
    );

    // Google OAuth callback
    app.get(
      '/auth/google/callback',
      AuthRoutes.requireConfigured('google', 'auth'),
      AuthRoutes.callback('google')
    );

    // Initiate Twitch OAuth flow (minimal identity scope; no chat scopes)
    app.get(
      '/auth/twitch',
      AuthRoutes.requireConfigured('twitch', 'auth'),
      AuthRoutes.beginSignIn,
      passport.authenticate('twitch', {
        scope: TWITCH_IDENTITY_SCOPE,
      })
    );

    // Twitch OAuth callback
    app.get(
      '/auth/twitch/callback',
      AuthRoutes.requireConfigured('twitch', 'auth'),
      AuthRoutes.callback('twitch')
    );

    // Initiate Kick OAuth flow (minimal identity scope; PKCE via the
    // strategy). Skip-if-absent tolerance rides the strategy: when
    // KICK_* env is unset the strategy isn't registered and this route
    // 500s only if actually hit.
    app.get(
      '/auth/kick',
      AuthRoutes.requireConfigured('kick', 'auth'),
      AuthRoutes.beginSignIn,
      passport.authenticate('kick', {
        scope: KICK_IDENTITY_SCOPE,
      })
    );

    // Kick OAuth callback
    app.get(
      '/auth/kick/callback',
      AuthRoutes.requireConfigured('kick', 'auth'),
      AuthRoutes.callback('kick')
    );

    // ---- Linking (authenticated OAuth round-trips) ------------------

    AuthRoutes.setupLinkRoutes(app, 'google', 'google-link');
    AuthRoutes.setupLinkRoutes(app, 'twitch', 'twitch-link');
    AuthRoutes.setupLinkRoutes(app, 'kick', 'kick-link');
    AuthRoutes.setupYoutubeStepUp(app);
    // ⭐ Every other site is a row (D32) — after the three, so theirs win.
    AuthRoutes.setupGenericLinkRoutes(app);

    // ---- Re-auth (authenticated; broaden Twitch chat scopes) --------

    AuthRoutes.setupTwitchReauthRoutes(app);

    // ---- Unlinking (authenticated POST, no OAuth) -------------------

    AuthRoutes.setupUnlinkRoute(app);

    // Check authentication status
    app.get('/auth/status', async (req: Request, res: Response) => {
      const response: AuthStatusResponse = {
        isAuthenticated: req.isAuthenticated(),
        // Which providers this server registered (env-gated) — drives
        // start-screen button enablement; routes guard independently.
        providers: PassportConfig.configuredProviders(),
      };

      // ⭐ Two facts the front door renders instead of static copy.
      // Both are best-effort: this endpoint is the unauthenticated
      // front door, and it must paint even if the world is still
      // booting or a setting cannot be read.
      try {
        response.online = ConnectionApi.getConnectionCount();
      } catch {
        /* world not up — omit rather than claim zero */
      }
      try {
        // ⭐ What is true of this box: the reset policy only
        // while the wipe is ARMED — the warden's own *armed together or not
        // at all* — and otherwise that what members own is kept. Disarming
        // the wipe (`config world.reset.mode off`) changes the sentence in
        // the same act. ⚠ Neither is sent if the settings cannot be read:
        // the client then says nothing, never a reassuring default.
        const armed = AppApi.setting(AppSettingKeys.worldResetMode) === 'enforce';
        const policy = AppApi.setting(AppSettingKeys.worldResetPolicy);
        // (Armed with no policy the warden refuses to arm: kept.)
        if (armed && policy) response.resetPolicy = policy;
        else response.kept = true;
      } catch {
        /* same */
      }
      try {
        // The running build (live-ops): absent when there is none to name.
        const v = AppApi.version();
        if (v.isKnown()) {
          response.build = v.toStreamBuild() ?? undefined;
          // The Friday release's tag for this build (`deploy/tag-release.sh` reads it).
          response.tag = v.tag();
        }
      } catch {
        /* same */
      }

      if (req.isAuthenticated() && req.user) {
        const user = req.user as { id: string };
        response.user = {
          id: user.id,
          email: '',
          displayName: '',
        };

        // Non-authoritative wizard-tier hint so the client can hide
        // the CMS launcher. Resolves the session's loaded Avatar through
        // the same bridge the REST CMS routes use; null avatar → false.
        // Gates remain server-side (this flag is UX only).
        try {
          response.isWizard = await CmsSession.runAsSessionPlayer(
            req,
            'auth.status.isWizard',
            // Derive the avatar from context (the bridge stamps it) — the
            // same context-only channel the CMS gates use; no passed actor.
            () =>
              AccessApi.isWizard(
                ExecutionContextApi.getActingAuthor() as Stuff | null
              )
          );
        } catch (err) {
          console.error('AuthRoutes: isWizard resolution failed:', err);
          response.isWizard = false;
        }

        // ⭐ The age mark (front-page D14): an account made before the
        // question is asked once before character select. Never a guest's.
        if (!user.id.startsWith(User.ANONYMOUS_PREFIX)) {
          try {
            response.ageAsked = await Backend.get().ageAskedOf(user.id);
          } catch (err) {
            console.error('AuthRoutes: the age mark could not be read:', err);
          }
        }

        // ⭐ The account's own links, one list for the account page (D33).
        try {
          response.links = await Backend.get().accountLinksOf(user.id);
        } catch (err) {
          console.error('AuthRoutes: account links could not be read:', err);
        }
      }

      res.json(response);
    });

    // ⭐ The age question, answered by a signed-in account made before it
    // existed (front-page D14). `{}` marks the account 13 or older; `{ under:
    // true }` closes it, keeps nothing and ends the session. A guest has no
    // account — its answer stays in the browser.
    app.post('/auth/age', AuthMiddleware.requireAuthApi, async (req: Request, res: Response) => {
      const user = req.user as { id: string };
      if (user.id.startsWith(User.ANONYMOUS_PREFIX)) {
        res.status(400).json({ error: 'a guest has no account to mark' });
        return;
      }
      const under = (req.body as { under?: unknown } | undefined)?.under === true;
      try {
        const answer = await Backend.get().answerAge(user.id, under);
        if (answer === 'marked') {
          res.json({ ageAsked: true });
          return;
        }
        // Closed (or already gone): the session ends with the account.
        req.logout((logoutErr) => {
          if (logoutErr) console.error('AuthRoutes: logout after closing failed:', logoutErr);
          req.session.destroy(() => res.json({ closed: true }));
        });
      } catch (err) {
        console.error('AuthRoutes: the age answer could not be recorded:', err);
        res.status(500).json({ error: 'the answer could not be recorded' });
      }
    });

    // Logout
    app.post('/auth/logout', (req: Request, res: Response) => {
      req.logout((err) => {
        if (err) {
          console.error('AuthRoutes: Error during logout:', err);
          res.status(500).json({ error: 'Logout failed' });
          return;
        }

        // Destroy session
        req.session.destroy((err) => {
          if (err) {
            console.error('AuthRoutes: Error destroying session:', err);
          }

          res.json({ success: true });
        });
      });
    });

    console.info('AuthRoutes: Routes configured');
  }

  /**
   * Guard an OAuth route against an UNCONFIGURED provider: when the env
   * gate skipped strategy registration, redirect back to the client with
   * a result code instead of letting passport throw "Unknown
   * authentication strategy" (a 500). UX-level — configured-provider
   * authorization is untouched.
   */
  private static requireConfigured(
    provider: AuthProvider,
    resultParam: 'auth' | 'link'
  ) {
    return (req: Request, res: Response, next: () => void): void => {
      if (PassportConfig.configuredProviders().includes(provider)) {
        next();
        return;
      }
      console.warn(
        `AuthRoutes: /${resultParam} hit for unconfigured provider ` +
          `'${provider}' — redirecting (strategy not registered)`
      );
      res.redirect(
        `${process.env.CLIENT_URL}/?${resultParam}=unavailable`
      );
    };
  }

  /**
   * Wire `/auth/{provider}/link` + `/link/callback` for one provider.
   * Both are authenticated (the session must already be a real user).
   * The link strategy's verify callback authenticates the OAuth profile
   * but does NOT mint a session (`session: false`); the callback handler
   * reads the resolved profile and binds it to the *current* user via
   * `Backend.handleProviderLink`, redirecting with a result-coded query
   * param.
   */
  private static setupLinkRoutes(
    app: Express,
    provider: AuthProvider,
    strategyName: string
  ): void {
    const scopeFor: Record<AuthProvider, string[]> = {
      google: ['profile', 'email'],
      twitch: TWITCH_IDENTITY_SCOPE,
      kick: KICK_IDENTITY_SCOPE,
    };
    // ⭐ Twitch's link takes an optional `scope` (broadcast D10): a
    // streamer's Link Twitch asks for the follower read too. Checked
    // against the reauth allowlist; additive over what the account's
    // profile already holds, since Twitch grants exactly the set asked —
    // and a link by an already-linked user writes the broadened token back
    // through `handleProviderLink`'s upsert (`already-linked`).
    const initiate = (req: Request, res: Response, next: (err?: unknown) => void): void => {
      if (provider !== 'twitch' || req.query.scope === undefined) {
        passport.authenticate(strategyName, { scope: scopeFor[provider], session: false })(req, res, next);
        return;
      }
      const requested = AuthRoutes.requestedTwitchScopes(req);
      if (requested === null) {
        res.redirect(`${process.env.CLIENT_URL}/?link=failure`);
        return;
      }
      const userId = (req.user as { id: string }).id;
      void AuthRoutes.grantedTwitchScopes(userId).then((granted) => {
        const scope = Array.from(new Set([...scopeFor.twitch, ...granted, ...requested]));
        passport.authenticate(strategyName, { scope, session: false })(req, res, next);
      });
    };

    app.get(
      `/auth/${provider}/link`,
      AuthRoutes.requireConfigured(provider, 'link'),
      AuthMiddleware.requireAuth,
      initiate
    );

    app.get(
      `/auth/${provider}/link/callback`,
      AuthRoutes.requireConfigured(provider, 'link'),
      AuthMiddleware.requireAuth,
      // `session: false` so the link OAuth does not replace the current
      // session principal; the resolved profile lands on `req.user`.
      passport.authenticate(strategyName, {
        session: false,
        failureRedirect: `${process.env.CLIENT_URL}/?link=failure`,
      }),
      (req: Request, res: Response) => {
        AuthRoutes.bindLink(provider, req, res);
      }
    );
  }

  /**
   * ⭐ Wire `/auth/:provider/link` + `/link/callback` for every GENERIC site
   * — a `provider` row with an `oauth` block whose `<key>-link` strategy
   * registered (account links, standing plan D32; GitLab the first). The
   * same authenticated round trip and result codes as the three sign-in
   * sites' links; a site with no registered strategy redirects
   * `?link=unavailable`.
   */
  private static setupGenericLinkRoutes(app: Express): void {
    const linkable = (req: Request, res: Response, next: () => void): void => {
      if (PassportConfig.isLinkable(String(req.params.provider ?? ''))) {
        next();
        return;
      }
      res.redirect(`${process.env.CLIENT_URL}/?link=unavailable`);
    };
    app.get('/auth/:provider/link', linkable, AuthMiddleware.requireAuth, (req: Request, res: Response, next: (err?: unknown) => void) => {
      passport.authenticate(`${String(req.params.provider)}-link`, { session: false })(req, res, next);
    });
    app.get(
      '/auth/:provider/link/callback',
      linkable,
      AuthMiddleware.requireAuth,
      (req: Request, res: Response, next: (err?: unknown) => void) => {
        passport.authenticate(`${String(req.params.provider)}-link`, {
          session: false,
          failureRedirect: `${process.env.CLIENT_URL}/?link=failure`,
        })(req, res, next);
      },
      (req: Request, res: Response) => {
        AuthRoutes.bindLink(String(req.params.provider), req, res);
      }
    );
  }

  /**
   * The end of every link round trip: bind the resolved outside account to
   * the CURRENT user through `Backend.handleProviderLink`, then redirect
   * with `?link=success|already|collision|failure`.
   */
  private static bindLink(provider: string, req: Request, res: Response): void {
    const session = req.session as unknown as {
      passport?: { user?: { id?: string } };
    };
    const userId = session.passport?.user?.id;
    const profile = req.user as ProviderProfile | undefined;
    if (!userId || !profile) {
      res.redirect(`${process.env.CLIENT_URL}/?link=failure`);
      return;
    }
    Backend.get().handleProviderLink(provider, userId, profile, (error, result) => {
      if (error || !result) {
        console.error('AuthRoutes: link error:', error);
        res.redirect(`${process.env.CLIENT_URL}/?link=failure`);
        return;
      }
      const code =
        result.status === 'linked'
          ? 'success'
          : result.status === 'already-linked'
            ? 'already'
            : 'collision';
      res.redirect(`${process.env.CLIENT_URL}/?link=${code}`);
    });
  }

  /**
   * ⭐ Wire the YouTube step-up (broadcast-ready D12):
   * `GET /auth/google/youtube` and its callback. Both authenticated. Asks
   * Google for `youtube.readonly` with an offline refresh token and a
   * fresh consent screen, on the CURRENT user's linked Google identity
   * (`session: false` — the session principal never changes); the
   * callback stores the token as the account's YouTube link. Redirects
   * with `?youtube=success|not-linked|no-token|no-channel|failure`.
   */
  private static setupYoutubeStepUp(app: Express): void {
    app.get(
      '/auth/google/youtube',
      AuthRoutes.requireConfigured('google', 'link'),
      AuthMiddleware.requireAuth,
      passport.authenticate('google-youtube', {
        scope: ['profile', 'https://www.googleapis.com/auth/youtube.readonly'],
        accessType: 'offline',
        prompt: 'consent',
        session: false,
      } as passport.AuthenticateOptions)
    );

    app.get(
      '/auth/google/youtube/callback',
      AuthRoutes.requireConfigured('google', 'link'),
      AuthMiddleware.requireAuth,
      passport.authenticate('google-youtube', {
        session: false,
        failureRedirect: `${process.env.CLIENT_URL}/?youtube=failure`,
      }),
      (req: Request, res: Response) => {
        const session = req.session as unknown as {
          passport?: { user?: { id?: string } };
        };
        const userId = session.passport?.user?.id;
        const grant = req.user as { googleId?: string; refreshToken?: string } | undefined;
        if (!userId || !grant?.googleId) {
          res.redirect(`${process.env.CLIENT_URL}/?youtube=failure`);
          return;
        }
        void Backend.get()
          .handleYoutubeStepUp(userId, grant.googleId, grant.refreshToken ?? '')
          .then((result) => res.redirect(`${process.env.CLIENT_URL}/?youtube=${result}`))
          .catch((err: unknown) => {
            console.error('AuthRoutes: youtube step-up error:', err);
            res.redirect(`${process.env.CLIENT_URL}/?youtube=failure`);
          });
      }
    );
  }

  /**
   * Wire the Twitch chat-scope re-consent flow:
   * `GET /auth/twitch/reauth?scope=<allowed>` and its callback. Both
   * authenticated. The initiate handler builds an **incremental** scope
   * set (identity + already-granted + the requested chat scope) so Twitch
   * doesn't drop existing grants, and forces a fresh consent screen (via
   * the strategy's `force_verify`). The callback writes the broadened
   * token back to the user's existing Twitch link through the same
   * `handleProviderLink` upsert the link flow uses — for a same-user
   * re-consent the result is `already-linked`, which is success here.
   */
  private static setupTwitchReauthRoutes(app: Express): void {
    // ⭐ The two moderation scopes join (moderation-go-live D10): a seat
    // holder who is one of the owner's Twitch mods grants them so the game
    // can ask Twitch whether they moderate a channel and enter a timeout or
    // ban under their own name. Several may be asked at once, space-
    // separated (`?scope=a+b`); every one must be on the allowlist
    // (`TWITCH_EXTRA_SCOPES`, which the link route shares).
    app.get(
      '/auth/twitch/reauth',
      AuthMiddleware.requireAuth,
      (req: Request, res: Response, next: (err?: unknown) => void) => {
        const requested = AuthRoutes.requestedTwitchScopes(req);
        if (requested === null || requested.length === 0) {
          res.redirect(`${process.env.CLIENT_URL}/?reauth=invalid`);
          return;
        }
        const userId = (req.user as { id: string }).id;
        // Load the already-granted scopes so the re-consent is additive,
        // not a replace (Twitch grants exactly the requested set).
        void AuthRoutes.grantedTwitchScopes(userId).then((granted) => {
          const scope = Array.from(
            new Set([...TWITCH_IDENTITY_SCOPE, ...granted, ...requested])
          );
          passport.authenticate('twitch-reauth', {
            scope,
            session: false,
          })(req, res, next);
        });
      }
    );

    app.get(
      '/auth/twitch/reauth/callback',
      AuthMiddleware.requireAuth,
      passport.authenticate('twitch-reauth', {
        session: false,
        failureRedirect: `${process.env.CLIENT_URL}/?reauth=failure`,
      }),
      (req: Request, res: Response) => {
        const session = req.session as unknown as {
          passport?: { user?: { id?: string } };
        };
        const userId = session.passport?.user?.id;
        const profile = req.user as PassportTwitchProfileWithTokens | undefined;
        if (!userId || !profile) {
          res.redirect(`${process.env.CLIENT_URL}/?reauth=failure`);
          return;
        }
        Backend.get().handleProviderLink(
          'twitch',
          userId,
          profile,
          (error, result) => {
            if (error || !result) {
              console.error('AuthRoutes: reauth error:', error);
              res.redirect(`${process.env.CLIENT_URL}/?reauth=failure`);
              return;
            }
            // linked / already-linked both mean the broadened token was
            // written back; only a cross-user collision is a real failure.
            const code = result.status === 'collision' ? 'collision' : 'success';
            res.redirect(`${process.env.CLIENT_URL}/?reauth=${code}`);
          }
        );
      }
    );
  }

  /**
   * Wire `POST /auth/{provider}/unlink` for every provider an account can
   * hold a link to — the bespoke three and every row (gitlab, youtube, …),
   * by the link's own provider name, so a site no longer configured can
   * still be let go. Behind `requireAuthApi` (JSON 401 if
   * unauthenticated). Deletes the account's link to that provider (its
   * tokens with it); a provider it holds no link to is `not-linked`.
   * `only-provider` (the account's last way to sign in) returns 409 with
   * the invariant message; the others return 200.
   */
  private static setupUnlinkRoute(app: Express): void {
    app.post(
      '/auth/:provider/unlink',
      AuthMiddleware.requireAuthApi,
      (req: Request, res: Response) => {
        const provider = String(req.params.provider ?? '');
        if (!/^[a-z][a-z0-9-]{0,31}$/.test(provider)) {
          res.status(404).json({ error: 'No such provider' });
          return;
        }
        const userId = (req.user as { id: string }).id;
        Backend.get().handleProviderUnlink(
          provider,
          userId,
          (error, result) => {
            if (error || !result) {
              console.error('AuthRoutes: unlink error:', error);
              res.status(500).json({ error: 'Unlink failed' });
              return;
            }
            if (result.status === 'only-provider') {
              res
                .status(409)
                .json({ status: result.status, message: result.message });
              return;
            }
            res.status(200).json({ status: result.status });
          }
        );
      }
    );
  }
}
