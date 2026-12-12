/**
 * ⭐ `teleport(dest, { narration })` (alpha-places N3, D8): a caller that
 * knows what the jump was words it — the MOVER reads that one line in
 * place of the out-and-in pair; the peers on both sides read what they
 * read without it.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach } from 'vitest';
import { MobileMixin } from '../Mobile';
import { ContainableMixin } from '../Containable';
import { ContainerMixin } from '../Container';
import { SensorMixin } from '../../message/Sensor';
import { NamedMixin } from '../../description/Named';
import CartesianZone from '../../../platform/idea/zone/CartesianZone';
import Location from '../../place/Location';
import { ContainmentApi } from '../../../api/containment';
import { Mml } from '../../../api/mml';
import { makeStuff } from '../../security/__tests__/test-setup';
import type { MessageFrame } from '@saxonberg/types';
import { Idea } from "../../stuff/Idea";

class Body extends NamedMixin(MobileMixin(SensorMixin(ContainerMixin(ContainableMixin(Idea))))) {
  received: MessageFrame[] = [];
  protected override handleMessage(msg: MessageFrame): void {
    this.received.push(msg);
  }
  bodies(): string[] {
    return this.received.map((f) => (f.body ?? '').replace(/<[^>]+>/g, ''));
  }
}

describe('Mobile.teleport — a narrated jump', () => {
  let locA: Location;
  let locB: Location;

  beforeEach(() => {
    const zone = makeStuff(() => new CartesianZone());
    locA = makeStuff(() => new Location());
    locA.setShortDescription('A');
    locB = makeStuff(() => new Location());
    locB.setShortDescription('B');
    zone.addLocation(locA, 0, 0, 0);
    zone.addLocation(locB, 0, 1, 0);
  });

  function body(name: string, at: Location): Body {
    const b = makeStuff(() => new Body());
    b.setName(name);
    ContainmentApi.move(b, at);
    b.received = [];
    return b;
  }

  it('the mover reads the one line, and neither default', () => {
    const sasha = body('Sasha', locA);
    sasha.teleport(locB, { narration: Mml.text('The console chimes.') });
    const read = sasha.bodies().join('\n');
    expect(read).toContain('The console chimes.');
    expect(read).not.toMatch(/dissolves|materialize/);
    expect(sasha.bodies().filter((b) => b.includes('The console chimes.'))).toHaveLength(1);
  });

  it('the peers on both sides read what they read without it', () => {
    const sasha = body('Sasha', locA);
    const left = body('Left', locA);
    const there = body('There', locB);
    sasha.teleport(locB, { narration: Mml.text('The console chimes.') });
    expect(left.bodies().join('\n')).toMatch(/Sasha vanishes\./);
    expect(there.bodies().join('\n')).toMatch(/Sasha appears out of nowhere\./);
    expect([...left.bodies(), ...there.bodies()].join('\n')).not.toContain('The console chimes.');
  });

  it('with nowhere to leave, the line comes with the arrival', () => {
    const sasha = makeStuff(() => new Body());
    sasha.setName('Sasha');
    sasha.teleport(locB, { narration: Mml.text('The console chimes.') });
    expect(sasha.bodies().join('\n')).toContain('The console chimes.');
    expect(sasha.bodies().join('\n')).not.toMatch(/materialize/);
  });

  it('silent stays silent', () => {
    const sasha = body('Sasha', locA);
    sasha.teleport(locB, { silent: true, narration: Mml.text('The console chimes.') });
    expect(sasha.bodies().join('\n')).not.toContain('The console chimes.');
  });
});
