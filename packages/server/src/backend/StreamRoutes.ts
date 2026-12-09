/**
 * StreamRoutes — the broadcast log for the owner's clip tooling (broadcast
 * D1, D11).
 *
 *   GET /api/stream/log    Authorization: Bearer <control token>
 *     → the streamer's broadcast log (`BroadcastLogData`): the current
 *       broadcast's, else the last one's once it closed.
 *
 * ⭐ **The control token, and only it.** `tools/clips` runs on the owner's
 * machine with the Stream Deck's control token (`rodney token --control`),
 * the credential that already runs `rodney …` as the streamer. The token
 * resolves by hash through `StreamApi.resolveToken`; an overlay token is
 * refused (it is a push target, never a reader), as is a missing, unknown
 * or revoked one. The log answered is the token's own streamer's — the
 * route takes no player, so it cannot read anybody else's.
 *
 * The log is the streamer's alone (`broadcast-log` is `secret`): no
 * session, no cookie, no listing. 401 without a usable control token, 404
 * when the streamer never broadcast.
 */

import type { Express, Request, Response } from 'express';
import { StreamApi } from '../mud/api/stream';
import { ExecutionContextApi } from '../mud/api/execution-context';

export class StreamRoutes {
  /** Mount the route. Call from `Server.setupRoutes()` before the SPA catch-all. */
  public static setup(app: Express): void {
    app.get('/api/stream/log', (req, res, next) => {
      StreamRoutes.log(req, res).catch(next);
    });
    console.info('StreamRoutes: Routes configured');
  }

  /** `GET /api/stream/log` — the control token's streamer's log. */
  public static async log(req: Request, res: Response): Promise<void> {
    const header = req.get('authorization') ?? '';
    const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
    if (!match?.[1]) {
      res.status(401).json({ error: 'a control token is required' });
      return;
    }
    const raw = match[1];
    try {
      const log = await ExecutionContextApi.runRoot(
        StreamRoutes,
        'log',
        async () => {
          const who = await StreamApi.resolveToken(raw);
          if (!who || who.scope !== 'control') return undefined;
          return StreamApi.broadcastLog(who.playerId);
        },
        { acting: { system: 'auth' } },
      );
      if (log === undefined) {
        res.status(401).json({ error: 'a control token is required' });
        return;
      }
      if (log === null) {
        res.status(404).json({ error: 'no broadcast log' });
        return;
      }
      res.json(log.toData());
    } catch (err) {
      console.error('StreamRoutes: the broadcast log could not be read:', err);
      res.status(500).json({ error: 'the broadcast log could not be read' });
    }
  }
}
