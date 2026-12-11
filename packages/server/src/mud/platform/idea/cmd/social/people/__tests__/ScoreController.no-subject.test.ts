/**
 * A name that binds nobody is a refusal, never your own card. `score`'s target is
 * optional, so a name the binder could not place arrives with no stuff: it read back
 * the viewer's own card as if it were the person asked about, which since D30 is what
 * asking after anyone signed out did.
 */

import '../../../../../../../test-bootstrap';
import { describe, it, expect, vi, afterEach } from 'vitest';
import ScoreController from '../ScoreController';
import Avatar from '../../../../../agent/PrimaryAvatar';
import { CommandApi, type CommandModel } from '../../../../../../api/command';
import type { MqlOneResult } from '../../../../../../api/mql';
import { makeStuff } from '../../../../../../lib/security/__tests__/test-setup';
import { TestHarnessApi } from '../../../../../../api/test-harness';
import { MessageApi } from '../../../../../../api/message';
import type { ProfileCard } from '../../../../../../api/social';

afterEach(() => vi.restoreAllMocks());

describe('score <a name nobody answers to>', () => {
  it('refuses in words and composes no card', async () => {
    const viewer = makeStuff(() => new Avatar());
    const compose = vi.spyOn(viewer, 'composeProfileCard');
    const controller = makeStuff(() => new ScoreController());
    const context = CommandApi.createCommandContext({ commandGiver: viewer } as never);
    await TestHarnessApi.actAs(context.commandGiver, () => controller.execute(
      { target: { stuff: null, raw: 'odile' } as unknown as MqlOneResult } as CommandModel,
      context,
    ));
    expect(compose).not.toHaveBeenCalled();
    expect(context.getNotes()).toContainEqual(
      expect.objectContaining({ kind: 'controller-rejected', reason: 'profile-no-subject' }),
    );
  });
});

describe('your own score on a character that is not your Compact character', () => {
  it('says where your account’s Make and Fund are shown (front-page-sources D13)', async () => {
    const viewer = makeStuff(() => new Avatar());
    const card: ProfileCard = {
      handle: 'second',
      header: 'Tamsin Reed',
      isSelf: true,
      recognized: true,
      digest: { influence: { play: 'dormant' }, accountShownOn: 'Odile Marsh' },
    };
    vi.spyOn(viewer, 'composeProfileCard').mockResolvedValue(card);
    let said = '';
    vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
      const b: Record<string, unknown> = {};
      b.topic = () => b;
      b.toSelf = (m: unknown) => {
        said += String(m);
        return b;
      };
      b.send = () => {};
      return b as never;
    });
    const controller = makeStuff(() => new ScoreController());
    const context = CommandApi.createCommandContext({ commandGiver: viewer } as never);
    await TestHarnessApi.actAs(context.commandGiver, () => controller.execute({} as CommandModel, context));
    expect(said).toContain('shown on Odile Marsh, your Compact character');
    expect(said).not.toContain('Make:');
  });
});

// ⭐ The sheet as the requirements' transcript prints it (first-hour W1).
describe('score — the header, the author line and the glance', () => {
  const capture = (): { said: () => string } => {
    let said = '';
    vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
      const b: Record<string, unknown> = {};
      b.topic = () => b;
      b.toSelf = (m: unknown) => {
        said += String(m);
        return b;
      };
      b.send = () => {};
      return b as never;
    });
    return { said: () => said };
  };
  const run = async (card: ProfileCard): Promise<string> => {
    const viewer = makeStuff(() => new Avatar());
    vi.spyOn(viewer, 'composeProfileCard').mockResolvedValue(card);
    const out = capture();
    const controller = makeStuff(() => new ScoreController());
    const context = CommandApi.createCommandContext({ commandGiver: viewer } as never);
    await TestHarnessApi.actAs(context.commandGiver, () => controller.execute({} as CommandModel, context));
    return out.said();
  };
  const money = (minor: number) => ({ minor, renderSign: () => `⊙${minor}` }) as never;

  it('your own: the Compact header and the four lines, as the transcript shows them', async () => {
    const said = await run({
      handle: 'ana', header: 'Ana', isSelf: true, recognized: true,
      nameSurface: { name: 'Ana', surname: 'Smallberries' },
      compact: { isCompact: true },
      digest: { influence: { play: 'rising' } },
      glance: {
        body: ['fresh', 'hungry', 'unsettled'],
        hands: [{ slot: 'left hand', holds: 'a lantern' }, { slot: 'right hand', holds: null }],
        holders: [{ holder: 'a satchel', count: 3 }],
        load: 'light',
        coin: money(4),
        accounts: [{ bank: 'Goodkin', balance: money(120) }],
        work: [{ kind: 'job', position: 'Barback', at: "Dave's Bar" }],
        possessive: 'your',
        them: 'you',
      },
    });
    expect(said).toContain('Ana Smallberries');
    expect(said).toContain(' — your Compact character');
    expect(said).toContain('  Body      fresh · hungry · unsettled');
    expect(said).toContain('  Carrying  a lantern in your left hand · a satchel (3 things) · light load');
    expect(said).toContain('  Money     ⊙4 on you · ⊙120 at Goodkin');
    expect(said).toMatch(/ {2}Work {6}Barback at Dave/);
    expect(said.indexOf('Work')).toBeLessThan(said.indexOf('Your standing'));
  });

  it('on a second character: names the Compact character and how to change it', async () => {
    const said = await run({
      handle: 'bea', header: 'Bea', isSelf: true, recognized: true,
      nameSurface: { name: 'Bea', surname: 'Smallberries' },
      compact: { isCompact: false, name: 'Ana' },
    });
    expect(said).toContain('Ana speaks for your account in the Compact (`player compact` to change)');
  });

  it('the empty cases: nothing in hand, no money, none yet', async () => {
    const said = await run({
      handle: 'x', header: 'X', isSelf: true, recognized: true,
      glance: {
        body: ['fresh'], hands: [{ slot: 'left hand', holds: null }], holders: [], load: 'none',
        coin: null, accounts: [], work: [], possessive: 'your', them: 'you',
      },
    });
    expect(said).toContain('  Carrying  nothing in your hands');
    expect(said).toContain('  Money     no money');
    expect(said).toContain('  Work      none yet');
  });

  it('coin and no account; an author reads an NPC whole with its pronouns', async () => {
    const said = await run({
      handle: 'dave', header: 'Dave', isSelf: false, recognized: true,
      authored: { extent: '/world/lounge' },
      glance: {
        body: ['fresh'], hands: [{ slot: 'right hand', holds: 'a bar towel' }], holders: [], load: 'light',
        coin: money(3), accounts: [], work: [{ kind: 'office', title: 'Speaker of the Capital House' }],
        possessive: 'his', them: 'him',
      },
    });
    expect(said.indexOf('(You author /world/lounge — the whole sheet.)')).toBe(0);
    expect(said).toContain('  Carrying  a bar towel in his right hand · light load');
    expect(said).toContain('  Money     ⊙3 on him · no bank account');
    expect(said).toContain('  Work      Speaker of the Capital House');
    expect(said).not.toContain('Your standing');
  });
});
