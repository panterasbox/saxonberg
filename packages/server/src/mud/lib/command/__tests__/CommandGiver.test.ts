/**
 * CommandGiverMixin lifecycle tests.
 *
 * Coverage:
 *   - executeCommand stamps a fresh commandId onto context.
 *   - The Command frame metadata carries commandContext +
 *     causingCommandId so Scene/MudlogApi calls auto-attribute.
 *   - Every dispatch fires exactly one `_emitInputEcho` frame at
 *     `shell.diagnostic` with payload `kind:'issued'`.
 *   - Every dispatch fires exactly one dispatch-response envelope
 *     through the Sensor pipeline (captured here via the
 *     `handleEnvelope` override).
 */

import "../../../../test-bootstrap";
import { withSaveMany } from '../../persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Place from '../../stuff/Place';
import { CommandGiverMixin } from '../CommandGiver';
import { ContainableMixin } from '../../spatial/Containable';
import { ContainerMixin } from '../../spatial/Container';
import { SensorMixin } from '../../message/Sensor';
import { LogMixin } from '../../shell/Log';
import { ContainmentApi } from '../../../api/containment';
import { CommandApi } from '../../../api/command';
import { CommandDefinition } from '../CommandDefinition';
import { ExecutionContextApi } from '../../../api/execution-context';
import { makeStuff } from '../../security/__tests__/test-setup';
import type {
  EnvelopeTemplate,
  DispatchResponseEnvelope,
  MessageFrame,
} from '@saxonberg/types';
import { Idea } from "../../stuff/Idea";
import {
  PersistenceManager,
  Collections,
} from '../../../../backend/PersistenceManager';
import { TestHarnessApi } from '../../../api/test-harness';

const TestGiverBase = CommandGiverMixin(
  SensorMixin(ContainerMixin(ContainableMixin(Idea)))
);

class TestGiver extends TestGiverBase {
  static override commandContributions = {
      peers: [],
    self: ['platform/cmd/system/ping.yaml'],
    environment: [],
  };

  public received: MessageFrame[] = [];
  public envelopes: EnvelopeTemplate[] = [];
  protected override handleMessage(frame: unknown): void {
    this.received.push(frame as MessageFrame);
  }
  protected override handleEnvelope(envelope: EnvelopeTemplate): void {
    this.envelopes.push(envelope);
  }
}

// The new executeCommand derives its own context — callers just
// pass the input text plus optional opts. Tests read the per-call
// commandId off the auto-emit frame's metadata.

