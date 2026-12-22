/**
 * Broadcast W7c — the stream is Rodney's, not the body's (D45–D50; the
 * owner's G1–G3, 2026-12-06).
 *
 *  1. ⭐ A live stream's phase, program, ticker and hold ride the person's
 *     record and come back on the re-cloned Rodney after a restart; an
 *     `ending` past its deadline goes offline when the restore re-arms it.
 *  2. A person with no Rodney carries nothing of a stream.
 *  3. G1 — `requiresRodney`: a desk only reaches an INSTALLED Rodney.
 *  4. G2 — `apps uninstall rodney` on air (any phase but offline) is refused.
 *  5. G3 — uninstalling forgets everything: the state and both tokens,
 *     revoked; the program document is left alone. Timers die with it.
 */

import '../../../../test-bootstrap';
import { withSaveMany } from '../../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { parse as parseYaml } from 'yaml';
import { HasLineMixin } from '../../../lib/augmentation/HasLine';
import { AetherHostMixin } from '../../../lib/augmentation/AetherHost';
import { CredentialWalletMixin } from '../../../lib/credential/CredentialWallet';
import { PersistableMixin } from '../../../lib/persistence/Persistable';
import { ForkableMixin } from '../../../lib/persistence/Forkable';
import { HasInteractiveMixin } from '../../../lib/connection/HasInteractive';
import { ContainerMixin } from '../../../lib/spatial/Container';
import { ContainableMixin } from '../../../lib/spatial/Containable';
import { Idea } from '../../../lib/stuff/Idea';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { AppsSlice } from '../../../lib/persistence/PersistenceSlice';
import type { CommandContext } from '../../../api/command';
import { StuffApi } from '../../../api/stuff';
import { AppApi } from '../../../api/app';
import { BankingApi } from '../../../api/banking';
import { ParcelApi } from '../../../api/parcel';
import { PersistableApi } from '../../../api/persistable';
import { EventApi } from '../../../api/event';
import { StreamApi } from '../../../api/stream';
import { DocumentApi } from '../../../api/document';
import { ScheduleApi } from '../../../api/schedule';
import { MixinApi } from '../../../api/mixin';
import { Mml } from '../../../api/mml';
import { PersistenceManager } from '../../../../backend/PersistenceManager';
import TemplateApplier from '../TemplateApplier';
import ReasonCatalogue from '../catalogue/ReasonCatalogue';
import App from '../App';
import RodneyApp from '../RodneyApp';
import { TemplatePaths } from '../../../lib/paths';
import requiresRodney from '../../../lib/command/validators/requiresRodney';
import { makeStuff, makeStuffAtPath } from '../../../lib/security/__tests__/test-setup';
import { ExecutionContextApi } from '../../../api/execution-context';
import { SecurityError } from '../../../lib/security/errors';
import RodneyTickerController from '../cmd/stream/rodney/RodneyTickerController';
import RodneyAlertController from '../cmd/stream/rodney/RodneyAlertController';

/** The ticker and alert verbs — the gated mutators' real callers (D61). */
const TICKER_VERB = Object.create(RodneyTickerController.prototype) as object;
const ALERT_VERB = Object.create(RodneyAlertController.prototype) as object;
function as<T>(caller: object, fn: () => T): T {
  return ExecutionContextApi.runRoot(caller, 'test', fn, { acting: { system: 'test' } });
}

const MESSAGES = '/platform/idea/app/messages';
const RODNEY = TemplatePaths.rodneyApp;
const ME = '/platform/agent/Avatar/p1';
const PROGRAM = '/platform/programs/cafe-hour';

class Person extends HasLineMixin(
  AetherHostMixin(
    CredentialWalletMixin(
      ForkableMixin(PersistableMixin(HasInteractiveMixin(ContainerMixin(ContainableMixin(Idea))))),
    ),
  ),
) {
  override tunedByNature(): boolean {
    return true;
  }
  override getPlayerId(): string {
    return 'p1';
  }
  /** As `Avatar.onRestored` does: the whole record is back, the line tells its apps (D60). */
  override async onRestored(): Promise<void> {
    await super.onRestored();
    this.notifyAppsRestored();
  }
}

