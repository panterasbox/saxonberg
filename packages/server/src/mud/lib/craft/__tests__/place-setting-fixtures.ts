/** Stand the SHIPPED place settings and the refusals of `arrange` up, with no document store behind them. */

import { readdirSync, readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { CommandApi } from '../../../api/command';
import { CraftingApi } from '../../../api/crafting';

const CONTENT = fileURLToPath(new URL('../../../../../../content/', import.meta.url));

const read = (file: string): Record<string, unknown> => YAML.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;

/** Every setting three packs ship: the house's three, the Hold's own, and the testbed's tea. */
export function installPlaceSettings(): void {
  const catalogue = CraftingApi.placeSettings();
  for (const [dir, root] of [
    ['base-library/content/place-settings/', '/base-library/place-settings/'],
    ['cultures/content/ninefold-hold/place-settings/', '/culture/ninefold-hold/place-settings/'],
    ['test-fixtures/content/place-settings/', '/test-fixtures/place-settings/'],
  ] as const) {
    for (const file of readdirSync(CONTENT + dir)) {
      const path = root + file.replace(/\.yaml$/, '');
      catalogue.remember(path, catalogue.parse(read(CONTENT + dir + file), path));
    }
  }
}

export function installFoodReasons(): void {
  const reasons = CommandApi.reasons();
  for (const folder of ['food', 'food/table']) {
    const dir = `${CONTENT}platform/content/reasons/${folder}/`;
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.yaml'))) {
      const path = `/platform/reasons/${folder}/${file.replace(/\.yaml$/, '')}`;
      reasons.remember(path, reasons.parse(read(dir + file), path));
    }
  }
}