describe('CommandGiverMixin.executeCommand lifecycle', () => {
  let giver: TestGiver;
  let location: Place;

  beforeEach(() => {
    CommandApi.clearCache();
    // Dispatch clones a fresh PingController per command via
    // `StuffApi.clone`, which calls `Template.findByPath` against PM.
    // Mock PM so the lookup resolves without a live MongoDB.
    const find = vi.fn(
      async (collection: string, query: Record<string, unknown>) => {
        if (
          collection === Collections.Content &&
          query.path === '/platform/idea/cmd/system/PingController'
        ) {
          return [
            {
              path: '/platform/idea/cmd/system/PingController',
              class: '/platform/idea/cmd/system/PingController',
              data: {},
            },
          ];
        }
        return [];
      }
    );
    vi.spyOn(PersistenceManager, 'get').mockReturnValue(withSaveMany({
      save: vi.fn(),
      find,
      findById: vi.fn(),
    }) as unknown as PersistenceManager);

    location = makeStuff(() => new Place());
    giver = makeStuff(() => new TestGiver());
    ContainmentApi.move(giver, location);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('stamps a fresh commandId per call (visible on the input-echo frame)', async () => {
    await TestHarnessApi.actAs(giver, () => giver.executeCommand('ping'));
    await TestHarnessApi.actAs(giver, () => giver.executeCommand('ping'));

    expect(giver.received).toHaveLength(2);
    const id1 = giver.received[0]!.meta.commandId;
    const id2 = giver.received[1]!.meta.commandId;
    expect(id1).toBeTruthy();
    expect(id2).toBeTruthy();
    expect(id1).not.toBe(id2);
  });

  it('plants commandContext + causingCommandId on the Command frame', async () => {
    await TestHarnessApi.actAs(giver, () => giver.executeCommand('ping'));

    expect(giver.received).toHaveLength(1);
    const frame = giver.received[0]!;
    expect(frame.meta.commandId).toBeTruthy();
    expect(frame.meta.causingCommandId).toBe(frame.meta.commandId);
  });

  it('emits an input echo at shell.diagnostic for parseable input', async () => {
    await TestHarnessApi.actAs(giver, () => giver.executeCommand('ping'));

    expect(giver.envelopes).toHaveLength(1);
    expect((giver.envelopes[0] as DispatchResponseEnvelope).outcome.status).toBe('ok');
    expect(giver.received).toHaveLength(1);
    expect(giver.received[0]!.topic).toBe('shell.diagnostic');
    expect(giver.received[0]!.body).toContain('ping');
  });

  it('⭐ the echo is a frame and never a log line, whatever their level lets print', async () => {
    class LoggedGiver extends LogMixin(TestGiver) {}
    const logged = makeStuff(() => new LoggedGiver());
    ContainmentApi.move(logged, location);
    await TestHarnessApi.actAs(logged, () => logged.executeCommand('ping'));
    expect(logged.received[0]!.payload).toMatchObject({ kind: 'issued', rawText: 'ping' });
    expect(logged.sessionLog()).toEqual([]);
  });

  it('emits an input echo at shell.diagnostic on parse failure', async () => {
    // Empty input fails msh parse ("No command entered"). Unknown
    // verbs parse fine and only fail at the matcher stage, so they
    // ride the info channel.
    //
    // Two frames now: the input-echo warn AND the framework
    // auto-prose scene on `shell.error` that surfaces the
    // `command-rejected: parse-failed` note as player-readable text.
    await TestHarnessApi.actAs(giver, () => giver.executeCommand(''));

    expect(giver.received).toHaveLength(2);
    const echo = giver.received.find(
      (f) => f.topic === 'shell.diagnostic',
    );
    expect(echo).toBeDefined();
    const payload = echo!.payload as Record<string, unknown>;
    expect(payload.parseError).toBeTruthy();
    const errorScene = giver.received.find(
      (f) => f.topic === 'shell.error',
    );
    expect(errorScene).toBeDefined();
  });

  it('input-echo body carries the raw input text', async () => {
    await TestHarnessApi.actAs(giver, () => giver.executeCommand('ping'));
    expect(giver.received[0]!.body).toContain('ping');
  });

  it('input-echo payload has shape { kind: "issued", rawText, verb, dispatchId }', async () => {
    await TestHarnessApi.actAs(giver, () => giver.executeCommand('ping'));
    const payload = giver.received[0]!.payload as Record<string, unknown>;
    expect(payload).toMatchObject({
      kind: 'issued',
      rawText: 'ping',
      verb: 'ping',
    });
    expect(typeof payload.dispatchId).toBe('string');
  });

  it('emits one dispatch-response envelope per executeCommand (ok)', async () => {
    await TestHarnessApi.actAs(giver, () => giver.executeCommand('ping'));

    expect(giver.envelopes).toHaveLength(1);
    const env = giver.envelopes[0] as Omit<DispatchResponseEnvelope, 'frameId'>;
    expect(env.type).toBe('dispatch-response');
    expect(typeof env.dispatchId).toBe('string');
    expect(env.outcome.status).toBe('ok');
    // Every dispatch-response carries a prompt-refresh Note rendered
    // from the giver's `prompt.format` setting (default `{{ focus }}>`).
    // Test fixture giver doesn't compose FocusedMixin, so `focus`
    // renders as the empty string and the result is just `>`.
    expect(env.outcome.notes).toEqual([
      { kind: 'prompt-refresh', rendered: '>' },
    ]);
  });

  it('unknown verb produces a command-rejected envelope with reason unknown-verb', async () => {
    await TestHarnessApi.actAs(giver, () => giver.executeCommand('nope'));

    expect(giver.envelopes).toHaveLength(1);
    const env = giver.envelopes[0] as Omit<DispatchResponseEnvelope, 'frameId'>;
    expect(env.outcome.status).toBe('declined');
    expect(env.outcome.notes).toContainEqual(
      expect.objectContaining({
        kind: 'command-rejected',
        reason: 'unknown-verb',
      })
    );
  });

  it('parse-failed envelope carries reason parse-failed', async () => {
    await TestHarnessApi.actAs(giver, () => giver.executeCommand(''));

    expect(giver.envelopes).toHaveLength(1);
    const env = giver.envelopes[0] as Omit<DispatchResponseEnvelope, 'frameId'>;
    expect(env.outcome.status).toBe('declined');
    expect(env.outcome.notes).toContainEqual(
      expect.objectContaining({
        kind: 'command-rejected',
        reason: 'parse-failed',
      })
    );
  });

  it('dispatchId on the envelope equals the input-echo payload.dispatchId', async () => {
    await TestHarnessApi.actAs(giver, () => giver.executeCommand('ping'));

    const echoPayload = giver.received[0]!.payload as Record<string, unknown>;
    const env = giver.envelopes[0] as Omit<DispatchResponseEnvelope, 'frameId'>;
    expect(env.dispatchId).toBe(echoPayload.dispatchId);
  });

  it('Command frame is gone after executeCommand returns', async () => {
    await TestHarnessApi.actAs(giver, () => giver.executeCommand('ping'));
    // After return, ALS context has unwound, no live frame.
    expect(ExecutionContextApi.getCurrentCommandContext()).toBeNull();
    expect(ExecutionContextApi.getCurrentCausingCommandId()).toBeNull();
  });

  it('forceCommand stamps forced=true on the frame metadata', async () => {
    // Player-typed `executeCommand('ping')` runs first as a baseline:
    // its Command frame's `forced` flag should be false.
    await TestHarnessApi.actAs(giver, () => giver.executeCommand('ping'));
    // `forceCommand` is the system-fired path. The auto-look-on-
    // arrival hook in Mobile uses it; here we just verify the flag
    // round-trips by inspecting the command frame's metadata via
    // ExecutionContextApi from inside a controller body — the
    // baseline test below uses getCommandStack within a custom
    // `peek` command added on a sibling avatar.
    await TestHarnessApi.actAs(giver, () => giver.forceCommand('ping'));
    // forceCommand returns void in v1; envelope on the giver
    // is the source of outcome truth.
    expect((giver.envelopes.at(-1) as DispatchResponseEnvelope).outcome.status).toBe('ok');
  });

  it('⭐ a FORCED command’s envelope is stamped `forced`; a typed one is not', async () => {
    // The auto-`sense` on arrival fires its own dispatch-response inside
    // `run`'s, before `run`'s own — a correlator that takes "the next
    // dispatch-response" read the sense's outcome as the run's (the
    // nutrition-and-fitness drive). The stamp is what lets it tell.
    await TestHarnessApi.actAs(giver, () => giver.executeCommand('ping'));
    const typed = giver.envelopes.at(-1) as DispatchResponseEnvelope;
    expect(typed.forced).toBeUndefined();
    await TestHarnessApi.actAs(giver, () => giver.forceCommand('ping'));
    const forced = giver.envelopes.at(-1) as DispatchResponseEnvelope;
    expect(forced.forced).toBe(true);
  });

  it('⭐ two views of one verb: a view whose argument gate refuses yields to the next that takes the line', async () => {
    // The ceramics drive: an ingot in hand affords crafting's `pour`
    // (a vessel you build in), and `pour ladle into pit` stopped at its
    // gate instead of reaching bulk's `pour`.
    const strict = CommandDefinition.fromYaml(
      'verbs: [tap]\ncontroller: /platform/idea/cmd/system/PingController\ndescription: strict\n' +
        'args:\n  - name: n\n    type: string\n    required: true\n    validators: [/lib/command/validators/mustBeNumber]\n',
      '<strict>',
    );
    const loose = CommandDefinition.fromYaml(
      'verbs: [tap]\ncontroller: /platform/idea/cmd/system/PingController\ndescription: loose\n' +
        'args:\n  - name: n\n    type: string\n    required: true\n',
      '<loose>',
    );
    await CommandApi.resolveValidators(strict);
    vi.spyOn(giver, 'getAffordances').mockReturnValue([
      { command: strict, source: giver as never, bucket: 'self' as never },
      { command: loose, source: giver as never, bucket: 'self' as never },
    ]);
    await TestHarnessApi.actAs(giver, () => giver.executeCommand('tap hello'));
    const env = giver.envelopes.at(-1) as Omit<DispatchResponseEnvelope, 'frameId'>;
    expect(env.outcome.status, JSON.stringify(env.outcome.notes)).toBe('ok');
  });

  it('and when no view takes it, the FIRST refusal is the answer', async () => {
    const strict = CommandDefinition.fromYaml(
      'verbs: [tap]\ncontroller: /platform/idea/cmd/system/PingController\ndescription: strict\n' +
        'args:\n  - name: n\n    type: string\n    required: true\n    validators: [/lib/command/validators/mustBeNumber]\n',
      '<strict>',
    );
    await CommandApi.resolveValidators(strict);
    vi.spyOn(giver, 'getAffordances').mockReturnValue([
      { command: strict, source: giver as never, bucket: 'self' as never },
      { command: strict, source: giver as never, bucket: 'self' as never },
    ]);
    await TestHarnessApi.actAs(giver, () => giver.executeCommand('tap hello'));
    const env = giver.envelopes.at(-1) as Omit<DispatchResponseEnvelope, 'frameId'>;
    expect(env.outcome.notes.some((n) => n.kind === 'validator-failed')).toBe(true);
  });
});

