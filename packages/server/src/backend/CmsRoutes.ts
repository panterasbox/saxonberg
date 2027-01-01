/**
 * CmsRoutes — the REST data surface for the CMS editor.
 *
 * Each route is 1:1 with a `CmsApi` op through the
 * {@link CmsSession} attribution bridge:
 *
 *   GET  /api/cms/tree?backend=&path=   → CmsApi.listTree
 *   GET  /api/cms/read?backend=&path=[&form=yaml] → CmsApi.read
 *   GET  /api/cms/stat?backend=&path=   → CmsApi.stat
 *   GET  /api/cms/search?q=             → CmsApi.search
 *   GET  /api/cms/kinds                 → CmsApi.documentKinds
 *   POST /api/cms/write                 → CmsApi.write   (CSRF-protected)
 *   GET  /api/cms/csrf                  → mint a double-submit token
 *
 * **No authz lives here.** The route validates payload shape, calls the
 * bridge (which resolves the session Avatar + plants the Root frame),
 * and maps the typed errors `CmsApi` throws onto HTTP status codes. All
 * gating is `CmsLogic`'s, which asks each tree's own write gate — the one
 * the shell's `edit` meets (`TemplateApi`'s for a row) — so the REST layer
 * adds no new authz surface.
 *
 * The data routes are `requireCaller` — a session OR a personal
 * access token (the MCP build, D2); the CSRF mint is `requireAuth`
 * (session only). A session write additionally requires a CSRF
 * double-submit token: the client fetches `/api/cms/csrf` once, then
 * sends the token back in the `X-CMS-CSRF` header on every write, where
 * it is compared against `req.session.cmsCsrf`. A token write does not
 * (a bearer header is never attached by a browser on its own).
 */

import type { Express, Request, Response } from 'express';
import type {
  CmsBackend,
  CmsDocumentKinds,
  CmsErrorBody,
  CmsRowForm,
  CmsWriteRequest,
  DiagnosticListFilter as CmsDiagFilter,
} from '@saxonberg/types';
import { CmsApi, CmsError } from '../mud/api/cms';
import { SandboxApi } from '../mud/api/sandbox';
import { ExecutionContextApi } from '../mud/api/execution-context';
import type Avatar from '../mud/lib/character/Avatar';
import { DiagnosticApi } from '../mud/api/diagnostics';
import { SourceTreeSandboxError } from '../mud/api/source-tree';
import { SecurityApi } from '../mud/api/security';
import { AuthMiddleware } from '../services/auth/AuthMiddleware';
import { CmsSession } from './CmsSession';
import { Backend } from './Backend';
import { Refusal } from '../mud/lib/errors';

// Augment express-session so `req.session.cmsCsrf` is a typed slot
// rather than a cast. Co-located with its only consumer.
declare module 'express-session' {
  interface SessionData {
    /** The CMS write CSRF double-submit token (minted at /api/cms/csrf). */
    cmsCsrf?: string;
  }
}

/** The reason a stale write's 409 body names (mcp D8). */
const STALE_REASON = 'token-stale-version';

/**
 * Map a thrown error onto an HTTP status + uniform `CmsErrorBody`.
 *   - `Refusal`               → 403 `denied`, with its `reason` and its row's words
 *   - `Refusal` `stale-version` → 409 (stale — with `reason` and the current `version`)
 *   - `CmsError`              → 403 (denied) / 404 (not-found) / 400 (invalid)
 *   - `SourceTreeSandboxError` → 400 (sandbox escape)
 *   - anything else            → 500 (internal)
 */
