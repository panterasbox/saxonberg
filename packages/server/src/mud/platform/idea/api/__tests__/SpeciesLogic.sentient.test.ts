import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach } from 'vitest';
import { StuffApi } from '../../../../api/stuff';
import { OrganismMixin } from '../../../../lib/species/Organism';
import { Idea } from '../../../../lib/stuff/Idea';
import Animal from '../../species/Animal';
import Person from '../../species/Person';
import { makeStuff, makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';

class Body extends OrganismMixin(Idea) {
  static _mixinName = 'SentienceTestBody';
}

/**
 * ⭐⭐ `isPerson` FAILS CLOSED (the scan sweep, 2026-10-14; moved from
 * `SpeciesApi.isSentient` to the body, species D5). A body that cites a
 * species whose row is not resident is treated as a person — the cautious
 * branch — never as a thing. It answered false, which let a collie be
 * butchered on a cold world.
 */
describe('OrganismMixin.isPerson', () => {
  beforeEach(() => StuffApi.clearAll());

  it('a body citing a COLD species is a person — the cautious answer', () => {
    const body = makeStuff(() => new Body());
    body._speciesPath = '/test/species/cold';
    expect(body.isPerson()).toBe(true);
  });

  it('a body with no species at all is not', () => {
    expect(makeStuff(() => new Body()).isPerson()).toBe(false);
  });

  it('a resident species answers by its capability', () => {
    makeStuffAtPath(() => new Animal(), '/test/species/dog');
    makeStuffAtPath(() => new Person(), '/test/species/human');
    const dog = makeStuff(() => new Body());
    dog._speciesPath = '/test/species/dog';
    expect(dog.isPerson()).toBe(false);
    const human = makeStuff(() => new Body());
    human._speciesPath = '/test/species/human';
    expect(human.isPerson()).toBe(true);
  });
});
