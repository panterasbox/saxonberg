/**
 * Broadcast W7b — an app keeps its state on the line (D45–D46).
 *
 *  1. ⭐ What an installed app keeps (its persistent `runtimeState` fields)
 *     rides its host's snapshot and comes back on the re-cloned app.
 *  2. An app that keeps nothing writes no entry.
 *  3. Uninstalling forgets it: a reinstall starts empty.
 *  4. An entry for an app no longer installed is skipped and said.
 *  5. The fork slice `Line` carries the installed list, never the state.
 *  6. ⭐ The line's notices (D60): once the record is back each app hears
 *     `onRestored` once, its kept fields already in place; a verb and a
 *     client fact reach every hosted app. The person names no app, and an
 *     app that fails breaks nobody else.
 */

import '../../../../test-bootstrap';
import { withSaveMany } from '../../persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { HasLineMixin } from '../HasLine';
import { AetherHostMixin } from '../AetherHost';
import { CredentialWalletMixin } from '../../credential/CredentialWallet';
import { PersistableMixin } from '../../persistence/Persistable';
import { ForkableMixin } from '../../persistence/Forkable';
import { HasInteractiveMixin } from '../../connection/HasInteractive';
import { ContainerMixin } from '../../spatial/Container';
import { ContainableMixin } from '../../spatial/Containable';
import { Idea } from '../../stuff/Idea';
import type { Stuff } from '../../stuff/Stuff';
import type { FieldMeta } from '../../mixin';
import type { AppsSlice } from '../../persistence/PersistenceSlice';
import { StuffApi } from '../../../api/stuff';
import { AppApi } from '../../../api/app';
import { DiagnosticApi } from '../../../api/diagnostics';
import { BankingApi } from '../../../api/banking';
import { ParcelApi } from '../../../api/parcel';
import { PersistableApi } from '../../../api/persistable';
import { PersistenceManager } from '../../../../backend/PersistenceManager';
import TemplateApplier from '../../../platform/idea/TemplateApplier';
import { makeStuffAtPath } from '../../security/__tests__/test-setup';
import App from '../../../platform/idea/App';

const MESSAGES = '/platform/idea/app/messages';
const TALLY = '/test/app/tally';
const ME = '/platform/agent/Avatar/p1';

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
  /** As `Avatar.onRestored` does: the whole record is back, the line tells its apps. */
  override async onRestored(): Promise<void> {
    await super.onRestored();
    this.notifyAppsRestored();
  }
}

/** A test-local app that keeps one thing: a count. */
class TallyApp extends App {
  static fieldMeta: FieldMeta = {
    count: { persistent: true, runtimeState: true },
  };

  count = 0;

  bump(): void {
    this.count += 1;
  }

  getCount(): number {
    return this.count;
  }

  /** What the line told this app, in order (runtime only). */
  heard: string[] = [];

  override onRestored(): void {
    this.heard.push(`restored@${this.count}`);
  }

  override onPersonActed(verb: string): void {
    this.heard.push(`acted:${verb}`);
  }

  override onClientFact(key: string): void {
    this.heard.push(`fact:${key}`);
  }
}

let snapshots: Record<string, unknown>[];

function mintApp(path: string): Stuff {
  return makeStuffAtPath(() => (path === TALLY ? new TallyApp() : new App()), path);
}

function tallyOf(p: Person): TallyApp | undefined {
  return p.getHostedApps().find((a) => a instanceof TallyApp) as TallyApp | undefined;
}

async function person(at = ME): Promise<Person> {
  const p = makeStuffAtPath(() => new Person(), at);
  await p.setInstalledApps([MESSAGES, TALLY]);
  return p;
}

async function restart(first: Person): Promise<Person> {
  await PersistableApi.capture(first);
  StuffApi.unregister(first);
  const again = makeStuffAtPath(() => new Person(), ME);
  await PersistableApi.materialize(again);
  return again;
}

function hostSlice(): AppsSlice {
  const row = snapshots.find((d) => d.scope === ME) as { state: Record<string, AppsSlice> } | undefined;
  return row!.state.AetherHostMixin!;
}

