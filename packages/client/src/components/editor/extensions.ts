/**
 * The editor's schema (forums D22) — ONE set of nodes and marks for both
 * chromes, so switching a reply between the inline composer and the
 * document editor moves the same ProseMirror JSON across.
 *
 * The schema is the `rich` tag policy, one-to-one: paragraph · heading
 * (1–3, with its sticky `{#anchor}`) · bullet and ordered lists (nested) ·
 * blockquote · code block · table; marks bold · italic · strike · code ·
 * spoiler; two inline atoms, `mention` (`@`) and `reference` (`[[`). What
 * the server's article dialect cannot write (links, underline, a rule) is
 * not in it — the editor never makes what the converter would drop.
 *
 * ⭐ Three attributes exist only so the markdown round-trips byte for byte
 * (`markdown.ts`): `gap` (blank lines before a block), `delim` (an italic
 * written `_x_`), `aligns` (a table's separator cells). None renders.
 */

import { Extension, InputRule, Mark, Node, mergeAttributes, type AnyExtension } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Code from '@tiptap/extension-code';
import { Table, TableRow, TableHeader, TableCell } from '@tiptap/extension-table';
import Mention from '@tiptap/extension-mention';
import Suggestion, { type SuggestionOptions } from '@tiptap/suggestion';
import { PluginKey, TextSelection } from '@tiptap/pm/state';

/** The blocks a `gap` (blank lines before) is kept on. */
const GAPPED = ['paragraph', 'heading', 'bulletList', 'orderedList', 'blockquote', 'codeBlock', 'table'];

/** The source-only attributes — kept for the round trip, never drawn. */
const SourceAttributes = Extension.create({
  name: 'sourceAttributes',
  addGlobalAttributes() {
    const unrendered = { rendered: false, keepOnSplit: false } as const;
    return [
      { types: GAPPED, attributes: { gap: { default: null, ...unrendered } } },
      { types: ['heading'], attributes: { anchor: { default: null, ...unrendered } } },
      { types: ['italic'], attributes: { delim: { default: '*', ...unrendered } } },
      { types: ['table'], attributes: { aligns: { default: null, ...unrendered } } },
      { types: ['codeBlock'], attributes: { inline: { default: false, ...unrendered } } },
    ];
  },
});

