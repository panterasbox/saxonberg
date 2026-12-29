/**
 * `grep` over the content tree reads documents as well as rows (religion fork
 * 11), and only the ones whoever is asking may read.
 */
import '../../../../../../test-bootstrap';
import { withSaveMany } from '../../../../../lib/persistence/__tests__/pm-fake';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GrepController from '../GrepController';
import AccessRegistry from '../../../registry/AccessRegistry';
import { Idea } from '../../../../../lib/stuff/Idea';
import { CommandGiverMixin } from '../../../../../lib/command/CommandGiver';
import { SensorMixin } from '../../../../../lib/message/Sensor';
import { WorkspaceMixin } from '../../../../../lib/shell/Workspace';
import { EnvironmentMixin } from '../../../../../lib/shell/Environment';
import { findDocuments } from '../../../../../lib/document/__tests__/document-query';
import { makeStuff, makeStuffAtPath } from '../../../../../lib/security/__tests__/test-setup';
import { AccessApi } from '../../../../../api/access';
import { CommandApi } from '../../../../../api/command';
import { StuffApi } from '../../../../../api/stuff';
import { TemplateApi } from '../../../../../api/template';
import { TestHarnessApi } from '../../../../../api/test-harness';
import { PersistenceManager } from '../../../../../../backend/PersistenceManager';

class Author extends WorkspaceMixin(EnvironmentMixin(CommandGiverMixin(SensorMixin(Idea)))) {
  static _mixinName = 'GrepTestAuthor';
  readonly heard: string[] = [];
  protected override handleMessage(frame: unknown): void {
    this.heard.push((frame as { body?: string }).body ?? '');
  }
}

const doc = (path: string, kind: string, data: Record<string, unknown>): Record<string, unknown> & { path: string } => ({ _id: path, path, kind, owner: '', data, keys: {} });
const PROMISE = { name: 'The Promise', acts: ['keep or break', 'stand by or desert'], heard: ['<b>Ruth</b>'] };
const DOCS = [
  doc('/morality/keep-or-break/situations/the-promise', 'situation', PROMISE),
  doc('/morality/tropes/the-courtesy', 'trope', { key: 'the-courtesy' }),
  doc('/home/ana/texts/draft', 'text', { title: 'A Draft', lines: ['somebody will desert somebody'] }),
];

let ana: Author;
let ben: Author;
beforeEach(() => {
  AccessApi._resetRegistryRefForReload();
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(withSaveMany({
    isConnected: () => true,
    find: vi.fn(async (c: string, q: Record<string, unknown>, o?: { sort?: Record<string, 1 | -1>; limit?: number }) => (c === 'documents' ? findDocuments(DOCS, q, o) : [])),
    save: vi.fn(async () => 'id'), findById: vi.fn(), delete: vi.fn(),
  }) as unknown as PersistenceManager);
  vi.spyOn(TemplateApi, 'rowsUnder').mockResolvedValue([{ path: '/morality/idea/row', data: { long: 'they desert it' } }] as never);
  makeStuffAtPath(() => new AccessRegistry(), '/platform/idea/registry/AccessRegistry');
  ana = makeStuffAtPath(() => new Author(), '/platform/agent/Avatar/ana');
  ben = makeStuffAtPath(() => new Author(), '/platform/agent/Avatar/ben');
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

async function grep(who: Author, pattern: string, path: string, recursive = true): Promise<string> {
  who.heard.length = 0;
  const context = CommandApi.createCommandContext({ commandGiver: who } as never);
  await TestHarnessApi.actAs(who, () => makeStuff(() => new GrepController()).execute({ pattern, path, recursive, content: true } as never, context));
  return who.heard.join('');
}

describe('grep', () => {
  it('⭐ finds a situation from the act it is not filed under, and a row beside it', async () => {
    const said = await grep(ben, 'desert', '/morality');
    expect(said).toContain('/morality/keep-or-break/situations/the-promise:2: acts: ');
    expect(said).toContain('/morality/idea/row:1: long: they desert it');
    expect(said).not.toContain('the-courtesy');
  });

  it('without -r it reads the folder and nothing below it', async () => {
    expect(await grep(ben, 'desert', '/morality', false)).toMatch(/no matches/);
    expect(await grep(ben, 'courtesy', '/morality/tropes', false)).toContain('/morality/tropes/the-courtesy:1');
  });

  it('⛔ a draft in a home is its writer\'s alone', async () => {
    expect(await grep(ana, 'desert', '/home')).toContain('/home/ana/texts/draft');
    expect(await grep(ben, 'desert', '/home')).not.toContain('draft');
    await expect(grep(ben, 'desert', '/home/ana')).rejects.toMatchObject({ reason: 'document-read-denied' });
  });

  it('what a document says is shown as it is written, never as markup', async () => {
    expect(await grep(ben, 'Ruth', '/morality')).toContain('&lt;b&gt;Ruth');
  });
});
