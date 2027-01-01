/**
 * The island's rows agree (sugar W5): warm enough for cane, reachable by
 * sea, and every room it names is one it ships.
 */
import '@saxonberg/server/test-bootstrap';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import YAML from 'yaml';
import { rowFile, packFiles } from '@saxonberg/server/pack-roots';

const W = '/world/terminus/country/waponi-woo';

const row = (path: string) => YAML.parse(readFileSync(rowFile(path), 'utf8'));

describe('Waponi Woo', () => {
  it('⭐ is warm: 30° on the smaller world, an island (no continentality)', () => {
    const zone = row(W);
    expect(zone.data.latitude).toBe(30);
    expect(zone.data.continentality).toBe(0);
  });

  it('⭐ is reachable by sea: the Greywater node lands at the landing, and the landing has a ring to make fast to', () => {
    const node = row('/stuff/idea/WaterExpanse/greywater/waponi-woo');
    expect(node.data.kind).toBe('place');
    expect(node.data.destination).toBe(`${W}/place/landing`);
    expect(node.data.focus.theta).toBe(180);
    const landing = row(`${W}/place/landing`);
    // ⭐ The way aboard is the ship's, named for her and put here while she
    // lies made fast; the landing authors what she makes fast to.
    expect(landing.data.exits.aboard).toBeUndefined();
    expect(landing.data.props).toContain('/platform/thing/mooring-ring');
  });

  it('every exit inside the island names a room the island ships', () => {
    const shipped = packFiles().filter((f) => f.tree === 'content' && f.address.startsWith(`${W}/`));
    expect(shipped).not.toHaveLength(0);
    for (const { file } of shipped) {
      const r = YAML.parse(readFileSync(file, 'utf8'));
      for (const exit of Object.values((r?.data?.exits ?? {}) as Record<string, { destination?: string }>)) {
        const dest = exit.destination ?? '';
        if (!dest.startsWith(W)) continue;
        expect(() => rowFile(dest), `${file} → ${dest}`).not.toThrow();
      }
    }
  });

  it('the estate is a business with a named owner, and its store buys cane', () => {
    const estate = row(`${W}/idea/estate`);
    expect(estate.data.appointingAuthority.path).toBe(`${W}/agent/owner`);
    const stock = row(`${W}/thing/stock`);
    const cane = stock.data.stockLines.find((l: { itemTemplatePath: string }) => l.itemTemplatePath.endsWith('/crop/cane'));
    expect(cane.buys).toBe(true);
  });
});
