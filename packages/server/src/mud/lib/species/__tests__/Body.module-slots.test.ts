/**
 * ⭐ A module's own slots: a body has a hoof slot for each hoof and no other
 * body has any; what stands on a hoof has no slot for a shoe made to a foot;
 * and a body whose modules bring none is just as its plan says.
 */
import '../../../../test-bootstrap';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { beforeAll, describe, expect, it } from 'vitest';
import { Body, type BodyDelta, type BodySpec } from '../Body';
import { BodyModule } from '../BodyModule';
import { SpeciesApi } from '../../../api/species';
import { standShippedModules } from './shipped-modules';

const CONTENT = fileURLToPath(new URL('../../../../../../content/', import.meta.url));
const data = (rel: string): Record<string, unknown> =>
  (YAML.parse(readFileSync(`${CONTENT}${rel}.yaml`, 'utf8')) as { data: Record<string, unknown> }).data;
const SPECIES = 'species-and-names/content/stuff/idea/species/';
const MAMMALIA = `${SPECIES}animalia/chordata/mammalia/`;
const bodyOf = (plan: string, species: string | null): Body => {
  const delta = species === null ? undefined : (data(species).body as BodyDelta);
  if (species !== null && !delta) throw new Error(`${species} states no body`);
  return new Body(data(`${SPECIES}BodyPlan/${plan}`) as unknown as BodySpec, (p) => SpeciesApi.modules().need(p), delta ? [delta] : []);
};
const names = (b: Body): string[] => b.getSlots().map((s) => s.name);

beforeAll(() => standShippedModules());

describe('the slots a module brings', () => {
  it('⭐ a horse has one per hoof, and stands on them', () => {
    const horse = bodyOf('quadruped', `${SPECIES}kind/equine`);
    const hooves = ['body.leg.frontLeft.hoof', 'body.leg.frontRight.hoof', 'body.leg.rearLeft.hoof', 'body.leg.rearRight.hoof'];
    expect(names(horse).filter((n) => n.startsWith('hoof'))).toEqual(['hoof:front-left', 'hoof:front-right', 'hoof:rear-left', 'hoof:rear-right']);
    expect(horse.standingParts()).toEqual(hooves);
    expect(horse.moduleSlotAt(hooves[0]!)).toMatchObject({ name: 'hoof:front-left', accepts: 'WearableMixin', covers: [hooves[0]] });
    expect(horse.getSlotsCovering(hooves[3]!).map((s) => s.name)).toEqual(['hoof:rear-right']);
  });

  it('⭐ a centaur and a satyr have two, each its own kind, and nothing for a shoe made to a foot', () => {
    const centaur = bodyOf('biped', `${MAMMALIA}perissodactyla/equidae/hippanthropus`);
    const satyr = bodyOf('biped', `${MAMMALIA}primates/hominidae/homo/satyrus`);
    expect(names(centaur).filter((n) => /hoof/.test(n))).toEqual(['hoof:left', 'hoof:right']);
    expect(names(satyr).filter((n) => /hoof/.test(n))).toEqual(['cloven-hoof:left', 'cloven-hoof:right']);
    for (const body of [centaur, satyr]) {
      expect(names(body)).not.toContain('feet');
      expect(names(body)).toContain('legs');
      expect(body.standingParts()).toEqual(['body.leg.left.foot.hoof', 'body.leg.right.foot.hoof']);
    }
  });

  it('⭐ a person and a dog have exactly their plan\'s, and stand where they did', () => {
    const person = bodyOf('biped', null);
    const dog = bodyOf('quadruped', null);
    expect(person.getSlots()).toEqual(data(`${SPECIES}BodyPlan/biped`).slots);
    expect(person.standingParts()).toEqual(['body.leg.left.foot', 'body.leg.right.foot']);
    expect(dog.getSlots()).toEqual(data(`${SPECIES}BodyPlan/quadruped`).slots);
    expect(dog.standingParts()).toEqual(['body.leg.frontLeft', 'body.leg.frontRight', 'body.leg.rearLeft', 'body.leg.rearRight']);
  });

  it('⭐ what a piece goes over is one answer a body for the same claim, and a new body is asked afresh', () => {
    const [person, satyr] = [bodyOf('biped', null), bodyOf('biped', `${MAMMALIA}primates/hominidae/homo/satyrus`)];
    const [shoe, coat, ring] = [['feet'], ['torso', 'arms', 'legs'], ['finger:left']];
    expect(person.coverOf(shoe)).toBe(person.coverOf(shoe));
    expect(person.coverOf(shoe)).toEqual({ parts: ['body.leg.left.foot', 'body.leg.right.foot'], stoodOn: 'all' });
    expect(person.coverOf(['legs', 'feet']).stoodOn).toBe('some');
    expect(person.coverOf(coat).stoodOn).toBe('none');
    expect(person.coverOf(ring).parts).toEqual([]);
    expect(satyr.coverOf(shoe).parts).toEqual([]);
    expect([person.closes(shoe), satyr.closes(shoe), satyr.closes(coat)]).toEqual([false, true, false]);
  });

  it('the hooves weigh under a hundredth of a horse, and nothing of it is a new cut', () => {
    const horse = bodyOf('quadruped', `${SPECIES}kind/equine`);
    const plain = bodyOf('quadruped', null);
    const horn = horse.tissueShareOf('/stuff/idea/material/tissue/keratin') - 0;
    expect(horn).toBeGreaterThan(0);
    expect(horn).toBeLessThan(0.01);
    expect(horse.yieldLines().map((l) => [l.row, l.parts.length])).toEqual(plain.yieldLines().map((l) => [l.row, l.parts.length]));
    for (const line of plain.yieldLines()) {
      for (const t of line.tissues) expect(horse.tissueShareOf(t)).toBeCloseTo(plain.tissueShareOf(t) * (1 - horn), 6);
    }
  });

  it('a slot that names nothing, or says two things in one word, is refused', () => {
    const parts = [{ key: '', tissues: [{ tissue: '/m/horn', weight: 1 }] }];
    for (const slots of [[{ accepts: 'WearableMixin' }], [{ name: 'hoof' }], [{ name: 'hoof:left', accepts: 'WearableMixin' }], [{ name: 'hoof', accepts: 'WearableMixin', capacity: 0 }]]) {
      expect(() => new BodyModule('/bm/bad', { parts, slots })).toThrow(/slot/);
    }
  });
});
