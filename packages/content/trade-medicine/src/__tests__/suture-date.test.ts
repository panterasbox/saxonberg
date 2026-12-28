/**
 * ⭐ The return date goes on the patient's own Calendar, and the line says so
 * only when it did: somebody who keeps none, and an NPC, are stitched and
 * nothing is claimed.
 */
import '@saxonberg/server/test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SutureController from '../idea/cmd/medical/SutureController';
import Extra from '@saxonberg/server/mud/platform/agent/Extra';
import CalendarApp from '@saxonberg/server/mud/platform/idea/CalendarApp';
import { AetherHostMixin } from '@saxonberg/server/mud/lib/augmentation/AetherHost';
import { ConditionApi } from '@saxonberg/server/mud/api/condition';
import { EventApi } from '@saxonberg/server/mud/api/event';
import { MessageApi } from '@saxonberg/server/mud/api/message';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { TestHarnessApi } from '@saxonberg/server/mud/api/test-harness';
import type { CommandContext } from '@saxonberg/server/mud/api/command';
import Place from '@saxonberg/server/mud/lib/stuff/Place';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { makeStuff } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';

class Somebody extends AetherHostMixin(Extra) {}

let said: string[];

beforeEach(() => {
  said = [];
  vi.spyOn(EventApi, 'on').mockReturnValue({ cancel: () => {}, unsubscribe: () => {} } as never);
  vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
    const b: Record<string, unknown> = {};
    b.topic = () => b;
    b.toSelf = (l: unknown) => (said.push(String(l).replace(/<[^>]+>/g, '')), b);
    b.toPeers = () => b;
    b.send = () => {};
    return b as never;
  });
  vi.spyOn(ConditionApi, 'operations').mockReturnValue({ ensure: async () => ({ exercises: [] }) } as never);
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

async function stitch(patient: Extra): Promise<void> {
  const nurse = makeStuff(() => new Extra());
  const ward = makeStuff(() => new Place());
  for (const who of [nurse, patient]) ContainmentApi.move(who, ward);
  vi.spyOn(nurse, 'bestBandFor').mockResolvedValue('competent' as never);
  patient.afflict({ kind: 'trauma', type: 'laceration', site: 'body.arm.left', severity: 2, bleeding: true });
  const controller = makeStuff(() => new SutureController());
  const context = { commandGiver: nurse, note: () => {}, refuse: () => {} } as unknown as CommandContext;
  await TestHarnessApi.actAs(nurse as never, () =>
    controller.execute({ patient: { stuff: patient, raw: 'them' } } as never, context),
  );
}

describe('a competent hand gives a date to come back', () => {
  it('writes it on the calendar the patient keeps, and says so', async () => {
    const patient = makeStuff(() => new Somebody());
    const calendar = makeStuff(() => new CalendarApp());
    patient.hostApp(calendar);
    await stitch(patient);
    expect(calendar.getCalendarEntries().map((e) => [e.label, e.source])).toEqual([['Remove stitches', 'medicine']]);
    expect(said.at(-1)).toMatch(/^You stitch the laceration on .* closed\. The return date is on their calendar\.$/);
  });

  it('a line with no calendar, and an NPC, are stitched, and no date is claimed', async () => {
    for (const patient of [makeStuff(() => new Somebody()), makeStuff(() => new Extra())]) {
      await stitch(patient);
      expect(said.at(-1)).toMatch(/^You stitch the laceration on .* closed\.$/);
    }
  });
});
