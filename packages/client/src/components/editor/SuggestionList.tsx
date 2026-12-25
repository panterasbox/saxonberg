/**
 * The `@` and `[[` lists (forums W6). Candidates come from the server's
 * `compose-suggest` request, which asks the very resolvers the stamp runs
 * — so a pick from this list is always one the stamp accepts. Mentions are
 * the people the writer can name, never a scan of everyone.
 *
 * Arrow keys move, Enter or Tab picks, Escape closes; a click picks. While
 * a list is open the composer's Enter belongs to it, not to sending.
 */

import React, { forwardRef, useEffect, useImperativeHandle, useState } from 'react';
import styled from 'styled-components';
import { ReactRenderer } from '@tiptap/react';
import type { SuggestionOptions, SuggestionProps, SuggestionKeyDownProps } from '@tiptap/suggestion';
import type { MentionCandidate, ReferenceCandidate } from '@saxonberg/types';
import { tokens } from '../ui/tokens';
import { websocketClient } from '../../services/websocket';

type Item = MentionCandidate | ReferenceCandidate;

const List = styled.ul`
  position: fixed;
  z-index: 60;
  margin: 0;
  padding: ${tokens.space.xs} 0;
  list-style: none;
  min-width: 12rem;
  max-width: 24rem;
  background: ${tokens.color.surface};
  color: ${tokens.color.fg};
  border: 1px solid ${tokens.color.border};
  box-shadow: 0 4px 12px ${tokens.color.shadow};
`;

const Row = styled.li<{ $on: boolean }>`
  padding: ${tokens.space.xs} ${tokens.space.sm};
  cursor: pointer;
  background: ${(p) => (p.$on ? tokens.color.accentWash : 'transparent')};
`;

const Dim = styled.span`
  color: ${tokens.color.fgDim};
  margin-left: ${tokens.space.sm};
`;

interface ListProps {
  items: Item[];
  pick: (item: Item) => void;
  rect: DOMRect | null;
}

export interface ListHandle {
  onKeyDown: (event: KeyboardEvent) => boolean;
}

/** How a row reads: a person by the words the stamp uses; a target by its title and kind. */
function rowWords(item: Item): { main: string; dim: string | null } {
  return 'who' in item ? { main: item.words, dim: null } : { main: item.label, dim: item.words || null };
}

const SuggestionMenu = forwardRef<ListHandle, ListProps>(function SuggestionMenu({ items, pick, rect }, ref) {
  const [on, setOn] = useState(0);
  useEffect(() => setOn(0), [items]);
  useImperativeHandle(ref, () => ({
    onKeyDown: (event) => {
      if (items.length === 0) return false;
      if (event.key === 'ArrowDown') {
        setOn((n) => (n + 1) % items.length);
        return true;
      }
      if (event.key === 'ArrowUp') {
        setOn((n) => (n - 1 + items.length) % items.length);
        return true;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        const item = items[on];
        if (item) pick(item);
        return true;
      }
      return false;
    },
  }));
  if (items.length === 0 || rect === null) return null;
  return (
    <List role="listbox" style={{ left: rect.left, top: rect.bottom + 4 }}>
      {items.map((item, n) => {
        const w = rowWords(item);
        return (
          <Row
            key={'who' in item ? item.who : item.write}
            role="option"
            aria-selected={n === on}
            $on={n === on}
            onMouseDown={(e) => {
              e.preventDefault();
              pick(item);
            }}
          >
            {w.main}
            {w.dim !== null ? <Dim>{w.dim}</Dim> : null}
          </Row>
        );
      })}
    </List>
  );
});

/** Whether a composer's list is open with something in it — its Enter picks, it does not send. */
export interface SuggestState {
  open: boolean;
}

/**
 * The `@tiptap/suggestion` options for one list: the server's candidates
 * for what is typed, a popup that follows the caret, and the pick that
 * inserts the atom (`mention` or `reference`) with a space after it.
 */
export function suggestionFor<T extends Item>(
  kind: 'mention' | 'reference',
  state: SuggestState,
): Omit<SuggestionOptions<T>, 'editor'> {
  return {
    char: kind === 'mention' ? '@' : '[[',
    allowSpaces: kind === 'reference',
    items: async ({ query }) => {
      if (query.trim() === '') return [];
      const found = await websocketClient.composeSuggest(kind, query);
      if (found === null) return [];
      return (kind === 'mention' ? found.mentions : found.references) as T[];
    },
    command: ({ editor, range, props }) => {
      const item = props as unknown as Item;
      const atom =
        'who' in item
          ? { type: 'mention', attrs: { id: item.who, label: item.word } }
          : { type: 'reference', attrs: { write: item.write, label: item.label } };
      editor.chain().focus().insertContentAt(range, [atom, { type: 'text', text: ' ' }]).run();
    },
    render: () => {
      let renderer: ReactRenderer<ListHandle, ListProps> | null = null;
      const propsOf = (p: SuggestionProps<T>): ListProps => ({
        items: p.items,
        pick: (item) => p.command(item as T),
        rect: p.clientRect?.() ?? null,
      });
      return {
        onStart: (p: SuggestionProps<T>) => {
          state.open = p.items.length > 0;
          renderer = new ReactRenderer(SuggestionMenu, { props: propsOf(p), editor: p.editor });
          document.body.appendChild(renderer.element);
        },
        onUpdate: (p: SuggestionProps<T>) => {
          state.open = p.items.length > 0;
          renderer?.updateProps(propsOf(p));
        },
        onKeyDown: (p: SuggestionKeyDownProps) => {
          if (p.event.key === 'Escape') {
            renderer?.destroy();
            renderer?.element.remove();
            renderer = null;
            state.open = false;
            return true;
          }
          return renderer?.ref?.onKeyDown(p.event) ?? false;
        },
        onExit: () => {
          state.open = false;
          renderer?.destroy();
          renderer?.element.remove();
          renderer = null;
        },
      };
    },
  };
}
