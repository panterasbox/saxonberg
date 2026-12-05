/**
 * ⭐ One sign (thing-rows W7): `Signboard` is the kernel's sign you can mark
 * — a fingerpost notice, a braille slate, a painter's board. It absorbed
 * `Signpost` (marks on a bare thing) and painting's `SignBoard` (marks on a
 * good, whose coat weathers), so every sign is a good with marks.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, afterEach, vi } from 'vitest';
import Signboard from '../Signboard';
import { StuffApi } from '../../../api/stuff';
import { MixinApi } from '../../../api/mixin';
import { Mixins } from '../../../lib/mixin';
import { makeStuff } from '../../../lib/security/__tests__/test-setup';

describe('a signboard', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('bears marks, and has an outside the weather reaches', () => {
    expect(MixinApi.hasMixin(Signboard, Mixins.Marked)).toBe(true);
    expect(MixinApi.hasMixin(Signboard, Mixins.Faced)).toBe(true);
  });

  it('⭐ a notice is marked and read: its words, as authored, in the ordinary script', () => {
    const notice = makeStuff(() => new Signboard());
    notice.setShortDescription("tinker's notice");
    notice.setMarkText('MENDING — Abel Thorne, tinker. Here at eight.');
    expect(notice.getMarkScript()).toBe('common');
    expect(notice.textFor(notice)).toBe('MENDING — Abel Thorne, tinker. Here at eight.');
  });

  it('⭐ a board fixed where it hangs is written on where it stands', () => {
    const board = makeStuff(() => new Signboard());
    board.setShortDescription('sign board');
    board.setWritingRoom(40);
    board.setFixedInPlace(true);
    const by = makeStuff(() => new Signboard());
    const done = board.writeOn(by, 'ROOMS');
    expect(done.ok).toBe(true);
    expect(board.getMarkText()).toBe('ROOMS');
    expect(board.getWritingRoom()).toBe(35);
  });
});
