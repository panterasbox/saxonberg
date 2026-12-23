/**
 * Wave 2: PromptApi push → respond → resolve lifecycle for each
 * Tier 1 kind. Tests drive the substrate via the public
 * `handleResponse` entry point (the inbound handler
 * `backend/inbound/prompt.ts` wires it in production; here we call
 * directly).
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { PromptApi } from '../prompt';
import { EventApi } from '../event';
import { StuffApi } from '../stuff';
import { ShadowApi } from '../shadow';
import { Stuff } from '../../lib/stuff/Stuff';
import EventRegistry from '../../platform/idea/registry/EventRegistry';
import Interactive from '../../platform/idea/Interactive';
import Avatar from '../../platform/agent/PrimaryAvatar';
import Good from '../../lib/stuff/Good';

async function bootRegistry(): Promise<void> {
  const reg = await StuffApi.create(() => {
    const r = new EventRegistry();
    Stuff._stampTemplatePath(r, '/platform/idea/registry/EventRegistry');
    return r;
  });
  StuffApi.unregister(reg);
  StuffApi.register(reg);
  EventApi._setRegistryForTesting(reg);
}

async function makeAvatarInteractive(): Promise<{
  interactive: Interactive;
  avatar: Avatar;
}> {
  const avatar = await StuffApi.create(() => new Avatar());
  avatar.setName('Alice');
  const interactive = await StuffApi.create(
    () => new Interactive('sock-1', 'sess-1', { _id: 'u1' } as never),
  );
  interactive.transferTo(avatar);
  return { interactive, avatar };
}

interface CapturedEnvelope {
  type: string;
  promptId?: string;
  outcome?: { notes: Array<{ kind: string; [k: string]: unknown }> };
  [k: string]: unknown;
}

function captureEnvelopes(avatar: Avatar): CapturedEnvelope[] {
  const collected: CapturedEnvelope[] = [];
  vi.spyOn(avatar, 'onEnvelope').mockImplementation((tpl) => {
    collected.push(tpl as unknown as CapturedEnvelope);
  });
  return collected;
}

describe('PromptApi — lifecycle (choice / confirm / text)', () => {
  beforeEach(() => {
    StuffApi.clearAll();
    ShadowApi._clearAllForTesting();
    EventApi._clearAllForTesting();
    PromptApi._clearAllForTesting();
  });

  it('choice resolves with the picked response token', async () => {
    await bootRegistry();
    const { interactive, avatar } = await makeAvatarInteractive();
    const envelopes = captureEnvelopes(avatar);
    const promise = interactive.promptChoice('Pick', [
      { label: 'A', response: 'a' },
      { label: 'B', response: 'b' },
    ]);
    // The prompt envelope, then the `card-opened` for the prompt card
    // the substrate pushes so a waiting question is in the feed too.
    expect(envelopes.map((e) => e.type)).toEqual(['prompt', 'card-opened']);
    const promptId = envelopes[0]!.promptId!;
    expect(envelopes[0]!.outcome!.notes[0]!.kind).toBe('prompt-choice');

    interactive.handlePromptResponse({ promptId, response: 'b' });
    await expect(promise).resolves.toBe('b');

    // Dismissed envelope shipped.
    const dismissed = envelopes.find(
      (e) =>
        e.outcome?.notes[0]?.kind === 'prompt-dismissed' &&
        e.promptId === promptId,
    );
    expect(dismissed).toBeDefined();
    expect(dismissed!.outcome!.notes[0]!.reason).toBe('answered');

    expect(PromptApi._getResolverCountForTesting()).toBe(0);
  });

  it('confirm resolves with boolean from yes/no wire string', async () => {
    await bootRegistry();
    const { interactive, avatar } = await makeAvatarInteractive();
    captureEnvelopes(avatar);

    const promiseYes = interactive.promptConfirm('Continue?');
    const idYes = PromptApi._getResolverCountForTesting() === 1
      ? // grab via test seam? We need the promptId; capture from envelope.
        null
      : null;
    void idYes;
    // Recapture by walking the spy mock.calls — re-spy fresh.
    const envelopes2: CapturedEnvelope[] = [];
    vi.spyOn(avatar, 'onEnvelope').mockImplementation((tpl) => {
      envelopes2.push(tpl as unknown as CapturedEnvelope);
    });
    // The first envelope is gone; we need a different fixture pattern.
    // Reset and re-run cleanly:
    PromptApi._clearAllForTesting();

    const envelopes = captureEnvelopes(avatar);
    const p = interactive.promptConfirm('Continue?');
    const promptId = envelopes[0]!.promptId!;
    interactive.handlePromptResponse({ promptId, response: 'yes' });
    await expect(p).resolves.toBe(true);

    PromptApi._clearAllForTesting();
    const envelopes3 = captureEnvelopes(avatar);
    const p2 = interactive.promptConfirm('Sure?');
    const id2 = envelopes3[0]!.promptId!;
    interactive.handlePromptResponse({ promptId: id2, response: 'no' });
    await expect(p2).resolves.toBe(false);

    void promiseYes;
  });

  it('text resolves with the response string', async () => {
    await bootRegistry();
    const { interactive, avatar } = await makeAvatarInteractive();
    const envelopes = captureEnvelopes(avatar);
    const p = interactive.promptText('Name?');
    const id = envelopes[0]!.promptId!;
    interactive.handlePromptResponse({ promptId: id, response: 'Bob' });
    await expect(p).resolves.toBe('Bob');
  });

  /**
   * ⭐ `compose` was the ONE Tier-1 kind with no lifecycle test, and it
   * is the one that shipped broken: `forum post` and `wiki create` both
   * echoed the typed body and then never completed. Every sibling kind
   * had this test; compose did not, so nothing noticed.
   */
  it('compose resolves with the composed body', async () => {
    await bootRegistry();
    const { interactive, avatar } = await makeAvatarInteractive();
    const envelopes = captureEnvelopes(avatar);
    const p = interactive.promptCompose('Write the article:');
    const id = envelopes[0]!.promptId!;
    expect(id, 'compose must push a prompt envelope').toBeDefined();
    interactive.handlePromptResponse({
      promptId: id,
      response: '# A body\n\nWith two paragraphs.',
    });
    await expect(p).resolves.toBe('# A body\n\nWith two paragraphs.');
  });

  it('compose pushes a prompt-compose note carrying its options', async () => {
    await bootRegistry();
    const { interactive, avatar } = await makeAvatarInteractive();
    const envelopes = captureEnvelopes(avatar);
    const p = interactive.promptCompose('Write:', {
      placeholder: 'Markdown',
      allowEditorEscalation: true,
    });
    const note = envelopes
      .flatMap((e) => e.outcome?.notes ?? [])
      .find((n) => n.kind === 'prompt-compose');
    expect(note, 'a prompt-compose note must reach the client').toBeDefined();
    expect(note!.label).toBe('Write:');
    expect(note!.placeholder).toBe('Markdown');
    interactive.handlePromptResponse({
      promptId: envelopes[0]!.promptId!,
      response: 'x',
    });
    await expect(p).resolves.toBe('x');
  });

  it('compose preserves an empty body — blanking is a real answer', async () => {
    await bootRegistry();
    const { interactive, avatar } = await makeAvatarInteractive();
    const envelopes = captureEnvelopes(avatar);
    const p = interactive.promptCompose('Write:');
    interactive.handlePromptResponse({
      promptId: envelopes[0]!.promptId!,
      response: '',
    });
    await expect(p).resolves.toBe('');
  });
});

