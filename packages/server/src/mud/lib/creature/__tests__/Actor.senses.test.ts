/**
 * ⭐ All five senses are a kind's (species D8, W3): how keenly a body hears
 * and how finely it feels is its species' — and a body whose KIND lacks a
 * channel is refused that sense, by its reason row.
 *
 * The profiles are read off the SHIPPED rows (the elf, the troll, the
 * human, the constructed people, the shade) by the lint family's one
 * merge, so this pins the content as well as the code: an arrival between
 * the two thresholds is heard by an elf and not by a human; a coarse hand
 * misses the fine detail; a construct has no taste and does not sleep; a
 * shade sees and hears and nothing else.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import type { MessageFrame } from '@saxonberg/types';
import { Actor } from '../Actor';
import Person from '../../../platform/idea/species/Person';
import ConstructedPerson from '../../../platform/idea/species/ConstructedPerson';
import Spirit from '../../../platform/idea/species/Spirit';
import type Species from '../../species/Species';
import type { SensesMap } from '../../species/Senses';
import { DetailedMixin } from '../../description/Detailed';
import { Idea } from '../../stuff/Idea';
import Location from '../../place/Location';
import CartesianZone from '../../../platform/idea/zone/CartesianZone';
import { ContainableMixin } from '../../spatial/Containable';
import { Postures } from '../../slot/Postured';
import { Sound } from '../../perception/Sound';
import { MessageApi } from '../../../api/message';
import { PerceptionApi } from '../../../api/perception';
import { ContainmentApi } from '../../../api/containment';
import { StuffApi } from '../../../api/stuff';
import { MixinApi } from '../../../api/mixin';
import {
  makeStuff,
  seedKernelContentStore,
  stampTemplatePathForTest,
} from '../../security/__tests__/test-setup';
import { installV1QuantityTagTables } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { buildAllModalities } from '../../perception/modalities/__tests__/test-helpers';
import { effectiveRow, inheritanceIndex } from '../../../../../scripts/pack-roots';

const HOMO = '/nature/idea/species/animalia/chordata/mammalia/primates/hominidae/homo';
const ROWS = {
  human: `${HOMO}/sapiens`,
  elf: `${HOMO}/longaevus`,
  troll: `${HOMO}/trollius`,
  construct: '/nature/idea/species/constructa/constructa/sapiens',
  shade: '/nature/idea/species/shade',
} as const;
type Kind = keyof typeof ROWS;

/** Each shipped row's effective `senses` map — its own lines over its kinds'. */
const SENSES = {} as Record<Kind, SensesMap>;

/** A body that keeps what it hears. */
class Body extends Actor {
  public heard: MessageFrame[] = [];
  protected override handleMessage(frame: unknown): void {
    this.heard.push(frame as MessageFrame);
  }
}

/** A thing with a detail to feel. */
class Bench extends DetailedMixin(Idea) {}

/** A sound's source — anything that sits somewhere. */
class Emitter extends ContainableMixin(Idea) {}

function speciesOf(kind: Kind): Species {
  const sp = makeStuff(() =>
    kind === 'construct' ? new ConstructedPerson() : kind === 'shade' ? new Spirit() : new Person(),
  );
  stampTemplatePathForTest(sp, ROWS[kind]);
  if (!MixinApi.hasSenses(sp)) throw new Error(`${kind} composes no Senses`);
  sp.setSenses(SENSES[kind]);
  return sp;
}

function body(kind: Kind): Body {
  const b = makeStuff(() => new Body());
  b.setSpecies(speciesOf(kind));
  return b;
}

