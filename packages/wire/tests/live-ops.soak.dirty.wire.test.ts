/**
 * ⛔ **A SOAK file** (span steps — `pnpm wire:soak live-ops`, run by the soak
 * lane after merge, never in a blocking run). The span twin of
 * `live-ops.dirty.wire.test.ts`: the live-ops requirements' three soak steps
 * (the plan's *Test & gate strategy*, the soak paragraph).
 *
 * 1. **A week on the box following master** (`span · the ledger`): every
 *    merge on `git log --first-parent` of the followed ref inside the
 *    ledger's newest week is on it as applied or waiting (none missing), no
 *    merge is applied twice, no `apply` row names a merge that is not on the
 *    branch, and merges were applied in the branch's order (ruling 7). Its
 *    staged twins are the blocking drive's steps 7–12.
 * 2. **The save trend** (`span · the ledger`, #197's watch): every `stop`
 *    row's `saveMs` is under the systemd unit's bound (`TimeoutStopSec` in
 *    `deploy/dev/saxonberg.service`), and the trend is logged for the lane to
 *    set beside the last run. A restart here adds this world's own stop row
 *    first, so the step never reads an empty ledger. Its staged twin is the
 *    blocking drive's step 6 report.
 * 3. **Friday** (`span · the release`): the newest release tag
 *    (`YYYY.WW.N`) names a commit on master; its week's notes are in
 *    `docs/releases/<YYYY.WW>.md` on master, every line citing its merge
 *    (`!<iid>` or a sha); its Docker image is published under the tag; and
 *    `docker compose up` with `deploy/prod/`'s compose file and that image
 *    brings up a world that answers `/healthz`. Its staged twin is W8's
 *    `docker build` and the blocking drive's step 17.
 *
 * ⚠⚠ **Whose ledger.** Steps 1 and 2 read `update_events` through
 * `storedRows` — the database of the world the harness runs against, as
 * every drive reads its world. A world that never followed master has no
 * `apply` rows, and a ledger whose applies span less than a week cannot
 * hold step 1: it SKIPS and says why. **A skip is not a pass** — step 1
 * holds only against a database that has followed master for a week (the
 * box's). Step 3 skips likewise before the first Friday tag, and where the
 * lane has no `docker`.
 *
 * ⚠ `.dirty.`: it restarts the world (a stop and a boot row on
 * `update_events`, which a reset keeps), and step 3 stops the wire world and
 * boots the release image against the same database (installing that
 * release's packs over it) before restarting the wire world.
 *
 * Run (after `reset:db`): `WIRE_BOOT=1 WIRE_PORT=<port> WIRE_BOOT_TIMEOUT=2400000
 * WIRE_SOAK=1 npx vitest run tests/live-ops.soak.dirty.wire.test.ts`.
 */

import { describe as suite, it, expect, afterAll } from 'vitest';
import { execFileSync, spawnSync } from 'child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { declareFile, storedRows, restartWorld, stopWorld, isOwnedTestWorld, SERVER_URL } from '../src/harness';

export const DIRTY_REASON =
  'restarts the world, writing stop and boot rows to update_events, which a reset keeps; step 3 stops the wire ' +
  "world and boots the Friday release's image against the same database, installing that release's packs over it";

declareFile({
  file: 'live-ops.soak.dirty.wire.test.ts',
  packs: ['platform'],
  dirtyReason: DIRTY_REASON,
});

const REPO_ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '..', '..', '..');
const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;
/** The ref the box follows (`SAXONBERG_FOLLOW` on the box). */
const FOLLOWED = process.env.SAXONBERG_FOLLOW?.trim() || 'origin/master';
const IMAGE = 'registry.gitlab.com/panterasbox/saxonberg';
/** How long the release image's cold boot may take before step 3 fails (the unit's TimeoutStartSec). */
const IMAGE_BOOT_MS = 15 * 60_000;

type Row = Record<string, unknown> & { kind: string; at: number };

const ledger = (): Row[] => (storedRows('update_events') as Row[]).sort((a, b) => a.at - b.at);
const log = (label: string, text: string): void => console.info(`[live-ops soak] ${label}: ${text.slice(0, 1200)}`);

