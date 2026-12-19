/**
 * Owned boot — the runner stands up its own world on **2012**.
 *
 * ⚠⚠ **The port is the whole safety argument.** The server package's
 * `dev` script begins with `dev-preflight.mjs 2010 server`, whose job is
 * to KILL any Saxonberg dev process holding that port. Playwright's
 * `webServer` pointed at 2010 and learned what that means: whenever its
 * reuse probe missed, it started its own server, the preflight
 * terminated the operator's running world mid-drive, and every command
 * afterwards landed on a booting server and silently returned nothing
 * (`e2e/playwright.drive.config.ts`'s header is the write-up).
 *
 * Here the preflight is safe **because the port is wire's own**: 2010 is
 * the dev server, 2011 is the platform e2e config, 2012 is this. The
 * only process it can ever reap is a stale wire server.
 *
 * ⚠ **It does NOT get a database of its own.** One database per
 * worktree is the standing policy (a feature-scoped database is how you
 * reach the 500-collection cap), so owned boot uses whatever
 * `packages/server/.env` names — the same world your dev server would
 * use. Two servers on one database is not a supported arrangement, so
 * owned boot is an ALTERNATIVE to a dev server, not a companion; it says
 * so out loud when it starts. In CI the question does not arise: the
 * job's mongo service is a throwaway container.
 */

import { spawn, spawnSync, type ChildProcess } from 'child_process';
import { createWriteStream, mkdirSync, openSync, readFileSync, rmSync, writeFileSync, existsSync, renameSync, symlinkSync } from 'fs';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..', '..', '..', '..');
const SERVER_DIR = join(REPO_ROOT, 'packages', 'server');

/** The one database a wire run may never touch: it backs the live box (docs/deployment.md). */
const LIVE_DATABASE = 'saxonberg_demo';

/**
 * The database the worktree's own `packages/server/.env` names, or null when
 * there is no `.env` (CI: a throwaway mongo container, named by the job).
 * Reads the name only — never prints the file.
 */
