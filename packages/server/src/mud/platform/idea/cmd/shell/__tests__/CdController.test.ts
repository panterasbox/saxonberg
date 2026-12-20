/**
 * CdController — one home (paths W0, D1, #58). Bare `cd`, `cd ~` and
 * `~/…` land in the person's own home in the content tree, which has no
 * template row: the folder test asks both stores (a Zone template, or a
 * folder that holds documents) and admits the asker's home outright.
 * The line it prints is the requirements transcript's.
 */

import '../../../../../../test-bootstrap';
import { describe, it, expect, afterEach, vi } from 'vitest';
import CdController from '../CdController';
import Avatar from '../../../../agent/PrimaryAvatar';
import { MessageApi } from '../../../../../api/message';
import { DocumentApi } from '../../../../../api/document';
import { StuffApi } from '../../../../../api/stuff';
import { Template } from '../../../../../lib/stuff/Template';
import { makeStuff, makeStuffAtPath } from '../../../../../lib/security/__tests__/test-setup';
import { TestHarnessApi } from '../../../../../api/test-harness';
import type { CommandContext } from '../../../../../api/command';

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

function player(playerId: string): Avatar {
  const av = makeStuffAtPath(() => new Avatar(), `/platform/agent/Avatar/${playerId}`);
  av.setPlayerId(playerId);
  return av;
}

/** Capture every line `cd` tells its giver. */
function told(): string[] {
  const lines: string[] = [];
  vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
    const b: Record<string, unknown> = {};
    b.topic = () => b;
    b.toSelf = (m: { toString(): string }) => {
      lines.push(m.toString().trim());
      return b;
    };
    b.send = () => {};
    return b as never;
  });
  return lines;
}

async function cd(giver: Avatar, path?: string): Promise<CommandContext> {
  const c = { commandGiver: giver, note: vi.fn() } as unknown as CommandContext;
  const controller = makeStuff(() => new CdController());
  await TestHarnessApi.actAs(giver, () => controller.execute({ path } as never, c));
  return c;
}

describe('cd — one home', () => {
  it('bare `cd` lands in your own home, not `/`, and says so', async () => {
    const lines = told();
    const alice = player('oTz4c1');
    await cd(alice);
    expect(alice.getCwd('content')).toBe('/home/oTz4c1');
    expect(lines).toEqual(['You are in /home/oTz4c1/ (your home).']);
  });

  it('`cd ~` is the same home', async () => {
    const lines = told();
    const alice = player('oTz4c1');
    alice.setCwd('content', '/stuff');
    await cd(alice, '~');
    expect(alice.getCwd('content')).toBe('/home/oTz4c1');
    expect(lines).toEqual(['You are in /home/oTz4c1/ (your home).']);
  });

  it('`cd ~/scripts` enters a folder of documents — no template row needed', async () => {
    const lines = told();
    vi.spyOn(Template, 'findByPath').mockResolvedValue(null);
    const folders = vi.spyOn(DocumentApi, 'foldersUnder').mockResolvedValue(['/home/oTz4c1/scripts']);
    const alice = player('oTz4c1');
    await cd(alice, '~/scripts');
    expect(folders).toHaveBeenCalledWith('/home/oTz4c1');
    expect(alice.getCwd('content')).toBe('/home/oTz4c1/scripts');
    expect(lines).toEqual(['You are in /home/oTz4c1/scripts/.']);
  });

  it('a path neither store has is refused, and the cwd stays', async () => {
    const lines = told();
    vi.spyOn(Template, 'findByPath').mockResolvedValue(null);
    vi.spyOn(DocumentApi, 'foldersUnder').mockResolvedValue([]);
    const alice = player('oTz4c1');
    const c = await cd(alice, '/nowhere');
    expect(alice.getCwd('content')).toBe('/');
    expect(lines).toEqual(['no folder at /nowhere']);
    expect(c.note).toHaveBeenCalledWith(expect.objectContaining({ kind: 'controller-rejected' }));
  });

  it('a leaf template is still not a folder', async () => {
    told();
    vi.spyOn(Template, 'findByPath').mockResolvedValue({ class: '/platform/thing/Thing' } as never);
    const alice = player('oTz4c1');
    const c = await cd(alice, '/stuff/thing/rag');
    expect(alice.getCwd('content')).toBe('/');
    expect(c.note).toHaveBeenCalledWith(expect.objectContaining({ reason: 'not-a-folder' }));
  });

  it('an explicit `workspace.home` still wins', async () => {
    const lines = told();
    const alice = player('oTz4c1');
    alice.setSetting('workspace.home', '/', alice);
    await cd(alice);
    expect(alice.getCwd('content')).toBe('/');
    expect(lines).toEqual(['You are in / (your home).']);
  });
});
