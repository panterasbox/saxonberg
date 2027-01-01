/**
 * ⭐ `operate` offers exactly the rows it offered before tropes (tropes D9):
 * the rows written for `suture`, `set`, `bleed`, … name their own act and
 * never become an `operate` choice.
 */
import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'fs';
import YAML from 'yaml';
import { shippedDocuments } from '@saxonberg/server/pack-roots';
import { DocumentApi } from '@saxonberg/server/mud/api/document';
import { ConditionApi } from '@saxonberg/server/mud/api/condition';

afterEach(() => {
  vi.restoreAllMocks();
  ConditionApi.operations().forget();
});

describe('operate lists only its own rows', () => {
  it('the six operations, and none of the act rows', async () => {
    const rows = shippedDocuments('operation').filter((d) => d.pack === 'trade-medicine');
    expect(rows).not.toHaveLength(0);
    vi.spyOn(DocumentApi, 'listOfKind').mockImplementation((async (kind: string) =>
      kind !== 'operation'
        ? []
        : rows.map((d) => ({
            getPath: () => d.path,
            getKind: () => 'operation',
            getData: () => YAML.parse(readFileSync(d.file, 'utf8')) as Record<string, unknown>,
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
