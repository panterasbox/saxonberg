/** Stand the SHIPPED place settings and the refusals of `arrange` up, with no document store behind them. */

import { readFileSync } from 'fs';
import YAML from 'yaml';
import { CommandApi } from '../../../api/command';
import { CraftingApi } from '../../../api/crafting';
import { shippedDocuments } from '../../../../../scripts/pack-roots';

const read = (file: string): Record<string, unknown> => YAML.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;

/** Every setting three packs ship: the house's three, the Hold's own, and the testbed's tea. */
export function installPlaceSettings(): void {
  const catalogue = CraftingApi.placeSettings();
  for (const { file, path } of shippedDocuments('place-setting')) catalogue.remember(path, catalogue.parse(read(file), path));
}

export function installFoodReasons(): void {
  const reasons = CommandApi.reasons();
  for (const { file, path } of shippedDocuments('reason')) {
    if (/^\/platform\/reasons\/food\/(table\/)?[^/]+$/.test(path)) reasons.remember(path, reasons.parse(read(file), path));
  }
}
