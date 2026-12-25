/**
 * The inline composer (forums W6): ⭐ a refused send keeps the text and
 * shows why under the box (D20, drive 14); a send that is taken clears the
 * box and the draft; a draft kept on the account comes back when the box
 * opens (D12, drive 22).
 */

import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import type { Editor } from '@tiptap/core';
import { websocketClient } from '../../../services/websocket';
import { InlineComposer, sendOutcomeOf, type SendOutcome } from '../InlineComposer';
import { DRAFT_IDLE_MS } from '../useDraft';
import DocumentEditor from '../DocumentEditor';

const REFUSAL = "New accounts can't post links for their first 1 hour.";
const KEPT = 'Your reply is kept in the composer.';

/** The TipTap editor behind the box (TipTap hangs it on its own element). */
function editorIn(container: HTMLElement): Editor {
  const el = container.querySelector('.ProseMirror') as (HTMLElement & { editor?: Editor }) | null;
  if (!el?.editor) throw new Error('no editor');
  return el.editor;
}

beforeEach(() => {
  // jsdom has no layout: ProseMirror measures a Range when it scrolls the caret into view.
  const range = Range.prototype as unknown as { getClientRects?: () => unknown; getBoundingClientRect?: () => unknown };
  range.getClientRects ??= () => [];
  range.getBoundingClientRect ??= () => ({ top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 });
  vi.spyOn(websocketClient, 'draftRead').mockResolvedValue(null);
  vi.spyOn(websocketClient, 'draftWrite').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('a refusal keeps the text (D20)', () => {
  it('shows the reason and the kept line under the box, and the text stays', async () => {
    const send = vi.fn(async (): Promise<SendOutcome> => ({ refused: true, line: REFUSAL }));
    const { container } = render(
      <InlineComposer place="compose:forum reply 6b29" initial="source https://example.com" submitLabel="Post" keptLine={KEPT} send={send} />,
    );
    await act(async () => {
      fireEvent.click(screen.getByText('Post'));
    });
    expect(send).toHaveBeenCalledWith({ markdown: 'source https://example.com', picks: [] });
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(`${REFUSAL} ${KEPT}`);
    expect(editorIn(container).getText()).toBe('source https://example.com');
    // The draft is not dropped by a refusal.
    expect(websocketClient.draftWrite).not.toHaveBeenCalledWith('compose:forum reply 6b29', null);
  });

  it('a send that is taken clears the box and drops the draft', async () => {
    const send = vi.fn(async (): Promise<SendOutcome> => ({ refused: false }));
    const { container } = render(<InlineComposer place="p1" initial="hello" submitLabel="Post" send={send} />);
    await act(async () => {
      fireEvent.click(screen.getByText('Post'));
    });
    await waitFor(() => expect(editorIn(container).getText()).toBe(''));
    expect(websocketClient.draftWrite).toHaveBeenCalledWith('p1', null);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('no answer in time keeps everything', async () => {
    const send = vi.fn(async (): Promise<SendOutcome> => null);
    const { container } = render(<InlineComposer place="p2" initial="hello" submitLabel="Post" send={send} />);
    await act(async () => {
      fireEvent.click(screen.getByText('Post'));
    });
    expect(editorIn(container).getText()).toBe('hello');
    expect(websocketClient.draftWrite).not.toHaveBeenCalledWith('p2', null);
  });

  it('reads a refused dispatch outcome by its note, and a refusal with no row by its status', () => {
    expect(
      sendOutcomeOf({ status: 'declined', notes: [{ kind: 'refused', reason: 'automod-new-account-link', facts: {}, line: REFUSAL }] }),
    ).toEqual({ refused: true, line: REFUSAL });
    expect(sendOutcomeOf({ status: 'error', notes: [] })).toEqual({ refused: true, line: null });
    expect(sendOutcomeOf({ status: 'ok', notes: [] })).toEqual({ refused: false });
    expect(sendOutcomeOf(null)).toBeNull();
  });
});

describe('drafts on the account (D12)', () => {
  it('a kept draft comes back when the box opens, over what it opened with', async () => {
    vi.mocked(websocketClient.draftRead).mockResolvedValue({ place: 'p3', body: 'half a **thought**', at: 1 });
    const { container } = render(<InlineComposer place="p3" submitLabel="Post" send={async () => null} />);
    await waitFor(() => expect(editorIn(container).getText()).toBe('half a thought'));
    expect(websocketClient.draftRead).toHaveBeenCalledWith('p3');
  });

  it('what is typed is kept after the idle pause, as markdown', async () => {
    const { container } = render(<InlineComposer place="p4" submitLabel="Post" send={async () => null} />);
    await waitFor(() => expect(websocketClient.draftRead).toHaveBeenCalled());
    vi.useFakeTimers();
    act(() => {
      editorIn(container).commands.insertContent('weekly ');
      editorIn(container).chain().toggleBold().insertContent('sittings').run();
    });
    expect(websocketClient.draftWrite).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(DRAFT_IDLE_MS);
    });
    expect(websocketClient.draftWrite).toHaveBeenLastCalledWith('p4', 'weekly **sittings**', {});
  });
});

describe('one editor, two chromes (D22, drive 21)', () => {
  it('open in editor moves the same document across, and Escape brings it back with nothing lost', async () => {
    const md = '## Plan\n\n- weekly\n  - sittings\n\nsee [[law:votes-act]]';
    const { container } = render(
      <InlineComposer place="p5" initial={md} submitLabel="Post" allowEditor send={async () => null} />,
    );
    await act(async () => {
      fireEvent.mouseDown(screen.getByText('open in editor'));
    });
    const dialog = await screen.findByRole('dialog');
    const full = dialog.querySelector('.ProseMirror') as HTMLElement & { editor?: Editor };
    expect(full.editor).toBeDefined();
    act(() => {
      full.editor!.commands.insertContentAt(full.editor!.state.doc.content.size, {
        type: 'paragraph',
        content: [{ type: 'text', text: 'more' }],
      });
    });
    act(() => {
      full.editor!.commands.keyboardShortcut('Escape');
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const { serializeMarkdown } = await import('../markdown');
    expect(serializeMarkdown(editorIn(container).state.doc)).toBe(`${md}\n\nmore`);
  });

  it('Escape with a `[[` list open closes the list, not the editor', async () => {
    vi.spyOn(websocketClient, 'composeSuggest').mockResolvedValue({
      type: 'compose-suggest-result',
      frameId: 1,
      requestId: 'r',
      kind: 'reference',
      mentions: [],
      references: [{ write: 'law:votes-act', label: 'Votes Act', words: 'the law' }],
    });
    render(<InlineComposer place="p7" initial="" submitLabel="Post" allowEditor send={async () => null} />);
    await act(async () => {
      fireEvent.mouseDown(screen.getByText('open in editor'));
    });
    const dialog = await screen.findByRole('dialog');
    const full = dialog.querySelector('.ProseMirror') as HTMLElement & { editor?: Editor };
    act(() => {
      full.editor!.commands.insertContent('see [[Vot');
    });
    await waitFor(() => expect(document.body.textContent).toContain('Votes Act'));
    act(() => {
      full.editor!.commands.keyboardShortcut('Escape');
    });
    expect(screen.queryByRole('dialog')).not.toBeNull();
    // The list is closed now: the next Escape leaves the editor.
    act(() => {
      full.editor!.commands.keyboardShortcut('Escape');
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it("the preview is the server's render of the markdown, with the picks", async () => {
    const preview = vi
      .spyOn(websocketClient, 'previewRender')
      .mockResolvedValue({ type: 'preview-result', frameId: 1, requestId: 'r', body: '<h2>Plan</h2>' });
    render(<InlineComposer place="p6" initial="## Plan" submitLabel="Post" allowEditor send={async () => null} />);
    await act(async () => {
      fireEvent.mouseDown(screen.getByText('open in editor'));
    });
    const dialog = await screen.findByRole('dialog');
    await act(async () => {
      fireEvent.mouseDown(Array.from(dialog.querySelectorAll('button')).find((b) => b.textContent === 'preview')!);
    });
    expect(preview).toHaveBeenCalledWith('## Plan', 'rich', []);
    await waitFor(() => expect(dialog.textContent).toContain('Plan'));
  });
});

describe('the full editor takes focus once, and never from the writer', () => {
  const props = {
    initial: { type: 'doc', content: [{ type: 'paragraph' }] },
    submitLabel: 'Post',
    refusal: null,
    refused: false,
    busy: false,
    onBack: () => undefined,
    onSend: () => undefined,
    onChange: () => undefined,
    post: { title: '', flair: '', flairs: [], onFields: () => undefined },
  };

  it('the body has focus when nothing on the sheet does', async () => {
    const { container } = render(<DocumentEditor {...props} />);
    await waitFor(() => expect(container.querySelector('.ProseMirror')).not.toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(container.querySelector('.ProseMirror')));
  });

  it('⭐ a writer already in the title keeps it when the editor comes up (the walk’s title/body mix-up)', async () => {
    // Focus the title before the editor exists — a layout effect runs before
    // TipTap creates the editor in its passive one, as a fast writer does.
    function TypingFirst(): React.ReactElement {
      React.useLayoutEffect(() => {
        (document.querySelector('[role="dialog"] input') as HTMLInputElement).focus();
      }, []);
      return <DocumentEditor {...props} />;
    }
    const { container } = render(<TypingFirst />);
    await waitFor(() => expect(container.querySelector('.ProseMirror')).not.toBeNull());
    await new Promise((r) => setTimeout(r, 20));
    expect(document.activeElement).toBe(container.querySelector('[role="dialog"] input'));
  });
});