function git(args: string[]): string {
  return execFileSync('git', args, { cwd: REPO_ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

/** One merge on the followed ref's first-parent line: its sha, commit time and MR number. */
interface Merge {
  sha: string;
  atMs: number;
  iid: number | null;
}

/** The first-parent merges of the followed ref committed in `[fromMs, toMs)`, oldest first. */
function mergesBetween(fromMs: number, toMs: number): Merge[] {
  const out = git(['log', '--first-parent', `--since=@${Math.floor(fromMs / 1000)}`, '--format=%H%x1f%ct%x1f%B%x1e', FOLLOWED]);
  return out
    .split('\x1e')
    .map((rec) => rec.trim())
    .filter((rec) => rec.length > 0)
    .map((rec) => {
      const [sha = '', ct = '0', body = ''] = rec.split('\x1f');
      const iid = /See merge request [\w./-]+!(\d+)/.exec(body)?.[1];
      return { sha, atMs: Number(ct) * 1000, iid: iid ? Number(iid) : null };
    })
    .filter((m) => m.atMs >= fromMs && m.atMs < toMs)
    .reverse();
}

/** The unit's stop bound, in ms — `TimeoutStopSec` in the box's systemd unit. */
function unitStopBoundMs(): number {
  const unit = readFileSync(join(REPO_ROOT, 'deploy', 'dev', 'saxonberg.service'), 'utf8');
  const s = /^TimeoutStopSec=(\d+)\s*$/m.exec(unit)?.[1];
  if (!s) throw new Error('deploy/dev/saxonberg.service names no TimeoutStopSec');
  return Number(s) * 1000;
}

function hasDocker(): boolean {
  return spawnSync('docker', ['version', '--format', '{{.Server.Version}}'], { encoding: 'utf8' }).status === 0;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let composeDir: string | null = null;

function compose(args: string[]): ReturnType<typeof spawnSync> {
  if (composeDir === null) throw new Error('compose: no project directory');
  return spawnSync(
    'docker',
    ['compose', '-p', 'live-ops-soak', '-f', join(composeDir, 'docker-compose.yml'), '-f', join(composeDir, 'override.yml'), ...args],
    { cwd: composeDir, encoding: 'utf8', env: { ...process.env } },
  );
}

afterAll(() => {
  if (composeDir !== null) {
    compose(['down', '-v', '--remove-orphans']);
    rmSync(composeDir, { recursive: true, force: true });
    composeDir = null;
  }
});

// A restart and a stop of the world exist only for a world the suite booted (WIRE_BOOT=1).
suite.skipIf(!isOwnedTestWorld())('live ops — the soak drive', () => {
  it('1. [span · the ledger] a week following master: every merge applied or waiting, none missing, none twice, in order', async (ctx) => {
    const applies = ledger().filter((r) => r.kind === 'apply');
    if (applies.length === 0) {
      log('1 SKIPPED', `this world's ledger has no apply rows — it did not follow ${FOLLOWED}. A skip is not a pass: run it against a database that has followed master for a week (the box's).`);
      ctx.skip();
      return;
    }
    const newest = applies.at(-1)!.at;
    const from = newest - WEEK_MS;
    if (applies[0]!.at > from) {
      log('1 SKIPPED', `the ledger's applies span ${((newest - applies[0]!.at) / DAY_MS).toFixed(1)} days, under a week. A skip is not a pass.`);
      ctx.skip();
      return;
    }

    const week = applies.filter((r) => r.at >= from);
    const merges = mergesBetween(from, newest).filter((m) => m.iid !== null);
    const onBranch = new Set(mergesBetween(from - WEEK_MS, Date.now()).map((m) => m.iid));
    log('1', `${merges.length} merges on ${FOLLOWED} in the week; ${week.length} apply rows`);

    // None missing: each merge is on the ledger, applied or waiting (or held / failed — each named).
    const missing = merges.filter((m) => !week.some((r) => r.iid === m.iid));
    expect(missing.map((m) => `!${m.iid} ${m.sha.slice(0, 8)}`), 'merges in neither list').toEqual([]);

    // None twice: one `applied` row per merge at most.
    const applied = week.filter((r) => r.outcome === 'applied');
    const twice = [...new Set(applied.map((r) => r.iid))].filter((iid) => applied.filter((r) => r.iid === iid).length > 1);
    expect(twice, 'merges applied twice').toEqual([]);

    // Nothing that is not on the branch.
    const stray = week.filter((r) => typeof r.iid === 'number' && !onBranch.has(r.iid as number)).map((r) => r.iid);
    expect(stray, 'apply rows naming a merge not on the followed branch').toEqual([]);

    // In order (ruling 7): the applied merges keep the branch's first-parent order.
    const order = new Map(merges.map((m, i) => [m.iid, i]));
    const seq = applied.map((r) => order.get(r.iid as number)).filter((i): i is number => i !== undefined);
    expect(seq, 'merges applied out of branch order').toEqual([...seq].sort((a, b) => a - b));

    const waiting = week.filter((r) => r.outcome === 'waiting').map((r) => `!${r.iid} (${r.cause ?? r.need})`);
    log('1', `applied ${applied.length}; waiting ${waiting.join(', ') || 'none'}`);
  }, 120_000);

  it("2. [span · the ledger] the save trend: every stop's saveMs is under the unit's bound", async () => {
    // This world's own stop row first, so the step never reads an empty ledger.
    await restartWorld();
    const bound = unitStopBoundMs();
    const stops = ledger().filter((r) => r.kind === 'stop');
    expect(stops.length, 'the restart wrote a stop row').toBeGreaterThan(0);
    for (const s of stops) {
      expect(typeof s.saveMs, `the stop at ${new Date(s.at).toISOString()} records its save`).toBe('number');
      expect(s.saveMs as number, `the save at ${new Date(s.at).toISOString()} (${s.saved} saved)`).toBeLessThan(bound);
    }
    const trend = stops.slice(-14).map((s) => `${new Date(s.at).toISOString().slice(0, 16)} ${s.saveMs}ms/${s.saved}`);
    log('2', `bound ${bound} ms; the last ${trend.length}: ${trend.join(' · ')}`);
  }, 2_400_000);

  it('3. [span · the release] Friday: the notes cite their merges, the tag is on master, the image is published and compose brings up a world', async (ctx) => {
    const tags = git(['ls-remote', '--tags', '--refs', 'origin', '20*'])
      .split('\n')
      .map((l) => l.split('\t'))
      .map(([sha = '', ref = '']) => ({ sha, tag: ref.replace('refs/tags/', '') }))
      .filter((t) => /^\d{4}\.\d{2}\.\d+$/.test(t.tag))
      .sort((a, b) => a.tag.localeCompare(b.tag, 'en', { numeric: true }));
    const release = tags.at(-1);
    if (!release) {
      log('3 SKIPPED', 'no release tag yet — no Friday has run since the schedule began. A skip is not a pass.');
      ctx.skip();
      return;
    }
    log('3', `the release is ${release.tag} at ${release.sha.slice(0, 8)}`);

    // The tag names a commit on master.
    expect(spawnSync('git', ['merge-base', '--is-ancestor', release.sha, FOLLOWED], { cwd: REPO_ROOT }).status, `${release.tag} is on ${FOLLOWED}`).toBe(0);

    // The notes: the week's copy on master, every line citing its merge.
    const week = release.tag.split('.').slice(0, 2).join('.');
    const notesPath = `docs/releases/${week}.md`;
    const notes = spawnSync('git', ['show', `${FOLLOWED}:${notesPath}`], { cwd: REPO_ROOT, encoding: 'utf8' });
    expect(notes.status, `${notesPath} is on ${FOLLOWED}`).toBe(0);
    const lines = notes.stdout.split('\n').filter((l) => /^\s*[-*•]\s/.test(l));
    expect(lines.length, 'the notes list the week').toBeGreaterThan(0);
    const uncited = lines.filter((l) => !/!\d+|\b[0-9a-f]{7,40}\b/.test(l) && !/reboot|crash/i.test(l));
    expect(uncited, 'notes lines citing no merge').toEqual([]);

    if (!hasDocker()) {
      log('3 SKIPPED (image)', 'no docker on this machine — the image and compose checks did not run. A skip is not a pass.');
      ctx.skip();
      return;
    }

    // The image is published under the tag.
    const image = `${IMAGE}:${release.tag}`;
    const pull = spawnSync('docker', ['pull', '--quiet', image], { encoding: 'utf8' });
    expect(pull.status, `docker pull ${image}: ${pull.stderr}`).toBe(0);

    // `docker compose up` with deploy/prod/'s compose file, the app alone, on this world's port and database.
    composeDir = mkdtempSync(join(tmpdir(), 'live-ops-compose-'));
    writeFileSync(join(composeDir, 'docker-compose.yml'), readFileSync(join(REPO_ROOT, 'deploy', 'prod', 'docker-compose.yml')));
    writeFileSync(join(composeDir, 'Caddyfile'), readFileSync(join(REPO_ROOT, 'deploy', 'prod', 'Caddyfile')));
    const env = join(composeDir, '.env');
    writeFileSync(env, readFileSync(join(REPO_ROOT, 'packages', 'server', '.env')));
    chmodSync(env, 0o600);
    const port = new URL(SERVER_URL()).port;
    writeFileSync(
      join(composeDir, 'override.yml'),
      ['services:', '  app:', '    network_mode: host', '    expose: !reset []', '    environment:', `      PORT: "${port}"`, ''].join('\n'),
    );

    process.env.IMAGE_TAG = release.tag;
    await stopWorld();
    const up = compose(['up', '-d', 'app']);
    expect(up.status, `docker compose up: ${String(up.stderr)}`).toBe(0);

    const t0 = Date.now();
    let healthy = false;
    while (Date.now() - t0 < IMAGE_BOOT_MS) {
      try {
        const res = await fetch(`${SERVER_URL()}/healthz`);
        if (res.ok) {
          healthy = true;
          break;
        }
      } catch {
        // not listening yet
      }
      await sleep(5_000);
    }
    if (!healthy) log('3', `the release world's log tail: ${String(compose(['logs', '--tail', '60', 'app']).stdout)}`);
    expect(healthy, `the ${release.tag} image answered /healthz within ${IMAGE_BOOT_MS / 60_000} min`).toBe(true);
    log('3', `the ${release.tag} image came up in ${((Date.now() - t0) / 1000).toFixed(0)} s`);

    compose(['down', '-v', '--remove-orphans']);
    rmSync(composeDir, { recursive: true, force: true });
    composeDir = null;
    await restartWorld();
  }, 2_400_000);
});
