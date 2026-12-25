/**
 * A body typed as ONE quoted string is read by the tokenizer's own rule
 * (forums W12): `forum post board "a\n\nb"` posts two paragraphs, and an
 * escaped quote is a quote — the greedy arg keeps the source slice verbatim,
 * so before this the post stored the backslashes.
 */

import '../../../../../../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import ForumPostController from '../ForumPostController';
import type { CommandContext } from '../../../../../../../api/command';
import type { ForumModel } from '../ForumControllerBase';
import { makeStuff } from '../../../../../../../lib/security/__tests__/test-setup';

class Probe extends ForumPostController {
  body(typed: string): Promise<string | null> {
    return this.resolveBody({ body: typed } as ForumModel, {} as CommandContext, 'Compose:');
  }
}

describe('a quoted body', () => {
  const probe = (): Probe => makeStuff(() => new Probe());

  it('turns \\n into a new line', async () => {
    await expect(probe().body('"First.\\n\\nSecond."')).resolves.toBe('First.\n\nSecond.');
  });

  it('keeps an escaped quote as a quote', async () => {
    await expect(probe().body('"She said \\"no\\"."')).resolves.toBe('She said "no".');
  });

  it('leaves an unquoted body as typed', async () => {
    await expect(probe().body('plain words "here"')).resolves.toBe('plain words "here"');
  });

  it('leaves two quoted strings as typed', async () => {
    await expect(probe().body('"one" "two"')).resolves.toBe('"one" "two"');
  });
});
