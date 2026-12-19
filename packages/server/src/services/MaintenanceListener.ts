/**
 * MaintenanceListener — the port while there is no world.
 *
 * A cold boot takes minutes, and `Server` listens only once the world is
 * open, so for the whole boot the port used to be closed and the reverse
 * proxy answered 502. This holds the port from process start until `Server`
 * listens: every request is answered `503` with the maintenance page, and
 * `/healthz` with `{ world: 'booting' }`; a socket upgrade is refused (the
 * client's reconnect machine keeps trying). Then it closes, and `Server`
 * takes the port.
 *
 * `Server` answers the same page from the reboot's zero until it exits, and
 * writes the state the next process reads — `<var>/maintenance.json`
 * (`since`, `estimateMs`, `phase`) — and the same page as a static file,
 * `<var>/maintenance.html`, for the reverse proxy to serve in the seconds
 * between the two processes. `<var>` is `$SAXONBERG_ROOT/var`, else the
 * checkout's own `var/`.
 *
 * The page is one sentence and the version coming back. It refreshes
 * itself, and past twice the estimate it says *Saxonberg is taking longer
 * than usual to come back.*, with no estimate — computed in the browser
 * from `since` + `estimateMs`, so the static file says it too.
 *
 * Transport, outside the mudlib's taxonomy (`Server`'s neighbor): it owns
 * the port with no world, `Server` owns it with one.
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import type { Response } from 'express';
import { BuildVersion } from '../mud/lib/update/BuildVersion';

/** What the page reads: when the world stopped, the measured estimate, the phase label. */
export interface MaintenanceState {
  /** The reboot's zero, epoch ms. */
  since: number;
  /** The last reboot's measured span (ms), or null when none has been measured. */
  estimateMs: number | null;
  /** The phase label (`version.phase`) for the version line. */
  phase: string;
}

/** How often the page refreshes itself. */
const REFRESH_S = 15;

export class MaintenanceListener {
  private constructor(
    private readonly server: http.Server,
    private readonly state: MaintenanceState | null,
    private readonly version: string,
  ) {}

