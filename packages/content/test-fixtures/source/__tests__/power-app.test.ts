/**
 * Terminus Power's app (power-utility D15, re-planned by owner ruling
 * 2026-12-03: *"app, works from anywhere, free from the Exchange"*) —
 * ⭐ **the store lists it free, published by the city's utility, and the row
 * it installs is the kernel `PowerApp`, which affords `power`.**
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import AppStore from '@saxonberg/server/mud/platform/idea/AppStore';
import PowerApp from '@saxonberg/server/mud/platform/idea/PowerApp';
import { makeStuff } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';

const CONTENT = new URL('../../content/', import.meta.url);
const read = (rel: string): Record<string, unknown> =>
  YAML.parse(readFileSync(fileURLToPath(new URL(rel, CONTENT)), 'utf8')) as Record<string, unknown>;

describe('⭐ Terminus Power in the store', () => {
  it('⭐ the listing is free (price 0), published by Terminus Power, keyed terminus-power', () => {
    const store = makeStuff(() => new AppStore()) as AppStore;
    const listing = store.parse(read('apps/terminus-power.yaml'), '/world/terminus/apps/terminus-power');
    expect(listing).toEqual({
      key: 'terminus-power',
      listing: '/world/terminus/apps/terminus-power',
      path: '/world/terminus/idea/app/power',
      price: 0,
      license: 'free',
      termDays: 0,
      publisher: '/world/terminus/idea/grid/terminus-power',
    });
    // The publisher is the utility's row.
    expect(read('world/terminus/idea/grid/terminus-power.yaml').class).toBe('/system/energy/idea/Utility');
  });

  it('⭐ the row it installs is a PowerApp named Terminus Power, and a PowerApp gives `power`', () => {
    const row = read('world/terminus/idea/app/power.yaml');
    expect(row.class).toBe('/platform/idea/PowerApp');
    expect((row.data as Record<string, unknown>).appName).toBe('Terminus Power');
    expect(PowerApp.commandContributions.self).toEqual(['platform/cmd/energy/power.yaml']);
  });
});
