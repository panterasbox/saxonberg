/**
 * IllustrationRoutes — the REST face of images in the engine (images plan
 * D7, D13, D15).
 *
 *   GET /media/local/<id>.svg      → a placeholder draft's stand-in, rendered
 *                                    from its record (D7: no bytes are kept)
 *   GET /api/illustration/line?key → `{ line, depicts }` — the line an image carries
 *                                    wherever it is shown (D13); 404 for a key
 *                                    with no record
 *
 * Both answer what anyone may read (labels are public). A key is one image
 * (D4), so both are cacheable for as long as the browser likes.
 *
 * ⭐ The MCP's six (D15) — a token connection needs `run` to send any
 * command, so an `illustrate`-only token reaches the verb here. Each is
 * `requireCaller` (a session OR an access token; a token's GET needs its
 * `read` scope at the door) and forwards 1:1 to `IllustrationApi` through
 * `CmsSession.runAsSessionPlayer`, so the acting character — and, through
 * a token, its mark — is the logic's to read:
 *
 *   POST /api/illustration/commission {path, pen?, count?, statement?} → `{ drafts, lines }`
 *   POST /api/illustration/approve    {path, draft}                    → `{ lines }`
 *   GET  /api/illustration/label?path   → the label (`IllustrationLabel`)
 *   GET  /api/illustration/pens         → `{ lines }` — `illustrate pens`
 *   GET  /api/illustration/spend[?since=YYYY-MM-DD] → the budget line
 *   GET  /api/illustration/set?path     → the set (`IllustrationSet`)
 *
 * **No authz lives here**: who may commission or approve — the token's
 * `illustrate` scope, then the Prime Minister's seat — is asked by the
 * logic at the act (D16), the same for a typed command. A refusal is a
 * 403 whose `message` is the reason row's words.
 */

import type { Express, Request, Response } from 'express';
import type { CmsErrorBody } from '@saxonberg/types';
import { IllustrationApi, type CommissionOptions } from '../mud/api/illustration';
import type { AnyActRefusal } from '../mud/lib/craft/ActPlan';
import { Refusal, type RefusalFacts } from '../mud/lib/errors';
import { AuthMiddleware } from '../services/auth/AuthMiddleware';
import { Backend } from './Backend';
import { CmsSession } from './CmsSession';
import { ImageClient } from './ImageClient';

/** What a route's op answers: the value it sends, or the act's refusal. */
type RouteAnswer = { ok: true; value: unknown } | AnyActRefusal;

