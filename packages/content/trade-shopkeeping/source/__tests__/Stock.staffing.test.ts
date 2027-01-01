/**
 * ⭐ A shopkeeper's counter serves itself when nobody is behind it
 * (thing-rows D9): `self-service` is the class's default, so a counter row
 * with no `staffingPolicy` line — all 41 of them since the line was cut —
 * still attends a customer unstaffed. The kernel mechanism underneath keeps
 * its own default (`close`), which is what a counter that is not a
 * shopkeeper's means.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, afterEach } from 'vitest';
import { makeStuff } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import StockBase from '@saxonberg/server/mud/lib/retail/Stock';
import TemplateApplier from '@saxonberg/server/mud/platform/idea/TemplateApplier';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import Stock from '../thing/Stock';

/** A timed counter's row — it wants a server — with no `staffingPolicy` line. */
async function counterRow<T extends Stuff>(make: () => T): Promise<T> {
  const counter = makeStuff(make);
  await makeStuff(() => new TemplateApplier()).apply(counter, { attendDurationMs: 60_000 }, { mode: 'mint' });
  return counter;
}

afterEach(() => StuffApi.clearAll());

describe('Stock — a counter with no staffingPolicy line', () => {
  it('serves itself, unstaffed', async () => {
    const counter = await counterRow(() => new Stock());
    expect(counter.getStaffingPolicy()).toBe('self-service');
    expect(counter.requestAttention('customer-1')).toEqual({
      status: 'attending',
      instant: false,
      selfService: true,
    });
  });

  it('the kernel mechanism under it closes instead', async () => {
    const counter = await counterRow(() => new StockBase());
    expect(counter.requestAttention('customer-1')).toEqual({ status: 'closed' });
  });
});
