/**
 * ⭐ A view can refuse agents (the MCP build, D16): under an access
 * token's mark, a verb whose view says `agents: refused` is refused
 * `agent-refused` before validators, binding and the controller — typed,
 * inside an alias, as a `do` script's statement, and as a `;` or `:`
 * emote (both answer as `emote` does). With no mark the same line
 * dispatches; an unmarked subcommand of a part-marked view runs under the
 * mark (`poll ask`, `chat list`), and a subcommand's `allowed` re-opens it.
 *
 * The real views from the platform pack, one per marked family (combat,
 * votes, speech and emotes, chat lines, `token`). "Dispatched" means the
 * line reached `resolveModel` (the first step after the gate); the model
 * resolve is stubbed to stop there, so no controller is needed.
 */

import '../../../../test-bootstrap';
import { withSaveMany } from '../../persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Place from '../../stuff/Place';
import { Idea } from '../../stuff/Idea';
import { CommandGiverMixin } from '../CommandGiver';
import { AliasMixin } from '../../shell/Alias';
import { EnvironmentMixin } from '../../shell/Environment';
import { ContainableMixin } from '../../spatial/Containable';
import { ContainerMixin } from '../../spatial/Container';
import { SensorMixin } from '../../message/Sensor';
import { ContainmentApi } from '../../../api/containment';
import { CommandApi } from '../../../api/command';
import { ExecutionContextApi } from '../../../api/execution-context';
import { MixinApi } from '../../../api/mixin';
import { SoulApi } from '../../../api/soul';
import { makeStuff } from '../../security/__tests__/test-setup';
import { AccessToken, type AgentMark } from '../../identity/AccessToken';
import { PersistenceManager, Collections } from '../../../../backend/PersistenceManager';
import type { EnvelopeTemplate, DispatchResponseEnvelope, Note } from '@saxonberg/types';

const VIEWS = [
  'platform/cmd/combat/fight.yaml',
  'platform/cmd/combat/attack.yaml',
  'platform/cmd/social/gathering/poll.yaml',
  'platform/cmd/governance/bill.yaml',
  'platform/cmd/social/speech/say.yaml',
  'platform/cmd/social/speech/emote.yaml',
  'platform/cmd/social/gathering/chat.yaml',
  'platform/cmd/shell/token.yaml',
  'platform/cmd/shell/do.yaml',
];

const TestGiverBase = CommandGiverMixin(
  AliasMixin(EnvironmentMixin(SensorMixin(ContainerMixin(ContainableMixin(Idea))))),
);

class TestGiver extends TestGiverBase {
  static override commandContributions = { peers: [], self: VIEWS, environment: [] };
  public envelopes: EnvelopeTemplate[] = [];
  public emoted: string[] = [];
  protected override handleMessage(): void {}
  protected override handleEnvelope(envelope: EnvelopeTemplate): void {
    this.envelopes.push(envelope);
  }
  /** The two soul calls the emote branch makes (isSoul is spied true). */
  public emote(): void {
    this.emoted.push('emote');
  }
  public emoteFree(body: string): void {
    this.emoted.push(`free:${body}`);
  }
}

/** A token's mark, as `AccessToken.toMark` builds it. */
function mark(): AgentMark {
  const now = Date.now();
  return new AccessToken('a'.repeat(64), {
    playerId: 'p1',
    userId: 'u1',
    name: 'laptop',
    scopes: ['read', 'run'],
    extent: null,
    issuedAt: now,
    expiresAt: now + 86_400_000,
    lastUsedAt: null,
    revokedAt: null,
  }).toMark();
}

