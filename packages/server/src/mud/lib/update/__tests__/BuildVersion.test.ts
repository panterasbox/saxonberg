import { describe, it, expect } from 'vitest';
import { BuildVersion } from '../BuildVersion';

const SHA = '4c758d6e1f0a2b3c4d5e6f708192a3b4c5d6e7f8';

function at(iso: string, restartsThisWeek = 0, phase = 'alpha'): BuildVersion {
  return new BuildVersion({ sha: SHA, at: iso, phase, restartsThisWeek });
}

describe('BuildVersion — the week arithmetic (live-ops D3)', () => {
  it('names the ISO week of an ordinary day', () => {
    expect(at('2026-12-16T18:02:00-08:00').weekName()).toBe('2026.51');
  });

  it('gives the last days of December to week 53 when the year has one (2026 starts on a Thursday)', () => {
    expect(at('2026-12-31T12:00:00-08:00').weekName()).toBe('2026.53');
    expect(at('2027-01-01T12:00:00-08:00').weekName()).toBe('2026.53');
    expect(at('2027-01-03T12:00:00-08:00').weekName()).toBe('2026.53');
    expect(at('2027-01-04T12:00:00-08:00').weekName()).toBe('2027.01');
  });

  it('gives the first days of a year to the next ISO year when their week holds its Thursday', () => {
    expect(at('2024-12-29T12:00:00-08:00').weekName()).toBe('2024.52');
    expect(at('2024-12-30T12:00:00-08:00').weekName()).toBe('2025.01');
  });

  it('tells the week in Pacific time, not UTC: late Sunday night in Pacific is still the old week', () => {
    // Sun 20 Dec 23:30 PST is Mon 21 Dec 07:30 UTC.
    expect(at('2026-12-21T07:30:00Z').weekName()).toBe('2026.51');
    expect(at('2026-12-21T08:30:00Z').weekName()).toBe('2026.52');
  });

  it('holds the Pacific boundary across a year edge', () => {
    // Sun 1 Jan 2023 23:00 PST — UTC already reads Mon 2 Jan, ISO 2023.01.
    expect(at('2023-01-02T07:00:00Z').weekName()).toBe('2022.52');
    expect(at('2023-01-02T08:00:00Z').weekName()).toBe('2023.01');
  });

  it('holds the Pacific boundary under daylight time (UTC−7)', () => {
    expect(at('2026-07-13T06:30:00Z').weekName()).toBe('2026.28');
    expect(at('2026-07-13T07:30:00Z').weekName()).toBe('2026.29');
  });
});

describe('BuildVersion — its forms', () => {
  const v = at('2026-12-16T18:02:00-08:00', 4);

  it('words the build four ways', () => {
    expect(v.label()).toBe('Saxonberg 2026.51 · alpha');
    expect(v.short()).toBe('2026.51 · alpha');
    expect(v.stamp()).toBe('2026.51+4c758d6');
    expect(v.tag()).toBe('2026.51.4');
    expect(v.shortSha()).toBe('4c758d6');
  });

  it('pads a single-digit week', () => {
    expect(at('2026-01-07T12:00:00-08:00').weekName()).toBe('2026.02');
  });

  it('takes a new phase label without changing the build', () => {
    const beta = v.withWords('beta', '');
    expect(beta.label()).toBe('Saxonberg 2026.51 · beta');
    expect(beta.tag()).toBe('2026.51.4');
    expect(v.withWords('alpha', '')).toBe(v);
  });

  it('⭐ the label names the GAME (`game.name`), and Saxonberg only when the game is unnamed', () => {
    const named = v.withWords('alpha', " Pantera's Box ");
    expect(named.label()).toBe("Pantera's Box 2026.51 · alpha");
    expect(named.short()).toBe('2026.51 · alpha');
    expect(named.stamp()).toBe(v.stamp());
    expect(named.toStreamBuild()).toEqual({ sha: SHA, at: '2026-12-16T18:02:00-08:00', version: '2026.51 · alpha', name: "Pantera's Box" });
    expect(named.withWords('alpha', "Pantera's Box")).toBe(named);
    expect(named.withWords('alpha', '').label()).toBe('Saxonberg 2026.51 · alpha');
    expect(BuildVersion.NONE.toStreamBuild()).toBeNull();
  });

  it('carries the served client bundle through a phase change (D15), and none when none is served', () => {
    const served = new BuildVersion({ sha: SHA, at: '2026-12-16T18:02:00-08:00', phase: 'alpha', restartsThisWeek: 4, client: ' abc123 ' });
    expect(served.client).toBe('abc123');
    expect(served.withWords('beta', '').client).toBe('abc123');
    expect(v.client).toBe('');
    expect(BuildVersion.NONE.client).toBe('');
  });

  it('omits the phase when none is set', () => {
    expect(at('2026-12-16T18:02:00-08:00', 0, '').label()).toBe('Saxonberg 2026.51');
  });

  it('names nothing on the null build, and nothing for a sha with an unreadable date', () => {
    for (const none of [BuildVersion.NONE, new BuildVersion({ sha: SHA, at: 'yesterday', phase: 'alpha', restartsThisWeek: 0 })]) {
      expect(none.isKnown()).toBe(false);
      expect([none.label(), none.short(), none.stamp(), none.tag()]).toEqual(['', '', '', '']);
      expect(none.withWords('beta', 'Game')).toBe(none);
    }
  });
});