/** `<spoiler level="n">…</spoiler>` — the one literal tag both policies admit. */
export const Spoiler = Mark.create({
  name: 'spoiler',
  // Outermost: a spoiler wraps the emphasis inside it, never the reverse.
  priority: 1100,
  addAttributes() {
    return { level: { default: 1 } };
  },
  parseHTML() {
    return [{ tag: 'span[data-spoiler]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes, { 'data-spoiler': '', class: 'sx-spoiler' }), 0];
  },
});

/** One reference candidate as the server offers it (`compose-suggest`). */
export interface ReferenceItem {
  /** What goes between the brackets — a form the stamp resolves to exactly this. */
  write: string;
  /** How the list and the chip show it. */
  label: string;
  /** What kind of thing it is, in the stamp's own words (`the law`, …). */
  words: string;
}

/** One person the writer can name, as the server offers them. */
export interface MentionItem {
  /** Their identity path — what the stamp writes as `who`. */
  who: string;
  /** The word that names them (`Remy`) — what is written after `@`. */
  word: string;
  /** How the list shows them (`Remy (the Floor)`). */
  words: string;
}

/** `[[…]]` as an inline atom: what the author picked from the list, written as the stamp reads it. */
export function referenceNode(suggestion?: Omit<SuggestionOptions<ReferenceItem>, 'editor'>): Node {
  return Node.create({
    name: 'reference',
    group: 'inline',
    inline: true,
    atom: true,
    selectable: false,
    addAttributes() {
      return { write: { default: '' }, label: { default: '' } };
    },
    parseHTML() {
      return [{ tag: 'span[data-reference]' }];
    },
    renderHTML({ node, HTMLAttributes }) {
      return [
        'span',
        mergeAttributes(HTMLAttributes, { 'data-reference': node.attrs.write, class: 'sx-reference' }),
        String(node.attrs.label || node.attrs.write),
      ];
    },
    renderText({ node }) {
      return `[[${String(node.attrs.write)}]]`;
    },
    addProseMirrorPlugins() {
      if (suggestion === undefined) return [];
      return [Suggestion<ReferenceItem>({ editor: this.editor, pluginKey: new PluginKey('reference'), ...suggestion })];
    },
  });
}

/**
 * ⭐ `> ` typed in a list item LEAVES the list and starts a quote (forums
 * W12, owner: a `>` after a list nested inside the list and drew no quote
 * bar). Markdown cannot write a quote inside a list item at our depth, so
 * the quote a writer means is the block after it. Outside a list the
 * blockquote's own rule runs (this answers null and steps aside).
 */
const QuoteOutOfList = Extension.create({
  name: 'quoteOutOfList',
  priority: 1000,
  addInputRules() {
    return [
      new InputRule({
        find: /^\s*>\s$/,
        handler: ({ state, range }) => {
          const $at = state.doc.resolve(range.from);
          let item = -1;
          let list = -1;
          for (let d = $at.depth; d > 0; d--) {
            const name = $at.node(d).type.name;
            if (name === 'listItem' && item < 0) item = d;
            if (name === 'bulletList' || name === 'orderedList') list = d;
          }
          if (item < 0 || list < 0) return null;
          const { tr, schema } = state;
          // What the item holds after the `> ` — its text block's content.
          const block = $at.parent;
          const rest = block.content.cut(range.to - $at.start());
          const quote = schema.nodes.blockquote!.create(null, schema.nodes.paragraph!.create(null, rest));
          const after = $at.after(list);
          // The item goes (and a list it leaves empty with it); the quote stands after the outermost list.
          const parentList = $at.node(item - 1);
          const from = parentList.childCount === 1 ? $at.before(item - 1) : $at.before(item);
          const to = parentList.childCount === 1 ? $at.after(item - 1) : $at.after(item);
          tr.insert(after, quote);
          tr.delete(from, to);
          const at = tr.mapping.map(after, -1);
          tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(at + 2, tr.doc.content.size))));
        },
      }),
    ];
  },
});

/** What the chrome hands the schema: the two suggestion lists, when it has them. */
export interface EditorExtensionOptions {
  mention?: Omit<SuggestionOptions<MentionItem>, 'editor'>;
  reference?: Omit<SuggestionOptions<ReferenceItem>, 'editor'>;
  /** Extra keyboard behavior (the inline chrome's Enter sends). */
  extra?: AnyExtension[];
}

/**
 * ⭐ The schema both chromes share — the same nodes and marks in the same
 * order, whatever the chrome adds around them.
 */
export function editorExtensions(opts: EditorExtensionOptions = {}): AnyExtension[] {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      link: false,
      underline: false,
      horizontalRule: false,
      trailingNode: false,
      code: false,
    }),
    // ⚠ TipTap's code mark excludes every other; the dialect does not
    // (`**a `b` c**` is bold around a code span), so neither may the schema.
    Code.extend({ excludes: '' }),
    Spoiler,
    QuoteOutOfList,
    SourceAttributes,
    Table.configure({ resizable: false }),
    TableRow,
    TableHeader,
    TableCell,
    Mention.configure({
      HTMLAttributes: { class: 'sx-mention' },
      renderText: ({ node }) => `@${String(node.attrs.label ?? '')}`,
      renderHTML: ({ node, options }) => [
        'span',
        mergeAttributes({ 'data-type': 'mention', 'data-id': node.attrs.id }, options.HTMLAttributes),
        `@${String(node.attrs.label ?? '')}`,
      ],
      ...(opts.mention !== undefined ? { suggestion: opts.mention } : {}),
    }),
    referenceNode(opts.reference),
    ...(opts.extra ?? []),
  ];
}