describe('PromptApi — mqlObject lifecycle', () => {
  beforeEach(() => {
    StuffApi.clearAll();
    ShadowApi._clearAllForTesting();
    EventApi._clearAllForTesting();
    PromptApi._clearAllForTesting();
  });

  it('mqlObject resolves with the picked Stuff via StuffApi.findById', async () => {
    await bootRegistry();
    const { interactive, avatar } = await makeAvatarInteractive();
    const sword1 = await StuffApi.create(() => new Good());
    const sword2 = await StuffApi.create(() => new Good());
    const envelopes = captureEnvelopes(avatar);
    const p = interactive.promptMqlObject('Which?', [sword1, sword2]);
    const id = envelopes[0]!.promptId!;
    const note = envelopes[0]!.outcome!.notes[0]!;
    expect(note.kind).toBe('prompt-mql-object');
    expect((note as unknown as { matches: unknown[] }).matches).toHaveLength(2);

    interactive.handlePromptResponse({
      promptId: id,
      response: sword2.stuffId,
    });
    await expect(p).resolves.toBe(sword2);
  });

  it('mqlObject resolves with null for bogus stuffId', async () => {
    await bootRegistry();
    const { interactive, avatar } = await makeAvatarInteractive();
    const sword = await StuffApi.create(() => new Good());
    const envelopes = captureEnvelopes(avatar);
    const p = interactive.promptMqlObject('Which?', [sword]);
    const id = envelopes[0]!.promptId!;
    interactive.handlePromptResponse({
      promptId: id,
      response: 'not-a-real-id',
    });
    await expect(p).resolves.toBeNull();
  });

  it('mqlObject resolves with null when picked Stuff is destroyed', async () => {
    await bootRegistry();
    const { interactive, avatar } = await makeAvatarInteractive();
    const sword = await StuffApi.create(() => new Good());
    const envelopes = captureEnvelopes(avatar);
    const p = interactive.promptMqlObject('Which?', [sword]);
    const id = envelopes[0]!.promptId!;
    const stuffId = sword.stuffId;
    StuffApi.destruct(sword);
    interactive.handlePromptResponse({ promptId: id, response: stuffId });
    await expect(p).resolves.toBeNull();
  });
});

