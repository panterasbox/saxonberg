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
 * ⚠ WHERE Make is shown reads through `StandingApi.standingForHost` — the
 * shared seam; its band is no longer printed (floor G15), so a band set
 * here must never appear in the body.
 */
function mockMakeBand(band: Band, scalar = 0): void {
  vi.spyOn(StandingApi, 'standingForHost').mockImplementation((host, stock) => ({
    at: 'here',
    standing: new InfluenceStanding(
      host.getTemplatePath() ?? host.stuffId,
      stock,
      stock === 'labor' ? scalar : 0,
      band,
    ),
  }));
}

describe('StandingController render', () => {
  it('⭐ prints the two ruled lines — Play: the grant only · Make: none yet (floor G15)', async () => {
    mockMakeBand(Band.of('pillar'));

    const actor = makeStuffAtPath(() => new Actor(), '/platform/agent/Avatar/render');
    const ctrl = makeStuff(() => new StandingController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute({} as CommandModel, ctx$)))(ctxFor(actor));

    const body = captured!.toString();
    expect(body).toContain('Play: the grant only');
    expect(body).toContain('Make: none yet');
    expect(body).toContain('Fund (capital):'); // the Fund line is the capital faucet's — still there
    // No band stands in for either line any more.
    expect(body).not.toContain('established');
    expect(body).not.toContain('pillar');
    // The presence/regard line is gone (D55), whatever the inputs.
    expect(body).not.toContain('show');
    expect(body).not.toContain('regard');
    // Register D6: never a grindable number — no digits leak, but Fund's
    // alpha units, which the capital terms print (capital-faucet W3).
    expect(/\d/.test(body.replace(/Fund \(capital\):[^\n]*/, ''))).toBe(false);
  });

  it('prints no presence or regard line at zero either (D55)', async () => {
    mockMakeBand(Band.of('dormant'));

    const actor = makeStuffAtPath(() => new Actor(), '/platform/agent/Avatar/zero');
    const ctrl = makeStuff(() => new StandingController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute({} as CommandModel, ctx$)))(ctxFor(actor));

    const body = captured!.toString();
    expect(body).toContain('Play: the grant only');
    expect(body).not.toContain('shown up');
    expect(body).not.toContain('form a view');
  });

  it('⭐ Make prints its band once the account has labor — a merit award (D109)', async () => {
    mockMakeBand(Band.of('established'), 20);

    const actor = makeStuffAtPath(() => new Actor(), '/platform/agent/Avatar/awarded');
    const ctrl = makeStuff(() => new StandingController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute({} as CommandModel, ctx$)))(ctxFor(actor));

    const body = captured!.toString();
    expect(body).toContain('Play: the grant only');
    expect(body).toContain('Make (creation): established.');
    expect(body).not.toContain('Make: none yet');
    expect(/\d/.test(body.replace(/Fund \(capital\):[^\n]*/, ''))).toBe(false);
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
    vi.spyOn(StandingApi, 'standingForHost').mockReturnValue({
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
