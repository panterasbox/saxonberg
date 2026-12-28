/**
 * Server - Main server orchestrator
 *
 * Responsibilities:
 * - Coordinate all services (Express, WebSocket, Auth)
 * - Initialize Backend and Application
 * - Setup middleware
 * - Error handling
 * - Graceful shutdown
 */

import express, { type Express, type RequestHandler } from 'express';
import type { Server as HttpServer } from 'http';
import fs from 'node:fs';
import path from 'node:path';
import { monitorEventLoopDelay, type IntervalHistogram } from 'node:perf_hooks';
import session from 'express-session';
import { MongoStore } from 'connect-mongo';
import passport from 'passport';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import { Backend } from '../backend/Backend';
import { Application } from '../backend/Application';
import { CmsRoutes } from '../backend/CmsRoutes';
import { GitRoutes } from '../backend/GitRoutes';
import { StudioRoutes } from '../backend/StudioRoutes';
import { HelpRoutes } from '../backend/HelpRoutes';
import { IllustrationRoutes } from '../backend/IllustrationRoutes';
import { EmoteRoutes } from '../backend/EmoteRoutes';
import { PressRoutes } from '../backend/PressRoutes';
import { FrontRoutes } from '../backend/FrontRoutes';
import { WikiPublicRoutes } from '../backend/WikiPublicRoutes';
import { StreamRoutes } from '../backend/StreamRoutes';
import { ModerationRoutes } from '../backend/ModerationRoutes';
import { KickWebhookRoutes } from '../backend/KickWebhookRoutes';
import { PassportConfig } from './auth/PassportConfig';
import { AuthRoutes } from './auth/AuthRoutes';
import { TestAuthRoutes } from './auth/TestAuthRoutes';
import { GuestAuthRoutes } from './auth/GuestAuthRoutes';
import { WebSocketService } from './websocket/WebSocketService';
import { AppBootstrap } from '../backend/AppBootstrap';
import { ConnectionApi } from '../mud/api/connection';
import { StuffApi } from '../mud/api/stuff';
import { ExecutionContextApi } from '../mud/api/execution-context';
import { PersistApi } from '../mud/api/persist';
import { Collections } from '../mud/lib/persistence/Collections';
import { AppApi, type StopRequest } from '../mud/api/app';
import type { PlannedStop } from '../backend/Backend';
import { MaintenanceListener } from './MaintenanceListener';

/** How long a stop lets requests under way finish before it cuts their connections. */
const HTTP_CLOSE_GRACE_MS = 3_000;

/**
 * Server - Main application server.
 */
export class Server {
  private app: Express;
  private httpServer: HttpServer | null = null;
  private backend: Backend;
  private application: Application;
  private webSocketService: WebSocketService;
  private port: number;
  // Set in setupMiddleware(), consumed in start() for the WS upgrade.
  private sessionMiddleware!: RequestHandler;

  /**
   * Constructor.
   *
   * @param port - Server port (from env or default)
   */
  constructor(port: number = 2010) {
    this.port = port;
    this.app = express();
    Server.answerRejections(this.app);

    // Initialize singletons
    this.backend = Backend.get();
    this.application = Application.get();

    // Initialize services
    this.webSocketService = new WebSocketService(this.backend);

    // Cross-link Backend and Application
    this.backend.initialize(this.application);
    this.application.initialize(this.backend);

    // ⭐ How this process stops, for the reboot's zero (live-ops.md).
    this.backend.onStopRequested((stop) => void this.stopAndExit(stop));
  }

  /** The one stop in flight, once begun — a second request joins it. */
  private stopping: Promise<void> | null = null;

  /**
   * ⭐ An async route that rejects is answered: Express 4 drops the promise a
   * handler returns, so the caller would wait on a request nobody finishes.
   * Every route mounted on `app` after this hands its rejection to `next`.
   */
  public static answerRejections(app: Express): void {
    for (const method of ['get', 'post', 'put', 'patch', 'delete'] as const) {
      const mount = app[method].bind(app) as (path: string, ...handlers: unknown[]) => Express;
      const answered = (path: string, ...handlers: unknown[]): Express =>
        mount(path, ...handlers.map((h) => (typeof h === 'function' && h.length < 4 ? Server.answered(h as RequestHandler) : h)));
      app[method] = answered as unknown as Express[typeof method];
    }
  }

