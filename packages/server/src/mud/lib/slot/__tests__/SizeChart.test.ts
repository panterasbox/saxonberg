/**
 * ⭐ Sizes: shares of a people's mean, so the middle one is that people's
 * average body, an unsized piece is a human's M or 3, and between them they
 * fit nearly everybody of every people.
 */
import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import type Fauna from '../../species/Fauna';
import { Creature } from '../../creature/Creature';
import { Inheritance } from '../../species/Inheritance';
import { SizeChart } from '../SizeChart';
import { StuffApi } from '../../../api/stuff';
import { makeStuff } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { forgetFabrics } from '../../material/__tests__/fabrics';
import { CHART, PEOPLES, piece, shippedChart, shirt, shoes, socks, standPeoples, type People, type Piece } from './sized-people';

let peoples: Record<People, Fauna>;
beforeEach(() => {
  installV1QuantityMarshallers();
  peoples = standPeoples();
});
afterEach(() => {
  forgetFabrics();
  StuffApi.clearAll();
});

function body(people: People, stature = 1, foot = 1): Creature {
  const c = makeStuff(() => new Creature());
  c.setSpecies(peoples[people]);
  c.setBornStature(peoples[people].getStature() * stature);
  c.setBornFoot(peoples[people].getFootMean() * foot);
  return c;
}
const wear = (c: Creature, slot: string, g: Piece): Piece => {
  c.seatInSlots(g, [slot]);
  return g;
};

describe('the chart', () => {
  it('refuses a chart with no size to be, a size twice, or stock in a size it lacks', () => {
    const good = { garments: [{ size: 'M', stature: 1, girth: 1 }], shoes: [{ size: 3, foot: 1 }], stock: { people: '/p', garments: 'M', shoes: 3 } };
    expect(new SizeChart('/c', good).sizes('shoes')).toEqual(['3']);
    const bad = (over: Record<string, unknown>): (() => SizeChart) => () => new SizeChart('/c', { ...good, ...over });
    expect(bad({ garments: [] })).toThrow(/garments/);
    expect(bad({ shoes: [{ size: 3, foot: 0 }] })).toThrow(/shoes 3\.foot/);
    expect(bad({ shoes: [{ size: 3, foot: 1 }, { size: 3, foot: 2 }] })).toThrow(/share a size/);
    expect(bad({ stock: { people: '/p', garments: 'XL', shoes: 3 } })).toThrow(/stock\.garments 'XL'/);
    expect(bad({ stock: { garments: 'M', shoes: 3 } })).toThrow(/stock\.people/);
  });

  it('says a stretch of itself by its ends, and anything else in full', () => {
    const chart = shippedChart();
    expect(chart.run(['1', '2', '3', '4', '5'])).toBe('1–5');
    expect(chart.run(['1', '2', '3', '4', '5'], ' to ')).toBe('1 to 5');
    expect(chart.run(['S', 'M', 'L'])).toBe('S–L');
    expect(chart.run(['1', '3'])).toBe('1, 3');
    expect(chart.run(['4'])).toBe('4');
  });

  it('⭐ fits nearly everybody of every people, at the far ends of the draw too', () => {
    const chart = shippedChart();
    const N = 3_000;
    for (const people of Object.keys(PEOPLES) as People[]) {
      const species = peoples[people];
      const loci = species.getBodyLoci();
      let outside = 0;
      for (let i = 0; i < N; i++) {
        const key = `${people}-${i}`;
        const stature = new Inheritance('stature', { mean: species.getStature(), ...loci.stature }, key);
        const statureM = stature.value();
        const footM = new Inheritance('foot', { mean: species.getFootMean(), spread: loci.foot.spread, heritability: loci.foot.heritability }, key, null, {
          of: stature,
          value: statureM,
          correlation: loci.foot.withStature,
        }).value();
        const massKg = species.getBaseMass() * (statureM / species.getStature()) ** 2;
        const of = { statureM, girthIndex: Math.sqrt(massKg / statureM), footM };
        if (!chart.takes('garments', of, species).fits || !chart.takes('shoes', of, species).fits) outside++;
      }
      expect(outside / N, people).toBeLessThan(0.001);
      // A body three standard deviations out still finds its size.
      for (const z of [-3, 3]) {
        const s = 1 + loci.stature.spread * z;
        const far = { statureM: species.getStature() * s, girthIndex: Math.sqrt((species.getBaseMass() / species.getStature()) * s), footM: species.getFootMean() * (1 + loci.foot.spread * z) };
        expect(chart.takes('garments', far, species), `${people} ${z}`).toMatchObject({ size: z < 0 ? 'S' : 'L', fits: true });
        expect(chart.takes('shoes', far, species), `${people} ${z}`).toMatchObject({ size: z < 0 ? '1' : '5', fits: true });
      }
    }
  });
});

