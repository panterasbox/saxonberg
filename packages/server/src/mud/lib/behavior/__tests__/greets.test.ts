/**
 * `greets` — a greeting line may carry a guard over the arriver and the
 * language it is said in (culture-language W8): Tolla greets a regular
 * (regard ≥ 20) with the hold's set phrase and a stranger with a line of the
 * trade tongue. The guard is read by the dialogue tree's one evaluator
 * (`GuardFacts`).
 */
import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { brain as greets } from '../greets';
import type { BrainContext } from '../brain';
import { Idea } from '../../stuff/Idea';
import type { Stuff } from '../../stuff/Stuff';
import { MixinApi } from '../../../api/mixin';
import { CultureApi } from '../../../api/culture';
import { makeStuff } from '../../security/__tests__/test-setup';

class Host extends Idea {
  public regard = 0;
  public regardFor(): number {
    return this.regard;
  }
}

const HOLD = '/test/culture/languages/hold';
const LINES = [
  'Plain.',
  { line: 'Evening.', guard: [{ fact: 'regard', op: 'lt', value: 20 }] },
  { line: 'Dakk brund.', in: HOLD, guard: [{ fact: 'regard', op: 'gte', value: 20 }] },
];

let host: Host;
let arriver: Stuff;

function ctx(lines: unknown[] = LINES): BrainContext {
  return {
    host: host as unknown as Stuff,
    config: { lines },
    state: {},
    trigger: { source: 'witness', raw: 'arrival' },
    perceived: { subject: arriver } as never,
    say: vi.fn(),
  } as unknown as BrainContext;
}

/** Every line greets can draw, over many arrivals. */
async function pool(): Promise<Set<string>> {
  const said = new Set<string>();
  for (let i = 0; i < 60; i++) {
    const c = ctx();
    await greets.act(c);
    const call = vi.mocked(c.say).mock.calls[0];
    if (call) said.add(`${String(call[0])}${call[2] ? ` [${String(call[2])}]` : ''}`);
  }
  return said;
}

beforeEach(() => {
  host = makeStuff(() => new Host());
  arriver = makeStuff(() => new Idea());
  vi.spyOn(MixinApi, 'isBeliefStore').mockImplementation(((s: Stuff) => s === (host as unknown as Stuff)) as never);
  vi.spyOn(CultureApi, 'languages').mockReturnValue({ ensure: async (p: string) => `language:${p}` } as never);
});

afterEach(() => vi.restoreAllMocks());

describe('greets', () => {
  it('a stranger gets the unguarded and the stranger’s lines, never the regular’s', async () => {
    expect([...(await pool())].sort()).toEqual(['Evening.', 'Plain.']);
  });

  it('⭐ a regular gets the hold’s greeting, in the hold tongue', async () => {
    host.regard = 25;
    expect([...(await pool())].sort()).toEqual([`Dakk brund. [language:${HOLD}]`, 'Plain.']);
  });

  it('an `aloud` line is said to the room, not to the arriver (the approved "says in the hold tongue")', async () => {
    const c = ctx([{ line: 'Dakk brund.', in: HOLD, aloud: true }]);
    await greets.act(c);
    expect(c.say).toHaveBeenCalledWith('Dakk brund.', undefined, `language:${HOLD}`);
  });

  it('a bare list of strings greets as it always did', async () => {
    const c = ctx(['Hello.']);
    await greets.act(c);
    expect(c.say).toHaveBeenCalledWith('Hello.', arriver, undefined);
  });
});