  private static answered(handler: RequestHandler): RequestHandler {
    return (req, res, next) => {
      const out: unknown = handler(req, res, next);
      if (out instanceof Promise) out.catch(next);
    };
  }

  /**
   * Setup all middleware.
   */
  private setupMiddleware(): void {
    // ⭐ A query value is a string (or a list of them), never an object a
    // caller shaped: set before the first middleware builds the parser.
    this.app.set('query parser', 'simple');

    // ⭐ From the reboot's zero until the process exits, every page is the
    // maintenance page (live-ops.md); `/healthz` says the world is stopping.
    // A sign-in is refused the same way whatever its method (`/auth/guest`
    // and the test seam are POSTs): nobody logs in to a world mid-save.
    // The WebSocket upgrade is closed at zero by `WebSocketService`.
    this.app.use((req, res, next) => {
      const zero = AppApi.scheduledReboot()?.zero ?? null;
      if (zero === null || req.path === '/healthz') return next();
      if (req.method !== 'GET' && !req.path.startsWith('/auth/')) return next();
      MaintenanceListener.respond(res, { since: zero.since, estimateMs: zero.estimateMs, phase: '' }, '');
    });

    // Behind a TLS-terminating reverse proxy (Caddy → http://localhost:2010),
    // trust the first proxy hop so Express honors X-Forwarded-Proto. Without
    // this, req.secure is false on the proxied connection and
    // express-session refuses to issue the `secure` session cookie in
    // production — logins complete but the session never sticks.
    this.app.set('trust proxy', 1);

    // CORS
    this.app.use(
      cors({
        origin: process.env.CLIENT_URL || 'http://localhost:5173',
        credentials: true,
      })
    );

    // Kick webhook receiver — raw-body + signature-verified, sessionless.
    // Mounted before body parsing (verification needs the byte-exact
    // body; express.json() consumes the stream) and before session/
    // passport (the route must touch no auth middleware).
    KickWebhookRoutes.setup(this.app);

    // Body parsing
    this.app.use(express.json());
    this.app.use(express.urlencoded({ extended: true }));

    // Cookie parsing
    this.app.use(cookieParser());

    // Session middleware
    const sessionSecret = process.env.SESSION_SECRET;
    if (!sessionSecret) {
      throw new Error('Server: SESSION_SECRET environment variable not set');
    }

    // ⭐ Sessions are kept in the `sessions` collection, over the app's own
    // Mongo connection, so a reboot signs nobody out (live-ops ruling 15):
    // the client's existing cookie reconnects to the new process. The TTL
    // index on `expires` is the schema's (sessions.yaml), not the store's.
    const db = this.backend.sessionDatabase();
    const maxAgeMs = 24 * 60 * 60 * 1000; // 24 hours
    const sessionMiddleware = session({
      secret: sessionSecret,
      resave: false,
      saveUninitialized: false,
      store: MongoStore.create({
        client: db.client,
        dbName: db.databaseName,
        collectionName: Collections.Sessions,
        ttl: maxAgeMs / 1000,
        autoRemove: 'disabled',
      }),
      cookie: {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: maxAgeMs,
      },
    });

    this.app.use(sessionMiddleware);

    // Passport initialization
    this.app.use(passport.initialize());
    this.app.use(passport.session());

    // Configure Passport
    const passportConfig = new PassportConfig(this.backend);
    passportConfig.configure();

    // Setup authentication routes
    AuthRoutes.setup(this.app);

    // Anonymous "play as guest" — a production path (always mounted).
    GuestAuthRoutes.setup(this.app);

    // TEST-ONLY auth bypass for E2E. Mounted only in test mode. Under
    // NODE_ENV=production it refuses to boot, with ONE exception — the
    // bench hour (data-capacity D9): a 32+-character TEST_AUTH_TOKEN and a
    // BENCH_LOGIN_UNTIL within the next three hours mount the sign-in
    // ALONE, token required, ordinary players only, closing by itself.
    // `benchWindow` throws, naming what is missing, otherwise.
    if (process.env.AUTH_MODE === 'test') {
      const bench = TestAuthRoutes.benchWindow(process.env, Date.now());
      if (bench) {
        TestAuthRoutes.setupSignInOnly(this.app, this.application, bench);
      } else {
        console.warn(
          'Server: ⚠  AUTH_MODE=test — test-login auth bypass is ENABLED.'
        );
        TestAuthRoutes.setup(this.app, this.application);
      }
    }

    console.info('Server: Middleware configured');

    // Store session middleware for the WebSocket upgrade (see start()).
    this.sessionMiddleware = sessionMiddleware;
  }

