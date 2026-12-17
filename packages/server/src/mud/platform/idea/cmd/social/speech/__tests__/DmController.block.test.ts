/**
 * ⭐ A blocked sender reads the recipient as a stranger (moderation-go-live
 * D9): `dm bea …` from someone Bea blocks is BYTE-IDENTICAL to `dm bea …`
 * while Bea — kept on the sender's list — is not in the world. The second
 * is the binder's own shortage outcome; the first is the same emitter
 * (`CommandApi.applyCardinalityPolicy`), re-run by the controller with Bea
 * taken out. Compared as whole dispatch envelopes, and nothing reaches Bea.
 */

import '../../../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import DmController from '../DmController';
import Avatar from '../../../../../agent/PrimaryAvatar';
import Locale from '../../../../../place/Locale';
import { CommandApi, type CommandContext } from '../../../../../../api/command';
import { CommandDefinition } from '../../../../../../lib/command/CommandDefinition';
import { ContainmentApi } from '../../../../../../api/containment';
import { StuffApi } from '../../../../../../api/stuff';
import { RecordApi } from '../../../../../../api/record';
import { TestHarnessApi } from '../../../../../../api/test-harness';
import { makeStuff, makeStuffAtPath, asModule } from '../../../../../../lib/security/__tests__/test-setup';
import { BLOCKED_LIST } from '../../../../../../lib/social/Contacts';
import type { MessageFrame } from '@saxonberg/types';

const HERE = dirname(fileURLToPath(import.meta.url));
const DM = join(
  HERE, '..', '..', '..', '..', '..', '..', '..', '..', '..', 'content', 'platform', 'content', 'platform', 'cmd', 'social', 'speech', 'dm.yaml',
);

function avatar(id: string, name: string, room: Locale): Avatar {
  const av = makeStuffAtPath(() => new Avatar(), `/platform/agent/Avatar/${id}`);
  av.setPlayerId(id);
  av.setName(name);
  ContainmentApi.move(av, room);
  return av;
}

function context(cal: Avatar, room: Locale): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: cal as never,
    location: room as never,
    commandText: 'dm bea hello',
    executionId: 'dm-1',
    commandId: 'dm-1',
    verb: 'dm',
    command: CommandDefinition.fromYaml(readFileSync(DM, 'utf8'), 'dm.yaml'),
  });
}

/** The envelope the dispatcher emits for a context (CommandGiver's template). */
function envelopeOf(ctx: CommandContext): unknown {
  return {
    type: 'dispatch-response',
    dispatchId: ctx.commandId,
    outcome: { status: ctx.getStatus(), notes: ctx.getNotes() },
  };
}

/** Bind `dm bea hello` with the real binder; run the controller if it binds. */
async function dmBea(cal: Avatar, room: Locale): Promise<CommandContext> {
  const ctx = context(cal, room);
  const bound = await CommandApi.resolveModel({ target: 'bea', message: 'hello' }, ctx);
  if (bound.result !== 'failed') {
    const controller = makeStuff(() => new DmController());
    await TestHarnessApi.actAs(cal, () => controller.execute(bound.resolved as never, ctx));
  }
  return ctx;
}

let square: Locale;
let parlor: Locale;
let delivered: Array<{ owner: unknown; frame: MessageFrame }>;

beforeEach(() => {
  StuffApi.clearAll();
  square = makeStuffAtPath(() => new Locale(), '/test/place/square');
  parlor = makeStuffAtPath(() => new Locale(), '/test/place/parlor');
  delivered = [];
  vi.spyOn(RecordApi, 'record').mockImplementation(((owner: unknown, frame: MessageFrame) => {
    delivered.push({ owner, frame });
  }) as never);
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('dm to someone who blocks you', () => {
  it('⭐ is byte-identical to a dm to a kept person who is not in the world', async () => {
    // Absent: Cal keeps Bea, and Bea is not in the world.
    const calA = avatar('cal', 'Cal', square);
    calA.addContact({ kind: 'avatar', playerId: 'bea', label: 'friends', source: 'self', addedAt: 0 });
    const absent = await dmBea(calA, square);
    const absentEnvelope = envelopeOf(absent);
    const absentFrames = delivered.map((d) => d.frame.body);
    expect(absent.getStatus()).toBe('declined');

    StuffApi.clearAll();
    delivered = [];
    square = makeStuffAtPath(() => new Locale(), '/test/place/square');
    parlor = makeStuffAtPath(() => new Locale(), '/test/place/parlor');

    // Blocked: Bea is in the world (elsewhere), keeps Cal on her blocked list.
    const calB = avatar('cal', 'Cal', square);
    calB.addContact({ kind: 'avatar', playerId: 'bea', label: 'friends', source: 'self', addedAt: 0 });
    const bea = avatar('bea', 'Bea', parlor);
    asModule('/platform/idea/api/RecognitionLogic#RecognitionLogic', () => calB.learnIdentityOf(bea, 'Bea'));
    bea.addContact({ kind: 'avatar', playerId: 'cal', label: BLOCKED_LIST, source: 'self', addedAt: 0 });
    // The binder finds her — it is the controller that answers.
    const found = await CommandApi.resolveModel({ target: 'bea', message: 'hello' }, context(calB, square));
    expect(found.result).toBeUndefined();
    const blocked = await dmBea(calB, square);

    expect(envelopeOf(blocked)).toEqual(absentEnvelope);
    expect(JSON.stringify(envelopeOf(blocked))).toBe(JSON.stringify(absentEnvelope));
    expect(delivered.map((d) => d.frame.body)).toEqual(absentFrames);
    expect(delivered.some((d) => d.owner === bea)).toBe(false);
  });

  it('the binder finds Bea when she blocks you — the refusal is the controller re-running its policy', async () => {
    const cal = avatar('cal', 'Cal', square);
    cal.addContact({ kind: 'avatar', playerId: 'bea', label: 'friends', source: 'self', addedAt: 0 });
    const bea = avatar('bea', 'Bea', parlor);
    asModule('/platform/idea/api/RecognitionLogic#RecognitionLogic', () => cal.learnIdentityOf(bea, 'Bea'));
    bea.addContact({ kind: 'avatar', playerId: 'cal', label: BLOCKED_LIST, source: 'self', addedAt: 0 });
    const ctx = context(cal, square);
    const bound = await CommandApi.resolveModel({ target: 'bea', message: 'hello' }, ctx);
    expect(bound.result).toBeUndefined();
    expect((bound as { resolved: { target: { stuff: unknown[] } } }).resolved.target.stuff).toEqual([bea]);
  });
});