beforeEach(() => {
  StuffApi.clearAll();
  snapshots = [];
  vi.spyOn(AppApi, 'setting').mockReturnValue('');
  vi.spyOn(BankingApi, 'accountIdsOf').mockResolvedValue([]);
  vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => mintApp(path)) as never);
  vi.spyOn(ParcelApi, 'ownerOf').mockResolvedValue({ kind: 'group', path: '/test/groups/lounge' });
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
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('⭐ what an app keeps rides its host\'s record', () => {
  it('⛔ an app of somebody else\'s written into the list is not theirs: it is not listed, and what it keeps is not saved with them', async () => {
    const me = await person();
    const her = await person('/platform/agent/Avatar/p2');
    const hers = tallyOf(her)!;
    for (let i = 0; i < 3; i++) hers.bump();
    (me as unknown as { _hostedApps: Stuff[] })._hostedApps.push(hers);
    expect(me.getHostedApps()).not.toContain(hers);
    expect(me.hostsApp(hers)).toBe(false);
    const again = await restart(me);
    expect(tallyOf(again)!.getCount()).toBe(0);
  });

  it('capture → materialize gives the re-cloned app its state back', async () => {
    const first = await person();
    tallyOf(first)!.bump();
    tallyOf(first)!.bump();
    const again = await restart(first);
    expect(again.getInstalledApps()).toEqual([MESSAGES, TALLY]);
    expect(tallyOf(again)?.getCount()).toBe(2);
  });

  it('an app that keeps nothing writes no entry', async () => {
    const first = await person();
    tallyOf(first)!.bump();
    await PersistableApi.capture(first);
    const slice = hostSlice();
    expect(slice.fields.installedApps).toEqual([MESSAGES, TALLY]);
    expect(Object.keys(slice.apps ?? {})).toEqual([TALLY]);
  });

  it('with no stateful app installed, the slice carries no apps map at all', async () => {
    const p = makeStuffAtPath(() => new Person(), ME);
    await p.setInstalledApps([MESSAGES]);
    await PersistableApi.capture(p);
    expect(hostSlice().apps).toBeUndefined();
  });
});

describe('kept only while installed', () => {
  it('uninstall then reinstall starts empty', async () => {
    const p = await person();
    tallyOf(p)!.bump();
    expect(p.uninstallApp(p.getInstalledApps().find((at) => at.endsWith('/tally'))!)).toBe(true);
    expect(tallyOf(p)).toBeUndefined();
    await p.installApp(TALLY);
    expect(tallyOf(p)?.getCount()).toBe(0);
  });

  it('an entry for an app no longer installed is skipped, and said', async () => {
    const first = await person();
    tallyOf(first)!.bump();
    await PersistableApi.capture(first);
    // The record still names the app's state, but no longer lists it.
    const slice = hostSlice();
    slice.fields.installedApps = [MESSAGES];
    StuffApi.unregister(first);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const again = makeStuffAtPath(() => new Person(), ME);
    await PersistableApi.materialize(again);
    expect(again.getInstalledApps()).toEqual([MESSAGES]);
    expect(tallyOf(again)).toBeUndefined();
    expect(warn.mock.calls.some((c) => String(c[0]).includes(`${TALLY}`) && String(c[0]).includes('not installed'))).toBe(true);
  });
});

describe('the fork', () => {
  it('another body runs the same apps, but carries none of their state', async () => {
    const body = await person();
    tallyOf(body)!.bump();
    const shade = makeStuffAtPath(() => new Person(), '/platform/agent/ShadeAvatar/p1');
    await PersistableApi.forkRuntimeState(body, shade);
    expect(shade.getInstalledApps()).toEqual([MESSAGES, TALLY]);
    expect(tallyOf(shade)?.getCount()).toBe(0);
    expect(tallyOf(body)?.getCount()).toBe(1);
  });
});

describe('⭐ the line\'s notices (D60)', () => {
  it('each app hears onRestored once, after its kept fields are back', async () => {
    const first = await person();
    tallyOf(first)!.bump();
    const again = await restart(first);
    expect(tallyOf(again)!.heard).toEqual(['restored@1']);
  });

  it('a verb and a client fact reach every hosted app', async () => {
    const p = await person();
    p.notifyAppsActed('look');
    p.notifyAppsClientFact('cockpit.layout');
    expect(tallyOf(p)!.heard).toEqual(['acted:look', 'fact:cockpit.layout']);
  });

  it('⭐ an app that fails on any notice breaks neither its host nor the apps after it, and is reported at its row', async () => {
    const record = vi.spyOn(DiagnosticApi, 'record').mockResolvedValue(undefined);
    const p = await person();
    const [broken] = p.getHostedApps();
    for (const hook of ['onRestored', 'onPersonActed', 'onClientFact', 'onReached'] as const) {
      vi.spyOn(broken!, hook).mockImplementation(() => {
        throw new Error(`${hook} is broken`);
      });
    }
    p.notifyAppsRestored();
    p.notifyAppsActed('look');
    p.notifyAppsClientFact('cockpit.layout');
    await p.notifyAppsReached();
    expect(tallyOf(p)!.heard).toEqual(['restored@0', 'acted:look', 'fact:cockpit.layout']);
    expect(record.mock.calls.map(([d]) => [d.path, d.message])).toEqual(
      ['onRestored', 'onPersonActed', 'onClientFact', 'onReached'].map((h) => [MESSAGES, `${h} failed: ${h} is broken`]),
    );
  });
});
