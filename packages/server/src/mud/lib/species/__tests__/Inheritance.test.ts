/**
 * Inheritance, by arithmetic: the population a kind's numbers describe is
 * the population its bodies make, a child regresses by what is not
 * inherited, and a key always measures the same.
 */
import { describe, it, expect } from 'vitest';
import { Inheritance, type Heritage, type LocusSpec, type OffsetSpec } from '../Inheritance';

const HEIGHT: LocusSpec = { mean: 1.75, spread: 0.04, heritability: 0.8 };
const FOOT: LocusSpec = { mean: 0.266, spread: 0.045, heritability: 0.8 };
const N = 10_000;
const keys = Array.from({ length: N }, (_, i) => `/platform/agent/Avatar/${i.toString(16)}-body`);

const mean = (xs: readonly number[]): number => xs.reduce((s, x) => s + x, 0) / xs.length;
const variance = (xs: readonly number[]): number => {
  const m = mean(xs);
  return mean(xs.map((x) => (x - m) ** 2));
};
const covariance = (xs: readonly number[], ys: readonly number[]): number => {
  const [mx, my] = [mean(xs), mean(ys)];
  return mean(xs.map((x, i) => (x - mx) * (ys[i]! - my)));
};

describe('Inheritance — a kind of ten thousand bodies', () => {
  const scores = keys.map((k) => new Inheritance('stature', HEIGHT, k).score());

  it('keeps the kind\'s mean and its spread', () => {
    expect(mean(scores)).toBeCloseTo(0, 1);
    expect(variance(scores)).toBeGreaterThan(0.94);
    expect(variance(scores)).toBeLessThan(1.04);
    const heights = keys.map((k) => new Inheritance('stature', HEIGHT, k).value());
    expect(mean(heights)).toBeCloseTo(1.75, 2);
    expect(Math.sqrt(variance(heights)) / 1.75).toBeCloseTo(0.04, 2);
  });

  it('most of a kind is ordinary, and the far ends are few', () => {
    const share = (test: (z: number) => boolean): number => scores.filter(test).length / N;
    expect(share((z) => Math.abs(z) < 1)).toBeCloseTo(0.68, 1);
    expect(share((z) => Math.abs(z) >= 2)).toBeLessThan(0.06);
    expect(share((z) => Math.abs(z) >= 2)).toBeGreaterThan(0.03);
  });

  it('the same key measures the same a thousand times; another key does not', () => {
    const first = new Inheritance('stature', HEIGHT, keys[0]!).value();
    for (let i = 0; i < 1_000; i++) expect(new Inheritance('stature', HEIGHT, keys[0]!).value()).toBe(first);
    expect(new Set(keys.map((k) => new Inheritance('stature', HEIGHT, k).value())).size).toBeGreaterThan(N * 0.99);
  });

  it('children regress on their parents by the heritability, and no further', () => {
    const parents = keys.map((k) => ({
      parents: [
        { stature: new Inheritance('stature', HEIGHT, `${k}/a`).value(), foot: 0.266 },
        { stature: new Inheritance('stature', HEIGHT, `${k}/b`).value(), foot: 0.266 },
      ],
    })) satisfies Heritage[];
    const mid = parents.map((h) => (h.parents[0].stature + h.parents[1].stature) / 2);
    const child = keys.map((k, i) => new Inheritance('stature', HEIGHT, k, parents[i]!).value());
    expect(covariance(mid, child) / variance(mid)).toBeCloseTo(0.8, 1);
    expect(Math.sqrt(variance(child)) / 1.75).toBeCloseTo(0.04, 2);
  });

  it('a foot goes with a height as closely as the kind says, and keeps its own spread', () => {
    const feet = keys.map((k) => {
      const of = new Inheritance('stature', HEIGHT, k);
      return new Inheritance('foot', FOOT, k, null, { of, value: of.value(), correlation: 0.7 }).score();
    });
    expect(covariance(scores, feet) / Math.sqrt(variance(scores) * variance(feet))).toBeCloseTo(0.7, 1);
    expect(variance(feet)).toBeGreaterThan(0.94);
    expect(variance(feet)).toBeLessThan(1.04);
  });

  it('a kind with no spread, and a body that is nobody in particular, are the mean', () => {
    expect(new Inheritance('stature', { ...HEIGHT, spread: 0 }, keys[0]!).value()).toBe(1.75);
    expect(new Inheritance('stature', HEIGHT, null).value()).toBe(1.75);
  });
});