describe('a piece in a size', () => {
  it('⭐ an unsized piece is an average human\'s M or 3, and fits one exactly', async () => {
    const [plainShoes, plainShirt] = [shoes(), shirt()];
    expect([plainShoes.sizeLabel(), plainShirt.sizeLabel()]).toEqual(['3', 'M']);
    const human = body('human');
    expect(plainShoes.fitOn(human).distance).toBeCloseTo(0, 6);
    expect(plainShirt.fitOn(human).distance).toBeCloseTo(0, 6);
    // …and is the very cut a human's 3 and M are made to.
    const [three, medium] = [shoes(), shirt()];
    await three.cutToBand(null, '3');
    await medium.cutToBand(PEOPLES.human, 'M');
    expect(three.getCutToFoot()).toBeCloseTo(plainShoes.fitOn(human).cut.footM, 6);
    expect(medium.getCutToStature()).toBeCloseTo(plainShirt.fitOn(human).cut.statureM, 6);
    expect(medium.getCutToGirth()).toBeCloseTo(plainShirt.fitOn(human).cut.girthIndex, 6);
  });

  it('⭐ a size is of a people: a halfling\'s 3 fits an average halfling and nobody else', async () => {
    const small = shoes();
    await small.cutToBand(PEOPLES.halfling, '3');
    expect(small.sizeLabel()).toBe('3');
    expect(small.fitPhrase(body('halfling'), 'worn')).toBe('');
    expect(small.fitOn(body('human')).refused).toBe(true);
    expect(small.sizePhrase(body('halfling'))).toBe('They are a size 3.');
    expect(small.sizePhrase(body('human'))).toBe("They are a halfling's size 3.");
    expect(shoes().sizePhrase(body('halfling'))).toBe("They are a human's size 3.");
    expect(shirt().sizePhrase(body('human'))).toBe('It is a size M.');
  });

  it('a size the chart does not make is refused', async () => {
    await expect(shoes().cutToBand(PEOPLES.human, '9')).rejects.toThrow(RangeError);
    await expect(shirt().cutToBand(PEOPLES.human, '3')).rejects.toThrow(RangeError);
  });

  it('what is cut to one body has no size, and neither has a ring', () => {
    const hers = shoes();
    hers.setCutTo('/nature/idea/species/BodyPlan/biped', 0, 0, 0.27);
    expect(hers.sizeLabel()).toBeNull();
    expect(hers.sizePhrase(body('human'))).toBe('');
    expect(piece(['neck']).sizeLabel()).toBeNull();
    // …and a look still says how it would sit on whoever looks; a ring never does.
    expect(hers.getMarkupLong(body('human', 1, 0.85))).toMatch(/They would be loose on you\./);
    expect(hers.getMarkupLong(body('human', 1, 0.27 / 0.266))).not.toMatch(/They /);
    expect(piece(['neck']).getMarkupLong(body('human', 1.3))).not.toMatch(/on you/);
  });

  it('shrinks out of its size', async () => {
    const boots = shoes();
    boots.shrinkCut(0.97);
    expect(boots.sizeLabel()).toBeNull();
    expect(boots.getCutToFoot()).toBeCloseTo(0.266 * 0.97, 4);
  });
});

