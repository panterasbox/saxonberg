/**
 * Command handler — primary game input channel.
 *
 * Free-form text → `Avatar.executeCommand`. Bails to a
 * user-visible error envelope when there's no Avatar holder or
 * the avatar is placeless. Empty command line short-circuits to
 * an envelope carrying a `prompt-refresh` Note (MUD-style "press
 * Enter for a fresh prompt") without invoking the parser or
 * dispatcher.
 */

import type { EnvelopeTemplate } from '@saxonberg/types';
import { PlayerApi } from '../../mud/api/player';
import { ExecutionContextApi } from '../../mud/api/execution-context';
import { SecurityApi } from '../../mud/api/security';
import { MixinApi } from '../../mud/api/mixin';
import { PromptApi } from '../../mud/api/prompt';
import type { Stuff } from '../../mud/lib/stuff/Stuff';
import type { CommandGiver } from '../../mud/lib/command/CommandGiver';
import type { HandlerContext, InboundClientMessage, InboundHandler } from './index';
import { Backend } from '../Backend';
import { CommandApi } from '../../mud/api/command';
import { Refusal } from '../../mud/lib/errors';
import type { AccessToken, AgentMark } from '../../mud/lib/identity/AccessToken';
import { CommandLineApi } from '../../mud/api/command-line';
import { BroadcastFeed } from '../BroadcastFeed';
import { AppApi } from '../../mud/api/app';

/** The longest command line taken from a client, in characters. */
const COMMAND_MAX_CHARS = 32 * 1024;

