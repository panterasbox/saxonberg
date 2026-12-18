/**
 * ⭐ The views marked in the MCP build (D16's table): what IS playing is
 * refused to agents — combat, votes, speech, emotes, chat lines and the
 * `token` verb — and what is operating or administering stays open. A
 * content test: it walks the table against the platform pack's own views,
 * so a view that loses its key (or a subcommand that moves) fails here.
 * And `help` says so beside the compellable line.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach } from 'vitest';
import { CommandApi } from '../../../api/command';
import { CommandDefinition } from '../CommandDefinition';

/** Every view refused whole: the bare verb and each of its subcommands. */
const WHOLE = [
  'combat/fight',
  'combat/attack',
  'combat/defend',
  'combat/intervene',
  'combat/shoot',
  'social/speech/say',
  'social/speech/shout',
  'social/speech/whisper',
  'social/speech/dm',
  'social/speech/reply',
  'social/speech/hail',
  'social/speech/call',
  'social/speech/talk',
  'social/speech/broadcast',
  'social/speech/emote',
  'social/speech/flourish',
  'social/speech/react',
  'stream/tune-post',
  'shell/token',
];

/** Views refused only in the subcommands named; every other one stays open. */
const PART: Record<string, string[]> = {
  'social/gathering/poll': ['vote'],
  'governance/election': ['vote'],
  'governance/bill': ['support', 'oppose', 'recuse', 'delegate'],
  'civics/court': ['decide'],
  'social/gathering/forum': ['vote'],
};

/** Not marked (owner, 2026-12-13, and the /build lens-4 rereads). */
const OPEN: Record<string, string[]> = {
  'social/gathering/forum': ['post', 'reply'],
  'governance/election': ['stand'],
  'governance/bill': ['draft', 'file', 'sign', 'veto'],
};

const view = (name: string): CommandDefinition => {
  const def = CommandApi.getCommand(`platform/cmd/${name}.yaml`);
  if (def === null) throw new Error(`no view at platform/cmd/${name}.yaml`);
  return def;
};

describe("D16's table, against the platform pack's views", () => {
  beforeEach(() => CommandApi.clearCache());

  it.each(WHOLE)('%s refuses agents, every form of it', (name) => {
    const def = view(name);
    expect(def.refusesAgentsWholly()).toBe(true);
    expect(def.agentsFor()).toBe('refused');
    for (const sub of Object.keys(def.subcommands)) expect(def.agentsFor(sub)).toBe('refused');
  });

  it.each(Object.entries(PART))('%s refuses agents only in %j', (name, marked) => {
    const def = view(name);
    expect(def.agentsFor()).toBe('allowed');
    for (const sub of Object.keys(def.subcommands)) {
      expect([sub, def.agentsFor(sub)]).toEqual([sub, marked.includes(sub) ? 'refused' : 'allowed']);
    }
  });

  it.each(Object.entries(OPEN))('%s leaves %j open', (name, open) => {
    const def = view(name);
    for (const sub of open) expect([sub, def.agentsFor(sub)]).toEqual([sub, 'allowed']);
  });

  it('chat: the line-sending form is refused, every subcommand re-opened', () => {
    const def = view('social/gathering/chat');
    expect(def.fallthrough).toBe(true);
    expect(def.agentsFor()).toBe('refused');
    expect(def.refusesAgentsWholly()).toBe(false);
    const subs = Object.keys(def.subcommands);
    expect(subs.length).toBeGreaterThan(0);
    for (const sub of subs) expect([sub, def.agentsFor(sub)]).toEqual([sub, 'allowed']);
  });

  it('the emote catalogue (`soul`) is administering, not emoting: open', () => {
    expect(view('social/speech/soul').agentsFor()).toBe('allowed');
  });
});

describe('help says so', () => {
  beforeEach(() => CommandApi.clearCache());

  it('a whole verb, once', () => {
    const lines = view('social/speech/say').getHelpText().split('\n');
    expect(lines.filter((l) => l === "This can't be run through an agent.")).toHaveLength(1);
  });

  it('a part-marked verb, under each refused subcommand only', () => {
    const text = view('social/gathering/poll').getHelpText();
    const lines = text.split('\n');
    const at = lines.findIndex((l) => /^ {2}poll vote\b/.test(l));
    const next = lines.findIndex((l, i) => i > at && /^ {2}poll \w/.test(l));
    expect(lines.slice(at, next === -1 ? undefined : next)).toContain("    This can't be run through an agent.");
    expect(lines.filter((l) => l.includes("can't be run through an agent"))).toHaveLength(1);
  });

  it("chat: the bare form, and no subcommand", () => {
    const text = view('social/gathering/chat').getHelpText();
    expect(text).toContain("The bare form can't be run through an agent.");
    expect(text.match(/can't be run through an agent/g)).toHaveLength(1);
  });

  it('a verb with no mark says nothing', () => {
    expect(view('social/speech/soul').getHelpText()).not.toContain('through an agent');
  });
});
