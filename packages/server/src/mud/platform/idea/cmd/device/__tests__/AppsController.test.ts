/**
 * The `apps` verb (the Exchange build): the person's verb — list, install,
 * uninstall on their LINE (the person's own apps), through whatever carrier
 * shows it. The person decides: Messages and the Wallet are floor apps; an unknown word lists the
 * store; with nothing that shows the line, `apps` names the fix.
 */

import "../../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import AppsListController from '../AppsListController';
import AppsInstallController from '../AppsInstallController';
import AppsUninstallController from '../AppsUninstallController';
import App from '../../../App';
import AetherImplant from '../../../../thing/AetherImplant';
import Place from '../../../../../lib/stuff/Place';
import { CommandGiverMixin } from '../../../../../lib/command/CommandGiver';
import { SensorMixin } from '../../../../../lib/message/Sensor';
import { ContainableMixin } from '../../../../../lib/spatial/Containable';
import { ContainerMixin } from '../../../../../lib/spatial/Container';
import { NamedMixin } from '../../../../../lib/description/Named';
import { HasLineMixin } from '../../../../../lib/augmentation/HasLine';
import { AetherHostMixin } from '../../../../../lib/augmentation/AetherHost';
import { CredentialWalletMixin } from '../../../../../lib/credential/CredentialWallet';
import { CommandDefinition } from '../../../../../lib/command/CommandDefinition';
import { Idea } from '../../../../../lib/stuff/Idea';
import { StuffApi } from '../../../../../api/stuff';
import { ContainmentApi } from '../../../../../api/containment';
import {
  makeStuff,
  stampTemplatePathForTest,
} from '../../../../../lib/security/__tests__/test-setup';
import { CommandApi, type CommandContext } from '../../../../../api/command';
import type { MessageFrame } from '@saxonberg/types';
import { TestHarnessApi } from '../../../../../api/test-harness';
import { TemplateApi } from '../../../../../api/template';

const WALLET = '/platform/idea/app/wallet';
const CALENDAR = '/platform/idea/app/calendar';
const NAMES: Record<string, string> = {
  [App.MESSAGES_PATH]: 'Messages',
  [WALLET]: 'Wallet',
  [CALENDAR]: 'Calendar',
  '/platform/idea/app/broadcast': 'Broadcast',
};

/** The app store, as the rows would answer (stream arrival D21). */
const FREE = { price: 0, license: 'free' as const, termDays: 0, publisher: '' };
const STORE = [
  { key: 'broadcast', path: '/platform/idea/app/broadcast', ...FREE },
  { key: 'calendar', path: CALENDAR, ...FREE },
  { key: 'messages', path: App.MESSAGES_PATH, ...FREE },
  { key: 'wallet', path: WALLET, ...FREE },
];

class Person extends HasLineMixin(
  AetherHostMixin(
    CredentialWalletMixin(CommandGiverMixin(NamedMixin(ContainerMixin(SensorMixin(ContainableMixin(Idea)))))),
  ),
) {
  received: MessageFrame[] = [];
  protected override handleMessage(msg: unknown): void {
    this.received.push(msg as MessageFrame);
  }
}

function ctx(p: Person, verb = 'apps'): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: p as unknown as CommandContext['commandGiver'],
    location: null,
    commandText: verb,
    executionId: 't',
    commandId: 'c',
    verb: 'apps',
    command: CommandDefinition.fromYaml(
      'verbs: [apps]\ncontroller: NoopController\ndescription: stub\n',
      '<test>',
    ),
    commandSource: p as never,
  });
}

const said = (p: Person): string =>
  p.received.map((f) => String(f.body ?? '')).join('\n');

async function run(
  p: Person,
  C: typeof AppsListController | typeof AppsInstallController | typeof AppsUninstallController,
  model: object,
): Promise<CommandContext> {
  const c = ctx(p);
  await TestHarnessApi.actAs(c.commandGiver, () => makeStuff(() => new C()).execute(model as never, c));
  return c;
}

