/**
 * The composer's requests (forums W6) — four reads and one write beside
 * the command it ends in, none of them a dispatch:
 *
 * - `draft-write { place, body | null, title?, flair? }` — keep (or drop)
 *   what the person is writing in one place, on their account (D12). No
 *   answer: the composer already holds the text.
 * - `draft-read { requestId, place }` → `draft-result` — the draft kept for
 *   that place, asked once when a composer opens (the other device fetches
 *   when it opens the same place; nothing is pushed).
 * - `preview-render { requestId, source, policy, picks? }` →
 *   `preview-result` — the body stamped and rendered as a reader sees it,
 *   by the same two functions a post takes (D23). Nothing stored, nobody
 *   told.
 * - `compose-suggest { requestId, kind, word }` → `compose-suggest-result`
 *   — the `@` and `[[` lists, from the resolvers the stamp runs.
 *
 * ⭐ Each acts for THIS socket's body only — the drafts and the lists are
 * the person's own — and each Api it calls admits the network boundary
 * alone. The acting author is tagged on the boundary's own root, so the
 * stamp derives the writer exactly as it does for a post.
 */

import type {
  ComposeSuggestMessage,
  ComposeSuggestResultEnvelope,
  DraftReadMessage,
  DraftResultEnvelope,
  DraftWriteMessage,
  PreviewRenderMessage,
  PreviewResultEnvelope,
} from '@saxonberg/types';
import { CommandApi } from '../../mud/api/command';
import { ExecutionContextApi } from '../../mud/api/execution-context';
import { MixinApi } from '../../mud/api/mixin';
import { WikiApi } from '../../mud/api/wiki';
import type { Stuff } from '../../mud/lib/stuff/Stuff';
import type { Sensor } from '../../mud/lib/message/Sensor';
import type { InboundHandler, HandlerContext } from './index';

/** The longest source a preview renders — a body past it is a post nobody can send either. */
const PREVIEW_MAX = 40_000;

/** The socket's own body, when it can hear an answer. */
function viewerOf(ctx: HandlerContext): (Stuff & Sensor) | null {
  const holder = ctx.interactive.getHolder();
  return holder && MixinApi.isSensor(holder) ? (holder as Stuff & Sensor) : null;
}

/** An optional short line of a payload: a string, or absent. */
function optionalLine(v: unknown): string | undefined {
  return typeof v === 'string' ? v : undefined;
}

export const handleDraftWrite: InboundHandler = async (ctx, message) => {
  const payload = message.payload as Partial<DraftWriteMessage> | undefined;
  if (!payload || typeof payload.place !== 'string') return;
  if (payload.body !== null && typeof payload.body !== 'string') return;
  const holder = ctx.interactive.getHolder();
  if (!holder || !MixinApi.isSubjectSubscriber(holder)) return;
  const title = optionalLine(payload.title);
  const flair = optionalLine(payload.flair);
  await holder.keepDraft(
    payload.place,
    payload.body === null
      ? null
      : { body: payload.body, ...(title !== undefined ? { title } : {}), ...(flair !== undefined ? { flair } : {}) },
  );
};

export const handleDraftRead: InboundHandler = async (ctx, message) => {
  const payload = message.payload as Partial<DraftReadMessage> | undefined;
  if (!payload || typeof payload.requestId !== 'string' || typeof payload.place !== 'string') return;
  const viewer = viewerOf(ctx);
  if (viewer === null) return;
  const draft = MixinApi.isSubjectSubscriber(viewer) ? await viewer.draftAt(payload.place).catch(() => null) : null;
  const template: Omit<DraftResultEnvelope, 'frameId'> = {
    type: 'draft-result',
    requestId: payload.requestId,
    place: payload.place,
    draft,
  };
  viewer.onEnvelope(template);
};

export const handlePreviewRender: InboundHandler = async (ctx, message) => {
  const payload = message.payload as Partial<PreviewRenderMessage> | undefined;
  if (!payload || typeof payload.requestId !== 'string' || typeof payload.source !== 'string') return;
  if (payload.policy !== 'rich' && payload.policy !== 'spoiler') return;
  const viewer = viewerOf(ctx);
  if (viewer === null) return;
  const picks = Array.isArray(payload.picks)
    ? payload.picks.filter(
        (p): p is { word: string; who: string } =>
          typeof p === 'object' && p !== null && typeof p.word === 'string' && typeof p.who === 'string',
      )
    : [];
  // The writer is the socket's body, tagged on the boundary's own root.
  ExecutionContextApi.tagActingAuthor(viewer);
  const answer = await WikiApi.preview(payload.source.slice(0, PREVIEW_MAX), payload.policy, picks).catch(() => null);
  let template: Omit<PreviewResultEnvelope, 'frameId'>;
  if (answer === null) {
    template = { type: 'preview-result', requestId: payload.requestId, body: null };
  } else if (answer.ok) {
    template = { type: 'preview-result', requestId: payload.requestId, body: answer.render.body };
  } else {
    const worded = await CommandApi.wordReason(answer.reason, answer.facts).catch(() => null);
    template = {
      type: 'preview-result',
      requestId: payload.requestId,
      body: null,
      ...(worded !== null ? { refusal: worded.line.toString() } : {}),
    };
  }
  viewer.onEnvelope(template);
};

export const handleComposeSuggest: InboundHandler = async (ctx, message) => {
  const payload = message.payload as Partial<ComposeSuggestMessage> | undefined;
  if (!payload || typeof payload.requestId !== 'string' || typeof payload.word !== 'string') return;
  if (payload.kind !== 'mention' && payload.kind !== 'reference') return;
  const viewer = viewerOf(ctx);
  if (viewer === null) return;
  ExecutionContextApi.tagActingAuthor(viewer);
  const found = await WikiApi.composeChoices(payload.kind, payload.word).catch(() => ({ mentions: [], references: [] }));
  const template: Omit<ComposeSuggestResultEnvelope, 'frameId'> = {
    type: 'compose-suggest-result',
    requestId: payload.requestId,
    kind: payload.kind,
    mentions: found.mentions,
    references: found.references,
  };
  viewer.onEnvelope(template);
};