let snapshots: Record<string, unknown>[];

function mintApp(path: string): Stuff {
  return makeStuffAtPath(() => (path === RODNEY ? new RodneyApp() : new App()), path);
}

function rodneyOf(p: Person): RodneyApp | undefined {
  return p.getHostedApps().find((a) => a instanceof RodneyApp) as RodneyApp | undefined;
}

async function person(apps: string[] = [MESSAGES, RODNEY]): Promise<Person> {
  const p = makeStuffAtPath(() => new Person(), ME);
  await p.setInstalledApps(apps);
  return p;
}

async function restart(first: Person): Promise<Person> {
  await PersistableApi.capture(first);
  StuffApi.unregister(first);
  const again = makeStuffAtPath(() => new Person(), ME);
  await PersistableApi.materialize(again);
  return again;
}

function hostState(): Record<string, unknown> {
  const row = snapshots.find((d) => d.scope === ME) as { state: Record<string, unknown> } | undefined;
  return row!.state;
}

/** ⭐ A shipped reason row, worded as the game words it. */
function wordRow(code: string, facts: Readonly<Record<string, unknown>>): string {
  // A reason sits in its subsystem's folder (row-folders W3): find the shipped row by its word.
  const dir = fileURLToPath(new URL('../../../../../../content/platform/content/reasons/', import.meta.url));
  const rel = (readdirSync(dir, { recursive: true }) as string[]).find((r) => r === `${code}.yaml` || r.endsWith(`/${code}.yaml`));
  if (!rel) throw new Error(`no shipped reason '${code}'`);
  const data = parseYaml(readFileSync(`${dir}${rel}`, 'utf8')) as Record<string, unknown>;
  return Mml.flatten(makeStuff(() => new ReasonCatalogue()).parse(data, `/platform/reasons/${rel.slice(0, -5)}`).say(facts).toString());
}

let deleted: string[];

