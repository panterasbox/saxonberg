import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import requiresAnimate from '../../lib/command/validators/requiresAnimate';
import { CommandApi, type CommandContext } from '../command';
import { StuffApi } from '../stuff';
import Species from '../../lib/species/Species';
import Clade from '../../platform/idea/species/Clade';
import { Character } from '../../lib/character/Character';
import { Idea } from '../../lib/stuff/Idea';
import Place from '../../lib/stuff/Place';
import {
  makeStuff,
  stampTemplatePathForTest,
} from '../../lib/security/__tests__/test-setup';
import type { Stuff } from '../../lib/stuff/Stuff';
import { effectiveRow, inheritanceIndex } from '../../../../scripts/pack-roots';

class TestCharacter extends Character {}

function withTemplatePath<T extends Stuff>(obj: T, path: string): T {
  stampTemplatePathForTest(obj, path);
  return obj;
}

function makeContext(
  giver: import('../../lib/stuff/Stuff').Stuff
): CommandContext {
  // Minimal context — the requiresAnimate validator only reads
  // `commandGiver`. Other fields are set to plausible-but-unused values
  // so the type checks.
  const location = makeStuff(() => new Place());
  return CommandApi.createCommandContext({
    commandGiver: giver as CommandContext['commandGiver'],
    location: location as CommandContext['location'],
    commandText: '',
    executionId: 'test-exec',
    commandId: 'test-cmd',
    verb: 'test',
    command: undefined as unknown as CommandContext['command'],
  });
}

function setupAnimaliaCharacter(): TestCharacter {
  const animalia = withTemplatePath(
    makeStuff(() => new Clade()),
    '/nature/idea/species/animalia'
  );
  animalia.setName('Animalia');
  animalia.setRank('kingdom');

  const sapiens = withTemplatePath(
    makeStuff(() => new Species()),
    '/nature/idea/species/animalia/.../sapiens'
  );
  sapiens.setClade('/nature/idea/species/animalia');
  const character = makeStuff(() => new TestCharacter());
  character.setSpecies(sapiens);
  character.setLifecycleState('alive');
  return character;
}

describe('requiresAnimate validator', () => {
  beforeEach(() => {
    StuffApi.clearAll();
  });

  afterEach(() => {
    StuffApi.clearAll();
  });

  it('passes for an alive Animalia organism', () => {
    const character = setupAnimaliaCharacter();
    expect(requiresAnimate(makeContext(character))).toBeUndefined();
  });

  it('rejects a dead Animalia organism with a state-aware message', () => {
    const character = setupAnimaliaCharacter();
    character.setLifecycleState('dead');
    const err = requiresAnimate(makeContext(character));
    expect(err).toBeDefined();
    expect(err).toMatch(/dead/);
    expect(err).toMatch(/not currently animate/);
  });

  it('rejects an undead Animalia? actually undead is animate', () => {
    const character = setupAnimaliaCharacter();
    character.setLifecycleState('undead');
    expect(requiresAnimate(makeContext(character))).toBeUndefined();
  });

  it('rejects a non-Organism giver entirely', () => {
    const idea = makeStuff(() => new Idea());
    const err = requiresAnimate(makeContext(idea));
    expect(err).toBeDefined();
  });

  it('rejects an Organism with no species set', () => {
    const character = makeStuff(() => new TestCharacter());
    character.setLifecycleState('alive');
    // No species set — getKingdom returns null → isAnimate false.
    const err = requiresAnimate(makeContext(character));
    expect(err).toBeDefined();
  });

  // ⭐⭐ idea-rows drive 0–1: the shipped shade sits at `/nature/idea/species/
  // shade`, outside every taxonomy folder, so the old folder walk found no
  // kingdom and refused a dead player's shade `open`, `say` and `drink`.
  // Its kingdom is now inherited (sapiens → hominid → mammal → animal).
  function shippedShade(kingdom: string | null): TestCharacter {
    const animalia = withTemplatePath(makeStuff(() => new Clade()), '/nature/idea/species/animalia');
    animalia.setName('Animalia');
    animalia.setRank('kingdom');
    const shade = withTemplatePath(makeStuff(() => new Species()), '/nature/idea/species/shade');
    shade.setClade(kingdom);
    const character = makeStuff(() => new TestCharacter());
    character.setSpecies(shade);
    character.setLifecycleState('undead');
    return character;
  }

  it('⭐⭐ a shade at its shipped path is animate — it may open a door', () => {
    const idx = inheritanceIndex();
    const row = effectiveRow('/nature/idea/species/shade', idx.rows, idx.rules);
    // species W5: the shade names its rung (`clade`) — the kingdom itself.
    const kingdom = (row.data as { clade?: string }).clade ?? null;
    expect(kingdom).toBe('/nature/idea/species/animalia');
    expect(requiresAnimate(makeContext(shippedShade(kingdom)))).toBeUndefined();
  });

  it('⭐ (B2) the same shade with its kingdom cleared is refused', () => {
    const err = requiresAnimate(makeContext(shippedShade(null)));
    expect(err).toMatch(/not currently animate/);
  });
});