  /**
   * The loop-delay histogram as the drive reads it: how many samples, how
   * many of them over 100 ms (from the percentile map — a histogram keeps
   * no per-sample list), the worst, and the p99. Milliseconds.
   */
  private static loopRead(h: IntervalHistogram): {
    count: number;
    over100: number;
    maxMs: number;
    p99Ms: number;
  } {
    const toMs = (ns: number): number => Math.round(ns / 1e4) / 100;
    const count = h.count;
    let over100 = 0;
    for (const [pct, ns] of h.percentiles) {
      if (ns > 100e6) {
        over100 = Math.round((count * (100 - pct)) / 100);
        break;
      }
    }
    return {
      count,
      over100,
      maxMs: count ? toMs(h.max) : 0,
      p99Ms: count ? toMs(h.percentile(99)) : 0,
    };
  }

  /**
   * Setup basic routes.
   */
  private setupRoutes(): void {
    // Liveness probe — always available, independent of whether the
    // client bundle is being served. Used by the container health check
    // and the reverse proxy.
    // ⭐ `world` (live-ops.md): `open`, or `stopping` from the reboot's zero
    // (then 503, so a deploy polling for `open` waits). `booting` is the
    // maintenance listener's, before this server listens.
    this.app.get('/healthz', (req, res) => {
      const stopping = AppApi.scheduledReboot()?.zero != null;
      const world = stopping ? 'stopping' : AppApi.isWorldOpen() ? 'open' : 'booting';
      res.status(stopping ? 503 : 200).json({ status: stopping ? 'stopping' : 'ok', uptime: process.uptime(), world });
    });

    // Server stats (for development)
    //
    // ⭐ `registryReads` is the growth signal: what each admitted
    // registry-wide reader has actually read this process. It rides
    // here, beside `objects`, because /stats already reports the
    // registry's SIZE ungated and read counts are the same class of
    // fact — no new authority question, and deliberately not a verb (a
    // verb would need a seat, and inventing one for a diagnostic is how
    // this build's access gate went wrong four times).
    //
    // ⚠ Process-local: read it from a server that has been up a while.
    // A freshly-booted one reports zeros, which looks identical to
    // "nothing scans" and is the opposite of the finding.
    //
    // ⭐ `cpu` and `loop` are CUMULATIVE since boot (crowded-rooms D12):
    // the process's own CPU microseconds, and an event-loop-delay histogram
    // that is never reset. A reader takes two reads and subtracts, so two
    // readers (a drive and a person) cannot disturb each other.
    const loop = monitorEventLoopDelay({ resolution: 10 });
    loop.enable();
    this.app.get('/stats', (req, res) => {
      res.json({
        connections: ConnectionApi.getConnectionCount(),
        objects: StuffApi.getObjectCount(),
        uptime: process.uptime(),
        registryReads: StuffApi.registryReadStats(),
        cpu: process.cpuUsage(),
        loop: Server.loopRead(loop),
        // Writes a walk made while holding the world still (crowded-rooms
        // D9); 0 is the only healthy reading.
        walkWrites: ExecutionContextApi.walkWriteCount(),
        // ⭐ The database (db-performance D10): the pool — in use and
        // waiting now, how many requests waited and for how long — round
        // trips, and op counts and time per `<op> <collection>`.
        // Cumulative like `cpu`; take two reads and subtract.
        db: PersistApi.dbStats(),
      });
    });

    // CMS REST data surface. Mounted after session/passport middleware
    // (live since setupMiddleware ran) and before the SPA `*` fallback
    // so the /api/cms/* routes match first.
    CmsRoutes.setup(this.app);

    // Git (in-runtime VCS) REST data surface — the CMS git panel's
    // transport. Sibling of CmsRoutes, same auth/ordering/CSRF constraints.
    GitRoutes.setup(this.app);

    // Studio (composition) REST data surface — the describeClass read
    // behind the CMS Studio tab. Same auth/ordering constraints as CMS.
    StudioRoutes.setup(this.app);

    // Help REST data surface (the future client help card's transport).
    // Read-only; same auth/ordering constraints as the CMS routes.
    HelpRoutes.setup(this.app);
    EmoteRoutes.setup(this.app);
    // Images (images plan D7, D13): a placeholder draft's stand-in and an
    // image's line — public reads, before the SPA fallback.
    IllustrationRoutes.setup(this.app);

    // Release (news-ticker) REST archive — the client card's "load older"
    // transport. Read-only; same auth/ordering constraints as the routes
    // above (registered before the SPA `*` fallback).
    PressRoutes.setup(this.app);
    FrontRoutes.setup(this.app);
    // The wiki's public page (cms D17) — anonymous HTML at /wiki/<ns>/<page>,
    // before the static bundle and the SPA fallback.
    WikiPublicRoutes.setup(this.app);
    // The broadcast log for the owner's clip tooling (control token only).
    StreamRoutes.setup(this.app);
    ModerationRoutes.setup(this.app);

    // In production the server serves the built client from its own
    // origin — set CLIENT_DIST to the client's `dist/`. When it's unset
    // (dev, tests, e2e) the client is served separately by Vite and `/`
    // returns a plain status payload (the e2e harness gates on it).
    const clientDist = process.env.CLIENT_DIST;
    if (clientDist && fs.existsSync(clientDist)) {
      this.app.use(express.static(clientDist));
      // SPA fallback: any unmatched GET returns index.html so client-
      // side routing survives deep links and reloads. Auth + API routes
      // are registered earlier and match first.
      this.app.get('*', (_req, res) => {
        res.sendFile(path.join(clientDist, 'index.html'));
      });
      console.info(`Server: serving client bundle from ${clientDist}`);
    } else {
      this.app.get('/', (req, res) => {
        res.json({
          message: 'Saxonberg 2.0 Server',
          status: 'running',
          // The running build (live-ops); absent when there is none to name.
          ...(AppApi.version().isKnown() ? { version: AppApi.version().label() } : {}),
          timestamp: new Date().toISOString(),
        });
      });
    }

    console.info('Server: Routes configured');
  }

