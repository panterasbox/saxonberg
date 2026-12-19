/**
 * MasterFollower's look, over a fixture tree and a mocked checkout: a merge
 * is held when ANY file its reload set would re-evaluate has a live edit
 * (not only the files it changed); a merge whose client bundle cannot be
 * had waits, and the merges behind it wait behind it; a failed load whose
 * rewind also fails stops the follower; the world's zero stops it after the
 * merge in flight; and a bundle with a link or a path that climbs out is
 * refused before anything is unpacked.
 */

import "../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { execFileSync } from 'child_process';
import { existsSync, linkSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { MasterFollower } from '../MasterFollower';
import { PersistenceManager } from '../PersistenceManager';
import { GitApi, type FollowedMerge, type UpstreamRead } from '../../mud/api/git';
import { AppApi } from '../../mud/api/app';
import { HotReloadApi } from '../../mud/api/hot-reload';
import { SubscriptionApi } from '../../mud/api/subscription';
import { Collections } from '../../mud/lib/persistence/Collections';
import { DeployNeed } from '../../mud/lib/update/DeployNeed';

const REPO = '/repo';
const MUD = `${REPO}/packages/server/src/mud`;
const HELPER = 'packages/server/src/mud/lib/x/Helper.ts';
const USER = 'packages/server/src/mud/platform/idea/cmd/x/UseController.ts';
const OTHER = 'packages/server/src/mud/platform/idea/cmd/x/OtherController.ts';

/** The tree on disk: a helper, the controller that imports it, and a lone controller. */
const SOURCES = new Map<string, string>([
  [`${REPO}/${HELPER}`, `export class Helper {}\n`],
  [`${REPO}/${USER}`, `import { Helper } from '../../../../lib/x/Helper';\nexport default class UseController { h = Helper; }\n`],
  [`${REPO}/${OTHER}`, `export default class OtherController {}\n`],
]);

function merge(n: number, files: string[], texts: Record<string, string> = {}): FollowedMerge {
  return {
    sha: `${n}`.padEnd(40, 'a'),
    parent: `${n - 1}`.padEnd(40, 'a'),
    iid: 900 + n,
    title: `merge ${n}`,
    files: files.map((path) => ({ path, status: 'M' })),
    texts: Object.fromEntries(files.map((f) => [f, texts[f] ?? SOURCES.get(`${REPO}/${f}`) ?? ''])),
  };
}

function read(ahead: FollowedMerge[], dirty: string[] = []): UpstreamRead {
  return { ref: 'origin/master', head: '0'.padEnd(40, 'a'), target: 'f'.padEnd(40, 'f'), ahead, since: [], dirty, refusal: null };
}

/** A follower of its own, following `origin/master`, over the fixture tree. */
function follower(): MasterFollower {
  const f = new (MasterFollower as unknown as new () => MasterFollower)();
  (f as unknown as { ref: string }).ref = 'origin/master';
  vi.spyOn(f, 'scanSources').mockReturnValue({
    sources: new Map(SOURCES),
    layout: { mudRoot: MUD, packages: new Map() },
    repoRoot: REPO,
  });
  return f;
}

const look = (f: MasterFollower): Promise<void> => (f as unknown as { look(): Promise<void> }).look();

describe('MasterFollower — the look', () => {
  let saved: Record<string, unknown>[];
  let advanced: string[];

  beforeEach(() => {
    vi.restoreAllMocks();
    saved = [];
    advanced = [];
    const pm = PersistenceManager.get();
    vi.spyOn(pm, 'find').mockResolvedValue([]);
    vi.spyOn(pm, 'save').mockImplementation(async (collection, doc) => {
      if (collection === Collections.UpdateEvents) saved.push(doc as Record<string, unknown>);
      return 'id';
    });
    vi.spyOn(AppApi, 'isWorldOpen').mockReturnValue(true);
    vi.spyOn(AppApi, 'recordVersion').mockImplementation(() => {});
    vi.spyOn(AppApi, 'setting').mockReturnValue('');
    vi.spyOn(GitApi, 'head').mockResolvedValue(null);
    vi.spyOn(GitApi, 'advanceTo').mockImplementation(async (sha: string) => {
      advanced.push(sha);
    });
    vi.spyOn(GitApi, 'rewindTo').mockResolvedValue();
    vi.spyOn(HotReloadApi, 'reloadSet').mockImplementation(async (paths) => ({ reloaded: [...paths] }) as never);
    vi.spyOn(SubscriptionApi, 'poke').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.CLIENT_DIST;
    delete process.env.SAXONBERG_CLIENT_BUNDLES;
  });

  it('⭐ holds a merge when a DEPENDENT in its reload set has a live edit, not only a file it changed', async () => {
    const f = follower();
    const m = merge(1, [HELPER]);
    vi.spyOn(GitApi, 'upstream').mockResolvedValue(read([m, merge(2, [OTHER])], [USER]));
    await look(f);
    const status = await f.status();
    expect(status.held).toEqual({ merge: { sha: m.sha, iid: 901, title: 'merge 1' }, file: USER });
    expect(status.behind?.merges.map((x) => x.iid)).toEqual([902]);
    expect(advanced).toEqual([]);
    expect(saved).toMatchObject([{ kind: 'apply', outcome: 'held', held: USER }]);
  });

  it('a live edit nowhere in the set holds nothing', async () => {
    const f = follower();
    vi.spyOn(GitApi, 'upstream').mockResolvedValue(read([merge(1, [HELPER])], [OTHER]));
    await look(f);
    expect((await f.status()).held).toBeNull();
    expect(advanced).toEqual(['1'.padEnd(40, 'a')]);
  });

  it('⭐ a merge whose client bundle cannot be had waits, and every merge behind it waits behind it; update names it only after the patience', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'follower-client-'));
    try {
      mkdirSync(join(dir, 'dist'));
      process.env.CLIENT_DIST = join(dir, 'dist');
      process.env.SAXONBERG_CLIENT_BUNDLES = `file://${join(dir, 'bundles')}`;
      const f = follower();
      const m = merge(1, ['packages/client/src/App.tsx']);
      vi.spyOn(GitApi, 'upstream').mockResolvedValue(read([m, merge(2, [OTHER])]));
      vi.spyOn(console, 'info').mockImplementation(() => {});
      let now = 1_000_000;
      vi.spyOn(Date, 'now').mockImplementation(() => now);
      const line = { sha: m.sha, iid: 901, title: 'merge 1' };
      const behind = { blocker: line, merges: [{ sha: '2'.padEnd(40, 'a'), iid: 902, title: 'merge 2' }] };
      await look(f);
      // CI may still be building it: nothing new, the merges behind wait behind it.
      let status = await f.status();
      expect(status.client).toBeNull();
      expect(status.behind).toEqual(behind);
      now += (DeployNeed.BUNDLE_PATIENCE_MIN * 60_000) - 1;
      await look(f);
      expect((await f.status()).client).toBeNull();
      // Missing for the whole patience: the build failed.
      now += 1;
      await look(f);
      status = await f.status();
      expect(status.client).toEqual(line);
      expect(status.behind).toEqual(behind);
      expect(advanced).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('⭐ a failed load whose rewind also fails records it and stops following until a reboot', async () => {
    const f = follower();
    const upstream = vi.spyOn(GitApi, 'upstream').mockResolvedValue(read([merge(1, [OTHER]), merge(2, [OTHER])]));
    vi.spyOn(HotReloadApi, 'reloadSet').mockRejectedValue(new Error('boom at evaluation'));
    vi.spyOn(GitApi, 'rewindTo').mockRejectedValue(new Error('reset --keep refused'));
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    await look(f);
    const status = await f.status();
    expect(status.failed?.iid).toBe(901);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ outcome: 'failed' });
    expect(String(saved[0]!.error)).toContain('the rewind failed too: reset --keep refused');
    expect(err.mock.calls.some((c) => String(c[0]).includes('the disk and the running code now disagree'))).toBe(true);
    // Stopped: a later look reads nothing, even when the ref moves.
    upstream.mockClear();
    await look(f);
    expect(upstream).not.toHaveBeenCalled();
  });

  it('⭐ the zero stops it: the merge in flight finishes, its row lands before the stop settles, and nothing after it applies', async () => {
    const f = follower();
    vi.spyOn(GitApi, 'upstream').mockResolvedValue(read([merge(1, [OTHER]), merge(2, [OTHER])]));
    let stopped: Promise<void> | null = null;
    let settled = false;
    vi.spyOn(GitApi, 'advanceTo').mockImplementation(async (sha: string) => {
      advanced.push(sha);
      // The world reaches zero while the first merge is being applied.
      stopped ??= f.stop().then(() => {
        settled = true;
        expect(saved.map((r) => r.outcome)).toEqual(['applied']);
      });
    });
    await look(f);
    expect(stopped).not.toBeNull();
    await stopped;
    expect(settled).toBe(true);
    expect(advanced).toEqual(['1'.padEnd(40, 'a')]);
    expect(saved).toHaveLength(1);
    // No look starts again.
    const upstream = vi.spyOn(GitApi, 'upstream');
    upstream.mockClear();
    await look(f);
    expect(upstream).not.toHaveBeenCalled();
  });
});