function worktreeDatabase(): string | null {
  try {
    const env = readFileSync(join(SERVER_DIR, '.env'), 'utf8');
    return /^\s*MONGODB_DATABASE\s*=\s*["']?([^"'\s#]+)/m.exec(env)?.[1] ?? null;
  } catch {
    return null;
  }
}

/**
 * ⛔ Refuse a database the run may not use. Returns the refusal, or null.
 *
 * 1. **The live one.** The database every owned world and every purge acts
 *    on: when it is `saxonberg_demo`, a wire run would boot a test world over
 *    the live box and purge from it.
 * 2. **One the worktree does not name.** One worktree, one database
 *    (owner, 2026-12-05). A `MONGODB_DATABASE=…` on the command line wins over
 *    the `.env` (dotenv never overrides), and that is how ad hoc databases
 *    were minted. Each costs ~50 collections, Atlas caps the cluster at 500,
 *    and nothing ever dropped them; build-1's boot failed on the cap. With no
 *    `.env` (CI) the environment's name stands.
 */
export function databaseRefusal(): string | null {
  const own = worktreeDatabase();
  const asked = process.env.MONGODB_DATABASE || null;
  const name = asked ?? own;
  if (name === LIVE_DATABASE) {
    return (
      `wire: refusing — the database is '${LIVE_DATABASE}', which backs the live box. ` +
      `A wire run boots and purges test worlds; point MONGODB_DATABASE at the worktree's own.`
    );
  }
  if (own !== null && asked !== null && asked !== own) {
    return (
      `wire: refusing — MONGODB_DATABASE='${asked}', but this worktree's packages/server/.env ` +
      `names '${own}'. One worktree, one database: a database no worktree claims is never ` +
      `dropped and counts against the cluster's 500-collection cap. Unset it, or run from ` +
      `the worktree that owns '${asked}'.`
    );
  }
  return null;
}

/** Wire's own port. 2010 = dev, 2011 = platform e2e, 2012 = here. */
export const WIRE_PORT = Number(process.env.WIRE_PORT ?? 2012);

/**
 * ⭐ The world's own root for runtime state (live-ops): `SAXONBERG_ROOT`,
 * whose `var/` holds the maintenance page and the deploy's stop request —
 * one per port, so two wire worlds never read each other's request.
 */
export const WIRE_STATE_ROOT = join(REPO_ROOT, 'packages', 'wire', '.wire', `root-${WIRE_PORT}`);

/**
 * Is the next world booted ARMED (`SAXONBERG_PLANNED_STOP=1` — a SIGTERM
 * starts the in-game countdown, as on the box)? Set by `bootOwnedWorld`.
 */
let armedNext = false;

/** Where the booted server's stdout lands; the pack check reads it. */
export const WIRE_LOG = join(REPO_ROOT, 'packages', 'wire', '.wire', 'server.log');

let child: ChildProcess | null = null;

/**
 * ⭐ How long a stop waits for the world's own shutdown save before it kills
 * (`WIRE_STOP_GRACE`, ms). A loaded world measured ~3.5 min to capture what
 * it held (test-world-lifecycle-slate § 3), and a kill mid-save loses it — a
 * failure the harness must never manufacture. Every stop the harness makes
 * (the runner's teardown, `stopWorld`, `restartWorld`, the preflight it runs
 * before a boot) uses this one number.
 */
export const WIRE_STOP_GRACE = Number(process.env.WIRE_STOP_GRACE ?? 240_000);

/**
 * ⭐ How long a boot may take before the runner gives up on it
 * (`WIRE_BOOT_TIMEOUT`, ms). A cold boot against a fresh database measured
 * 12–13 min on this box; the old 420 s cut a fresh boot off by its own
 * budget. Both readers (`bootOwnedWorld`, the reuse wait in `global-setup`)
 * read this constant.
 */
export const WIRE_BOOT_BUDGET = Number(process.env.WIRE_BOOT_TIMEOUT ?? 900_000);

/** Where the near-heap-limit snapshot of a world lands (gitignored, CI-excluded). */
export const WIRE_HEAP_DIR = join(REPO_ROOT, 'packages', 'wire', '.wire', 'heap');

/**
 * The environment the spawned server gets — inherited, then SCRUBBED.
 *
 * ⚠⚠ **`VITEST` must not reach it, and this cost a boot to learn.**
 * `packages/server/src/preload.js` registers the call-security loader
 * hook only `if (!process.env.VITEST)`, because under Vitest the
 * security transform arrives through `callSecPlugin` instead. This
 * runner *is* a vitest process, so an inherited environment tells the
 * server it is under test, the loader never registers, no module gets a
 * provenance stamp — and the boot dies on the first `FromModule` policy
 * with `SecurityError: Policy AnyOf(FromModule(...)) denied
 * _registerMergeOnArrivalHook()`. Which reads like a call-security bug
 * and is a leaked environment variable.
 *
 * `NODE_OPTIONS` goes too: a debugger's `--require` bootloader rides in
 * it and has no business in a test world.
 */
/**
 * ⭐ The archive's test fixture (the archive build): the box's directory,
 * the off-box STAND-IN (a local directory that refuses to overwrite), and
 * the "hands" directory the box tool writes share files and its env line
 * into — never the server's own `.env`. A test world gets the first two
 * always; the public key only once a drive's `archive keygen` wrote it.
 */
export const WIRE_ARCHIVE_ROOT = join(REPO_ROOT, 'packages', 'wire', '.wire', 'archive');
export const WIRE_ARCHIVE_DIR = join(WIRE_ARCHIVE_ROOT, 'box');
export const WIRE_ARCHIVE_OFFBOX = join(WIRE_ARCHIVE_ROOT, 'off-box');
export const WIRE_ARCHIVE_HANDS = join(WIRE_ARCHIVE_ROOT, 'hands');
export const WIRE_ARCHIVE_ENV = join(WIRE_ARCHIVE_HANDS, '.env');

/** The public key a drive's `archive keygen` / `rekey` wrote, or undefined. */
function archiveRecipient(): string | undefined {
  try {
    return /^ARCHIVE_RECIPIENT=(\S+)/m.exec(readFileSync(WIRE_ARCHIVE_ENV, 'utf8'))?.[1];
  } catch {
    return undefined; // no key made: copies are not configured, which a world says
  }
}

function serverEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const key of Object.keys(env)) {
    if (key === 'VITEST' || key.startsWith('VITEST_')) delete env[key];
  }
  delete env.NODE_OPTIONS;
  env.AUTH_MODE = 'test';
  env.PORT = String(WIRE_PORT);
  // ⭐⭐ **This world is a TEST FIXTURE, and it has to say so out loud.**
  // `SecurityApi.isTestEnvironment()` is what decides whether a
  // `@TestOnly` Api static exists at all (`WorldClockApi.advance` is the
  // first), and a world the suite booted is exactly the case the marker
  // is for. It cannot be inferred: `VITEST` is scrubbed above on
  // purpose, and `NODE_ENV` is left alone so the server boots the way
  // production does in every other respect. So: an explicit variable,
  // set only here and by nothing that stands up a world somebody plays
  // in.
  env.SAXONBERG_TEST_WORLD = '1';
  // ⭐ Runtime state (live-ops) under this port's own root, and armed only
  // when the drive asks: an unarmed world stops at once on SIGTERM.
  mkdirSync(join(WIRE_STATE_ROOT, 'var'), { recursive: true });
  env.SAXONBERG_ROOT = WIRE_STATE_ROOT;
  if (armedNext) env.SAXONBERG_PLANNED_STOP = '1';
  else delete env.SAXONBERG_PLANNED_STOP;
  // The founder handle resolves through the SHIPPED deploy contract —
  // `OfficeRegistry` reads it at boot exactly as production does.
  env.FOUNDER_GOOGLE_EMAIL = env.FOUNDER_GOOGLE_EMAIL ?? 'founder@e2e.local';
  // ⭐ The host's filter reads the operator's file (moderation-go-live D12).
  // A test world points it at a fixture of INVENTED tokens — no real slur is
  // committed anywhere — exactly as deployment points it at the real list.
  env.HOST_FILTER_FILE = env.HOST_FILTER_FILE ?? join(REPO_ROOT, 'packages', 'wire', 'fixtures', 'host-filter.txt');
  // The archive's fixture: the box and the off-box stand-in, never S3.
  mkdirSync(WIRE_ARCHIVE_DIR, { recursive: true });
  mkdirSync(WIRE_ARCHIVE_OFFBOX, { recursive: true });
  env.ARCHIVE_DIR = WIRE_ARCHIVE_DIR;
  env.ARCHIVE_OFFBOX_URL = `file://${WIRE_ARCHIVE_OFFBOX}`;
  delete env.ARCHIVE_AWS_ACCESS_KEY_ID;
  delete env.ARCHIVE_AWS_SECRET_ACCESS_KEY;
  const recipient = archiveRecipient();
  if (recipient) env.ARCHIVE_RECIPIENT = recipient;
  else delete env.ARCHIVE_RECIPIENT;
  const deployment = extraPackDeployment();
  if (deployment) env.SAXONBERG_DEPLOYMENT_ROOT = deployment;
  return env;
}

