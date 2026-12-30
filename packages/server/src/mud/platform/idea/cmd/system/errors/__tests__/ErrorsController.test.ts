/**
 * The `errors` controllers — the `errors` verb maps the bound model onto
 * DiagnosticApi.list / rawTail / clear and gates raw (the Prime Minister's —
 * other players' data, wizard-axis D19) + clear
 * (author-of-path, via the -1 sentinel). Output is captured by spying
 * Mml.fromMarkup + a no-op scene chainable (the PressController.test
 * harness); DiagnosticApi / CompactApi are stubbed.
 */

import "../../../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import ErrorsListController from '../ErrorsListController';
import ErrorsRawController from '../ErrorsRawController';
import ErrorsClearController from '../ErrorsClearController';
import { DiagnosticApi } from '../../../../../../api/diagnostics';
import { ExecutionContextApi } from '../../../../../../api/execution-context';
import { CompactApi } from '../../../../../../api/compact';
import { MessageApi } from '../../../../../../api/message';
import { Mml } from '../../../../../../api/mml';
import { makeStuff } from '../../../../../../lib/security/__tests__/test-setup';
import type { CommandContext, CommandModel } from '../../../../../../api/command';
import type { DiagnosticDoc } from '@saxonberg/types';
import { TestHarnessApi } from '../../../../../../api/test-harness';

interface ErrorsModel extends CommandModel {
  subcommand?: string;
  path?: string;
  channel?: string;
  severity?: string;
  source?: string;
  mine?: boolean;
  limit?: number;
  grep?: string;
  ref?: string;
}

function row(over: Partial<DiagnosticDoc>): DiagnosticDoc {
  return {
    source: 'runtime',
    severity: 'error',
    channel: 'zone.lounge',
    path: '/lib/lounge/Bar',
    author: null,
    versionId: null,
    code: null,
    line: 12,
    col: null,
    message: 'brain threw',
    stack: null,
    ts: 1,
    expiresAt: new Date(),
    ...over,
  };
}

