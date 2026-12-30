/**
 * ChronicleController — the self-view render. Asserts the partitioned
 * order: bio → claims by `order` asc → deeds by `when` asc, NEVER
 * interleaved (even when seeded out of order). Plus the empty state.
 *
 * Entries are seeded through the owner's own chronicle face against the in-memory PM
 * stub; the controller reads them back via `entriesFor`. The emitted
 * scene body is captured by stubbing `MessageApi.scene`.
 */

import "../../../../../../test-bootstrap";
import { spySaveMany } from '../../../../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import ChronicleController from '../ChronicleController';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';
import { Idea } from '../../../../../lib/stuff/Idea';
import { StuffApi } from '../../../../../api/stuff';
import { PersonaMixin } from '../../../../../lib/character/Persona';
import { PersistenceManager } from '../../../../../../backend/PersistenceManager';
import {
  makeStuff,
  makeStuffAtPath,
} from '../../../../../lib/security/__tests__/test-setup';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import BooksApp from '../../../BooksApp';
import { HasLineMixin } from '../../../../../lib/augmentation/HasLine';
import { AetherHostMixin } from '../../../../../lib/augmentation/AetherHost';
import { CredentialWalletMixin } from '../../../../../lib/credential/CredentialWallet';
import Good from '../../../../../lib/stuff/Good';
import { TestHarnessApi } from '../../../../../api/test-harness';

class Actor extends PersonaMixin(Idea) {}

let store: Map<string, Record<string, unknown>>;
let idCounter = 0;
let captured: Mml | null;

function captureBody(): void {
  captured = null;
  vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
    const b: Record<string, unknown> = {};
    b.topic = () => b;
    b.toSelf = (body: Mml) => {
      captured = body;
      return b;
    };
    b.send = () => {};
    return b as never;
  });
}

beforeEach(() => {
  store = new Map();
  idCounter = 0;
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'find').mockImplementation(
    async (_col: string, query: Record<string, unknown>) =>
      [...store.values()].filter((d) =>
        Object.entries(query).every(([k, v]) => d[k] === v)
      ) as never
  );
  vi.spyOn(pm, 'save').mockImplementation(
    async (_col: string, doc: Record<string, unknown>) => {
      const id = (doc._id as string | undefined) ?? `id-${idCounter++}`;
      store.set(id, { ...doc, _id: id });
      return id;
    }
  );
  spySaveMany(pm);
  captureBody();
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

function ctxFor(actor: Idea): CommandContext {
  return {
    commandGiver: actor as never,
    note: vi.fn(),
  } as unknown as CommandContext;
}

describe('ChronicleController render', () => {
  it('renders bio → claims (by order) → deeds (by when), never interleaved', async () => {
    const actor = makeStuffAtPath(() => new Actor(), '/platform/agent/Avatar/render');
    actor.setBio('I am a healer.');

    // Seed deliberately OUT of order.
    await actor.seedChronicleClaims([
      { text: 'claim-two', order: 2 },
      { text: 'claim-one', order: 1 },
    ]);
    await actor.recordDeed({ text: 'deed-late', when: 200 });
    await actor.recordDeed({ text: 'deed-early', when: 100 });

    const ctrl = makeStuff(() => new ChronicleController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute({} as CommandModel, ctx$)))(ctxFor(actor));

    expect(captured).not.toBeNull();
    const body = captured!.toString();
    const at = (s: string) => body.indexOf(s);
    expect(at('I am a healer.')).toBeGreaterThanOrEqual(0);
    expect(at('I am a healer.')).toBeLessThan(at('claim-one'));
    expect(at('claim-one')).toBeLessThan(at('claim-two'));
    expect(at('claim-two')).toBeLessThan(at('deed-early'));
    expect(at('deed-early')).toBeLessThan(at('deed-late'));
  });

  it('renders an empty-state line plus the bio when there are no entries', async () => {
    const actor = makeStuffAtPath(() => new Actor(), '/platform/agent/Avatar/empty');
    actor.setBio('A blank slate.');

    const ctrl = makeStuff(() => new ChronicleController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute({} as CommandModel, ctx$)))(ctxFor(actor));

    const body = captured!.toString();
    expect(body).toContain('A blank slate.');
    expect(body).toContain('just beginning');
  });
});