/** The test-only fixture packs a world can be booted with (`WIRE_EXTRA_PACKS`), one directory each. */
export const WIRE_FIXTURE_PACKS = join(REPO_ROOT, 'packages', 'wire', 'fixtures', 'packs');

/** The deployment manifest an extra-pack world boots from (gitignored, rewritten at every boot). */
const WIRE_DEPLOYMENT = join(REPO_ROOT, 'packages', 'wire', '.wire', 'deployment');

/**
 * ⭐ The extra-pack switch (paths W4/drive 18–19): `WIRE_EXTRA_PACKS=<dir>,…`
 * boots the world with fixture packs from {@link WIRE_FIXTURE_PACKS} beside the
 * shipped ones — a second listing under a shipped app's word, an archetype
 * named like a shipped one — through the installer's own door, the
 * deployment manifest (content-packs.md § Discovery): a manifest under
 * `.wire/deployment` that lists the workspace's packs plus the fixtures, with
 * each fixture linked into its `node_modules`. The shipped packs resolve
 * upward from there to the workspace's own `node_modules`, so nothing about
 * them changes. No server code knows about it; unset, it does nothing.
 *
 * Returns the manifest's directory, or null when no extra pack is asked for.
 */
function extraPackDeployment(): string | null {
  const asked = (process.env.WIRE_EXTRA_PACKS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (asked.length === 0) return null;
  const root = JSON.parse(readFileSync(join(REPO_ROOT, 'package.json'), 'utf8')) as {
    dependencies?: Record<string, string>;
  };
  const dependencies: Record<string, string> = {};
  for (const [name, spec] of Object.entries(root.dependencies ?? {})) {
    if (name.startsWith('@saxonberg/content-')) dependencies[name] = spec;
  }
  rmSync(WIRE_DEPLOYMENT, { recursive: true, force: true });
  mkdirSync(join(WIRE_DEPLOYMENT, 'node_modules', '@saxonberg'), { recursive: true });
  for (const dir of asked) {
    const source = join(WIRE_FIXTURE_PACKS, dir);
    const pkgFile = join(source, 'package.json');
    if (!existsSync(pkgFile)) {
      throw new Error(`wire: WIRE_EXTRA_PACKS names '${dir}', which has no package.json under ${WIRE_FIXTURE_PACKS}`);
    }
    const name = (JSON.parse(readFileSync(pkgFile, 'utf8')) as { name: string }).name;
    if (!name.startsWith('@saxonberg/content-')) {
      throw new Error(`wire: fixture pack '${dir}' is named '${name}' — a pack is '@saxonberg/content-<id>'`);
    }
    dependencies[name] = `link:${source}`;
    symlinkSync(source, join(WIRE_DEPLOYMENT, 'node_modules', name), 'dir');
  }
  writeFileSync(
    join(WIRE_DEPLOYMENT, 'package.json'),
    JSON.stringify({ name: 'wire-extra-pack-deployment', private: true, dependencies }, null, 2),
  );
  return WIRE_DEPLOYMENT;
}

/**
 * ⭐ `WIRE_CPU_PROF=<dir>` profiles the world (crowded-rooms W0): the flags
 * ride `tsx`'s command line, which hands them to the server's node (Node 22
 * refuses `--cpu-prof` in `NODE_OPTIONS`). The profile is written at a clean
 * exit — stop the world with SIGTERM, which it handles.
 */
function serverArgs(): string[] {
  const prof = process.env.WIRE_CPU_PROF;
  const flags = prof ? ['--cpu-prof', `--cpu-prof-dir=${prof}`] : [];
  // ⭐ The heap diagnostic rides every world this runner starts — owned, kept
  // and restarted alike all come through here, so none can lose it (the
  // hand-rolled restarts each did). One snapshot, written near the limit.
  // `WIRE_HEAP_SNAPSHOT=0` drops it (a runner short of disk).
  if (process.env.WIRE_HEAP_SNAPSHOT !== '0') {
    mkdirSync(WIRE_HEAP_DIR, { recursive: true });
    flags.push('--heapsnapshot-near-heap-limit=1', `--diagnostic-dir=${WIRE_HEAP_DIR}`);
  }
  return ['exec', 'tsx', ...flags, 'src/preload.js'];
}

/**
 * Run the dev preflight on the wire port, with the stop grace: a stale wire
 * world it finds is given the time to save, never the preflight's 2 s
 * default (right for `pnpm dev`, wrong for a world holding players).
 */
async function preflight(): Promise<void> {
  await new Promise<void>((done) => {
    const pre = spawn(
      'node',
      [join(SERVER_DIR, 'scripts', 'dev-preflight.mjs'), String(WIRE_PORT), 'server'],
      {
        cwd: SERVER_DIR,
        stdio: 'ignore',
        env: { ...process.env, PREFLIGHT_GRACE_MS: String(WIRE_STOP_GRACE) },
      },
    );
    pre.on('exit', () => done());
    pre.on('error', () => done());
  });
}

async function answering(url: string): Promise<boolean> {
  try {
    const res = await fetch(`${url}/healthz`, {
      signal: AbortSignal.timeout(3_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Boot a world on {@link WIRE_PORT} and resolve when it answers, within
 * {@link WIRE_BOOT_BUDGET}. ⚠ A test file never calls this: a restart is the
 * harness's `restartWorld()`, which stops the world with its grace first
 * (`lint:wire-content` refuses a test file that imports it).
 */
export async function bootOwnedWorld(opts: { armed?: boolean } = {}): Promise<string> {
  armedNext = opts.armed === true;
  const refusal = databaseRefusal();
  if (refusal) throw new Error(refusal);
  const url = `http://localhost:${WIRE_PORT}`;
  mkdirSync(dirname(WIRE_LOG), { recursive: true });

  // Reap a stale wire server on our own port. Never touches 2010/2011.
  await preflight();

  // ⚠ The last world's log is the only witness to how it ended: a silent death
  // on 2026-11-07 could not be read back because the next boot overwrote it.
  if (existsSync(WIRE_LOG)) renameSync(WIRE_LOG, `${WIRE_LOG}.prev`);

  if (keepWorld()) {
    // ⭐ A KEPT world outlives this run: detached, logging straight to the
    // file (a pipe would die with us), and recorded so `WIRE_REUSE=1` can
    // attach to it — the iteration loop then costs no boot at all.
    const fd = openSync(WIRE_LOG, 'w');
    child = spawn('pnpm', serverArgs(), {
      cwd: SERVER_DIR,
      env: serverEnv(),
      stdio: ['ignore', fd, fd],
      detached: true,
    });
    child.unref();
    writeFileSync(
      KEPT_WORLD,
      JSON.stringify({ pid: child.pid, port: WIRE_PORT, url }, null, 2),
    );
  } else {
    const log = createWriteStream(WIRE_LOG, { flags: 'w' });
    child = spawn('pnpm', serverArgs(), {
      cwd: SERVER_DIR,
      env: serverEnv(),
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    // ⚠ Two sources into one stream: `pipe` ends the stream when EITHER
    // source ends, and the other then writes after end — an unhandled
    // error that cost sugar's restart run its whole result (2026-11-15).
    // The stream ends once, when the child has closed both.
    child.stdout?.pipe(log, { end: false });
    child.stderr?.pipe(log, { end: false });
    child.on('close', () => log.end());
  }
  child.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      console.error(`wire: the owned server exited with code ${code}`);
    }
  });

  // The pack check reads the installer's own boot lines out of this log,
  // which is the one place a TRUE reading of the installed packs exists.
  process.env.WIRE_SERVER_LOG = WIRE_LOG;

  const budget = WIRE_BOOT_BUDGET;
  const deadline = Date.now() + budget;
  for (;;) {
    if (await answering(url)) return url;
    if (child.exitCode !== null) {
      throw new Error(
        `wire: the owned server died during boot (code ${child.exitCode}). ` +
          `Its log is ${WIRE_LOG}`
      );
    }
    if (Date.now() > deadline) {
      throw new Error(
        `wire: the owned server did not answer on ${url} within ` +
          `${Math.round(budget / 1000)}s. Its log is ${WIRE_LOG}`
      );
    }
    await new Promise((r) => setTimeout(r, 2_000));
  }
}

/**
 * Reap whatever Saxonberg server holds the wire port — the preflight
 * `bootOwnedWorld` runs first. ⭐ The run's last act (global teardown):
 * a restart test reboots the world from INSIDE the test worker, so the
 * world standing at the end may be one this module's `child` never knew.
 */
export async function reapOwnedPort(): Promise<void> {
  if (listenerPid() !== null) console.log(describeStop(await stopWorldWithin(WIRE_STOP_GRACE)));
  await preflight();
}

/**
 * ⭐ `WIRE_KEEP_WORLD=1`: leave the booted world standing when the run
 * ends, for `WIRE_REUSE=1` runs to attach to (stop it with
 * `kill -- -<pid>` — the process GROUP — from `.wire/kept-world.json`). The drive loop is boot-bound
 * — six minutes a world — and most iterations change only a drive file.
 */
export function keepWorld(): boolean {
  // ⚠⚠ A run REUSING a standing world keeps whatever it restarts. A restart step
  // reboots from inside the test worker; piped through that worker, the new world
  // dies with it, exit 1 and no line in its log (its log is the pipe). Measured
  // 2026-11-07; the silent death of a standing world that afternoon had this shape.
  return process.env.WIRE_KEEP_WORLD === '1' || process.env.WIRE_REUSE === '1';
}

/** Where a kept world is recorded. */
export const KEPT_WORLD = join(REPO_ROOT, 'packages', 'wire', '.wire', 'kept-world.json');

/** The kept world, if one is recorded: `{ pid, port, url }`. */
export function keptWorld(): { pid: number; port: number; url: string } | null {
  try {
    return JSON.parse(readFileSync(KEPT_WORLD, 'utf8')) as { pid: number; port: number; url: string };
  } catch {
    return null;
  }
}

/** Forget a kept world that no longer answers. */
export function forgetKeptWorld(): void {
  rmSync(KEPT_WORLD, { force: true });
}

/**
 * Stop the world this runner started, with the stop grace, and say how it
 * went. A no-op if it started none, or kept it.
 */
export async function stopOwnedWorld(): Promise<void> {
  if (keepWorld()) {
    const kept = keptWorld();
    if (kept) {
      console.log(
        `\nwire: KEPT the world at ${kept.url} (pid ${kept.pid}). ` +
          `Attach with WIRE_REUSE=1; stop it (its whole process group) with: kill -- -${kept.pid}\n`,
      );
    }
    child = null;
    return;
  }
  if (!child || child.exitCode !== null) return;
  if (listenerPid() !== null) {
    console.log(describeStop(await stopWorldWithin(WIRE_STOP_GRACE)));
    return;
  }
  // Started, but never came to listen (a boot that died): end the wrapper.
  const dying = child;
  child = null;
  dying.kill('SIGTERM');
}

/* ──────────────────────── a timed stop ──────────────────────── */

/** What the world's own shutdown said, parsed from its log. */
export interface ShutdownReport {
  captured: number;
  failed: number | null;
  ms: number | null;
}

/** How a stop with a grace went. */
export interface TimedStop {
  /** Wall ms from SIGTERM to the process gone. */
  exitedMs: number;
  /** True when the grace ran out and the process was SIGKILLed. */
  killed: boolean;
  /** The `shutdown captured …` line, or `null` when the world never wrote it. */
  report: ShutdownReport | null;
}

/** The pid listening on the wire port, or `null`. */
export function listenerPid(): number | null {
  const pid = Number(
    spawnSync('lsof', ['-ti', `tcp:${WIRE_PORT}`, '-sTCP:LISTEN']).stdout?.toString().trim().split('\n')[0] ?? '',
  );
  return pid > 0 ? pid : null;
}

/**
 * ⭐ The one timed stop: SIGTERM the listener on the wire port, wait for it to
 * exit, and SIGKILL **that PID** when `graceMs` runs out. Returns how long it
 * took, whether it was killed, and the shutdown's own report from the log —
 * the save a world makes when it stops is what this measures. The world is
 * left stopped. Every other stop in the harness is this with the grace.
 *
 * @throws when nothing listens on the wire port.
 */
export async function stopWorldWithin(graceMs: number): Promise<TimedStop> {
  const pid = listenerPid();
  if (pid === null) throw new Error(`stopWorldWithin: nothing listens on ${WIRE_PORT}`);
  const alive = (): boolean => {
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  };
  const t0 = Date.now();
  process.kill(pid, 'SIGTERM');
  let killed = false;
  while (alive()) {
    if (Date.now() - t0 >= graceMs) {
      process.kill(pid, 'SIGKILL');
      killed = true;
      break;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  const exitedMs = Date.now() - t0;
  // Let the log pipe flush; the wrapper (pnpm → tsx) follows its child out.
  await new Promise((r) => setTimeout(r, 500));
  const wrapper = child;
  child = null;
  if (wrapper && wrapper.exitCode === null) wrapper.kill('SIGTERM');
  return { exitedMs, killed, report: lastShutdownReport() };
}

/**
 * ⭐ Kill the listener on the wire port with NO shutdown save (money-sweep
 * D9) — SIGKILL first, never a SIGTERM: a SIGTERM even an instant ahead of the
 * kill lets the shutdown sweep start, and the drive needs a crash, not a
 * short stop. Waits until the process is gone; the world is left stopped.
 *
 * @throws when nothing listens on the wire port.
 */
export async function killWorldNow(): Promise<TimedStop> {
  const pid = listenerPid();
  if (pid === null) throw new Error(`killWorldNow: nothing listens on ${WIRE_PORT}`);
  const t0 = Date.now();
  process.kill(pid, 'SIGKILL');
  for (;;) {
    try {
      process.kill(pid, 0);
    } catch {
      break;
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  const exitedMs = Date.now() - t0;
  const wrapper = child;
  child = null;
  if (wrapper && wrapper.exitCode === null) wrapper.kill('SIGTERM');
  return { exitedMs, killed: true, report: null };
}

/** The line every stop prints: how long, and what the save said — or that it was killed. */
export function describeStop(stop: TimedStop): string {
  const s = (stop.exitedMs / 1000).toFixed(1);
  if (stop.killed) {
    return `wire: world KILLED at the ${s}s grace; no shutdown report — what it held may be lost`;
  }
  if (!stop.report) return `wire: world stopped in ${s}s — it wrote no shutdown report`;
  return (
    `wire: world stopped in ${s}s — shutdown captured ${stop.report.captured} host(s), ` +
    `${stop.report.failed ?? 0} failed`
  );
}

/** The last `shutdown captured …` line in the world's log, parsed. */
export function lastShutdownReport(): ShutdownReport | null {
  if (!existsSync(WIRE_LOG)) return null;
  const all = [
    ...readFileSync(WIRE_LOG, 'utf8').matchAll(
      /shutdown captured (\d+) persistable host\(s\)(?: in (\d+) ms)?(?: \((\d+) failed\))?/g,
    ),
  ];
  const m = all[all.length - 1];
  if (!m) return null;
  return {
    captured: Number(m[1]),
    ms: m[2] !== undefined ? Number(m[2]) : null,
    failed: m[3] !== undefined ? Number(m[3]) : null,
  };
}