describe('a view can refuse agents (D16)', () => {
  let giver: TestGiver;
  let resolved: string[];

  beforeEach(() => {
    CommandApi.clearCache();
    const find = vi.fn(async (collection: string, query: Record<string, unknown>) => {
      if (collection === Collections.Content && query.path === '/platform/idea/cmd/shell/DoController') {
        return [{ path: '/platform/idea/cmd/shell/DoController', class: '/platform/idea/cmd/shell/DoController', data: {} }];
      }
      return [];
    });
    vi.spyOn(PersistenceManager, 'get').mockReturnValue(
      withSaveMany({ save: vi.fn(), find, findById: vi.fn() }) as unknown as PersistenceManager,
    );
    resolved = [];
    const real = CommandApi.resolveModel.bind(CommandApi);
    // Stop every line but `do` (whose controller runs the script) at the
    // first step after the gate: reaching it is what "dispatched" means.
    vi.spyOn(CommandApi, 'resolveModel').mockImplementation(async (model, ctx, prep) => {
      const verb = ctx.command.getPrimaryVerb();
      const sub = (model as { subcommand?: string }).subcommand;
      resolved.push(sub ? `${verb} ${sub}` : verb);
      if (verb === 'do') return real(model, ctx, prep);
      return { result: { status: 'declined', notes: [] } } as never;
    });
    const place = makeStuff(() => new Place());
    giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, place);
  });

  afterEach(() => vi.restoreAllMocks());

  /** Type `line` as the body, through a token's mark when `agent` is given. */
  const type = (line: string, agent: AgentMark | null): Promise<void> =>
    ExecutionContextApi.runRoot(giver, 'executeCommand', () => giver.executeCommand(line), {
      acting: agent !== null ? { actor: giver, agent } : { actor: giver },
    });

  /** Every note of the last dispatch-response. */
  const notes = (): Note[] =>
    ((giver.envelopes.filter((e) => e.type === 'dispatch-response').at(-1) as DispatchResponseEnvelope | undefined)
      ?.outcome.notes ?? []) as Note[];

  const refusedAgent = (): Array<{ reason: string; facts: Record<string, unknown> }> =>
    notes().filter((n) => n.kind === 'refused' && n.reason === 'agent-refused') as never;

  it.each([
    ['combat', 'fight status', 'fight'],
    ['combat', 'attack the rat', 'attack'],
    ['votes', 'poll vote p1 yes', 'poll'],
    ['votes', 'bill support b1', 'bill'],
    ['speech', 'say hello', 'say'],
    ['emotes', 'emote grins', 'emote'],
    ['chat lines', 'chat gossip hello there', 'chat'],
    ['token', 'token issue laptop', 'token'],
  ])('%s: `%s` under a mark is refused before anything runs', async (_family, line, verb) => {
    await type(line, mark());
    expect(refusedAgent()).toEqual([expect.objectContaining({ facts: { verb } })]);
    expect(resolved).toEqual([]);
  });

  it.each([
    ['fight status', 'fight status'],
    ['poll vote p1 yes', 'poll vote'],
    ['say hello', 'say'],
    ['chat gossip hello there', 'chat'],
  ])('with no mark, `%s` dispatches', async (line, reached) => {
    await type(line, null);
    expect(refusedAgent()).toEqual([]);
    expect(resolved).toEqual([reached]);
  });

  it('an unmarked subcommand of a part-marked view runs under the mark (`poll ask`)', async () => {
    await type('poll ask tea? yes no', mark());
    expect(refusedAgent()).toEqual([]);
    expect(resolved).toEqual(['poll ask']);
  });

  it('a subcommand marked `allowed` re-opens a refused view (`chat list`)', async () => {
    await type('chat list', mark());
    expect(refusedAgent()).toEqual([]);
    expect(resolved).toEqual(['chat list']);
  });

  it('an alias that reaches a marked verb is refused', async () => {
    giver.setAlias('hi', 'say hello', { actor: giver, lifetime: 'session' });
    await type('hi', mark());
    expect(refusedAgent()).toEqual([expect.objectContaining({ facts: { verb: 'say' } })]);
    expect(resolved).toEqual([]);
  });

  it('a `do` script that reaches a marked verb is refused at that line', async () => {
    giver.setSetting('shell.parser', 'script', giver);
    await type('def greet { say hello }', null);
    giver.envelopes.length = 0;
    resolved.length = 0;
    await type('do greet', mark());
    expect(resolved).toEqual(['do']);
    expect(notes()).toContainEqual(expect.objectContaining({ kind: 'refused', reason: 'agent-refused' }));
  });

  describe('sigil emotes answer as `emote` does', () => {
    beforeEach(() => {
      vi.spyOn(MixinApi, 'isSoul').mockImplementation(((x: unknown) => x === giver) as never);
    });

    it('a catalog emote under a mark is refused, naming the word typed', async () => {
      vi.spyOn(SoulApi, 'resolve').mockResolvedValue({ name: 'smile' } as never);
      await type(';smile', mark());
      expect(refusedAgent()).toEqual([expect.objectContaining({ facts: { verb: 'smile' } })]);
      expect(giver.emoted).toEqual([]);
    });

    it('a free-form `:` emote IS `emote`: refused as `emote` under a mark', async () => {
      await type(':grins widely', mark());
      expect(refusedAgent()).toEqual([expect.objectContaining({ facts: { verb: 'emote' } })]);
      expect(resolved).toEqual([]);
      await type(':grins widely', null);
      expect(refusedAgent()).toEqual([]);
      expect(giver.emoted).toEqual([]);
    });

    it('⭐ a bare word is never an emote — even a catalog word', async () => {
      vi.spyOn(SoulApi, 'resolve').mockResolvedValue({ name: 'smile' } as never);
      await type('smile', null);
      expect(giver.emoted).toEqual([]);
      expect(notes()).toContainEqual(expect.objectContaining({ kind: 'command-rejected', reason: 'unknown-verb' }));
    });

    it('⭐ a `;` miss refuses with a search hint — never a silent fall to free text', async () => {
      vi.spyOn(SoulApi, 'resolve').mockResolvedValue(null);
      await type(';pbridee', null);
      expect(giver.emoted).toEqual([]);
      expect(notes()).toContainEqual(
        expect.objectContaining({ kind: 'refused', reason: 'emote-unknown', facts: { word: 'pbridee' } }),
      );
    });

    it('an unknown word under a mark is still an unknown word', async () => {
      vi.spyOn(SoulApi, 'resolve').mockResolvedValue(null);
      await type('frobnicate', mark());
      expect(refusedAgent()).toEqual([]);
      expect(notes()).toContainEqual(expect.objectContaining({ kind: 'command-rejected', reason: 'unknown-verb' }));
    });
  });
});
