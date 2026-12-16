/**
 * AuthMiddleware - Authentication middleware utilities
 *
 * Provides middleware for checking authentication status.
 */

import type { Request, Response, NextFunction } from 'express';
import type { CmsErrorBody } from '@saxonberg/types';
import { Backend } from '../../backend/Backend';
import { Refusal } from '../../mud/lib/errors';
import type { AccessToken } from '../../mud/lib/identity/AccessToken';

// Augment Express's request so `req.accessGrant` is a typed slot rather than
// a cast. Co-located with its only writer, `requireCaller`.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /**
       * The access token a request was admitted on (the MCP build, D2) —
       * set by `AuthMiddleware.requireCaller` and nothing else; absent on a
       * session request.
       */
      accessGrant?: AccessToken;
    }
  }
}

/** `Authorization: Bearer <secret>` → the secret; anything else → null. */
const BEARER_RE = /^Bearer[ \t]+(\S+)[ \t]*$/i;

/** Does an `Authorization` header use the Bearer scheme at all? */
const BEARER_SCHEME_RE = /^Bearer(?:[ \t]|$)/i;

/** Methods that only read — a token reads with its `read` scope. */
const READING_METHODS = new Set(['GET', 'HEAD']);

/**
 * AuthMiddleware - Authentication middleware helpers.
 */
export class AuthMiddleware {
  /**
   * Middleware to require authentication.
   * Redirects to client with error if not authenticated.
   */
  public static requireAuth(req: Request, res: Response, next: NextFunction): void {
    if (req.isAuthenticated()) {
      next();
    } else {
      res.redirect(`${process.env.CLIENT_URL}/?auth=required`);
    }
  }

  /**
   * Middleware to check if user is authenticated (JSON response).
   * Returns 401 if not authenticated.
   */
  public static requireAuthApi(
    req: Request,
    res: Response,
    next: NextFunction
  ): void {
    if (req.isAuthenticated()) {
      next();
    } else {
      res.status(401).json({ error: 'Authentication required' });
    }
  }

  /**
   * The secret an `Authorization` header carries under the Bearer scheme —
   * `''` for a Bearer header that names none (admission refuses it as
   * unknown) — or null when the header is absent or another scheme. The
   * one reading of the header, for both doors that take a token: these
   * routes, and the socket's upgrade (the MCP build, D2, D6).
   */
  public static bearerSecretOf(header: string | undefined): string | null {
    if (header === undefined || !BEARER_SCHEME_RE.test(header)) return null;
    return BEARER_RE.exec(header)?.[1] ?? '';
  }

  /**
   * ⭐ **The two-way gate** (the MCP build, D2) — a session OR an access
   * token, for the routes a token may use (the five CMS routes, and nothing
   * else).
   *
   * 1. An `Authorization: Bearer` header → the request is a **token request
   *    and nothing else**: any session cookie is ignored, and a token the
   *    game will not admit is a 401 (`{ error: 'token', reason, message }`)
   *    — never a fall-through to the session. A token lacking the `read`
   *    scope on a reading request is a 403 (`denied`). An admitted token
   *    rides on `req.accessGrant`; it never sets passport state.
   * 2. No bearer header (none, or another scheme) → exactly
   *    {@link requireAuthApi}.
   *
   * A reading request (GET, HEAD) asks the `read` scope at the door; any
   * other admits a valid token, and its write scope is asked by the tree's
   * own write funnel (D5). The secret is never logged.
   */
  public static async requireCaller(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    const secret = AuthMiddleware.bearerSecretOf(req.get('Authorization'));
    if (secret === null) {
      AuthMiddleware.requireAuthApi(req, res, next);
      return;
    }
    try {
      req.accessGrant = await Backend.admitAccessToken(
        secret,
        READING_METHODS.has(req.method) ? 'read' : null
      );
    } catch (e) {
      if (!(e instanceof Refusal)) {
        console.error('AuthMiddleware: token admission failed:', (e as Error).message);
        res.status(500).json({ error: 'internal', message: 'internal server error' });
        return;
      }
      // A scope the token lacks is a refusal of the act (403); every other
      // refusal is the token itself not being admitted (401).
      const scope = e.reason.startsWith('token-scope-');
      const body: CmsErrorBody = {
        error: scope ? 'denied' : 'token',
        reason: e.reason,
        message: await Backend.wordRefusal(e),
      };
      res.status(scope ? 403 : 401).json(body);
      return;
    }
    next();
  }
}