describe('⭐ where the reader\'s own books tell it (religion D17)', () => {
  class Reader extends HasLineMixin(AetherHostMixin(CredentialWalletMixin(PersonaMixin(Good)))) {
    override appRefusal(): null {
      return null;
    }
  }
  const JUDGES = { label: 'Judges 7', open: 'read jeruel judges 7 --phone' };
  /** A person with the app, whose books tell what `told` says. */
  function person(path: string, told: Record<string, Array<{ label: string; open: string }>>): { who: Reader; asked: ReturnType<typeof vi.spyOn> } {
    const who = makeStuffAtPath(() => new Reader(), path);
    const app = makeStuff(() => new BooksApp());
    who.hostApp(app);
    return { who, asked: vi.spyOn(app, 'referencesTo').mockResolvedValue(new Map(Object.entries(told))) as never };
  }
  async function chronicle(reader: Reader, subject: Reader): Promise<string> {
    const ctrl = makeStuff(() => new ChronicleController());
    vi.spyOn(ctrl as never, 'resolveSubject').mockReturnValue({ kind: 'person', stuff: subject } as never);
    await TestHarnessApi.actAs(reader, () => ctrl.execute({ subject: 'x' } as never, ctxFor(reader as never)));
    return captured!.toString();
  }

  it('a deed points to the place; one no book tells, and one no trope told, is as it was', async () => {
    const { who, asked } = person('/test/agent/mara', { 'the-broken-promise': [JUDGES, { label: 'the Count, line 3', open: 'read count 3 --phone' }] });
    await who.recordDeed({ text: 'Mara broke it.', when: 1, tags: ['trope:the-broken-promise'] });
    await who.recordDeed({ text: 'Mara gave blood.', when: 2, tags: ['trope:the-gift-blood'] });
    await who.recordDeed({ text: 'Raised in Terminus.', when: 3, tags: ['culture:terminus'] });
    const said = await chronicle(who, who);
    expect(said).toContain(
      '<li>Mara broke it. · <link href="mudcmd:read%20jeruel%20judges%207%20--phone"><strong>Judges 7</strong></link>' +
      ' · <link href="mudcmd:read%20count%203%20--phone"><strong>the Count, line 3</strong></link></li>',
    );
    expect(said).toContain('<li>Mara gave blood.</li>');
    expect(said).toContain('<li>Raised in Terminus.</li>');
    expect(asked).toHaveBeenCalledWith(new Set(['the-broken-promise', 'the-gift-blood']));
    expect(said).not.toMatch(/broken-promise|the-gift/);
  });

  it('a book that tells it in a great many places is every one of them', async () => {
    const { who } = person('/test/agent/mara', { x: Array.from({ length: 3000 }, () => JUDGES) });
    await who.recordDeed({ text: 'Mara broke it.', when: 1, tags: ['trope:x'] });
    expect((await chronicle(who, who)).split('Judges 7')).toHaveLength(3001);
  });

  it('⛔ somebody else\'s shows the reader\'s books: the subject\'s app is never asked, and one without the app sees the line alone', async () => {
    const mara = person('/test/agent/mara', { 'the-broken-promise': [JUDGES] });
    await mara.who.recordDeed({ text: 'Mara broke it.', when: 1, tags: ['trope:the-broken-promise'] });
    const keepsNone = person('/test/agent/ben', {});
    expect(await chronicle(keepsNone.who, mara.who)).toContain('<li>Mara broke it.</li>');
    const appless = makeStuffAtPath(() => new Reader(), '/test/agent/cy');
    expect(await chronicle(appless, mara.who)).toContain('<li>Mara broke it.</li>');
    const his = person('/test/agent/dee', { 'the-broken-promise': [{ label: 'chapter 2', open: 'read other 2 --phone' }] });
    expect(await chronicle(his.who, mara.who)).toContain('<strong>chapter 2</strong>');
    expect(mara.asked).not.toHaveBeenCalled();
  });
});

describe('the chronicle says who may read it (W8, privacy-holes D8)', () => {
  it("a player's record answers by their setting; an authored one reads to anyone", async () => {
    const player = makeStuffAtPath(() => new Actor(), '/platform/agent/Avatar/pc');
    const reader = makeStuffAtPath(() => new Actor(), '/platform/agent/Avatar/reader');
    vi.spyOn(player, 'getPlayerId').mockReturnValue('pc' as never);
    // A player body that keeps no privacy settings fails closed — even to a
    // reader; the full kind × value matrix is privacy.test.ts's.
    await expect(TestHarnessApi.actAs(reader, () => player.chronicleRecord())).rejects.toMatchObject({
      reason: 'history-kept-private',
    });
    const own = await TestHarnessApi.actAs(player, () => player.chronicleRecord());
    expect(own.facts.self).toBe(true);

    const npc = makeStuffAtPath(() => new Actor(), '/test/agent/dave');
    await npc.recordDeed({ text: 'poured a pint', when: 1 });
    const read = await TestHarnessApi.actAs(reader, () => npc.chronicleRecord());
    expect(read.facts.deeds.map((d) => d.text)).toEqual(['poured a pint']);
    expect(read.facts.self).toBe(false);
  });
});