describe('PromptApi — mqlMany lifecycle', () => {
  beforeEach(() => {
    StuffApi.clearAll();
    ShadowApi._clearAllForTesting();
    EventApi._clearAllForTesting();
    PromptApi._clearAllForTesting();
  });

  it('mqlMany resolves with array of picked Stuffs', async () => {
    await bootRegistry();
    const { interactive, avatar } = await makeAvatarInteractive();
    const a = await StuffApi.create(() => new Good());
    const b = await StuffApi.create(() => new Good());
    const c = await StuffApi.create(() => new Good());
    const envelopes = captureEnvelopes(avatar);
    const p = interactive.promptMqlMany('Pick', [a, b, c]);
    const id = envelopes[0]!.promptId!;
    interactive.handlePromptResponse({
      promptId: id,
      response: JSON.stringify([a.stuffId, c.stuffId]),
    });
    await expect(p).resolves.toEqual([a, c]);
  });

  it('mqlMany drops destroyed Stuffs from the resolved array', async () => {
    await bootRegistry();
    const { interactive, avatar } = await makeAvatarInteractive();
    const a = await StuffApi.create(() => new Good());
    const b = await StuffApi.create(() => new Good());
    const envelopes = captureEnvelopes(avatar);
    const p = interactive.promptMqlMany('Pick', [a, b]);
    const id = envelopes[0]!.promptId!;
    const bId = b.stuffId;
    StuffApi.destruct(b);
    interactive.handlePromptResponse({
      promptId: id,
      response: JSON.stringify([a.stuffId, bId]),
    });
    await expect(p).resolves.toEqual([a]);
  });
});

describe('PromptApi — two sockets, one person (#359)', () => {
  beforeEach(() => {
    StuffApi.clearAll();
    ShadowApi._clearAllForTesting();
    EventApi._clearAllForTesting();
    PromptApi._clearAllForTesting();
  });

  it('a question asked on one socket is answered from the person\'s other socket; another person\'s is refused', async () => {
    await bootRegistry();
    const { interactive, avatar } = await makeAvatarInteractive();
    const second = await StuffApi.create(() => new Interactive('sock-2', 'sess-2', { _id: 'u1' } as never));
    second.transferTo(avatar);
    const envelopes = captureEnvelopes(avatar);
    const promise = interactive.promptChoice('Pick', [
      { label: 'A', response: 'a' },
      { label: 'B', response: 'b' },
    ]);
    const promptId = envelopes[0]!.promptId!;

    const stranger = await StuffApi.create(() => new Avatar());
    const theirs = await StuffApi.create(() => new Interactive('sock-3', 'sess-3', { _id: 'u2' } as never));
    theirs.transferTo(stranger);
    theirs.handlePromptResponse({ promptId, response: 'a' });
    expect(PromptApi._getResolverCountForTesting()).toBe(1);

    second.handlePromptResponse({ promptId, response: 'b' });
    await expect(promise).resolves.toBe('b');
    expect(PromptApi._getResolverCountForTesting()).toBe(0);
  });
});