describe('⭐ the senses are a kind’s (species D8)', () => {
  beforeAll(() => {
    const idx = inheritanceIndex();
    for (const [kind, path] of Object.entries(ROWS) as [Kind, string][]) {
      const eff = effectiveRow(path, idx.rows, idx.rules);
      if (eff.error) throw new Error(`${path}: ${eff.error}`);
      SENSES[kind] = ((eff.data as Record<string, unknown>).senses ?? {}) as SensesMap;
    }
  });
  beforeEach(() => {
    seedKernelContentStore();
    installV1QuantityTagTables();
    buildAllModalities();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  describe('hearing', () => {
    it('a human hears at the shipped threshold; an elf, lower — an honest number', () => {
      expect(body('human').hearingThresholdDb()).toBe(Sound.DEFAULT_HEARING_THRESHOLD_DB);
      const elf = body('elf').hearingThresholdDb();
      expect(elf).toBeLessThan(Sound.DEFAULT_HEARING_THRESHOLD_DB);
      expect(elf).toBe(0);
    });

    it('⭐ an arrival between the two thresholds is heard by an elf and not by a human', async () => {
      vi.spyOn(PerceptionApi, 'canPerceive').mockReturnValue(true);
      const zone = makeStuff(() => new CartesianZone());
      zone.setCellSize(1);
      const here = makeStuff(() => new Location());
      const there = makeStuff(() => new Location());
      zone.addLocation(here, 0, 0, 0);
      zone.addLocation(there, 0, 1, 0);
      await here.addBidirectionalExit(there, 'north');
      const elf = body('elf');
      const human = body('human');
      ContainmentApi.move(elf, there);
      ContainmentApi.move(human, there);
      const source = makeStuff(() => new Emitter());
      ContainmentApi.move(source, here);

      // 25 dB, one hop (−20 dB): it ARRIVES at 5 dB — above the elf's 0,
      // below the human's 10.
      MessageApi.scene(source)
        .topic('sense.surroundings')
        .modality('hearing')
        .meta({ acousticDb: 25 })
        .toAudible('A pin drops.', { descriptor: 'pin' })
        .send();

      expect(elf.heard).toHaveLength(1);
      expect(elf.heard[0]!.body).toContain('pin');
      expect(human.heard).toHaveLength(0);
    });
  });

  describe('touch', () => {
    it('a troll’s hand is coarse; a human’s, normal', () => {
      expect(body('troll').touchAcuity()).toBe('coarse');
      expect(body('human').touchAcuity()).toBe('normal');
    });

    it('⭐ a coarse hand misses the fine detail a human hand reads', () => {
      const bench = makeStuff(() => new Bench());
      bench.setDetail(['bench'], { vision: 'A plain bench.', touch: 'The grain runs smooth under a thumb.' });
      expect(bench.getDetailFor(body('human'), 'bench', 'touch')).toContain('grain');
      expect(bench.getDetailFor(body('troll'), 'bench', 'touch')).toBeNull();
      // Only touch: the troll still sees it.
      expect(bench.getDetailFor(body('troll'), 'bench', 'vision')).toBe('A plain bench.');
    });
  });

  describe('a kind without a channel', () => {
    it('⭐ a construct is refused taste and smell by their rows; it hears and feels', () => {
      const c = body('construct');
      expect(c.senseAnswer('taste')).toEqual({ ok: false, reason: 'no-taste', facts: {} });
      expect(c.senseAnswer('smell')).toEqual({ ok: false, reason: 'no-smell', facts: {} });
      expect(c.senseAnswer('hearing')).toEqual({ ok: true });
      expect(c.senseAnswer('touch')).toEqual({ ok: true });
    });

    it('⭐ a construct does not sleep — the shipped refusal', () => {
      const c = body('construct');
      c.setPosture(Postures.Lie);
      expect(c.fallAsleep()).toMatchObject({ ok: false, reason: 'does-not-sleep' });
    });

    it('⭐ a shade sees and hears, and nothing else (D3)', () => {
      expect(Object.keys(SENSES.shade).sort()).toEqual(['hearing', 'vision']);
      const s = body('shade');
      expect(s.senseAnswer('hearing')).toEqual({ ok: true });
      expect(s.senseAnswer('smell')).toMatchObject({ ok: false, reason: 'no-smell' });
      expect(s.senseAnswer('touch')).toMatchObject({ ok: false, reason: 'no-touch' });
      expect(s.senseAnswer('taste')).toMatchObject({ ok: false, reason: 'no-taste' });
    });

    it('a human perceives on all five', () => {
      const h = body('human');
      for (const sense of ['hearing', 'smell', 'touch', 'taste'] as const) {
        expect(h.senseAnswer(sense)).toEqual({ ok: true });
      }
    });
  });

  describe('a profile that is not one throws at the setter (P3)', () => {
    it('a touch acuity off the list, a hearing threshold that is no number', () => {
      const sp = makeStuff(() => new Person());
      expect(() => sp.setSenses({ touch: { acuity: 'rough' as never } })).toThrow(/touch acuity/);
      expect(() => sp.setSenses({ hearing: { thresholdDb: 'low' as never } })).toThrow(/thresholdDb/);
    });
  });
});