describe('how it sits', () => {
  it('⭐ a shoe is measured by the foot alone: a tall body with an ordinary foot is an ordinary shoe size', () => {
    const tall = body('human', 1.15, 1);
    expect(shoes().fitPhrase(tall, 'worn')).toBe('');
    expect(shirt().fitPhrase(tall, 'worn')).toBe('It is tight on you.');
  });

  it('is said of a shoe and of a garment, on you and not on you yet', async () => {
    const at = async (size: string, make: () => Piece): Promise<string[]> => {
      const g = make();
      await g.cutToBand(PEOPLES.human, size);
      return (['worn', 'would'] as const).map((w) => g.fitPhrase(body('human'), w));
    };
    expect(await at('2', shoes)).toEqual(['They pinch.', 'They would pinch you.']);
    expect(await at('3', shoes)).toEqual(['', '']);
    expect(await at('4', shoes)).toEqual(['They are loose on you.', 'They would be loose on you.']);
    expect(await at('S', shirt)).toEqual(['It is tight on you.', 'It would be tight on you.']);
    expect(await at('L', shirt)).toEqual(['It hangs loose on you.', 'It would hang loose on you.']);
  });

  it('is not said of what covers nothing, on a big body or a small one: a watch does up on its strap', () => {
    for (const [stature, foot] of [[1.2, 1.1], [0.85, 0.9]] as const) {
      const c = body('human', stature, foot);
      const watch = piece(['neck'], { massKg: 0.06 });
      expect(watch.fitPhrase(c, 'would')).toBe('');
      expect(wear(c, 'neck', watch).fitPhrase(c, 'worn')).toBe('');
      expect(shirt().fitPhrase(c, 'would'), 'a shirt of the same size says so').not.toBe('');
    }
  });

  it('⭐ socks take up a size too big, and make a size too small worse; two sizes too big is still too big', async () => {
    const human = body('human');
    wear(human, 'feet', socks());
    const at = async (size: string): Promise<{ words: string; tight: number }> => {
      const g = shoes();
      await g.cutToBand(PEOPLES.human, size);
      return { words: g.fitPhrase(human, 'would'), tight: g.fitOn(human).tightness };
    };
    expect((await at('4')).words).toBe('They would sit snug over the socks.');
    expect((await at('5')).words).toBe('They would be loose on you.');
    expect((await at('3')).words).toBe('');
    const tight = shoes();
    await tight.cutToBand(PEOPLES.human, '2');
    expect((await at('2')).tight).toBeGreaterThan(tight.fitOn(body('human')).tightness);
    // On, over them.
    const boots = shoes();
    await boots.cutToBand(PEOPLES.human, '4');
    expect(wear(human, 'feet', boots).fitPhrase(human, 'worn')).toBe('They sit snug over the socks.');
  });

  it('the shoes on your feet are not socks to the pair you are looking at', () => {
    const human = body('human');
    wear(human, 'feet', shoes());
    expect(shoes().fitPhrase(human, 'would')).toBe('');
  });

  it('the size a body is told it takes is the size that says nothing on it', async () => {
    const chart = shippedChart();
    for (let i = 0; i <= 40; i++) {
      const share = 0.8 + i * 0.01;
      const who = body('human', share, share);
      const of = { ...shirt().fitOn(who).body, footM: shoes().fitOn(who).body.footM };
      for (const [kind, make] of [['garments', shirt], ['shoes', shoes]] as const) {
        const takes = chart.takes(kind, of, peoples.human);
        const g = make();
        await g.cutToBand(PEOPLES.human, takes.size);
        expect(g.fitPhrase(who, 'worn') === '', `${kind} ${share.toFixed(2)}`).toBe(takes.fits);
      }
    }
  });
});

describe('⭐ issued clothes', () => {
  it('are cut to the wearer\'s nearest size, for every people, far from its mean too', async () => {
    for (const people of Object.keys(PEOPLES) as People[]) {
      for (const share of [0.87, 0.95, 1, 1.05, 1.13]) {
        const who = body(people, share, share);
        for (const g of [shoes(), shirt()]) {
          await g.cutToWearer(who);
          expect(g.getCutForSpecies()).toBe(PEOPLES[people]);
          expect(g.sizeLabel(), `${people} ${share}`).not.toBeNull();
          expect(g.fitPhrase(who, 'worn'), `${people} ${share}`).toBe('');
        }
      }
    }
    // Uncut, a halfling's issue would not go on at all.
    expect(shoes().fitOn(body('halfling')).refused).toBe(true);
  });

  it('a piece whose row states its cut keeps it', async () => {
    const hers = shoes();
    hers.setCutTo('/nature/idea/species/BodyPlan/biped', 0, 0, 0.2);
    await hers.cutToWearer(body('human'));
    expect(hers.getCutToFoot()).toBe(0.2);
  });
});

it('the shipped chart is the biped\'s', () => {
  expect(peoples.human.getBodyPlan()?.getSizeChart()?.stockPeople()).toBe(PEOPLES.human);
  expect(CHART).toContain('biped');
});
