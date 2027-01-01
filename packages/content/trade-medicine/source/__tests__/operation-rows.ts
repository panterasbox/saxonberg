/**
 * Test fixture: remember every shipped operation row in the catalogue, as
 * a world's installer would — so a unit test that reaches an act's row
 * (`suture`, `set`, `dress`, …) reads the real document without a store.
 */
import { readdirSync, readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { ConditionApi } from '@saxonberg/server/mud/api/condition';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '../../content/operations');

export function rememberOperationRows(): void {
  const ops = ConditionApi.operations();
  for (const f of readdirSync(DIR).filter((n) => n.endsWith('.yaml'))) {
    const path = `/trade/medicine/operations/${f.replace(/\.yaml$/, '')}`;
    ops.remember(path, ops.parse(YAML.parse(readFileSync(join(DIR, f), 'utf8')) as Record<string, unknown>, path));
  }
}
