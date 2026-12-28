/**
 * ⭐ `blow` requires what affords it (`requires: [affords]`), through the
 * binder's validator on the REAL view: a whistle binds, and a thing that
 * does not is refused in the verb's words.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeAll } from 'vitest';
import { CommandApi } from '@saxonberg/server/mud/api/command';
import Good from '@saxonberg/server/mud/lib/stuff/Good';
import { makeStuff } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import Whistle from '../../../thing/Whistle';

class Rock extends Good {}

const ROOT = 'world/terminus/city/university-avenue/cmd';

async function check(verb: string, s: Stuff): Promise<unknown> {
  const view = CommandApi.getCommand(`${ROOT}/${verb}.yaml`);
  if (view === null) throw new Error(`no view for ${verb}`);
  await CommandApi.resolveValidators(view);
  const fn = view.args[0]!._resolvedValidators![0]! as (v: unknown, f: string) => unknown;
  return fn({ stuff: s, raw: 'it' }, 'target');
}

beforeAll(async () => {
  await CommandApi.preloadAll();
});

describe('blow binds what offers it', () => {
  it('⭐ a whistle blows', async () => {
    expect(await check('blow', makeStuff(() => new Whistle()))).toBeUndefined();
  });

  it('a rock is refused in the verb’s words', async () => {
    expect(String(await check('blow', makeStuff(() => new Rock())))).toMatch(/^You can't blow /);
  });
});