const refusalOf = (c: CommandContext): unknown => c.getNotes().find((n) => n.kind === 'refused');

describe('apps', () => {
  let person: Person;
  let implant: AetherImplant;
  let line: Person;

  beforeEach(async () => {
    vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => {
      const a = makeStuff(() => new App());
      stampTemplatePathForTest(a, path);
      a.appName = NAMES[path] ?? '';
      // Messages and the Wallet are floor apps (their rows' `floor: true`).
      a.floor = path === App.MESSAGES_PATH || path === WALLET;
      return a;
    }) as never);
    const room = makeStuff(() => new Place());
    person = makeStuff(() => new Person());
    person.setName('Ana');
    ContainmentApi.move(person as never, room as never);
    vi.spyOn(TemplateApi, 'appStore').mockReturnValue({
      published: async () => STORE,
      lookup: async (k: string) => {
        const found = STORE.find((a) => a.key === k);
        return found ? { found } : { missing: true };
      },
    } as never);
    await person.openLine();
    line = person;
    await line.setInstalledApps([App.MESSAGES_PATH, WALLET, CALENDAR]);
    implant = makeStuff(() => new AetherImplant());
    implant.setShortDescription('aether implant');
    implant.setKeywords(['implant']);
    ContainmentApi.move(implant as never, person as never);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('`apps` is the person\'s own verb', () => {
    const aff = person.getAffordances().find((a) => a.command.getPrimaryVerb() === 'apps');
    expect(aff).toBeDefined();
    expect(aff?.source).not.toBe(implant);
  });

  it('lists the line under its carrier, and what the store has that it does not', async () => {
    await run(person, AppsListController, {});
    expect(said(person)).toMatch(/Your line, through your .*implant/);
    expect(said(person)).toMatch(/Installed: Messages, Wallet, Calendar/);
    expect(said(person)).toMatch(/store has: broadcast/);
    expect(said(person)).not.toMatch(/store has:.*messages/);
  });

  it('with nothing that shows the line, `apps` names the fix', async () => {
    ContainmentApi.move(implant as never, person.getContainer() as never);
    const c = await run(person, AppsListController, {});
    expect(refusalOf(c)).toMatchObject({ reason: 'aether-none' });
  });

  it('the floor: Messages and the Wallet cannot be uninstalled', async () => {
    const c1 = await run(person, AppsUninstallController, { app: 'messages' });
    expect(refusalOf(c1)).toMatchObject({ reason: 'app-floor' });
    const c2 = await run(person, AppsUninstallController, { app: 'wallet' });
    expect(refusalOf(c2)).toMatchObject({ reason: 'app-floor' });
    expect(line.hasApp('messages')).toBe(true);
    expect(line.hasApp('wallet')).toBe(true);
  });

  it('uninstall calendar then install it again round-trips', async () => {
    await run(person, AppsUninstallController, { app: 'the calendar' });
    expect(line.hasApp('calendar')).toBe(false);
    expect(said(person)).toMatch(/You uninstall Calendar/);
    await run(person, AppsInstallController, { app: 'calendar' });
    expect(line.hasApp('calendar')).toBe(true);
    expect(said(person)).toMatch(/You install Calendar/);
  });

  it('an unknown app answers with what the store has', async () => {
    const c = await run(person, AppsInstallController, { app: 'chess' });
    const refused = refusalOf(c);
    expect(refused).toMatchObject({ reason: 'unknown-app' });
    expect(JSON.stringify(refused)).toMatch(/chess/);
    expect(JSON.stringify(refused)).toMatch(/broadcast/);
  });

  it('installing an app already on the line says so', async () => {
    await run(person, AppsInstallController, { app: 'messages' });
    expect(said(person)).toMatch(/Messages is already on your line/);
  });

  it('installs a published app the line did not open with', async () => {
    await run(person, AppsInstallController, { app: 'broadcast' });
    expect(line.hasApp('broadcast')).toBe(true);
  });
});
