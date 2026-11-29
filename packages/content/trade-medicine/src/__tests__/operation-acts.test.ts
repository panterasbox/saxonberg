/**
 * ⭐ `operate` offers exactly the rows it offered before tropes (tropes D9):
 * the rows written for `suture`, `set`, `bleed`, … name their own act and
 * never become an `operate` choice.
 */
import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { DocumentApi } from '@saxonberg/server/mud/api/document';
import { ConditionApi } from '@saxonberg/server/mud/api/condition';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '../../content/operations');

afterEach(() => {
  vi.restoreAllMocks();
  ConditionApi.operations().forget();
});

describe('operate lists only its own rows', () => {
  it('the six operations, and none of the act rows', async () => {
    const files = readdirSync(DIR).filter((f) => f.endsWith('.yaml'));
    vi.spyOn(DocumentApi, 'listOfKind').mockImplementation((async (kind: string) =>
      kind !== 'operation'
        ? []
        : files.map((f) => ({
            getPath: () => `/trade/medicine/operations/${f.replace(/\.yaml$/, '')}`,
            getKind: () => 'operation',
            getData: () => YAML.parse(readFileSync(join(DIR, f), 'utf8')) as Record<string, unknown>,
          }))) as never);
    const keys = (await ConditionApi.operations().forAct('operate')).map((o) => o.key).sort();
    expect(keys).toEqual([
      'amputation',
      'bleed-control',
      'castration',
      'compound-fracture',
      'extraction',
      'rupture-repair',
    ]);
    const suture = (await ConditionApi.operations().forAct('suture')).map((o) => o.key);
    expect(suture).toEqual(['suture']);
  });
});