export const handleCommand: InboundHandler = async (ctx, message) => {
  const { interactive, backend, application, socketId } = ctx;
  const holder = interactive.getHolder() as Stuff | null;
  // Identity is by capability + template-path, never instanceof:
  // anything that's a CommandGiver dispatches through the real pipeline
  // (Avatar in-world; Login in the pre-world char-gen/roster phase).
  // The Avatar-only branches below narrow with `PlayerApi.isAvatarStuff`,
  // which reads the durable `/platform/agent/Avatar/` template-path prefix rather
  // than the backing class (which can change across HMR cycles).
  if (!holder || !MixinApi.isCommandGiver(holder)) {
    backend.sendMessageToSocket(socketId, {
      type: 'error',
      payload: { message: 'No active character' },
    });
    return;
  }

  // ⭐ From the reboot's zero a command is answered with the closing line
  // and not run: the world is closed and saving.
  const zero = AppApi.scheduledReboot()?.zero ?? null;
  if (zero !== null) {
    await refuseOnConnection(ctx, new Refusal('reboot-now', { estimate: zero.estimate }));
    return;
  }

  const rawPayload = message.payload as {
    text: string;
    fields?: Record<string, unknown>;
    barId?: string;
    ref?: unknown;
  };
  // A typed line has a length; a longer text (a post's body) comes in `fields`.
  if (typeof rawPayload?.text === 'string' && rawPayload.text.length > COMMAND_MAX_CHARS) {
    backend.sendMessageToSocket(socketId, { type: 'error', payload: { message: 'That line is too long' } });
    return;
  }
  const commandText = rawPayload.text?.trim();
  const bodyFields =
    rawPayload.fields && typeof rawPayload.fields === 'object'
      ? rawPayload.fields
      : undefined;
  // Which command bar this came from — drives the per-bar input-mode
  // prepend. Affordance clicks (and legacy / programmatic submissions)
  // omit it; an absent barId means "un-moded — never prepend" (preview
  // equals send), distinct from a real bar like `'main'`.
  const barId =
    typeof rawPayload.barId === 'string' ? rawPayload.barId : undefined;
  // ⭐ The sender's own correlation token, echoed on this command's
  // dispatch-response (forums D20): a composer reads ITS outcome by it.
  const clientRef =
    typeof rawPayload.ref === 'string' && /^[\w-]{1,64}$/.test(rawPayload.ref) ? rawPayload.ref : undefined;
  if (!commandText) {
    // Empty line: Avatar gets a bare prompt-refresh envelope (MUD-style
    // "press Enter"). For a Login (char-gen/roster) there's nothing to
    // refresh — ignore.
    if (PlayerApi.isAvatarStuff(holder)) {
      const refresh = PromptApi.renderPromptRefresh(holder);
      const template: EnvelopeTemplate = {
        type: 'dispatch-response',
        dispatchId: SecurityApi.uuid(),
        outcome: { status: 'ok', notes: [refresh] },
      };
      application.sendEnvelopeToInteractive(interactive, template);
    }
    return;
  }

  // The placeless guard is Avatar-only — a Login is intentionally
  // locationless.
  if (PlayerApi.isAvatarStuff(holder) && !holder.getContainer()) {
    backend.sendMessageToSocket(socketId, {
      type: 'error',
      payload: { message: 'Avatar has no location' },
    });
    return;
  }

  const giver = holder as Stuff & CommandGiver;

  // ⭐ A token connection (the MCP build, D6): admitted again for `run` on
  // every command — a token revoked or expired since, or a ban since, is
  // refused here and the connection closed (a token lacking `run` stays
  // open: it may only have signed in to read) — then held to its extent
  // by where its body STANDS: a body outside it runs nothing (D5's title
  // narrowing holds the acts themselves). The command is rooted with the
  // token's mark, so every gate below knows how the line arrived.
  let agent: AgentMark | null = null;
  let admitted: AccessToken | null = null;
  if (interactive.getGrant() !== null) {
    const readmitted = await readmitToRun(ctx);
    if (!readmitted.ok) return;
    admitted = readmitted.token;
  }
  if (admitted !== null) {
    const extent = admitted.getExtent();
    // (An extent of `/` reaches everything — `AccessToken.covers`.)
    if (extent !== null && extent !== '/' && !giver.standsWithin(extent)) {
      await refuseOnConnection(ctx, new Refusal('token-extent', { extent }));
      return;
    }
    agent = admitted.toMark();
  }

  // executeCommand's outcome rides the dispatch-response envelope (fired
  // through the Sensor pipeline). Authored-content controller throws are
  // absorbed *inside* executeCommand into `controller-error` notes (the
  // giver's real-error surface) + a diagnostics row; anything that still
  // escapes to here is a residual framework error. The guard records it
  // and absorbs (policy 'absorb') — retiring the old generic
  // "Command execution failed" socket frame; the note is the feedback.
  await ExecutionContextApi.runRootGuarded(
    giver,
    'executeCommand',
    () => {
      // Sandbox taint: the command root is planted before the giver is
      // known, so the holder's stamped circle scope is established here
      // (set-once) — a wire body's commands run circle-scoped, a field
      // avatar's stay unscoped, with one stamped-field read either way.
      const circleScope = giver.getCircleScope();
      if (circleScope !== null) {
        ExecutionContextApi.establishCircleScope(circleScope);
      }
      return giver.executeCommand(commandText, {
        interactive,
        bodyFields,
        barId,
        ...(clientRef !== undefined ? { clientRef } : {}),
      });
    },
    'absorb', { acting: agent !== null ? { actor: giver, agent } : { actor: giver } }
  );
};

/**
 * Answer a command a token connection may not run (the MCP build, D6) —
 * the refusal's row's line, to THIS connection only (it is about the
 * token, not something the body did), then the dispatch-response with
 * the `refused` note, so the caller's command resolves as any refused
 * command does.
 */
/**
 * ⭐ A token connection's line — a command, or the answer to a question a
 * command asked — is admitted again for `run` (the MCP build, D6): a token
 * revoked or expired since, or a ban since, is refused and the connection
 * closed (a token lacking `run` stays open: it may only have signed in to
 * read). A browser's connection passes with no token. `ok: false` when it
 * was refused — already told on the connection.
 */
export async function readmitToRun(
  ctx: HandlerContext,
): Promise<{ ok: true; token: AccessToken | null } | { ok: false }> {
  const grant = ctx.interactive.getGrant();
  if (grant === null) return { ok: true, token: null };
  try {
    return { ok: true, token: await Backend.readmitAccessToken(grant, 'run') };
  } catch (err) {
    if (!(err instanceof Refusal)) throw err;
    await refuseOnConnection(ctx, err);
    if (!err.reason.startsWith('token-scope-')) ctx.application.closeInteractive(ctx.interactive);
    return { ok: false };
  }
}

