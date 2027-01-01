/**
 * The hearthworks venue names its trade rows and commons by TEMPLATE PATH
 * (`props:` / `cast:`), and content-packs wave 4a moved those rows into three
 * packs. So every path a venue populates must be a row SOME pack ships at that
 * address. Found live on 2026-08-27: the trade rows landed at `/obj/anvil`, and
 * the smithy's props list threw
 * `no template at '/trade/smithing/thing/iron-ingot'` on connect.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import YAML from 'yaml';
import { packFiles } from '../../../../../scripts/pack-roots';

const VENUE = '/world/terminus/city/hearthworks/';
const ROWS = new Map(packFiles().filter((f) => f.tree === 'content').map((f) => [f.address, f.file]));

describe('the hearthworks venue pack props/cast rows the packs ship at those paths', () => {
  const venues = [...ROWS.keys()].filter((a) => a.startsWith(VENUE));
  it('ships sixteen rows under branch subdirs', () => {
    expect(venues.map((a) => a.slice(VENUE.length)).sort()).toEqual([
      // ⭐ `cookhand.yaml` — Nev, the SECOND cook, added by the
      // agent-coordination build so "two people work one shift and the work
      // is shared" has somewhere in the realm to happen.
      'agent/cook', 'agent/cookhand', 'agent/smith',
      'idea/business',
      'place/cellar', 'place/cookhouse', 'place/smithy', 'place/woodshed',
      'thing/forge-floor',
      // ⭐ The house's sword, *Hollin*, on its rack in the smithy: three
      // hilts and one blade (the repair build — a name that rides a part).
      'thing/heirloom',
      'thing/kitchen-menu', 'thing/pantry-chest', 'thing/smithy-menu',
      'thing/smithy-tariff',
      // ⭐ The cookhouse's cold store: `extends:` the generic icebox
      // plus one `props:` line, because ice left LOOSE in a warm
      // kitchen is gone in game-minutes and a venue that keeps ice
      // keeps it in the box. (Placement build, D25.)
      'thing/stocked-icebox',
    ]);
  });
  it('every props:/cast: path is a shipped template file (trade-smithing, the goods, the venue itself)', () => {
    const missing: string[] = [];
    const seen = new Set<string>();
    for (const venue of venues) {
      const doc = YAML.parse(readFileSync(ROWS.get(venue)!, 'utf-8')) as {
        data?: { props?: unknown[]; cast?: unknown[] };
      };
      for (const spec of [...(doc.data?.props ?? []), ...(doc.data?.cast ?? [])]) {
        const path = typeof spec === 'string' ? spec : (spec as { template?: string }).template;
        if (!path) continue;
        seen.add(path);
        if (!ROWS.has(path)) missing.push(`${venue.slice(VENUE.length)}: ${path}`);
      }
    }
    expect(missing).toEqual([]);
    // The re-cut, by path: the smithing trade's own rows, the commons, the venue's own.
    expect([...seen].filter((p) => p.startsWith('/trade/smithing/thing/')).sort()).toEqual([
      '/trade/smithing/thing/anvil', '/trade/smithing/thing/iron-ingot', '/trade/smithing/thing/iron-offcuts', '/trade/smithing/thing/smiths-hammer', '/trade/smithing/thing/spare-ingot',
      '/trade/smithing/thing/whetstone', '/trade/smithing/thing/workbench',
    ]);
    expect([...seen].filter((p) => /^\/(?:goods\/(?:tableware|tools)|nature)\/thing\/[^/]+$/.test(p)).sort()).toEqual([
      '/goods/tableware/thing/bowl', '/goods/tableware/thing/plated-dish', '/goods/tableware/thing/platter',
      '/goods/tools/thing/dry-log', '/goods/tools/thing/hide-stock', '/goods/tools/thing/wet-log',
      '/nature/thing/ice-block', '/nature/thing/prime-cut', '/nature/thing/stew-meat',
    ]);
    expect([...seen].filter((p) => p.startsWith('/goods/cuisine/')).sort()).toEqual([
      '/goods/cuisine/thing/larder/kitchen-salt', '/goods/cuisine/thing/larder/ration-stock', '/goods/cuisine/thing/larder/root-vegetables',
    ]);
    expect([...seen].filter((p) => p.startsWith('/world/terminus/city/hearthworks/')).sort()).toEqual([
      '/world/terminus/city/hearthworks/agent/cook',
      '/world/terminus/city/hearthworks/agent/cookhand',
      '/world/terminus/city/hearthworks/agent/smith',
      '/world/terminus/city/hearthworks/thing/heirloom',
      '/world/terminus/city/hearthworks/thing/kitchen-menu', '/world/terminus/city/hearthworks/thing/pantry-chest', '/world/terminus/city/hearthworks/thing/smithy-menu',
      '/world/terminus/city/hearthworks/thing/smithy-tariff',
      '/world/terminus/city/hearthworks/thing/stocked-icebox',
    ]);
  });
});