describe('a measure whose ordinary value is nothing: how far to one side of its kind', () => {
  const SALT: OffsetSpec = { deviation: 0.3, heritability: 0.5 };
  const born = (key: string, heritage: Heritage<string> | null = null, spec = SALT): number =>
    new Inheritance<string>('taste:salty', spec, key, heritage).value();
  const of = (a: number, b: number): Heritage<string> => ({ parents: [{ 'taste:salty': a }, { 'taste:salty': b }] });
  const between = (keys_: readonly string[], a: number, b: number): number[] => keys_.map((k) => born(k, of(a, b)));

  it('differs from body to body by its own deviation, about nothing', () => {
    const all = keys.map((k) => born(k));
    expect(mean(all)).toBeCloseTo(0, 1);
    expect(Math.sqrt(variance(all))).toBeGreaterThan(0.29);
    expect(Math.sqrt(variance(all))).toBeLessThan(0.31);
  });

  it('⭐ a value and its score are each other undone, at a mean of nothing', () => {
    const one = new Inheritance<string>('taste:salty', SALT, keys[0]!);
    expect(one.scoreOf(one.value())).toBeCloseTo(one.score(), 12);
    expect(one.scoreOf(0.6)).toBeCloseTo(2, 12);
    expect(one.scoreOf(-0.6)).toBeCloseTo(-2, 12);
    // A kind born all alike has nobody to one side of it.
    const alike = new Inheritance<string>('taste:salty', { deviation: 0, heritability: 0.5 }, keys[0]!);
    expect([alike.value(), alike.scoreOf(0.4)]).toEqual([0, 0]);
  });

  it('⭐⭐ two who love it have children who lean to it, two who hate it the other way, and halfway back by what is not inherited', () => {
    expect(mean(between(keys, 0.6, 0.6))).toBeCloseTo(0.3, 1);
    expect(mean(between(keys, -0.6, -0.6))).toBeCloseTo(-0.3, 1);
    expect(mean(between(keys, 0.6, 0.6))).toBeGreaterThan(0.25);
    expect(mean(between(keys, 0.6, -0.6))).toBeCloseTo(0, 1);
  });

  it('a child is the copy of neither, and one of two unlike parents is between them on average', () => {
    const children = between(keys, 0.5, 0.1);
    expect(children).not.toContain(0.5);
    expect(children).not.toContain(0.1);
    expect(mean(children)).toBeGreaterThan(0.1);
    expect(mean(children)).toBeLessThan(0.5);
    expect(new Set(children).size).toBeGreaterThan(N * 0.99);
  });

  it('the children of a whole generation regress on their parents, and differ as much as it did', () => {
    const parents = keys.map((k): [number, number] => [born(`${k}/a`), born(`${k}/b`)]);
    const child = keys.map((k, i) => born(k, of(...parents[i]!)));
    const mid = parents.map(([a, b]) => (a + b) / 2);
    expect(covariance(mid, child) / variance(mid)).toBeCloseTo(0.5, 1);
    expect(Math.sqrt(variance(child))).toBeCloseTo(0.3, 1);
  });

  it('one that goes with another carries it over', () => {
    const sour = keys.map((k) => new Inheritance<string>('taste:sour', SALT, k));
    const salty = keys.map((k, i) => new Inheritance<string>('taste:salty', SALT, k, null, { of: sour[i]!, value: 0.6, correlation: 0.8 }).score());
    expect(mean(salty)).toBeCloseTo(1.6, 1);
  });
});
