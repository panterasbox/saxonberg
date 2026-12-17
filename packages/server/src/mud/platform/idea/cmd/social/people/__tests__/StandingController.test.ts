/**
 * StandingController — the self-view render. With the faucets off at
 * go-live (floor G15, D28) its Play line is its row's words — `Play: the
 * grant only` — and Make is `Make: none yet` while the account's labor is
 * zero, its band once a merit award gives it some (D109); the presence/regard line is
 * dropped (owner, 2026-12-11, D55). It leaks NO raw scalar but Fund's units.
 *
 * The faucet reads are stubbed; the reason rows are the shipped ones, read
 * off disk; the emitted scene body is captured by stubbing `MessageApi.scene`.
 */

import "../../../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import StandingController from '../StandingController';
import { StandingApi } from '../../../../../../api/standing';
import type { StandingReadout } from '../../../../../../api/standing';
import { StandingLogic } from '../../../../../../platform/idea/api/StandingLogic';
import { ExecutionContextApi } from '../../../../../../api/execution-context';
import { MessageApi } from '../../../../../../api/message';
import { Mml } from '../../../../../../api/mml';
import { Idea } from '../../../../../../lib/stuff/Idea';
import { StuffApi } from '../../../../../../api/stuff';
import {
  makeStuff,
  makeStuffAtPath,
} from '../../../../../../lib/security/__tests__/test-setup';
import type { CommandContext, CommandModel } from '../../../../../../api/command';
import { TestHarnessApi } from '../../../../../../api/test-harness';
import { CommandApi } from '../../../../../../api/command';
import { readFileSync, readdirSync } from 'fs';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { Liquid } from 'liquidjs';

class Actor extends Idea {}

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

function ctxFor(actor: Idea): CommandContext {
  return { commandGiver: actor as never, note: vi.fn() } as unknown as CommandContext;
}

/** Word the shipped reason rows, read off disk (the ConfigController precedent). */
function wordShippedRows(): void {
  const liquid = new Liquid();
  vi.spyOn(CommandApi, 'wordReason').mockImplementation((async (code: string, facts: Record<string, unknown>) => {
    const root = fileURLToPath(new URL('../../../../../../../../../content/platform/content/reasons/', import.meta.url));
    const rel = (readdirSync(root, { recursive: true }) as string[]).find((f) => f.endsWith(`/${code}.yaml`));
    if (!rel) return null;
    const row = YAML.parse(readFileSync(root + rel, 'utf8')) as { says: string; topic: string };
    return { line: Mml.text(await liquid.parseAndRender(row.says, facts)), topic: row.topic };
  }) as never);
}

beforeEach(() => {
  captureBody();
  wordShippedRows();
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

async function run(readout: StandingReadout, model: Record<string, unknown> = {}): Promise<string> {
  vi.spyOn(StandingApi, 'readout').mockResolvedValue(readout);
  const actor = makeStuffAtPath(() => new Actor(), '/platform/agent/Avatar/render');
  const ctrl = makeStuff(() => new StandingController());
  const ctx = ctxFor(actor);
  await TestHarnessApi.actAs(ctx.commandGiver, () => ctrl.execute(model as CommandModel, ctx));
  return captured!.toString();
}

const NEWCOMER: StandingReadout = {
  at: 'here',
  chambers: [
    { chamber: 'play', band: 'emerging', units: 12, figures: 'Play   emerging  12' },
    { chamber: 'make', band: 'dormant', units: 0, figures: 'Make   dormant    0' },
    { chamber: 'fund', band: 'dormant', units: 0, figures: 'Fund   dormant    0' },
  ],
  play: { membership: 10, places: 2, debt: 0 },
  shownOn: 'Wren',
};
const NEWCOMER_PLAY = NEWCOMER.at === 'here' ? NEWCOMER.chambers : [];

describe('StandingController render (the requirements\' transcript)', () => {
  it('⭐ the logic lays the figures out in the transcript\'s columns', async () => {
    const logic = StuffApi.singletonSync('/platform/idea/api/standing', () => new StandingLogic());
    const laid = await ExecutionContextApi.runRoot(StandingApi, 'test', () =>
      logic.laidOut([
        { chamber: 'play', band: 'emerging', units: 11.6 },
        { chamber: 'make', band: 'dormant', units: 0 },
        { chamber: 'fund', band: 'dormant', units: 0 },
      ]), { acting: { system: 'test' } });
    expect(laid.map((c) => c.figures)).toEqual(['Play   emerging  12', 'Make   dormant    0', 'Fund   dormant    0']);
  });

  it('⭐ a newcomer: three chambers in columns, Play\'s parts, where they are shown', async () => {
    const body = await run(NEWCOMER);
    expect(body.split('\n')).toEqual([
      "Play   emerging  12   — you hold 10 by membership, and 2 from where you've been.",
      'Make   dormant    0',
      'Fund   dormant    0',
      'These are shown on Wren, your Compact character.',
    ]);
  });

  it('membership alone: the places clause is not said', async () => {
    const body = await run({ at: 'here', shownOn: 'Wren', chambers: [{ chamber: 'play', band: 'emerging', units: 10, figures: 'Play   emerging  10' }, ...NEWCOMER_PLAY.slice(1)], play: { membership: 10, places: 0, debt: 0 } });
    expect(body.split('\n')[0]).toBe('Play   emerging  10   — you hold 10 by membership.');
  });

  it('⭐ a debt outstanding: the Play line says it, and how it clears (the transcript)', async () => {
    const body = await run({ at: 'here', shownOn: 'Wren', chambers: [{ chamber: 'play', band: 'emerging', units: 15, figures: 'Play   emerging  15' }, ...NEWCOMER_PLAY.slice(1)], play: { membership: 10, places: 5, debt: 3 } });
    expect(body.split('\n')[0]).toBe('Play   emerging  15   debt 3 — clears as you earn, or fades on its own.');
  });

  it('on another of the account\'s characters: only where they are shown', async () => {
    const body = await run({ at: 'compact-character', shownOn: 'Odile Marsh' });
    expect(body).toBe('These are shown on Odile Marsh, your Compact character.');
  });

  it('a body with no account: not measurable, never a per-character figure', async () => {
    const body = await run({ at: 'unresolved' });
    expect(body).toContain('not measurable');
    expect(/\d/.test(body)).toBe(false);
  });

  it('a row that will not word is a defect, never a quiet skip (P3)', async () => {
    vi.spyOn(CommandApi, 'wordReason').mockResolvedValue(null);
    await expect(run(NEWCOMER)).rejects.toThrow(/standing-play/);
  });

  it('--ledger --chamber play prints the logic\'s lines', async () => {
    vi.spyOn(StandingApi, 'ledger').mockResolvedValue({ ok: true, lines: ['#p-1101  12-21  membership  +10  Standing Act — first arrival · never fades'] });
    const body = await run(NEWCOMER, { ledger: true, chamber: 'play' });
    expect(body).toBe('#p-1101  12-21  membership  +10  Standing Act — first arrival · never fades');
    expect(StandingApi.ledger).toHaveBeenCalledWith('ledger', 'play');
  });
});