describe('errors controllers', () => {
  let ctx: CommandContext;
  let output: string[];
  let note: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(DiagnosticApi, 'list').mockResolvedValue([]);
    vi.spyOn(DiagnosticApi, 'rawTail').mockResolvedValue(null);
    vi.spyOn(DiagnosticApi, 'clear').mockResolvedValue(0);
    vi.spyOn(CompactApi, 'holdsOffice').mockResolvedValue(false);


    output = [];
    const realFromMarkup = Mml.fromMarkup.bind(Mml);
    vi.spyOn(Mml, 'fromMarkup').mockImplementation((s: string) => {
      output.push(s);
      return realFromMarkup(s);
    });
    // The simple-text branches (empty list / clear / raw-empty) render via
    // Mml.escape → toSelf, so capture those too.
    const realEscape = Mml.escape.bind(Mml);
    vi.spyOn(Mml, 'escape').mockImplementation((s: string) => {
      output.push(s);
      return realEscape(s);
    });
    vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
      const b: Record<string, unknown> = {};
      b.topic = () => b;
      b.toSelf = () => b;
      b.send = () => {};
      return b as never;
    });

    note = vi.fn();
    ctx = {
      commandGiver: {
        getTemplatePath: () => '/platform/agent/Avatar/alice',
        getIdentityPath: () => '/platform/agent/Avatar/alice',
      } as never,
      note,
    } as unknown as CommandContext;
  });

  afterEach(() => vi.restoreAllMocks());

  // ⭐ The view's routing: each form names its own controller.
  const run = (m: ErrorsModel) =>
    TestHarnessApi.actAs(ctx.commandGiver, () => makeStuff(() => new (m.subcommand === 'raw' ? ErrorsRawController : m.subcommand === 'clear' ? ErrorsClearController : ErrorsListController)()).execute(m as never, ctx));

  it('has no door: a nobody gets an empty list, never a refusal (what you see is what you hold)', async () => {
    await run({});
    expect(note).not.toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'controller-rejected' })
    );
    expect(DiagnosticApi.list).toHaveBeenCalled();
  });

  it('list (default) maps filters onto DiagnosticApi.list', async () => {
    vi.mocked(DiagnosticApi.list).mockResolvedValue([row({})]);
    await run({ channel: 'zone.lounge', severity: 'error', limit: 5 });
    expect(DiagnosticApi.list).toHaveBeenCalledWith(
      expect.objectContaining({
        channels: ['zone.lounge'],
        severity: 'error',
        limit: 5,
      })
    );
    expect(output.join('\n')).toContain('brain threw');
  });

  it('--ref asks for the one a player quoted, and a row prints the reference it has', async () => {
    vi.mocked(DiagnosticApi.list).mockResolvedValue([row({ ref: '7QF2' }), row({ message: 'nobody was told' })]);
    await run({ ref: '7qf2' });
    expect(DiagnosticApi.list).toHaveBeenCalledWith(expect.objectContaining({ ref: '7qf2' }));
    const said = output.join('\n');
    expect(said).toContain('/lib/lounge/Bar:12 · reference 7QF2 — brain threw');
    expect(said).toContain('/lib/lounge/Bar:12 — nobody was told');
  });

  it('--mine scopes to the actor identity path', async () => {
    await run({ mine: true });
    expect(DiagnosticApi.list).toHaveBeenCalledWith(
      expect.objectContaining({ author: '/platform/agent/Avatar/alice' })
    );
  });

  it('list with no results notes nothing and says so', async () => {
    await run({});
    expect(note).not.toHaveBeenCalled();
    expect(output.join('\n')).toContain('No diagnostics match');
  });

  it('raw words the read\'s own refusal (the PM gate lives on DiagnosticLogic)', async () => {
    await run({ subcommand: 'raw' });
    expect(note).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'controller-rejected', reason: 'pm-only' })
    );
    expect(CompactApi.holdsOffice).not.toHaveBeenCalled();
  });

  it('the ring refuses a non-PM reader on a DIRECT call (no controller in the way)', async () => {
    vi.mocked(DiagnosticApi.rawTail).mockRestore();
    // No acting principal → refused without asking.
    expect(await DiagnosticApi.rawTail()).toBeNull();
    // An acting non-PM → refused by the read itself.
    const r = await ExecutionContextApi.runRoot(null, 'direct', async () => {
      ExecutionContextApi.tagActingAuthor(ctx.commandGiver);
      return DiagnosticApi.rawTail();
    }, { acting: { boundary: 'test' } });
    expect(r).toBeNull();
    expect(CompactApi.holdsOffice).toHaveBeenCalledWith(
      ctx.commandGiver,
      'prime-minister'
    );
  });

  it('raw tails the ring for the Prime Minister', async () => {
    vi.mocked(DiagnosticApi.rawTail).mockResolvedValue([
      { level: 'error', text: 'boom', ts: 1 },
    ]);
    await run({ subcommand: 'raw', grep: 'boo' });
    expect(DiagnosticApi.rawTail).toHaveBeenCalledWith({
      grep: 'boo',
      limit: 30, // default short tail
    });
    expect(output.join('\n')).toContain('boom');
  });

  it('clear requires a path', async () => {
    await run({ subcommand: 'clear' });
    expect(note).toHaveBeenCalledWith(
      expect.objectContaining({ reason: 'missing-path' })
    );
  });

  it('clear surfaces a denied note on the -1 sentinel', async () => {
    vi.mocked(DiagnosticApi.clear).mockResolvedValue(-1);
    await run({ subcommand: 'clear', path: '/lib/lounge/Bar' });
    expect(note).toHaveBeenCalledWith(
      expect.objectContaining({ reason: 'denied' })
    );
  });

  it('clear reports the count on success', async () => {
    vi.mocked(DiagnosticApi.clear).mockResolvedValue(3);
    await run({ subcommand: 'clear', path: '/lib/lounge/Bar' });
    expect(DiagnosticApi.clear).toHaveBeenCalledWith('/lib/lounge/Bar');
    expect(output.join('\n')).toContain('Cleared 3');
  });
});