async function refuseOnConnection(ctx: HandlerContext, refusal: Refusal): Promise<void> {
  const worded = await CommandApi.wordReason(refusal.reason, refusal.facts);
  if (worded !== null) {
    ctx.application.sendMessageToInteractive(ctx.interactive, {
      id: SecurityApi.uuid(),
      topic: worded.topic,
      body: worded.line.toString(),
      meta: { timestamp: Date.now() },
    });
  }
  const facts: Record<string, string | number> = {};
  for (const [name, value] of Object.entries(refusal.facts)) {
    if (typeof value === 'string' || typeof value === 'number') facts[name] = value;
  }
  ctx.application.sendEnvelopeToInteractive(ctx.interactive, {
    type: 'dispatch-response',
    dispatchId: SecurityApi.uuid(),
    outcome: {
      status: 'declined',
      notes: [
        { kind: 'refused', reason: refusal.reason, facts, ...(worded !== null ? { line: worded.line.toString() } : {}) },
      ],
    },
  });
}

export type { InboundClientMessage };

/**
 * ⚠⚠ **The control principal's one verb** (broadcast-ready D11).
 *
 * A `?control=<token>` socket (pblive's Stream Deck) has no Interactive;
 * it may run `rodney …` as the player its token names and NOTHING else —
 * the deliberate second writer the slate named, bounded to one verb. The
 * gate is literal and runs before any parse the dispatcher would do:
 *
 * - the message must be a `command`;
 * - the line must parse to ONE command whose verb is literally `rodney`
 *   (no `source::verb` scope, no emote sigil);
 * - `rodney token` is refused — a control token must not mint tokens;
 * - a streamer alias named `rodney` is refused (no alias expansion may
 *   turn the one verb into another);
 * - the streamer must be ONLINE (their body resident); the command then
 *   runs as them through the ordinary dispatcher, so `requiresProgram`
 *   still gates (and, once instruments carry the verb, only while the
 *   streamer has one — stream arrival D17).
 *
 * ⚠ The verb was `stream` until stream arrival D22; a deck still sending
 * `stream …` is refused `rodney-only` (retype its buttons).
 *
 * Every answer goes back as `control-result` so the deck lights ✓ or ⚠.
 */
export async function handleControlCommand(
  socketId: string,
  playerId: string,
  message: InboundClientMessage,
): Promise<void> {
  const feed = BroadcastFeed.get();
  const payload = (message.payload ?? {}) as { command?: unknown; text?: unknown };
  const raw = typeof payload.command === 'string' ? payload.command : payload.text;
  const text = typeof raw === 'string' ? raw.trim() : '';
  const refuse = (reason: string): void => feed.sendControlResult(socketId, text, false, reason);
  if (message.type !== 'command') return refuse('commands-only');
  if (text === '') return refuse('empty');
  let verb: string;
  let sub: string | null = null;
  try {
    const pipeline = CommandLineApi.parsePipeline(text);
    const only = pipeline.commands.length === 1 ? pipeline.commands[0] : undefined;
    if (!only || only.emotePrefixed || only.scope) return refuse('rodney-only');
    verb = only.verb;
    const second = only.rawTokens[1];
    sub = second && second.kind === 'word' ? second.value.toLowerCase() : null;
  } catch {
    return refuse('unparseable');
  }
  if (verb !== 'rodney') return refuse('rodney-only');
  if (sub === 'token') return refuse('no-token-minting');
  const avatar = PlayerApi.findAvatarByPlayerId(playerId);
  if (!avatar) return refuse('streamer-offline');
  if (MixinApi.isAlias(avatar) && avatar.getAlias('rodney')) return refuse('alias-shadows-rodney');
  let status: string | null = null;
  // Rooted AT the streamer, like the socket path: the token's player is the
  // one acting (call-security pass D8 — their own act, never compelled).
  await ExecutionContextApi.runRoot(avatar, 'executeCommand', () =>
    avatar.executeCommand(text, {
      onOutcome: (s) => {
        status = s;
      },
    }), { acting: { actor: avatar } },
  );
  if (status === null) return refuse('no-outcome');
  feed.sendControlResult(socketId, text, status === 'ok', status === 'ok' ? undefined : status);
}
