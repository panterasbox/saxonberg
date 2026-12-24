/**
 * ⭐ The inline composer (forums D22, W6) — the editor's small chrome: the
 * box at the bottom of a conversation, and the `compose` prompt's box.
 * Enter sends, Shift+Enter starts a new line, `@` and `[[` open their
 * lists, formatting renders as it is typed; [B] [I] [@] beside it, and
 * *open in editor* moves the same document into the full chrome and back.
 *
 * ⭐⭐ A refusal keeps the text (D20). The composer sends and waits for the
 * outcome of THAT send; a refused outcome leaves the text and the draft
 * where they are and shows the refusal right under the box (the terminal
 * shows it too). Only an outcome that is not a refusal clears — the box
 * and the draft on the account.
 *
 * The output is markdown in the server's own dialect (`markdown.ts`), with
 * the mentions picked from the list as `picks` beside it.
 */

import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import { Extension, type JSONContent } from '@tiptap/core';
import type { DispatchOutcome } from '@saxonberg/types';
import { tokens } from '../ui/tokens';
import { MmlRenderer } from '../MmlRenderer';
import { editorExtensions } from './extensions';
import { parseMarkdown, picksOf, serializeMarkdown } from './markdown';
import { suggestionFor, type SuggestState } from './SuggestionList';
import { useDraft } from './useDraft';
import { Tip } from '../tooltip/Tip';
import { controlDoc } from '../doc/docs';
import { EmotePicker } from '../social/EmotePicker';
import { ensureEmoteCatalogue } from '../../store/emoteCatalogue';

const DocumentEditor = lazy(() => import('./DocumentEditor'));

/** What a send came to: taken, refused (with the row's line), or unknown (no answer in time). */
export type SendOutcome = { refused: false } | { refused: true; line: string | null } | null;

/** A dispatch outcome as a composer reads it: a `refused` note, or any status but `ok`, keeps the text. */
export function sendOutcomeOf(outcome: DispatchOutcome | null): SendOutcome {
  if (outcome === null) return null;
  const refused = outcome.notes.find((n) => n.kind === 'refused');
  if (refused !== undefined) return { refused: true, line: refused.line ?? null };
  if (outcome.status !== 'ok') return { refused: true, line: null };
  return { refused: false };
}

/** What one send carries: the body as markdown, the picks beside it, and the document editor's fields. */
export interface ComposedSend {
  markdown: string;
  picks: { word: string; who: string }[];
  title?: string;
  flair?: string;
}

export interface InlineComposerProps {
  /** The draft's key — one place (a channel, a reply, a new post). */
  place: string;
  /** What the box opens with when no draft is kept (an edit's current body). */
  initial?: string;
  placeholder?: string;
  /** The submit button's words — none: no button, Enter sends (Chat's composer, the screen's sketch). */
  submitLabel?: string;
  /** Send what was written; resolve with how it came out. */
  send: (composed: ComposedSend) => Promise<SendOutcome>;
  /** The line shown after the refusal, when the host has one (a reply's). */
  keptLine?: string;
  /** A refusal already known when the box opens (a send refused before it remounted). */
  refusal?: string | null;
  /** Show *open in editor*. */
  allowEditor?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  /**
   * ⭐ [☺] (forums W8, the owner's ruling): opens the emote picker, and the
   * picked catalog emote goes into the message as `;word` text — in a chat
   * line, `;word` is the emote grammar.
   */
  emotes?: boolean;
  /** Text to put in at the cursor — a new `nonce` each time (a reply's `@name `). */
  insert?: { text: string; nonce: number };
}

const Wrap = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
`;

const Box = styled.div<{ $disabled: boolean }>`
  position: relative;
  display: flex;
  align-items: flex-end;
  gap: ${tokens.space.sm};
  padding: ${tokens.space.sm} ${tokens.space.md};
  background: ${tokens.color.surfaceSunken};
  color: ${tokens.color.fg};
  border: 1px solid ${tokens.color.accent};
  opacity: ${(p) => (p.$disabled ? 0.6 : 1)};

  .ProseMirror {
    outline: none;
    min-height: 1.4em;
    max-height: 12em;
    overflow-y: auto;
    white-space: pre-wrap;
    font-size: ${tokens.font.body};
  }
  .ProseMirror p {
    margin: 0;
  }
  .ProseMirror blockquote {
    margin: 0.4em 0;
    padding: 2px 0 2px 12px;
    border-left: 3px solid ${tokens.color.borderEmphasis};
    color: ${tokens.color.fgDim};
  }
  .ProseMirror ul,
  .ProseMirror ol {
    margin: 0.3em 0;
    padding-left: 1.5em;
  }
  .ProseMirror pre {
    padding: 6px 8px;
    background: ${tokens.color.surfaceAlt};
    border-radius: ${tokens.radius.sm};
  }
  .sx-mention,
  .sx-reference {
    color: ${tokens.color.fgEmphasis};
  }
  .sx-spoiler {
    background: ${tokens.color.hatch};
  }