async function sendCmsError(res: Response, e: unknown): Promise<void> {
  // ⭐ A stale write is refused by the store's own write funnel (cms D6),
  // whichever door it came through; here it keeps the 409 it always had,
  // with the words the refusal carries (the `stale-version` row's line,
  // which `ContentVersion` words with no catalogue read).
  if (e instanceof Refusal && e.reason === 'stale-version') {
    const body: CmsErrorBody = {
      error: 'stale',
      reason: STALE_REASON,
      version: typeof e.facts.version === 'string' ? e.facts.version : '',
      message: e.message,
    };
    res.status(409).json(body);
    return;
  }
  if (e instanceof Refusal) {
    // ⭐ A refusal is worded by its row (the MCP build): a token's scope or
    // extent, a funnel's own — the caller reads the words, never a code.
    const body: CmsErrorBody = {
      error: 'denied',
      reason: e.reason,
      message: await Backend.wordRefusal(e),
    };
    res.status(403).json(body);
    return;
  }
  if (e instanceof CmsError) {
    const status =
      e.code === 'denied' ? 403 : e.code === 'not-found' ? 404 : 400;
    res.status(status).json({ error: e.code, message: e.message });
    return;
  }
  if (e instanceof SourceTreeSandboxError) {
    res.status(400).json({ error: 'sandbox', message: e.message });
    return;
  }
  console.error('CmsRoutes: unexpected error:', e);
  res
    .status(500)
    .json({ error: 'internal', message: 'internal server error' });
}

/** Narrow a raw value to a row form: absent → `json`; anything else → null. */
function parseForm(value: unknown): CmsRowForm | null {
  if (value === undefined) return 'json';
  return value === 'json' || value === 'yaml' ? value : null;
}

/** Narrow a raw query value to a valid backend, or null. */
function parseBackend(value: unknown): CmsBackend | null {
  return value === 'content' || value === 'source' || value === 'document'
    ? value
    : null;
}

