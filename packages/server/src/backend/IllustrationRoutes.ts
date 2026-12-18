/**
 * IllustrationRoutes — the REST face of images in the engine (images plan
 * D7, D13). Read-only this wave:
 *
 *   GET /media/local/<id>.svg      → a placeholder draft's stand-in, rendered
 *                                    from its record (D7: no bytes are kept)
 *   GET /api/illustration/line?key → `{ line }` — the line an image carries
 *                                    wherever it is shown (D13); 404 for a key
 *                                    with no record
 *
 * Both answer what anyone may read (labels are public). A key is one image
 * (D4), so both are cacheable for as long as the browser likes. The
 * commission and approve routes (the MCP's, D15) join in W4.
 */

import type { Express } from 'express';
import { IllustrationApi } from '../mud/api/illustration';
import { AuthMiddleware } from '../services/auth/AuthMiddleware';
import { ImageClient } from './ImageClient';

/** A draft id — the slug the transport files under. */
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export class IllustrationRoutes {
  /** Mount the routes. Call before the SPA catch-all so they match first. */
  public static setup(app: Express): void {
    app.get('/media/local/:file', (req, res) => {
      const file = String(req.params.file ?? '');
      const id = file.endsWith('.svg') ? file.slice(0, -'.svg'.length) : '';
      const line = ID.test(id) ? IllustrationApi.lineOf(`local/${id}.svg`) : null;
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
      const line = key.length > 0 ? IllustrationApi.lineOf(key) : null;
      if (line === null) {
        res.status(404).json({ error: 'not-found', message: `no image: ${key || '(missing)'}` });
        return;
      }
      res.json({ line });
    });
  }
}
