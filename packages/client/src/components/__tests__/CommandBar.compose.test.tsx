/**
 * The `compose` prompt is the inline composer (forums W6): ⭐ an answer
 * whose command then refuses keeps its box — the text in it, the refusal
 * under it (D20, drive 14) — and its send is then the asking command again
 * with the body in `fields`; an answer that is taken leaves nothing behind.
 */

import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { DispatchOutcome } from '@saxonberg/types';
import { useStore, BASE_SLOT } from '../../store/index';
import { CommandBar } from '../CommandBar';
import { websocketClient } from '../../services/websocket';

const REFUSAL = "New accounts can't post links for their first 1 hour.";

function resetStore(): void {
  useStore.setState({
    prompts: [],
    promptDrafts: { [BASE_SLOT]: '' },
    primaryDraftCarry: '',
    activeSlot: BASE_SLOT,
    activeSlotByBar: {},
    primaryBarId: null,
    basePrompt: 'here>',
    echoSnapshotQueue: [],
  });
}

const declined: DispatchOutcome = {
  status: 'declined',
  notes: [{ kind: 'refused', reason: 'automod-new-account-link', facts: { window: '1 hour' }, line: REFUSAL }],
};

beforeEach(() => {
  resetStore();
  const range = Range.prototype as unknown as { getClientRects?: () => unknown; getBoundingClientRect?: () => unknown };
  range.getClientRects ??= () => [];
  range.getBoundingClientRect ??= () => ({ top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 });
  vi.spyOn(websocketClient, 'draftRead').mockResolvedValue(null);
  vi.spyOn(websocketClient, 'draftWrite').mockImplementation(() => undefined);
});

afterEach(() => vi.restoreAllMocks());

function openCompose(onSendPromptResponse: (id: string, r: string) => void) {
  render(
    <CommandBar barId="test" onSendCommand={vi.fn()} onSendPromptResponse={onSendPromptResponse} onCancelPrompt={vi.fn()} />,
  );
  act(() => {
    useStore.getState().pushPrompt({
      kind: 'compose',
      promptId: 'p1',
      label: 'Compose your reply:',
      initial: 'source https://example.com',
      foreground: true,
      askedBy: 'forum reply 6b29',
      askedById: 'cmd-1',
    });
  });
}

describe('the compose prompt — a refusal keeps the text (D20)', () => {
  it('answers with the markdown, and a refused command leaves the box, the text and the reason', async () => {
    vi.spyOn(websocketClient, 'outcomeOf').mockResolvedValue(declined);
    const resend = vi.spyOn(websocketClient, 'sendCommandForOutcome').mockResolvedValue({ status: 'ok', notes: [] });
    const answered = vi.fn((id: string) => useStore.getState().dismissPrompt(id));
    openCompose(answered);
    await act(async () => {
      fireEvent.click(await screen.findByText('Post'));
    });
    expect(answered).toHaveBeenCalledWith('p1', 'source https://example.com');
    expect(websocketClient.outcomeOf).toHaveBeenCalledWith({ dispatchId: 'cmd-1' });
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(`${REFUSAL} Your reply is kept in the composer.`);
    expect(document.querySelector('.ProseMirror')?.textContent).toBe('source https://example.com');

    // Sending again is the asking command, the body in `fields`.
    await act(async () => {
      fireEvent.click(screen.getByText('Post'));
    });
    expect(resend).toHaveBeenCalledWith('forum reply 6b29', { fields: { body: 'source https://example.com' }, barId: 'test' });
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(websocketClient.draftWrite).toHaveBeenCalledWith('compose:forum reply 6b29', null);
  });

  it('a taken answer leaves no box and drops the draft', async () => {
    vi.spyOn(websocketClient, 'outcomeOf').mockResolvedValue({ status: 'ok', notes: [] });
    openCompose((id) => useStore.getState().dismissPrompt(id));
    await act(async () => {
      fireEvent.click(await screen.findByText('Post'));
    });
    await waitFor(() => expect(document.querySelector('.ProseMirror')).toBeNull());
    expect(screen.queryByRole('alert')).toBeNull();
    expect(websocketClient.draftWrite).toHaveBeenCalledWith('compose:forum reply 6b29', null);
  });
});