`;

const Field = styled.div`
  position: relative;
  flex: 1;
  min-width: 0;
`;

const Placeholder = styled.div`
  position: absolute;
  inset: 0;
  pointer-events: none;
  color: ${tokens.color.fgMuted};
  font-size: ${tokens.font.body};
`;

const Tools = styled.div`
  display: flex;
  gap: ${tokens.space.xs};
  flex-shrink: 0;
`;

export const ToolButton = styled.button<{ $on?: boolean }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-width: 30px;
  min-height: 30px;
  padding: 0 ${tokens.space.xs};
  font: inherit;
  font-size: ${tokens.font.small};
  font-weight: 600;
  background: ${(p) => (p.$on ? tokens.color.accentWash : "transparent")};
  color: ${(p) => (p.$on ? tokens.color.fg : tokens.color.fgDim)};
  border: 1px solid ${(p) => (p.$on ? tokens.color.accent : "transparent")};
  border-radius: ${tokens.radius.sm};
  cursor: pointer;
  &:hover {
    background: ${tokens.color.actionBgHover};
    color: ${tokens.color.fg};
  }
  &:focus-visible {
    outline: 2px solid ${tokens.color.accent};
  }
`;

const Send = styled.button`
  padding: 0 ${tokens.space.md};
  background: ${tokens.color.primary};
  color: ${tokens.color.onField};
  border: none;
  cursor: pointer;
`;

export const RefusalLine = styled.div`
  margin-top: ${tokens.space.xs};
  padding: ${tokens.space.xs} ${tokens.space.sm};
  color: ${tokens.color.danger};
  font-size: ${tokens.font.body};
`;

/** Enter sends (unless a list is open); Mod-Enter sends too; Shift-Enter is the hard break's. */
function sendOnEnter(send: () => void, suggest: SuggestState): Extension {
  return Extension.create({
    name: 'sendOnEnter',
    priority: 1000,
    addKeyboardShortcuts() {
      return {
        Enter: () => {
          if (suggest.open) return false;
          send();
          return true;
        },
        'Mod-Enter': () => {
          send();
          return true;
        },
      };
    },
  });
}

/** The document's content as markdown + its picks. */
export function composedOf(editor: Editor): ComposedSend {
  return { markdown: serializeMarkdown(editor.state.doc).trim(), picks: picksOf(editor.state.doc) };
}