/** A draft id — the slug the transport files under. */
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export class IllustrationRoutes {
  /** Mount the routes. Call before the SPA catch-all so they match first. */
  public static setup(app: Express): void {
    app.get('/media/local/:file', (req, res) => {
      const file = String(req.params.file ?? '');
      const id = file.endsWith('.svg') ? file.slice(0, -'.svg'.length) : '';
      const line = ID.test(id) ? (IllustrationApi.lineOf(`local/${id}.svg`)?.line ?? null) : null;
      if (line === null) {
        res.status(404).type('text/plain').send('no such placeholder');
        return;
      }
      res
        .status(200)
        .type('image/svg+xml')
        .set('Cache-Control', 'public, max-age=31536000, immutable')
        .send(ImageClient.current().placeholderSvg(line));
    });

    app.get('/api/illustration/line', AuthMiddleware.requireAuthApi, (req, res) => {
      const key = String(req.query.key ?? '').trim();
      const found = key.length > 0 ? IllustrationApi.lineOf(key) : null;
      if (found === null) {
        res.status(404).json({ error: 'not-found', message: `no image: ${key || '(missing)'}` });
        return;
      }
      res.json(found);
    });

    const requireCaller = AuthMiddleware.requireCaller;

    // ---- the acts (the PM's seat; a token's `illustrate` scope) -----
    app.post('/api/illustration/commission', requireCaller, async (req, res) => {
      if (!IllustrationRoutes.csrfOk(req, res)) return;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const path = IllustrationRoutes.pathOf(body.path);
      if (path === null) {
        IllustrationRoutes.invalid(res, 'a commission names the path of its subject');
        return;
      }
      const opts: CommissionOptions = {};
      if (typeof body.pen === 'string' && body.pen.trim() !== '') opts.pen = body.pen.trim();
      if (typeof body.count === 'number') opts.count = body.count;
      if (typeof body.statement === 'string' && body.statement.trim() !== '') opts.statement = body.statement;
      await IllustrationRoutes.answer(req, res, 'illustration.commission', async () => {
        const out = await IllustrationApi.commission(path, opts);
        return out.ok ? { ok: true, value: { drafts: out.drafts, lines: out.lines } } : out;
      });
    });

    app.post('/api/illustration/approve', requireCaller, async (req, res) => {
      if (!IllustrationRoutes.csrfOk(req, res)) return;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const path = IllustrationRoutes.pathOf(body.path);
      if (path === null || typeof body.draft !== 'number') {
        IllustrationRoutes.invalid(res, 'an approval names the path of its subject and a draft number');
        return;
      }
      const draft = body.draft;
      await IllustrationRoutes.answer(req, res, 'illustration.approve', async () => {
        const out = await IllustrationApi.approve(path, draft);
        return out.ok ? { ok: true, value: { lines: out.lines } } : out;
      });
    });

    // ---- the reads (public, like every label) -----------------------
    app.get('/api/illustration/label', requireCaller, async (req, res) => {
      const path = IllustrationRoutes.pathOf(req.query.path);
      if (path === null) {
        IllustrationRoutes.invalid(res, 'a label names the path of its subject');
        return;
      }
      await IllustrationRoutes.answer(req, res, 'illustration.label', async () => ({
        ok: true,
        value: await IllustrationApi.labelOf(path),
      }));
    });

    app.get('/api/illustration/pens', requireCaller, async (req, res) => {
      await IllustrationRoutes.answer(req, res, 'illustration.pens', async () => ({
        ok: true,
        value: { lines: [...(await IllustrationApi.penListing())] },
      }));
    });

    app.get('/api/illustration/spend', requireCaller, async (req, res) => {
      const since = typeof req.query.since === 'string' && req.query.since !== '' ? req.query.since : undefined;
      await IllustrationRoutes.answer(req, res, 'illustration.spend', async () => {
        const out = await IllustrationApi.spend(since);
        return out.ok ? { ok: true, value: out.spend } : out;
      });
    });

    app.get('/api/illustration/set', requireCaller, async (req, res) => {
      const path = IllustrationRoutes.pathOf(req.query.path);
      if (path === null) {
        IllustrationRoutes.invalid(res, 'a set names the path it is under');
        return;
      }
      await IllustrationRoutes.answer(req, res, 'illustration.set', async () => ({
        ok: true,
        value: await IllustrationApi.setUnder(path),
      }));
    });
  }

  /** A rooted path, trimmed, or null. */
  private static pathOf(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const path = value.trim();
    return path.startsWith('/') ? path : null;
  }

  private static invalid(res: Response, message: string): void {
    const body: CmsErrorBody = { error: 'invalid', message };
    res.status(400).json(body);
  }

  /**
   * CSRF double-submit for a SESSION act — the CMS's own token
   * (`/api/cms/csrf`, `X-CMS-CSRF`): an act spends the state's money, and a
   * cookie is attached by the browser on its own. A token act needs none (a
   * bearer header is attached only by the caller's own code).
   */
  private static csrfOk(req: Request, res: Response): boolean {
    if (req.accessGrant !== undefined) return true;
    const header = req.get('X-CMS-CSRF');
    const expected = req.session.cmsCsrf;
    if (expected && header && header === expected) return true;
    const body: CmsErrorBody = { error: 'denied', message: 'csrf' };
    res.status(403).json(body);
    return false;
  }

  /**
   * Run `op` as the caller's character and send what it answered: the value,
   * or — an act refused (`{ ok: false }`) or a `Refusal` thrown (the door's
   * `token-not-in-game`) — a 403 worded by its reason row.
   */
  private static async answer(
    req: Request,
    res: Response,
    method: string,
    op: () => Promise<RouteAnswer>
  ): Promise<void> {
    try {
      const out = await CmsSession.runAsSessionPlayer(req, method, op);
      if (!out.ok) {
        await IllustrationRoutes.refused(res, new Refusal(out.reason, (out.facts ?? {}) as RefusalFacts));
        return;
      }
      res.json(out.value);
    } catch (e) {
      if (e instanceof Refusal) {
        await IllustrationRoutes.refused(res, e);
        return;
      }
      console.error('IllustrationRoutes: unexpected error:', e);
      const body: CmsErrorBody = { error: 'internal', message: 'internal server error' };
      res.status(500).json(body);
    }
  }

  private static async refused(res: Response, refusal: Refusal): Promise<void> {
    const body: CmsErrorBody = {
      error: 'denied',
      reason: refusal.reason,
      message: await Backend.wordRefusal(refusal),
    };
    res.status(403).json(body);
  }
}