beforeEach(() => {
  StuffApi.clearAll();
  snapshots = [];
  deleted = [];
  vi.spyOn(AppApi, 'setting').mockReturnValue('');
  vi.spyOn(BankingApi, 'accountIdsOf').mockResolvedValue([]);
  vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => mintApp(path)) as never);
  vi.spyOn(ParcelApi, 'ownerOf').mockResolvedValue({ kind: 'group', path: '/test/groups/lounge' });
  vi.spyOn(EventApi, 'emit').mockImplementation(() => {});
  vi.spyOn(StreamApi, 'fileBroadcastLog').mockResolvedValue();
  vi.spyOn(StreamApi, 'programs').mockReturnValue({ ensure: async () => null, peek: () => null } as never);
  // The token records, by hash: each names its player.
  vi.spyOn(DocumentApi, 'read').mockImplementation((async (path: string) => {
    const m = /^\/platform\/stream-tokens\/([0-9a-f]{64})$/.exec(path);
    return m ? { getKind: () => 'stream-token', getData: () => ({ playerId: 'p1', scope: 'overlay' }) } : null;
  }) as never);
  vi.spyOn(DocumentApi, 'deleteStreamToken').mockImplementation(async (hash: string) => {
    deleted.push(hash);
    return true;
  });
  const find = vi.fn(async (col: string, q: Record<string, unknown>) =>
    col === 'holder_snapshots' ? snapshots.filter((d) => Object.entries(q).every(([k, v]) => d[k] === v)) : [],
  );
  const save = vi.fn(async (col: string, doc: Record<string, unknown>) => {
    if (col !== 'holder_snapshots') return 'id';
    const i = snapshots.findIndex((d) => d.scope === doc.scope && d.owner === doc.owner);
    if (i >= 0) snapshots[i] = { ...doc, _id: snapshots[i]!._id };
    else snapshots.push({ ...doc, _id: String(snapshots.length + 1) });
    return 'id';
  });
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(
    withSaveMany({ isConnected: () => true, save, find, findById: vi.fn(), delete: vi.fn() }) as unknown as PersistenceManager,
  );
  makeStuffAtPath(() => new TemplateApplier(), TemplateApplier.templatePath);
});
afterEach(async () => {
  // The stream saves without waiting (`persist`): let those land on the fake first.
  for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r));
  vi.useRealTimers();
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('⭐ the stream rides the person\'s line, on their Rodney', () => {
  it('a live stream\'s phase, program, ticker and hold survive capture → materialize', async () => {
    const first = await person();
    const rodney = rodneyOf(first)!;
    await rodney.setStreamProgram(PROGRAM);
    rodney.startStream(null);
    rodney.goLive();
    as(TICKER_VERB, () => rodney.steerTicker('put', { text: 'Free pizza' }));
    as(ALERT_VERB, () => rodney.holdAlerts(true));
    const again = await restart(first);
    const back = rodneyOf(again)!;
    expect(back.getStreamPhase()).toBe('live');
    expect(back.getStreamProgram()).toBe(PROGRAM);
    expect(back.getTickerLines()).toEqual([{ text: 'Free pizza' }]);
    expect(back.areAlertsHeld()).toBe(true);
    const apps = (hostState().AetherHostMixin as AppsSlice).apps ?? {};
    expect(Object.keys(apps)).toEqual([RODNEY]);
  });

  it('an `ending` past its deadline goes offline when the restore re-arms it', async () => {
    const first = await person();
    rodneyOf(first)!.startStream(null);
    rodneyOf(first)!.endStream();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 3_600_000);
    // The person's restore raises the line's notice; Rodney's `onRestored`
    // re-arms, and the deadline has passed (D60).
    const again = await restart(first);
    expect(rodneyOf(again)!.getStreamPhase()).toBe('offline');
  });

  it('a person with no Rodney is no broadcast host and keeps no stream field', async () => {
    const p = await person([MESSAGES]);
    expect(MixinApi.isBroadcastHost(p)).toBe(false);
    expect(MixinApi.isBroadcastRecorder(p)).toBe(false);
    await PersistableApi.capture(p);
    const text = JSON.stringify(hostState());
    expect(text).not.toMatch(/"stream[A-Z]/);
    expect(text).not.toMatch(/"record[A-Z]/);
  });
});

describe('G1 — a desk only reaches an installed Rodney', () => {
  it('requiresRodney refuses a person without the app, with the line\'s own words', async () => {
    const without = await person([MESSAGES]);
    expect(requiresRodney({ commandGiver: without } as unknown as CommandContext, undefined)).toBe(
      wordRow('app-not-installed', { app: 'Rodney', listing: 'rodney' }),
    );
    StuffApi.unregister(without);
    const withIt = await person();
    expect(requiresRodney({ commandGiver: withIt } as unknown as CommandContext, undefined)).toBeUndefined();
  });
});

describe('G2 — uninstalling on air is refused', () => {
  it('refused in every phase but offline, in the row\'s words; allowed once off', async () => {
    const p = await person();
    const rodney = rodneyOf(p)!;
    rodney.startStream(null);
    const refused = await p.uninstall(p.getInstalledApps().find((at) => at.endsWith('/rodney'))!);
    expect(refused).toMatchObject({ ok: false, reason: 'app-on-air' });
    if (refused.ok) throw new Error('unreachable');
    expect(wordRow(refused.reason, refused.facts)).toBe("You're on air — `rodney end` first.");
    for (const step of [() => rodney.goLive(), () => rodney.endStream()]) {
      step();
      expect(await p.uninstall(p.getInstalledApps().find((at) => at.endsWith('/rodney'))!)).toMatchObject({ ok: false, reason: 'app-on-air' });
    }
    expect(p.hasApp('rodney')).toBe(true);
    rodney.goOffline();
    expect(await p.uninstall(p.getInstalledApps().find((at) => at.endsWith('/rodney'))!)).toEqual({ ok: true, name: 'rodney' });
    expect(p.hasApp('rodney')).toBe(false);
  });
});

describe('D61 — letting go is asked by the app\'s own line, and a merge asks it too', () => {
  it('⛔ nobody but the line hosting it asks an app to let go — nobody revokes its tokens around the uninstall', async () => {
    const p = await person();
    const other = await (async () => {
      const q = makeStuffAtPath(() => new Person(), '/platform/agent/Avatar/p2');
      await q.setInstalledApps([MESSAGES]);
      return q;
    })();
    const rodney = rodneyOf(p)!;
    rodney.setStreamTokenHash('overlay', 'a'.repeat(64));
    expect(() => rodney.releaseForUninstall()).toThrow(SecurityError);
    expect(() => as(other, () => rodney.releaseForUninstall())).toThrow(SecurityError);
    expect(() => rodney.forgetTokens()).toThrow(SecurityError);
    expect(deleted).toEqual([]);
  });

  it('⭐ a merge that drops Rodney asks it first: off air its tokens are revoked; on air it is KEPT', async () => {
    const p = await person();
    const rodney = rodneyOf(p)!;
    rodney.setStreamTokenHash('overlay', 'a'.repeat(64));
    rodney.startStream(null);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await p.mergeSlice_Line({ installedApps: [MESSAGES] });
    expect(p.hasApp('rodney')).toBe(true);
    expect(deleted).toEqual([]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('refused to leave (app-on-air)'));
    rodneyOf(p)!.goOffline();
    await p.mergeSlice_Line({ installedApps: [MESSAGES] });
    expect(p.hasApp('rodney')).toBe(false);
    expect(deleted).toEqual(['a'.repeat(64)]);
  });
});

describe('G3 — uninstalling forgets everything the app kept', () => {
  it('revokes both tokens, saves the person without it, and a reinstall starts empty', async () => {
    const p = await person();
    const rodney = rodneyOf(p)!;
    const overlay = 'a'.repeat(64);
    const control = 'b'.repeat(64);
    await rodney.setStreamProgram(PROGRAM);
    rodney.setStreamTokenHash('overlay', overlay);
    rodney.setStreamTokenHash('control', control);
    as(TICKER_VERB, () => rodney.steerTicker('put', { text: 'waits for next time' }));
    expect((await p.uninstall(p.getInstalledApps().find((at) => at.endsWith('/rodney'))!)).ok).toBe(true);
    // Both tokens revoked — and nothing else deleted (the program document stays).
    expect(deleted.sort()).toEqual([overlay, control]);
    expect((hostState().AetherHostMixin as AppsSlice).apps).toBeUndefined();
    await p.installApp(RODNEY);
    const fresh = rodneyOf(p)!;
    expect(fresh.getStreamPhase()).toBe('offline');
    expect(fresh.getStreamProgram()).toBeNull();
    expect(fresh.getStreamTokenHash('overlay')).toBeNull();
    expect(fresh.getStreamTokenHash('control')).toBeNull();
    expect(fresh.getTickerLines()).toEqual([]);
  });

  it('a token naming another player is never revoked', async () => {
    vi.mocked(DocumentApi.read).mockImplementation((async () => ({
      getKind: () => 'stream-token',
      getData: () => ({ playerId: 'someone-else', scope: 'overlay' }),
    })) as never);
    const p = await person();
    rodneyOf(p)!.setStreamTokenHash('overlay', 'c'.repeat(64));
    expect((await p.uninstall(p.getInstalledApps().find((at) => at.endsWith('/rodney'))!)).ok).toBe(true);
    expect(deleted).toEqual([]);
  });

  it('the instance\'s timers die with it — the outro books nothing more', async () => {
    const p = await person();
    const rodney = rodneyOf(p)!;
    rodney.startStream(null);
    rodney.endStream();
    const cancel = vi.spyOn(ScheduleApi, 'cancel');
    StuffApi.destruct(rodney);
    expect(cancel).toHaveBeenCalled();
  });
});