  /**
   * Start the server.
   */
  public async start(): Promise<void> {
    try {
      // Setup middleware and routes
      this.setupMiddleware();
      this.setupRoutes();

      // Create HTTP server
      this.httpServer = this.app.listen(this.port, () => {
        console.info(`Server: HTTP server listening on port ${this.port}`);
        console.info(`Server: http://localhost:${this.port}`);
      });

      // Initialize WebSocket server
      this.webSocketService.initialize(this.httpServer, this.sessionMiddleware);

      console.info('Server: All services started successfully');
    } catch (error) {
      console.error('Server: Failed to start:', error);
      throw error;
    }
  }

  /**
   * Stop the server gracefully. With `stop` (the reboot's zero, D10 step 5):
   * the maintenance page is written first, then the clock, the flush and the
   * save run to completion **with sockets still open**, and the `stop` row
   * says why and who asked; then the sockets close, then the HTTP server.
   */
  public async stop(stop: PlannedStop | null = null): Promise<void> {
    console.info('Server: Shutting down gracefully...');
    const t0 = Date.now();

    try {
      if (stop !== null) {
        const zero = AppApi.scheduledReboot()?.zero ?? null;
        MaintenanceListener.writeState(
          { since: stop.since, estimateMs: zero?.estimateMs ?? null, phase: AppApi.version().phase },
          '',
        );
      }
      // Backend-layer graceful teardown (persists world-clock state,
      // etc.) before transport shuts down. Engine concerns live behind
      // AppBootstrap, not in this transport class.
      await AppBootstrap.shutdown(stop);
      const saved = Date.now();

      // Close WebSocket connections
      this.backend.closeAllConnections();
      this.webSocketService.close();

      // Close HTTP server
      if (this.httpServer) {
        await Server.closeHttp(this.httpServer);
      }

      // The sockets and the HTTP close timed apart from the save (#197).
      console.info(`Server: Shutdown complete in ${Date.now() - t0} ms (sockets and HTTP ${Date.now() - saved} ms)`);
    } catch (error) {
      console.error('Server: Error during shutdown:', error);
      throw error;
    }
  }