export class CmsRoutes {
  /**
   * Mount the CMS REST routes on the Express app. Call from
   * `Server.setupRoutes()` after session/passport middleware is live and
   * before the SPA catch-all, so these match first.
   */
  public static setup(app: Express): void {
    const requireAuth = AuthMiddleware.requireAuthApi;
    // ⭐ The data routes take a session OR an access token (the MCP
    // build, D2); the CSRF mint stays session-only — a token has none.
    const requireCaller = AuthMiddleware.requireCaller;

    // ---- CSRF token mint ------------------------------------------
    app.get('/api/cms/csrf', requireAuth, (req: Request, res: Response) => {
      const token = SecurityApi.uuid();
      req.session.cmsCsrf = token;
      res.json({ token });
    });

    // ---- reads ----------------------------------------------------
    app.get('/api/cms/tree', requireCaller, async (req, res) => {
      const backend = parseBackend(req.query.backend);
      if (!backend) {
        res.status(400).json({ error: 'invalid', message: 'bad backend' });
        return;
      }
      const path = String(req.query.path ?? '/');
      try {
        const out = await CmsSession.runAsSessionPlayer(req, 'cms.listTree', () =>
          CmsApi.listTree(backend, path)
        );
        res.json(out);
      } catch (e) {
        await sendCmsError(res, e);
      }
    });

    app.get('/api/cms/read', requireCaller, async (req, res) => {
      const backend = parseBackend(req.query.backend);
      if (!backend) {
        res.status(400).json({ error: 'invalid', message: 'bad backend' });
        return;
      }
      const form = parseForm(req.query.form);
      if (!form) {
        res.status(400).json({ error: 'invalid', message: 'bad form' });
        return;
      }
      const path = String(req.query.path ?? '/');
      try {
        const out = await CmsSession.runAsSessionPlayer(req, 'cms.read', () =>
          CmsApi.read(backend, path, form)
        );
        res.json(out);
      } catch (e) {
        await sendCmsError(res, e);
      }
    });

    app.get('/api/cms/stat', requireCaller, async (req, res) => {
      const backend = parseBackend(req.query.backend);
      if (!backend) {
        res.status(400).json({ error: 'invalid', message: 'bad backend' });
        return;
      }
      const path = String(req.query.path ?? '/');
      try {
        const out = await CmsSession.runAsSessionPlayer(req, 'cms.stat', () =>
          CmsApi.stat(backend, path)
        );
        res.json(out);
      } catch (e) {
        await sendCmsError(res, e);
      }
    });

    // ⭐ The explorer's search box (cms D2): every readable path holding
    // `q`, in all three trees — decided inside `CmsLogic.search` (D23).
    app.get('/api/cms/search', requireCaller, async (req, res) => {
      const query = typeof req.query.q === 'string' ? req.query.q : '';
      try {
        const out = await CmsSession.runAsSessionPlayer(req, 'cms.search', () =>
          CmsApi.search(query)
        );
        res.json(out);
      } catch (e) {
        await sendCmsError(res, e);
      }
    });

    // The kinds of document a person may make (the new-document form's picker).
    app.get('/api/cms/kinds', requireCaller, async (req, res) => {
      try {
        const kinds = await CmsSession.runAsSessionPlayer(req, 'cms.kinds', async () =>
          CmsApi.documentKinds()
        );
        const out: CmsDocumentKinds = { kinds };
        res.json(out);
      } catch (e) {
        await sendCmsError(res, e);
      }
    });

    // ---- diagnostics (author-diagnostics panel; read-only) --------
    // Binds 1:1 to the gated DiagnosticApi.list through the same
    // attribution bridge — no new authorization surface (the author-tier
    // gate + non-wizard compile redaction live in DiagnosticLogic).
    app.get('/api/cms/diagnostics', requireCaller, async (req, res) => {
      const q = req.query;
      const asStr = (v: unknown): string | undefined =>
        typeof v === 'string' && v.length > 0 ? v : undefined;
      const filter = {
        channels: asStr(q.channel) ? [asStr(q.channel) as string] : undefined,
        severity: asStr(q.severity) as CmsDiagFilter['severity'],
        source: asStr(q.source) as CmsDiagFilter['source'],
        pathPrefix: asStr(q.path),
        mine: q.mine === 'true' || q.mine === '1',
        limit: asStr(q.limit) ? Number(q.limit) : undefined,
      };
      try {
        const out = await CmsSession.runAsSessionPlayer(
          req,
          'cms.diagnostics',
          () => DiagnosticApi.list(filter)
        );
        res.json({ diagnostics: out });
      } catch (e) {
        await sendCmsError(res, e);
      }
    });

    // ---- write (CSRF-protected) -----------------------------------
    app.post('/api/cms/write', requireCaller, async (req, res) => {
      // CSRF double-submit: header must match the session token. Asked of a
      // SESSION caller only (D2): the check defends a credential the browser
      // attaches on its own (the cookie); a bearer header is attached by the
      // caller's own code and nothing else, so a hostile page cannot send it.
      if (req.accessGrant === undefined) {
        const header = req.get('X-CMS-CSRF');
        const expected = req.session.cmsCsrf;
        if (!expected || !header || header !== expected) {
          res.status(403).json({ error: 'denied', message: 'csrf' });
          return;
        }
      }

      const body = req.body as Partial<CmsWriteRequest> | undefined;
      const backend = parseBackend(body?.backend);
      if (!backend || typeof body?.path !== 'string') {
        res.status(400).json({ error: 'invalid', message: 'bad write request' });
        return;
      }
      // ⭐ A write names the version it read (mcp D8) — none is refused.
      const { version } = body;
      if (typeof version !== 'string' || version.length === 0) {
        res.status(400).json({
          error: 'invalid',
          message: 'a write names the version it read',
        });
        return;
      }
      const form = parseForm(body.form);
      if (!form) {
        res.status(400).json({ error: 'invalid', message: 'bad form' });
        return;
      }
      const { path, kind } = body;
      if (kind !== undefined && typeof kind !== 'string') {
        res.status(400).json({ error: 'invalid', message: 'bad write request' });
        return;
      }
      const content = typeof body.body === 'string' ? body.body : '';
      try {
        const out = await CmsSession.runAsSessionPlayer(req, 'cms.write', () =>
          CmsApi.write(backend, path, content, version, form, kind)
        );
        res.json(out);
      } catch (e) {
        await sendCmsError(res, e);
      }
    });

    console.info('CmsRoutes: Routes configured');
  }
}
