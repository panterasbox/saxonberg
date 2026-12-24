/**
 * `relieve` — the view's shapes bind the way the command sheet says
 * (sanitation W2; controller tests skip the binder, this is the binder):
 * bare, `here`, `in <vessel>`, and `--bladder` / `--bowel` with any of them.
 */

import '../../../../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { CommandApi } from '../../../../../api/command';
import { CommandLineApi } from '../../../../../api/command-line';
import { CommandDefinition } from '../../../../../lib/command/CommandDefinition';
import type { Stuff } from '../../../../../lib/stuff/Stuff';
import type Place from '../../../../../lib/stuff/Place';
import type { CommandGiver } from '../../../../../lib/command/CommandGiver';

const HERE = dirname(fileURLToPath(import.meta.url));
const VIEW = join(
  HERE, '..', '..', '..', '..', '..', '..', '..', '..', 'content', 'platform',
  'content', 'platform', 'cmd', 'bulk', 'relieve.yaml',
);

const ctx = {
  commandGiver: {} as Stuff & CommandGiver,
  location: {} as Place,
};

function bind(text: string): Record<string, unknown> {
  const def = CommandDefinition.fromYaml(readFileSync(VIEW, 'utf8'), 'relieve.yaml');
  const parsed = CommandLineApi.parsePipeline(text).commands[0]!;
  const r = CommandApi.assemble(parsed, def, ctx);
  if (!('model' in r)) throw new Error(`"${text}" did not bind: ${JSON.stringify(r)}`);
  return r.model as Record<string, unknown>;
}

describe('relieve — the view', () => {
  it('bare: nothing named', () => {
    const m = bind('relieve');
    expect(m.here).toBeUndefined();
    expect(m.vessel).toBeUndefined();
  });

  it('`relieve here`', () => {
    expect(bind('relieve here').here).toBe('here');
  });

  it('`relieve in pot` — the vessel, and no `here`', () => {
    const m = bind('relieve in pot');
    expect(m.vessel).toBe('pot');
    expect(m.here).toBeUndefined();
  });

  it('`relieve --bowel in cup` · `relieve --bladder` · `relieve here --bowel`', () => {
    const a = bind('relieve --bowel in cup');
    expect(a.bowel).toBe(true);
    expect(a.vessel).toBe('cup');
    expect(bind('relieve --bladder').bladder).toBe(true);
    const c = bind('relieve here --bowel');
    expect(c.here).toBe('here');
    expect(c.bowel).toBe(true);
  });

  it('a word that is not `here` is refused by the view', () => {
    expect(() => bind('relieve there')).toThrow();
  });
});
