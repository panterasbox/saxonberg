/**
 * ⭐ The document editor (forums D22, D23) — the editor's full chrome, over
 * the SAME schema as the inline composer: a toolbar for everything the
 * `rich` policy writes, the body, and (for a new post) a title and a flair;
 * a preview that is the real render. Lazy-loaded: the inline composer
 * pulls it in only when *open in editor* is pressed.
 *
 * Switching chrome moves the ProseMirror JSON itself, so nothing is lost
 * either way; Escape goes back to the inline box with what is here.
 *
 * ⭐ The preview is a request, not a verb (D23): the server stamps and
 * renders the markdown with the two functions a post takes, for this
 * reader, storing nothing — which is what makes *preview matches the
 * posted render* true rather than hoped.
 *
 * The toolbar's faces are the dialect's own marks (`**` is bold, `#` a
 * heading) beside the [B] [I] [@] the inline box shows.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import { EditorContent, useEditor } from '@tiptap/react';
import { Extension, type JSONContent } from '@tiptap/core';
import { tokens } from '../ui/tokens';
import { MmlRenderer } from '../MmlRenderer';
import { websocketClient } from '../../services/websocket';
import { editorExtensions } from './extensions';
import { picksOf, serializeMarkdown } from './markdown';
import { suggestionFor, type SuggestState } from './SuggestionList';
import { RefusalLine, ToolButton, type ComposedSend } from './InlineComposer';
import { Icon } from '../ui/icons/Icon';
import { Tip } from '../tooltip/Tip';
import { hoverDoc } from '../doc/docs';

export interface DocumentEditorProps {
  initial: JSONContent;
  submitLabel: string;
  /** The last send's refusal line (MML), when it was refused. */
  refusal: string | null;
  refused: boolean;
  keptLine?: string;
  busy: boolean;
  /** Back to the inline box, carrying the document. */
  onBack: (json: JSONContent) => void;
  onSend: (composed: ComposedSend) => void;
  /** Every change, so the inline box and the draft keep up. */
  onChange: (json: JSONContent, markdown: string) => void;
  /** A new post's title and flair (Create post); absent for a reply's body. */
  post?: { title: string; flair: string; flairs: readonly string[]; onFields: (title: string, flair: string) => void };
  /** The policy the body is stamped under — a post's `rich`. */
  policy?: 'rich' | 'spoiler';
}

const Scrim = styled.div`
  position: fixed;
  inset: 0;
  z-index: 50;
  background: ${tokens.color.scrim};
  display: flex;
  align-items: center;
  justify-content: center;
`;

const Sheet = styled.div`
  width: min(52rem, 94vw);
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  gap: ${tokens.space.sm};
  padding: ${tokens.space.lg};
  background: ${tokens.color.surface};
  color: ${tokens.color.fg};
  border: 1px solid ${tokens.color.borderEmphasis};
  box-shadow: 0 8px 24px ${tokens.color.shadow};
`;

const Bar = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px;
  padding: ${tokens.space.xs};
  background: ${tokens.color.surfaceAlt};
  border: 1px solid ${tokens.color.border};
  border-bottom: none;
  border-radius: ${tokens.radius.sm} ${tokens.radius.sm} 0 0;
`;

/** The rule between tool groups. */
const ToolRule = styled.span`
  width: 1px;
  height: 20px;
  margin: 0 ${tokens.space.xs};
  background: ${tokens.color.border};
`;

const Spacer = styled.span`
  flex: 1;