  /**
   * Hold `port` until {@link close}. A port that cannot be held is reported
   * and left: `Server`'s own listen will meet the same refusal and say so.
   */
  public static start(port: number): MaintenanceListener {
    const state = MaintenanceListener.readState();
    const version = MaintenanceListener.comingBack(state?.phase ?? '');
    const server = http.createServer();
    const listener = new MaintenanceListener(server, state, version);
    server.on('request', (req, res) => {
      if ((req.url ?? '').split('?')[0] === '/healthz') {
        res.writeHead(503, { 'content-type': 'application/json', 'cache-control': 'no-store' });
        res.end(JSON.stringify({ status: 'booting', world: 'booting' }));
        return;
      }
      res.writeHead(503, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'retry-after': String(REFRESH_S) });
      res.end(MaintenanceListener.page(listener.state, listener.version));
    });
    server.on('upgrade', (_req, socket) => socket.destroy());
    server.on('error', (err) => console.warn(`MaintenanceListener: could not hold port ${port}:`, err.message));
    server.listen(port, () => console.info(`MaintenanceListener: holding port ${port} while the world boots`));
    return listener;
  }

  /**
   * Let the port go, so `Server` can take it — the world is open. The last
   * zero's state is spent: `maintenance.json` goes, and the static page
   * keeps no `since` or estimate, so a later crash (no zero, nothing
   * written) never shows a stale *Back in about…* or *taking longer than
   * usual*.
   */
  public close(): Promise<void> {
    MaintenanceListener.clearState();
    return new Promise((resolve) => {
      if (!this.server.listening) return resolve();
      this.server.close(() => resolve());
      this.server.closeAllConnections();
    });
  }

  /**
   * ⭐ The reboot's zero, written for the next process and the reverse proxy:
   * the state file and the page as a static file. Best-effort — a page that
   * cannot be written never holds up the save.
   */
  public static writeState(state: MaintenanceState, version: string): void {
    try {
      const dir = MaintenanceListener.varDir();
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'maintenance.json'), JSON.stringify(state));
      fs.writeFileSync(path.join(dir, 'maintenance.html'), MaintenanceListener.page(state, version));
    } catch (err) {
      console.error('MaintenanceListener: the maintenance page was not written:', err);
    }
  }

  /** Answer one request with the page (`Server`, from zero). */
  public static respond(res: Response, state: MaintenanceState | null, version: string): void {
    res
      .status(503)
      .set({ 'cache-control': 'no-store', 'retry-after': String(REFRESH_S) })
      .type('html')
      .send(MaintenanceListener.page(state, version));
  }

  /**
   * The page: *Saxonberg is rebooting. Back in about 4 minutes.* and the
   * version coming back. The estimate's clause is the browser's, from
   * `since` + `estimateMs`, so the static copy reads the same; past twice
   * the estimate it reads *Saxonberg is taking longer than usual to come
   * back.*. With no measured estimate there is no clause at all.
   */
  public static page(state: MaintenanceState | null, version: string): string {
    const since = state?.since ?? 0;
    const estimate = state?.estimateMs ?? null;
    const esc = (t: string): string => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="refresh" content="${REFRESH_S}">
<title>Saxonberg is rebooting</title>
<style>body{font-family:Georgia,serif;max-width:32rem;margin:20vh auto;padding:0 1rem;line-height:1.5;color:#222}small{color:#666}</style>
</head>
<body>
<p id="line">Saxonberg is rebooting.</p>
${version ? `<p><small>${esc(version)}</small></p>` : ''}
<script>
(function () {
  var since = ${Number(since)}, estimate = ${estimate === null ? 'null' : Number(estimate)};
  if (!since || estimate === null) return;
  var now = Date.now(), line = document.getElementById('line');
  if (now - since > 2 * estimate) { line.textContent = 'Saxonberg is taking longer than usual to come back.'; return; }
  var left = Math.max(60000, since + estimate - now), m = Math.round(left / 60000);
  line.textContent = 'Saxonberg is rebooting. Back in about ' + m + (m === 1 ? ' minute.' : ' minutes.');
})();
</script>
</body>
</html>
`;
  }

  /** `$SAXONBERG_ROOT/var`, else the checkout's own `var/`. */
  public static varDir(): string {
    const root = process.env.SAXONBERG_ROOT?.trim() || fileURLToPath(new URL('../../../../', import.meta.url));
    return path.join(root, 'var');
  }

  /** Spend the last zero's state: no state file, and a page with no data in it. */
  private static clearState(): void {
    const dir = MaintenanceListener.varDir();
    try {
      fs.rmSync(path.join(dir, 'maintenance.json'), { force: true });
      if (fs.existsSync(path.join(dir, 'maintenance.html'))) {
        fs.writeFileSync(path.join(dir, 'maintenance.html'), MaintenanceListener.page(null, ''));
      }
    } catch (err) {
      console.error('MaintenanceListener: the last reboot\'s maintenance state was not cleared:', err);
    }
  }

  /** The state the last zero wrote, or null. */
  private static readState(): MaintenanceState | null {
    try {
      const raw = JSON.parse(fs.readFileSync(path.join(MaintenanceListener.varDir(), 'maintenance.json'), 'utf8')) as Partial<MaintenanceState>;
      if (typeof raw.since !== 'number') return null;
      return {
        since: raw.since,
        estimateMs: typeof raw.estimateMs === 'number' ? raw.estimateMs : null,
        phase: typeof raw.phase === 'string' ? raw.phase : '',
      };
    } catch {
      // No file: no reboot was planned (a first boot, a crash) — the page says only that it is rebooting.
      return null;
    }
  }

  /** The version this boot brings back — the checkout's `HEAD` — or empty. */
  private static comingBack(phase: string): string {
    try {
      const [sha, at] = execFileSync('git', ['log', '-1', '--format=%H%n%cI'], {
        cwd: path.dirname(MaintenanceListener.varDir()),
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      })
        .trim()
        .split('\n');
      return new BuildVersion({ sha: sha ?? '', at: at ?? '', phase, restartsThisWeek: 0 }).label();
    } catch {
      // No checkout (the Docker image): the image's stamp, else nothing.
      const sha = process.env.SAXONBERG_BUILD_SHA ?? '';
      const at = process.env.SAXONBERG_BUILD_AT ?? '';
      return new BuildVersion({ sha, at, phase, restartsThisWeek: 0 }).label();
    }
  }
}