describe('MasterFollower — a bundle is read before it is unpacked', () => {
  let dir: string;
  const unsafe = (tgz: string): Promise<string | null> =>
    (MasterFollower as unknown as { unsafeMember(t: string): Promise<string | null> }).unsafeMember(tgz);
  const tar = (args: string[], cwd: string): void => {
    execFileSync('tar', args, { cwd, stdio: 'ignore' });
  };

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'follower-bundle-'));
    mkdirSync(join(dir, 'src', 'assets'), { recursive: true });
    writeFileSync(join(dir, 'src', 'index.html'), '<html></html>');
    writeFileSync(join(dir, 'src', 'assets', 'a.js'), '1');
  });
  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(dir, { recursive: true, force: true });
    delete process.env.CLIENT_DIST;
    delete process.env.SAXONBERG_CLIENT_BUNDLES;
  });

  it('admits plain files and directories', async () => {
    tar(['-czf', join(dir, 'ok.tgz'), '.'], join(dir, 'src'));
    expect(await unsafe(join(dir, 'ok.tgz'))).toBeNull();
  });

  it('refuses a symlink and a hard link', async () => {
    symlinkSync('/etc', join(dir, 'src', 'assets', 'etc'));
    tar(['-czf', join(dir, 'sym.tgz'), '.'], join(dir, 'src'));
    expect(await unsafe(join(dir, 'sym.tgz'))).toMatch(/not a file or a directory/);
    rmSync(join(dir, 'src', 'assets', 'etc'));
    linkSync(join(dir, 'src', 'assets', 'a.js'), join(dir, 'src', 'assets', 'b.js'));
    tar(['-czf', join(dir, 'hard.tgz'), '.'], join(dir, 'src'));
    expect(await unsafe(join(dir, 'hard.tgz'))).toMatch(/not a file or a directory/);
  });

  it('refuses a path that climbs out, and an absolute one', async () => {
    tar(['-czPf', join(dir, 'up.tgz'), '../index.html'], join(dir, 'src', 'assets'));
    expect(await unsafe(join(dir, 'up.tgz'))).toMatch(/climbs out/);
    tar(['-czPf', join(dir, 'abs.tgz'), join(dir, 'src', 'index.html')], dir);
    expect(await unsafe(join(dir, 'abs.tgz'))).toMatch(/absolute path/);
  });

  it('⭐ a refused bundle is never unpacked: the merge reads as waiting for it', async () => {
    const sha = '1'.padEnd(40, 'a');
    mkdirSync(join(dir, 'dist'));
    mkdirSync(join(dir, 'bundles', sha), { recursive: true });
    writeFileSync(join(dir, 'src', 'build.json'), JSON.stringify({ sha }));
    symlinkSync('/etc', join(dir, 'src', 'assets', 'etc'));
    tar(['-czf', join(dir, 'bundles', sha, 'client-dist.tgz'), '.'], join(dir, 'src'));
    process.env.CLIENT_DIST = join(dir, 'dist');
    process.env.SAXONBERG_CLIENT_BUNDLES = `file://${join(dir, 'bundles')}`;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const stage = (MasterFollower as unknown as { stageBundle(s: string): Promise<string> }).stageBundle(sha);
    expect(await stage).toBe('missing');
    expect(existsSync(join(dir, 'dist.incoming'))).toBe(false);
  });
});
