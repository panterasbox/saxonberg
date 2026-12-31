/**
 * The hearthworks venue names its trade rows and commons by TEMPLATE PATH
 * (`props:` / `cast:`), and content-packs wave 4a moved those rows into three
 * packs. A template row sits at the path its FILE mirrors under a pack's
 * `content/` (only documents derive from the manifest `root`) — so every
 * path a venue populates must be a file in SOME shipped pack at
 * `content<path>.yaml`. Found live on 2026-08-27: the trade rows shipped
 * from `content/obj/` landed at `/obj/anvil`, and the smithy's props list
 * threw `no template at '/trade/smithing/thing/iron-ingot'` on connect.
 */

import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import YAML from 'yaml';

const CONTENT = fileURLToPath(new URL('../../../../../../content/', import.meta.url));
const VENUE = join(CONTENT, 'test-fixtures/content/world/terminus/city/hearthworks');

/** Every `.yaml` under the venue, recursively (branch subdirs). */
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const full = join(dir, f);
    return statSync(full).isDirectory() ? walk(full) : f.endsWith('.yaml') ? [full] : [];
  });
}

function shippedFile(path: string): string | null {
  for (const pack of readdirSync(CONTENT)) {
    const f = join(CONTENT, pack, 'content', `${path.slice(1)}.yaml`);
    if (existsSync(f)) return f;
  }
  return null;
}

describe('the hearthworks venue pack props/cast rows the packs ship at those paths', () => {
  const venues = walk(VENUE);
  it('ships sixteen rows under branch subdirs', () => {
    expect(venues.map((f) => f.slice(VENUE.length + 1)).sort()).toEqual([
      // ⭐ `cookhand.yaml` — Nev, the SECOND cook, added by the
      // agent-coordination build so "two people work one shift and the work
      // is shared" has somewhere in the realm to happen.
      'agent/cook.yaml', 'agent/cookhand.yaml', 'agent/smith.yaml',
      'idea/business.yaml',
      'place/cellar.yaml', 'place/cookhouse.yaml', 'place/smithy.yaml', 'place/woodshed.yaml',
      'thing/forge-floor.yaml',
      // ⭐ The house's sword, *Hollin*, on its rack in the smithy: three
      // hilts and one blade (the repair build — a name that rides a part).
      'thing/heirloom.yaml',
      'thing/kitchen-menu.yaml', 'thing/pantry-chest.yaml', 'thing/smithy-menu.yaml',
      'thing/smithy-tariff.yaml',
      // ⭐ The cookhouse's cold store: `extends:` the generic icebox
      // plus one `props:` line, because ice left LOOSE in a warm
      // kitchen is gone in game-minutes and a venue that keeps ice
      // keeps it in the box. (Placement build, D25.)
      'thing/stocked-icebox.yaml',
    ]);
  });
  it('every props:/cast: path is a shipped template file (trade-smithing, generic-objects, the venue itself)', () => {
    const missing: string[] = [];
    const seen = new Set<string>();
    for (const file of venues) {
      const doc = YAML.parse(readFileSync(file, 'utf-8')) as {
        data?: { props?: unknown[]; cast?: unknown[] };
      };
      for (const spec of [...(doc.data?.props ?? []), ...(doc.data?.cast ?? [])]) {
        const path = typeof spec === 'string' ? spec : (spec as { template?: string }).template;
        if (!path) continue;
        seen.add(path);
        if (!shippedFile(path)) missing.push(`${file.slice(VENUE.length + 1)}: ${path}`);
      }
    }
    expect(missing).toEqual([]);
    // The re-cut, by path: the smithing trade's own rows, the commons, the venue's own.
    expect([...seen].filter((p) => p.startsWith('/trade/smithing/thing/')).sort()).toEqual([
      '/trade/smithing/thing/anvil', '/trade/smithing/thing/iron-ingot', '/trade/smithing/thing/iron-offcuts', '/trade/smithing/thing/spare-ingot',
      '/trade/smithing/thing/whetstone', '/trade/smithing/thing/workbench',
    ]);
    expect([...seen].filter((p) => p.startsWith('/stuff/thing/items/')).sort()).toEqual([
      '/stuff/thing/items/bowl', '/stuff/thing/items/dry-log', '/stuff/thing/items/hide-stock',
      '/stuff/thing/items/plated-dish', '/stuff/thing/items/platter', '/stuff/thing/items/prime-cut',
      '/stuff/thing/items/stew-meat', '/stuff/thing/items/wet-log',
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