`;

const Body = styled.div`
  flex: 1;
  min-height: 12rem;
  overflow-y: auto;
  padding: ${tokens.space.sm};
  background: ${tokens.color.surfaceSunken};
  border: 1px solid ${tokens.color.border};

  .ProseMirror {
    outline: none;
    min-height: 10rem;
    white-space: pre-wrap;
    font-size: 15px;
    line-height: 1.55;
  }
  .ProseMirror table {
    border-collapse: collapse;
  }
  .ProseMirror td,
  .ProseMirror th {
    border: 1px solid ${tokens.color.border};
    padding: 0 ${tokens.space.xs};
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
  .ProseMirror p {
    margin: 0.3em 0;
  }
  .sx-mention,
  .sx-reference {
    color: ${tokens.color.fgEmphasis};
  }
  .sx-spoiler {
    background: ${tokens.color.hatch};
  }
`;

const Preview = styled.div`
  max-height: 40vh;
  overflow-y: auto;
  padding: ${tokens.space.sm};
  border: 1px dashed ${tokens.color.border};
`;

const Row = styled.label`
  display: flex;
  gap: ${tokens.space.md};
  align-items: center;
  font-size: ${tokens.font.body};
  font-weight: 600;
  color: ${tokens.color.fgDim};
`;

const Input = styled.input`
  flex: 1;
  min-height: 40px;
  padding: 0 ${tokens.space.md};
  font: inherit;
  font-size: 17px;
  font-weight: 600;
  background: ${tokens.color.surfaceSunken};
  color: ${tokens.color.fg};
  border: 1px solid ${tokens.color.border};
  border-radius: ${tokens.radius.sm};
  &:focus {
    outline: none;
    border-color: ${tokens.color.accent};
  }
`;

const FlairSelect = styled.select`
  font: inherit;
  min-height: 32px;
  padding: 0 ${tokens.space.sm};
  background: ${tokens.color.surfaceSunken};
  color: ${tokens.color.fg};
  border: 1px solid ${tokens.color.border};
  border-radius: ${tokens.radius.sm};
`;

const Foot = styled.div`
  display: flex;
  justify-content: space-between;
  gap: ${tokens.space.sm};
`;

const BackButton = styled.button`
  padding: ${tokens.space.xs} ${tokens.space.lg};
  background: ${tokens.color.actionBg};
  color: ${tokens.color.fg};
  border: 1px solid ${tokens.color.border};
  cursor: pointer;
`;

const Send = styled.button`
  align-self: flex-end;
  padding: ${tokens.space.xs} ${tokens.space.lg};
  background: ${tokens.color.primary};
  color: ${tokens.color.onField};
  border: none;
  cursor: pointer;
`;

/**
 * Escape goes back to the inline box — unless an `@`/`[[` list is open,
 * whose Escape closes the list (SuggestionList); Mod-Enter sends. Enter is
 * a new paragraph here.
 */
function documentKeys(back: () => void, send: () => void, suggest: SuggestState): Extension {
  return Extension.create({
    name: 'documentKeys',
    priority: 1000,
    addKeyboardShortcuts() {
      return {
        Escape: () => {
          if (suggest.open) return false;
          back();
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

export default function DocumentEditor({
  initial,
  submitLabel,
  refusal,
  refused,
  keptLine,
  busy,
  onBack,
  onSend,
  onChange,
  post,
  policy = 'rich',
}: DocumentEditorProps): React.ReactElement {
  const suggest = useRef<SuggestState>({ open: false }).current;
  const actions = useRef({ back: (): void => undefined, send: (): void => undefined });
  const [preview, setPreview] = useState<{ body: string | null; refusal?: string } | null>(null);

  const extensions = useMemo(
    () =>
      editorExtensions({
        mention: suggestionFor('mention', suggest),
        reference: suggestionFor('reference', suggest),
        extra: [documentKeys(() => actions.current.back(), () => actions.current.send(), suggest)],
      }),
    [suggest],
  );

  const sheet = useRef<HTMLDivElement>(null);
  const editor = useEditor({
    extensions,
    content: initial,
    // ⭐ The body takes focus when the editor is ready — unless the writer is
    // already typing somewhere on the sheet. The editor is created a beat
    // after the sheet shows (lazy chunk, then TipTap), and TipTap's own
    // autofocus there took focus from a title being typed (the forums walk
    // once saw title and body run together).
    onCreate: ({ editor: e }) => {
      if (sheet.current?.contains(document.activeElement)) return;
      e.commands.focus('end');
    },
    onUpdate: ({ editor: e }) => {
      setPreview(null);
      onChange(e.getJSON(), serializeMarkdown(e.state.doc));
    },
  });

  const composed = (): ComposedSend | null =>
    editor
      ? {
          markdown: serializeMarkdown(editor.state.doc).trim(),
          picks: picksOf(editor.state.doc),
          ...(post ? { title: post.title, flair: post.flair } : {}),
        }
      : null;

  actions.current = {
    back: () => {
      if (editor) onBack(editor.getJSON());
    },
    send: () => {
      const c = composed();
      if (c) onSend(c);
    },
  };

  useEffect(() => {
    editor?.setEditable(!busy, false);
  }, [editor, busy]);

  const showPreview = async (): Promise<void> => {
    if (preview !== null) {
      setPreview(null);
      return;
    }
    const c = composed();
    if (!c) return;
    const answer = await websocketClient.previewRender(c.markdown, policy, c.picks);
    setPreview(
      answer === null
        ? { body: null }
        : { body: answer.body, ...(answer.refusal !== undefined ? { refusal: answer.refusal } : {}) },
    );
  };

  // ⭐ The hover labels are the owner's provisional words (after W6): Bold,
  // Italic, Heading, Quote, Table, Mention. A tool with no given word has none.
  // ⭐ Every tool has an accessible name (W12): the given word, else its
  // icon's provisional word — an icon-only button must still say what it is.
  const tool = (face: React.ReactNode, on: boolean, run: () => void, label?: string, name?: string): React.ReactElement => {
    const said = label ?? name;
    const button = (
      <ToolButton
        type="button"
        $on={on}
        aria-pressed={on}
        {...(said !== undefined ? { 'aria-label': said } : {})}
        onMouseDown={(e) => {
          e.preventDefault();
          run();
        }}
      >
        {face}
      </ToolButton>
    );
    return label !== undefined ? <Tip tip={hoverDoc(label)}>{button}</Tip> : button;
  };
  const chain = () => editor!.chain().focus();
  /** A tool's face: its icon (the word is its accessible name, when it has one). */
  const ic = (name: string, word: string): React.ReactElement => <Icon name={name} label={word} size={17} decorative />;

  return (
    <Scrim
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) actions.current.back();
      }}
    >
      <Sheet ref={sheet} role="dialog" aria-modal="true">
        {post ? (
          <>
            <Row>
              Title
              <Input value={post.title} onChange={(e) => post.onFields(e.target.value, post.flair)} />
            </Row>
            {post.flairs.length > 0 ? (
              <Row>
                Flair
                <FlairSelect value={post.flair} onChange={(e) => post.onFields(post.title, e.target.value)}>
                  <option value="">none</option>
                  {post.flairs.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </FlairSelect>
              </Row>
            ) : null}
          </>
        ) : null}
        {editor ? (
          <Bar>
            {tool(ic('edit.bold', 'Bold'), editor.isActive('bold'), () => chain().toggleBold().run(), 'Bold')}
            {tool(ic('edit.italic', 'Italic'), editor.isActive('italic'), () => chain().toggleItalic().run(), 'Italic')}
            {tool(ic('edit.strike', 'Strike'), editor.isActive('strike'), () => chain().toggleStrike().run(), undefined, 'Strike')}
            {tool(ic('edit.code', 'Code'), editor.isActive('code'), () => chain().toggleCode().run(), undefined, 'Code')}
            <ToolRule aria-hidden="true" />
            {tool(ic('edit.h1', 'Heading 1'), editor.isActive('heading', { level: 1 }), () => chain().toggleHeading({ level: 1 }).run(), 'Heading')}
            {tool(ic('edit.h2', 'Heading 2'), editor.isActive('heading', { level: 2 }), () => chain().toggleHeading({ level: 2 }).run(), 'Heading')}
            {tool(ic('edit.h3', 'Heading 3'), editor.isActive('heading', { level: 3 }), () => chain().toggleHeading({ level: 3 }).run(), 'Heading')}
            <ToolRule aria-hidden="true" />
            {tool(ic('edit.bullets', 'Bullets'), editor.isActive('bulletList'), () => chain().toggleBulletList().run(), undefined, 'Bullets')}
            {tool(ic('edit.numbers', 'Numbers'), editor.isActive('orderedList'), () => chain().toggleOrderedList().run(), undefined, 'Numbers')}
            {tool(ic('edit.quote', 'Quote'), editor.isActive('blockquote'), () => chain().toggleBlockquote().run(), 'Quote')}
            {tool(ic('edit.codeBlock', 'Code block'), editor.isActive('codeBlock'), () => chain().toggleCodeBlock().run(), undefined, 'Code block')}
            {tool(ic('edit.table', 'Table'), editor.isActive('table'), () =>
              chain().insertTable({ rows: 2, cols: 2, withHeaderRow: true }).run(),
            'Table')}
            <ToolRule aria-hidden="true" />
            {tool(ic('edit.mention', 'Mention'), false, () => chain().insertContent('@').run(), 'Mention')}
            {tool('[[', false, () => chain().insertContent('[[').run())}
            <Spacer />
            {tool(
              <>
                {ic('edit.preview', 'preview')}
                preview
              </>,
              preview !== null,
              () => void showPreview(),
            )}
          </Bar>
        ) : null}
        <Body>
          <EditorContent editor={editor} />
        </Body>
        {preview !== null ? (
          <Preview aria-live="polite">
            {preview.body !== null ? (
              <MmlRenderer text={preview.body} onCommandClick={() => undefined} onCommandPreview={() => undefined} article />
            ) : preview.refusal !== undefined ? (
              <MmlRenderer text={preview.refusal} onCommandClick={() => undefined} onCommandPreview={() => undefined} />
            ) : null}
          </Preview>
        ) : null}
        {refused ? (
          <RefusalLine role="alert">
            {refusal !== null ? (
              <MmlRenderer text={refusal} onCommandClick={() => undefined} onCommandPreview={() => undefined} />
            ) : null}
            {keptLine !== undefined ? ` ${keptLine}` : null}
          </RefusalLine>
        ) : null}
        <Foot>
          {/* ⭐ Back leaves the full editor, with what is here (owner, after W6). */}
          <BackButton type="button" data-testid="editor-back" onClick={() => actions.current.back()}>
            Back
          </BackButton>
          <Send type="button" disabled={busy} onClick={() => actions.current.send()}>
            {submitLabel}
          </Send>
        </Foot>
      </Sheet>
    </Scrim>
  );
}
