/**
 * StandingController — the self-view render. With the faucets off at
 * go-live (floor G15, D28) its Play and Make lines are their rows' words —
 * `Play: the grant only`, `Make: none yet` — and the qualitative
 * participation/regard line still reads; it leaks NO raw scalar (no digits).
 *
 * The faucet reads are stubbed; the reason rows are the shipped ones, read
 * off disk; the emitted scene body is captured by stubbing `MessageApi.scene`.
 */

import "../../../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import StandingController from '../StandingController';
import { ConsumerApi } from '../../../../../../api/consumer';
import { RenownApi } from '../../../../../../api/renown';
import { InfluenceApi } from '../../../../../../api/influence';
import { CompactApi } from '../../../../../../api/compact';
import { Band } from '../../../../../../lib/standing/Band';
import { InfluenceStanding } from '../../../../../../lib/standing/InfluenceStanding';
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
  vi.spyOn(CommandApi, 'wordReason').mockImplementation((async (code: string) => {
    const root = fileURLToPath(new URL('../../../../../../../../../content/platform/content/reasons/', import.meta.url));
    const rel = (readdirSync(root, { recursive: true }) as string[]).find((f) => f.endsWith(`/${code}.yaml`));
    if (!rel) return null;
    const row = YAML.parse(readFileSync(root + rel, 'utf8')) as { says: string; topic: string };
    return { line: Mml.text(row.says), topic: row.topic };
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

/**
 * ⚠ WHERE Make is shown reads through `InfluenceApi.standingForHost` — the
 * shared seam; its band is no longer printed (floor G15), so a band set
 * here must never appear in the body.
 */
function mockMakeBand(band: Band): void {
  vi.spyOn(InfluenceApi, 'standingForHost').mockImplementation((host, stock) => ({
    at: 'here',
    standing: new InfluenceStanding(
      host.getTemplatePath() ?? host.stuffId,
      stock,
      0,
      band,
    ),
  }));
}

describe('StandingController render', () => {
  it('⭐ prints the two ruled lines — Play: the grant only · Make: none yet (floor G15)', async () => {
    vi.spyOn(ConsumerApi, 'participationOf').mockReturnValue(10);
    vi.spyOn(RenownApi, 'renownOf').mockReturnValue(2);
    mockMakeBand(Band.of('pillar'));

    const actor = makeStuffAtPath(() => new Actor(), '/platform/agent/Avatar/render');
    const ctrl = makeStuff(() => new StandingController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute({} as CommandModel, ctx$)))(ctxFor(actor));

    const body = captured!.toString();
    expect(body).toContain('Play: the grant only');
    expect(body).toContain('Make: none yet');
    expect(body).toContain('Fund'); // the Fund line is not this build's — still there
    // No band stands in for either line any more.
    expect(body).not.toContain('established');
    expect(body).not.toContain('pillar');
    expect(body).toContain('show up'); // positive participation line
    expect(body).toContain('regards you well'); // positive renown line
    // Register D6: never a grindable number — no digits leak.
    expect(/\d/.test(body)).toBe(false);
  });

  it('reads the not-shown-up + no-view lines at zero', async () => {
    vi.spyOn(ConsumerApi, 'participationOf').mockReturnValue(0);
    vi.spyOn(RenownApi, 'renownOf').mockReturnValue(0);
    mockMakeBand(Band.of('dormant'));

    const actor = makeStuffAtPath(() => new Actor(), '/platform/agent/Avatar/zero');
    const ctrl = makeStuff(() => new StandingController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute({} as CommandModel, ctx$)))(ctxFor(actor));

    const body = captured!.toString();
    expect(body).toContain('Play: the grant only');
    expect(body).toContain('not yet shown up');
    expect(body).toContain('yet to form a view');
  });

  it('a row that will not word is a defect, never a quiet skip (P3)', async () => {
    vi.spyOn(CommandApi, 'wordReason').mockResolvedValue(null);
    mockMakeBand(Band.of('dormant'));
    const actor = makeStuffAtPath(() => new Actor(), '/platform/agent/Avatar/unworded');
    const ctrl = makeStuff(() => new StandingController());
    await expect(
      ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute({} as CommandModel, ctx$)))(ctxFor(actor)),
    ).rejects.toThrow(/standing-play-grant/);
  });

  it('on a character that is not the Compact character, says where Make and Fund are shown', async () => {
    vi.spyOn(ConsumerApi, 'participationOf').mockReturnValue(3);
    vi.spyOn(RenownApi, 'renownOf').mockReturnValue(1);
    vi.spyOn(InfluenceApi, 'standingForHost').mockReturnValue({
      at: 'compact-character',
      subject: '/platform/agent/Avatar/first',
      playerId: 'first',
    });
    vi.spyOn(CompactApi, 'compactCharacterOf').mockResolvedValue({ playerId: 'first', name: 'Odile Marsh' });

    const actor = makeStuffAtPath(() => new Actor(), '/platform/agent/Avatar/second');
    const ctrl = makeStuff(() => new StandingController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute({} as CommandModel, ctx$)))(ctxFor(actor));

    const body = captured!.toString();
    expect(body).toContain('Play: the grant only'); // play is still this character's
    expect(body).toContain("Make and Fund are your account");
    expect(body).toContain('shown on Odile Marsh, your Compact character');
    expect(body).not.toContain('Make (creation)');
  });
});
