/**
 * The filed record kinds — freight paper (bill of lading, warehouse
 * receipt, rate card), the fishery and the water body — and the constraint
 * they are shaped by: **no new Mongo collection** (AC21). Each is a row in
 * `documents`, path-keyed under its keeper's own branch, declared by the
 * pack that owns it (a `kind` document, in any folder).
 *
 * ⭐ Records of something that happened: nothing ships them (no `shipped`
 * trait, so no pack file can vanish and erase one, and no content dir is
 * reserved), and the nightly reset keeps the whole collection.
 */

import '../../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import YAML from 'yaml';
import { DocumentKind } from '../DocumentKind';
import { Collections } from '../../persistence/Collections';
import { RESET_DISPOSITIONS } from '../../persistence/ResetPolicy';
import { shippedDocuments } from '../../../../../scripts/pack-roots';

function declared(name: string): DocumentKind {
  // A subsystem folder may group declarations; the kind is its file's leaf (row-folders D2).
  const row = shippedDocuments('kind').find((d) => d.path.endsWith(`/${name}`));
  if (!row) throw new Error(`no declaration for ${name}`);
  return new DocumentKind(name, YAML.parse(readFileSync(row.file, 'utf8')) ?? {});
}

const RECORDS = ['bill-of-lading', 'warehouse-receipt', 'rate-card', 'fishery', 'fluid-body'] as const;

describe('the filed record kinds', () => {
  it('each is declared, runtime-only (nothing ships it) and path-keyed (no words)', () => {
    for (const name of RECORDS) {
      const kind = declared(name);
      expect(kind.shipped()).toBeNull();
      expect(kind.keyworded()).toBeNull();
    }
  });

  it('⚠ AC21 — they add NO collection: they are rows in `documents`', () => {
    const names = Object.values(Collections) as string[];
    for (const name of RECORDS) expect(names).not.toContain(name);
    expect(names).toContain('documents');
  });

  it('a filed record survives the nightly reset — the collection keeps every row not marked to die with the accounts', () => {
    // A shipment, or a reservoir's withdrawal, that evaporated at 04:00 is
    // the failure nobody would see until a player complained. Since the
    // floor build (D32) the reset takes only rows marked
    // `wipedWithAccounts` (a bill, an election, a bill's subject); a filed
    // record carries no such marker.
    const disposition = RESET_DISPOSITIONS[Collections.Documents];
    expect(disposition.verb).toBe('wipe-except');
    expect(disposition.verb === 'wipe-except' ? disposition.keep : null).toEqual({ 'data.wipedWithAccounts': null });
  });
});