  /**
   * Close the HTTP server: no new connection, requests under way get
   * {@link HTTP_CLOSE_GRACE_MS} to finish, then every connection left is cut.
   *
   * ⚠ `close()` alone can wait forever. It ends connections that are idle
   * between requests, but not one that has never sent any: a browser opens
   * spare ones ahead of need, and one open tab held a saved world's process
   * up until it was killed (front-page finalize, 2026-12-25).
   */
  public static closeHttp(server: HttpServer, graceMs = HTTP_CLOSE_GRACE_MS): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const cut = setTimeout(() => server.closeAllConnections(), graceMs);
      server.close((err) => {
        clearTimeout(cut);
        if (err) reject(err);
        else resolve();
      });
    });
  }

  /**
   * Setup graceful shutdown handlers.
   */
  public setupShutdownHandlers(): void {
    // ⭐ SIGTERM (systemd, Docker, the harness, `tsx watch`) enters the ONE
    // stop sequence (live-ops.md). ARMED (`SAXONBERG_PLANNED_STOP=1`, the
    // box's unit file) it starts the in-game countdown — ten minutes unless
    // the deploy's request file names a shorter one — and the process stays
    // up until zero; unarmed, zero comes at once, as a stop always has. A
    // repeated signal (systemd, pnpm and tsx may each deliver one) joins the
    // stop already planned; it never starts a second.
    const armed = process.env.SAXONBERG_PLANNED_STOP === '1';
    process.on('SIGTERM', () => {
      console.info(`Server: SIGTERM received${armed ? ' (armed: the in-game countdown runs first)' : ''}`);
      this.planStop(armed ? Server.readStopRequest() : { inMs: 0, planned: false });
    });

    // SIGINT (Ctrl+C) stays immediate.
    process.on('SIGINT', () => {
      console.info('Server: SIGINT received');
      this.planStop({ inMs: 0, planned: false });
    });

    // Handle uncaught exceptions
    process.on('uncaughtException', (error) => {
      console.error('Server: Uncaught exception:', error);
      process.exit(1);
    });

    // ⭐ A rejection nobody handled is one act's failure, not the world's: it
    // is reported and everyone else plays on. An uncaught EXCEPTION still
    // exits (above) — it unwound a stack mid-step.
    process.on('unhandledRejection', (reason) => {
      console.error('Server: Unhandled rejection:', reason);
    });

    console.info('Server: Shutdown handlers configured');
  }

  /** Hand a signalled stop to the world's countdown; if that cannot run, stop now. */
  private planStop(request: StopRequest): void {
    try {
      AppApi.planStop(request);
    } catch (err) {
      console.error('Server: the planned stop could not start; stopping now:', err);
      void this.stopAndExit(null);
    }
  }

  /**
   * The deploy's request (`<var>/stop-request.json`: `inMs`, `reason`),
   * consumed once — never under a minute; with none, the box's default.
   */
  private static readStopRequest(): StopRequest {
    const file = path.join(MaintenanceListener.varDir(), 'stop-request.json');
    try {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as { inMs?: unknown; reason?: unknown };
      fs.rmSync(file, { force: true });
      return {
        planned: true,
        ...(typeof raw.inMs === 'number' && raw.inMs > 0 ? { inMs: Math.max(60_000, raw.inMs) } : {}),
        ...(typeof raw.reason === 'string' && raw.reason.trim() ? { reason: raw.reason.trim() } : {}),
      };
    } catch {
      // No request file (a service stop, a machine reboot): the box's default countdown.
      return { planned: true };
    }
  }

  /** Stop once (the reboot's zero, or a stop that could not count down) and exit. */
  private stopAndExit(stop: PlannedStop | null): Promise<void> {
    if (this.stopping) return this.stopping;
    this.stopping = this.stop(stop).then(
      () => process.exit(0),
      (err: unknown) => {
        console.error('Server: the stop failed:', err);
        process.exit(1);
      },
    );
    return this.stopping;
  }

  /**
   * Get the Express app (for testing).
   */
  public getApp(): Express {
    return this.app;
  }
}