export function InlineComposer({
  place,
  initial,
  placeholder,
  submitLabel,
  send,
  keptLine,
  refusal: initialRefusal = null,
  allowEditor = false,
  disabled = false,
  autoFocus = true,
  emotes = false,
  insert,
}: InlineComposerProps): React.ReactElement {
  const [picking, setPicking] = useState(false);
  const draft = useDraft(place);
  const [refusal, setRefusal] = useState<string | null>(initialRefusal);
  const [refused, setRefused] = useState(initialRefusal !== null);
  const [busy, setBusy] = useState(false);
  const [docOpen, setDocOpen] = useState<JSONContent | null>(null);
  const [empty, setEmpty] = useState(!initial);
  const suggest = useRef<SuggestState>({ open: false }).current;
  const sendRef = useRef<() => void>(() => undefined);
  const touched = useRef(false);
  // A prompt's box unmounts when its answer is sent; the outcome still decides the draft.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const extensions = useMemo(
    () =>
      editorExtensions({
        mention: suggestionFor('mention', suggest),
        reference: suggestionFor('reference', suggest),
        extra: [sendOnEnter(() => sendRef.current(), suggest)],
      }),
    [suggest],
  );

  const editor = useEditor({
    extensions,
    content: initial ? parseMarkdown(initial) : undefined,
    editable: !disabled,
    autofocus: autoFocus ? 'end' : false,
    onUpdate: ({ editor: e }) => {
      touched.current = true;
      setEmpty(e.isEmpty);
      draft.keep(serializeMarkdown(e.state.doc));
    },
    onBlur: () => draft.flush(),
  });

  // ⭐ A kept draft wins over what the box opened with, until the person types.
  useEffect(() => {
    if (!editor || touched.current || !draft.loaded) return;
    editor.commands.setContent(parseMarkdown(draft.loaded.body), { emitUpdate: false });
    setEmpty(editor.isEmpty);
  }, [editor, draft.loaded]);

  useEffect(() => {
    editor?.setEditable(!disabled && !busy, false);
  }, [editor, disabled, busy]);

  const submit = useCallback(
    async (composed: ComposedSend): Promise<void> => {
      if (busy || disabled || (composed.markdown === '' && !composed.title)) return;
      setBusy(true);
      draft.flush();
      const outcome = await send(composed);
      if (outcome !== null && !outcome.refused) draft.clear();
      if (!mounted.current) return;
      setBusy(false);
      if (outcome === null) return; // no answer in time: the text and the draft stay
      if (outcome.refused) {
        setRefused(true);
        setRefusal(outcome.line);
        return;
      }
      setRefused(false);
      setRefusal(null);
      touched.current = false;
      editor?.commands.clearContent(false);
      setEmpty(true);
      setDocOpen(null);
    },
    [busy, disabled, send, draft, editor],
  );

  sendRef.current = () => {
    if (editor) void submit(composedOf(editor));
  };

  // ⭐ Text handed in from outside (a reply's `@name `), at the cursor.
  useEffect(() => {
    if (!editor || insert === undefined || insert.text === '') return;
    editor.chain().focus('end').insertContent(insert.text).run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, insert?.nonce]);

  const inEditor = (json: JSONContent): void => {
    editor?.commands.setContent(json, { emitUpdate: false });
    setEmpty(editor?.isEmpty ?? true);
    setDocOpen(null);
    editor?.commands.focus('end');
  };

  return (
    <Wrap>
      <Box $disabled={disabled || busy}>
        <Field>
          {empty && placeholder ? <Placeholder>{placeholder}</Placeholder> : null}
          <EditorContent editor={editor} />
        </Field>
        <Tools>
          <Tip tip={controlDoc('Bold', undefined, 'Make the selected words bold.')}>
            <ToolButton
              type="button"
              aria-label="Bold"
              $on={editor?.isActive('bold') ?? false}
              onMouseDown={(e) => {
                e.preventDefault();
                editor?.chain().focus().toggleBold().run();
              }}
            >
              B
            </ToolButton>
          </Tip>
          <Tip tip={controlDoc('Italic', undefined, 'Make the selected words italic.')}>
            <ToolButton
              type="button"
              aria-label="Italic"
              $on={editor?.isActive('italic') ?? false}
              onMouseDown={(e) => {
                e.preventDefault();
                editor?.chain().focus().toggleItalic().run();
              }}
            >
              <i>I</i>
            </ToolButton>
          </Tip>
          <Tip tip={controlDoc('Mention', undefined, 'Name someone: type @ and pick them. They are told.')}>
            <ToolButton
              type="button"
              aria-label="Mention"
              onMouseDown={(e) => {
                e.preventDefault();
                editor?.chain().focus().insertContent('@').run();
              }}
            >
              @
            </ToolButton>
          </Tip>
          {emotes ? (
            <Tip tip={controlDoc('Emotes', undefined, 'Pick an emote to put in your line.')}>
            <ToolButton
              type="button"
              aria-label="Emotes"
              data-testid="composer-emotes"
              $on={picking}
              onMouseDown={(e) => {
                e.preventDefault();
                void ensureEmoteCatalogue();
                setPicking((p) => !p);
              }}
            >
              ☺
            </ToolButton>
            </Tip>
          ) : null}
          {allowEditor ? (
            <Tip tip={controlDoc('Open in editor', undefined, 'Write at full size, with headings, quotes and tables.')}>
            <ToolButton
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                if (editor) setDocOpen(editor.getJSON());
              }}
            >
              open in editor
            </ToolButton>
            </Tip>
          ) : null}
          {submitLabel !== undefined ? (
            <Send type="button" disabled={disabled || busy} onClick={() => sendRef.current()}>
              {submitLabel}
            </Send>
          ) : null}
        </Tools>
      </Box>
      {picking ? (
        <EmotePicker
          frameId={0}
          mine={[]}
          onPick={(verb) => {
            setPicking(false);
            editor?.chain().focus().insertContent(`;${verb} `).run();
          }}
          onCommandClick={() => undefined}
          onCommandPreview={() => undefined}
        />
      ) : null}
      {refused ? (
        <RefusalLine role="alert">
          {refusal !== null ? (
            <MmlRenderer text={refusal} onCommandClick={() => undefined} onCommandPreview={() => undefined} />
          ) : null}
          {keptLine !== undefined ? ` ${keptLine}` : null}
        </RefusalLine>
      ) : null}
      {docOpen !== null ? (
        <Suspense fallback={null}>
          <DocumentEditor
            initial={docOpen}
            submitLabel={submitLabel ?? ''}
            refusal={refused ? refusal : null}
            refused={refused}
            keptLine={keptLine}
            busy={busy}
            onBack={inEditor}
            onSend={(composed) => void submit(composed)}
            onChange={(json, markdown) => {
              touched.current = true;
              editor?.commands.setContent(json, { emitUpdate: false });
              draft.keep(markdown);
            }}
          />
        </Suspense>
      ) : null}
    </Wrap>
  );
}
