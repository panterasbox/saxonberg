/**
 * ⭐ **The `house` view binds the hiring sheet's syntax** (hiring W3): `house
 * applications [at <organization>]`, `house application <#>`, and `house
 * decline <#> [--for <position>] [--note <text>]` — a quoted note with an
 * apostrophe in it, as the transcript types it. Run through the real binder
 * over the shipped view (a controller suite builds a model by hand and
 * would never see a binder defect). W4 adds `house roster [at <organization>]`.
 */

import '../../../../../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { CommandApi } from '../../../../../../api/command';
import { CommandLineApi } from '../../../../../../api/command-line';
import { CommandDefinition } from '../../../../../../lib/command/CommandDefinition';
import type { Stuff } from '../../../../../../lib/stuff/Stuff';
import type Place from '../../../../../../lib/stuff/Place';
import type { CommandGiver } from '../../../../../../lib/command/CommandGiver';

const ctx = {
  commandGiver: {} as Stuff & CommandGiver,
  location: {} as Place,
};

const def = CommandDefinition.fromYaml(
  readFileSync(
    fileURLToPath(
      new URL('../../../../../../../../../content/platform/documents/cmd/banking/house.command-view.yaml', import.meta.url),
    ),
    'utf8',
  ),
  'house.yaml',
);

function bind(text: string): Record<string, unknown> {
  const parsed = CommandLineApi.parsePipeline(text).commands[0]!;
  const r = CommandApi.assemble(parsed, def, ctx);
  if (!('model' in r)) throw new Error(`bind failed: ${JSON.stringify(r)}`);
  return r.model as Record<string, unknown>;
}

describe('house applications · application · decline', () => {
  it('`house applications`, bare and `at` an organization', () => {
    expect(bind('house applications').subcommand).toBe('applications');
    expect(bind('house applications').organization).toBeUndefined();
    expect(bind('house applications at /compact/executive/organization/constabulary').organization).toBe('/compact/executive/organization/constabulary');
  });

  it('`house application 3`', () => {
    const m = bind('house application 3');
    expect(m.subcommand).toBe('application');
    expect(m.application).toBe('3');
  });

  it("⭐ `house decline 4 --note \"…you've…\"` — the transcript's line, quoted, apostrophe and all", () => {
    const m = bind(`house decline 4 --note "Come back when you've moderated somewhere for a few months."`);
    expect(m.subcommand).toBe('decline');
    expect(m.application).toBe('4');
    expect(m.note).toBe("Come back when you've moderated somewhere for a few months.");
    expect(m.position).toBeUndefined();
  });

  it('`house decline 3 --for porter` and bare `house decline 3`', () => {
    expect(bind('house decline 3 --for porter').position).toBe('porter');
    const bare = bind('house decline 3');
    expect(bare.position).toBeUndefined();
    expect(bare.note).toBeUndefined();
  });
});

describe('house roster — bare, and `at` an organization (hiring W4)', () => {
  it('the bare form binds as shipped: no organization', () => {
    const m = bind('house roster');
    expect(m.subcommand).toBe('roster');
    expect(m.organization).toBeUndefined();
  });

  it("⭐ `house roster at moderators` — the guild by its last word (its row at `/guild/moderators`, floor bodies D148) — and a path", () => {
    expect(bind('house roster at moderators').organization).toBe('moderators');
    expect(bind('house roster at /guild/moderators').organization).toBe('/guild/moderators');
  });
});
