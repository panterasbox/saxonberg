/**
 * msh — the emote sigils (the emote reversal: the sigil decides).
 *
 * `;word` (and `emote ;word`) names a catalog emote: the sigil is
 * stripped and the line flagged `emotePrefixed`. `:text` (and `emote
 * :text`) is free-form and parses as `emote text`. A sigil must be
 * followed by a word-starting char (alpha/underscore); whitespace,
 * punctuation, or end-of-input after it reject the detection.
 */

import { describe, it, expect } from 'vitest';
import { detectEmotePrefix, stripEmotePrefix } from '../msh';
import msh from '../msh';

describe('detectEmotePrefix', () => {
  it('detects `:wave`', () => {
    expect(detectEmotePrefix(':wave')).toBe(true);
  });
  it('detects `;wave`', () => {
    expect(detectEmotePrefix(';wave')).toBe(true);
  });
  it('detects `:wave iffy`', () => {
    expect(detectEmotePrefix(':wave iffy')).toBe(true);
  });
  it('detects `;waves at iffy.`', () => {
    expect(detectEmotePrefix(';waves at iffy.')).toBe(true);
  });
  it('does NOT detect `: wave` (whitespace after sigil)', () => {
    expect(detectEmotePrefix(': wave')).toBe(false);
  });
  it('does NOT detect `:)` (no verb word)', () => {
    expect(detectEmotePrefix(':)')).toBe(false);
  });
  it('does NOT detect plain `wave`', () => {
    expect(detectEmotePrefix('wave')).toBe(false);
  });
  it('does NOT detect empty / sigil-only inputs', () => {
    expect(detectEmotePrefix('')).toBe(false);
    expect(detectEmotePrefix(':')).toBe(false);
    expect(detectEmotePrefix(';')).toBe(false);
  });
  it('tolerates leading whitespace', () => {
    expect(detectEmotePrefix('  ;wave')).toBe(true);
  });
  it('detects a sigil after `emote `', () => {
    expect(detectEmotePrefix('emote ;pbride')).toBe(true);
    expect(detectEmotePrefix('emote :is taking it easy.')).toBe(true);
  });
  it('does NOT detect `emote` with no sigil, or `emote ;)`', () => {
    expect(detectEmotePrefix('emote pbride is my favorite emote')).toBe(false);
    expect(detectEmotePrefix('emote ;)')).toBe(false);
  });
});

describe('stripEmotePrefix', () => {
  it('`:text` is `emote text`', () => {
    expect(stripEmotePrefix(':waves at iffy.')).toBe('emote waves at iffy.');
    expect(stripEmotePrefix('emote :waves at iffy.')).toBe('emote waves at iffy.');
  });
  it('`emote ;word` is `;word`', () => {
    expect(stripEmotePrefix('emote ;wave iffy')).toBe('wave iffy');
  });
  it('strips `;`', () => {
    expect(stripEmotePrefix(';waves at iffy.')).toBe('waves at iffy.');
  });
  it('strips leading whitespace + sigil', () => {
    expect(stripEmotePrefix('  ;wave')).toBe('wave');
  });
});

describe('msh parser — emote-prefix flag', () => {
  const ctx = { commandGiver: null as unknown as never };

  it('stamps `emotePrefixed: true` on `;wave iffy` and `emote ;wave iffy`', () => {
    for (const line of [';wave iffy', 'emote ;wave iffy']) {
      const r = msh.parse(line, ctx as never);
      expect('parsed' in r).toBe(true);
      if ('parsed' in r && r.parsed) {
        expect(r.parsed.verb).toBe('wave');
        expect(r.parsed.emotePrefixed).toBe(true);
      }
    }
  });

  it('`:is taking it easy.` parses as `emote …`, unflagged — free-form', () => {
    const r = msh.parse(':is taking it easy.', ctx as never);
    expect('parsed' in r).toBe(true);
    if ('parsed' in r && r.parsed) {
      expect(r.parsed.verb).toBe('emote');
      expect(r.parsed.emotePrefixed).toBeUndefined();
    }
  });

  it('leaves `wave iffy` un-flagged', () => {
    const r = msh.parse('wave iffy', ctx as never);
    if ('parsed' in r && r.parsed) {
      expect(r.parsed.verb).toBe('wave');
      expect(r.parsed.emotePrefixed).toBeUndefined();
    }
  });

  it('does NOT flag `chat foo :)` — only the head', () => {
    const r = msh.parse('chat foo :)', ctx as never);
    if ('parsed' in r && r.parsed) {
      expect(r.parsed.verb).toBe('chat');
      expect(r.parsed.emotePrefixed).toBeUndefined();
    }
  });
});
