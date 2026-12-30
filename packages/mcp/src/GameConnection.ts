/**
 * The game connection — one socket, the envelopes a command produces, the
 * lines a body perceives. The client half of the wire harness's `Session`
 * (moved here by the MCP build): the program's `run` rides it, and the
 * harness's `Session` extends it — a test depends on the program, never the
 * reverse.
 *
 * ⭐⭐ **Everything waits on a frame, never on a clock.** Every dispatch
 * emits exactly one `dispatch-response` envelope — including an async
 * command's detached body, which emits the same single envelope late from
 * its `finally` — so "send, then await the next dispatch-response" is an
 * exact completion signal. Correlation is by ORDER: the server takes no
 * id from the client.
 *
 * Two channels: the ENVELOPE (did the act succeed, and if not, which note
 * kind and which reason) and the PROSE (the rendered lines, MML stripped),
 * which is a second, slower channel — a line can land after the envelope
 * that reports the outcome, so a prose read settles the socket first.
 *
 * A subclass extends it through three hooks: {@link intercept} (route a
 * frame to a channel of its own before this class reads it),
 * {@link onCommandStart} (drop what it captured for the last command) and
 * {@link onProseRead} (count a prose read).
 */

import WebSocket from 'ws';
import type { DispatchResponseEnvelope, Note, PromptEnvelope } from '@saxonberg/types';

/** How long any single frame may take to arrive before we call it lost. */
const FRAME_TIMEOUT_MS = Number(process.env.WIRE_FRAME_TIMEOUT ?? 30_000);
/**
 * How long a prose read waits for the socket to fall quiet, and the cap on
 * that wait. A world under load (a boot-heavy heap, a GC pause between a
 * command's envelope and its scene) can land a command's prose seconds
 * after its envelope; a run that expects that raises these.
 */
const SETTLE_QUIET_MS = Number(process.env.WIRE_SETTLE_QUIET ?? 200);
const SETTLE_CAP_MS = Number(process.env.WIRE_SETTLE_CAP ?? 4_000);

/** What `cmd()` hands back: the envelope, plus the lines it produced. */
export interface CommandResult {
  /** The dispatch's own outcome — the assertion surface for outcomes. */
  status: DispatchResponseEnvelope['outcome']['status'];
  /** Every note but the ubiquitous `prompt-refresh`. */
  notes: Note[];
  /** The command as typed, for failure messages. */
  text: string;
  /**
   * The prose the frames carried, MML stripped.
   *
   * ⚠⚠ **`await` it, and await it before the next command.** Unlike the
   * envelope, prose is not done when the dispatch is: scenes reach the
   * socket independently, so a line can land *after* the
   * dispatch-response that reports the outcome. This settles the socket
   * first — see {@link GameConnection.cmd}'s note — which is why it is
   * async where everything else on this object is a plain value.
   *
   * ⚠ Reading it is a prose read and is COUNTED. Reach for `notes` or
   * `query()` first.
   */
  said(): Promise<string>;
}

interface Pending<T> {
  resolve: (value: T) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout> | null;
}

/** A parsed frame off the socket — an envelope or a message frame. */
export type AnyFrame = {
  type?: unknown;
  topic?: unknown;
  body?: unknown;
  tags?: unknown;
  payload?: unknown;
  queryId?: unknown;
  subscriptionId?: unknown;
  engagementId?: unknown;
  promptId?: unknown;
  outcome?: unknown;
  result?: unknown;
  reason?: unknown;
  detail?: unknown;
};

/**
 * A socket the game refused at its door — the upgrade answered with an HTTP
 * status (401: the token was not admitted) and a JSON body
 * (`{ error, reason, message }`).
 */
export class ConnectRefused extends Error {
  constructor(
    readonly status: number,
    readonly body: { error?: string; reason?: string; message?: string }
  ) {
    super(`the game refused the connection (${status})${body.message ? `: ${body.message}` : ''}`);
  }
}

/**
 * One socket message can carry several concatenated JSON objects, so
 * parse greedily rather than assuming one frame per message. (Kept from
 * `drive-cooking.ts`, where the assumption cost a debugging round.)
 */
function splitFrames(raw: string): AnyFrame[] {
  const out: AnyFrame[] = [];
  let depth = 0;
  let start = -1;
  let inStr = false;
  let esc = false;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i]!;
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === '{') {
      if (depth === 0) start = i;
      depth++;
    } else if (c === '}') {
      depth--;
      if (depth === 0 && start >= 0) {
        try {
          out.push(JSON.parse(raw.slice(start, i + 1)) as AnyFrame);
        } catch {
          /* not a frame */
        }
        start = -1;
      }
    }
  }
  return out;
}

/**
 * Strip MML tags so a prose read sees what the player sees.
 *
 * ⚠ A tag becomes a SPACE, not nothing. Deleting it outright welds the
 * text on either side into one word: `<b>expert</b><i>business-admin</i>`
 * renders as `expertbusiness-admin`, and `\bexpert\b` then does not
 * match. That cost a real diagnosis — a competence sweep counted one
 * band where the world had answered with two — and it is the kind of
 * bug that makes a test wrong in the safe-looking direction.
 */
export const plain = (s: string): string =>
  s
    .replace(/<[^>]*>/g, ' ')
    .replace(/\\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ');

/** The connection's only sleep, used where a frame cannot be awaited. */
function pause(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class GameConnection {
  protected ws!: WebSocket;
  protected readonly proseFrames: string[] = [];

  /**
   * The commands in flight, oldest first — correlation is by ORDER (D2).
   * `cmd()` keeps it to one; {@link dispatch} may queue more (a command
   * typed while an act still runs).
   */
  protected readonly pendingDispatches: Pending<DispatchResponseEnvelope>[] = [];
  protected readonly prompts: PromptEnvelope[] = [];
  protected readonly promptWaiters: (() => void)[] = [];
  /** Anyone waiting for the next frame of any kind ({@link nextFrame}). */
  private readonly frameWaiters: (() => void)[] = [];

  protected closed = false;
  /** When the socket last carried anything — the prose channel's clock. */
  protected lastFrameAt = 0;
  /** Snapshot the in-flight command's prose before the buffer is drained. */
  protected captureLast: (() => void) | null = null;

  /** The last connection frame (`session.link`) this connection received. */
  protected established: Record<string, unknown> | null = null;
  private readonly welcomeWaiters: (() => void)[] = [];

  /** The handle this connection logged in as — for failure messages. */
  public handle = '';

  /**
   * ⭐ Open a socket at `url` with `headers` (an access token's
   * `Authorization: Bearer …`) and wait for its body's welcome.
   *
   * A command sent before the body's `session.link` frame waits for the
   * body and then runs. This still resolves only once that frame has come,
   * so that the arrival's own lines (the welcome, the room) can settle and
   * be dropped before the first command's answer. A refusal at the
   * door rejects with {@link ConnectRefused}. If the socket closes, every
   * command in flight is rejected rather than left waiting.
   */
  static async connect(
    url: string,
    headers: Record<string, string>,
    timeoutMs = FRAME_TIMEOUT_MS
  ): Promise<GameConnection> {
    const ws = new WebSocket(url.replace(/^http/, 'ws'), { headers });
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`the game did not answer at ${url}`)),
        timeoutMs
      );
      ws.once('open', () => {
        clearTimeout(timer);
        resolve();
      });
      ws.once('unexpected-response', (_req, res) => {
        clearTimeout(timer);
        let raw = '';
        res.on('data', (chunk: Buffer) => (raw += String(chunk)));
        res.on('end', () => {
          let body: ConnectRefused['body'] = {};
          try {
            body = JSON.parse(raw) as ConnectRefused['body'];
          } catch {
            /* no body */
          }
          reject(new ConnectRefused(res.statusCode ?? 0, body));
        });
      });
      ws.once('error', (err) => {
        clearTimeout(timer);
        reject(err instanceof Error ? err : new Error(String(err)));
      });
    });
    const c = GameConnection.attach(ws);
    ws.on('close', () => c.failPending('the connection closed'));
    await c.awaitWelcome(timeoutMs);
    await c.settle(400, timeoutMs);
    c.proseFrames.length = 0;
    return c;
  }

  /** A connection over a socket already open — what {@link connect} wraps, and a test's fake. */
  static attach(ws: WebSocket): GameConnection {
    const c = new GameConnection();
    c.ws = ws;
    ws.on('message', (data) => c.receive(String(data)));
    return c;
  }

  /** Wait for the body's welcome (`session.link`). */
  async awaitWelcome(timeoutMs = FRAME_TIMEOUT_MS): Promise<void> {
    if (this.established) return;
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error('the game never welcomed the connection')),
        timeoutMs
      );
      this.welcomeWaiters.push(() => {
        clearTimeout(timer);
        resolve();
      });
    });
  }

  /** Wait for the socket to fall quiet, so a probe reads its own answer. */
  protected async settle(quietMs = 400, capMs = 15_000): Promise<void> {
    const deadline = Date.now() + capMs;
    for (;;) {
      const since = Date.now() - this.lastFrameAt;
      if (this.lastFrameAt > 0 && since >= quietMs) return;
      if (Date.now() > deadline) return;
      await pause(Math.max(50, quietMs - since));
    }
  }

  /**
   * ⭐ A subclass's own channels: called first for every frame. Return true
   * when the frame is handled and this class should not read it.
   */
  protected intercept(_frame: AnyFrame): boolean {
    return false;
  }

  /** ⭐ A command is about to be sent by `cmd()` — drop what was captured for the last one. */
  protected onCommandStart(): void {}

  /** ⭐ A prose read (`said()`) — the wire harness counts them. */
  protected onProseRead(): void {}

  /** Route one socket message into the channel that is waiting for it. */
  protected receive(raw: string): void {
    this.lastFrameAt = Date.now();
    for (const frame of splitFrames(raw)) {
      if (this.intercept(frame)) continue;
      const type = typeof frame.type === 'string' ? frame.type : null;
      if (type === 'dispatch-response') {
        // ⚠ A FORCED command's envelope is not the answer to anything
        // this connection sent. The auto-`sense` on arrival fires its own
        // dispatch-response INSIDE `run`'s, before `run`'s own — so
        // correlating by order alone read the sense's `[]` as the run's
        // outcome and handed `run`'s real envelope (with its
        // `pace-broken` note) to the NEXT command. Found by the
        // nutrition-and-fitness drive; the server stamps `forced: true`
        // on those envelopes and this skips them.
        if ((frame as { forced?: boolean }).forced === true) continue;
        const p = this.pendingDispatches.shift();
        if (p) {
          if (p.timer) clearTimeout(p.timer);
          p.resolve(frame as unknown as DispatchResponseEnvelope);
        }
        continue;
      }
      if (type === 'prompt') {
        this.prompts.push(frame as unknown as PromptEnvelope);
        this.drain(this.promptWaiters);
        continue;
      }
      if (type !== null) continue;

      // A message frame. `shell.diagnostic` is the command ECHO — a
      // drive that greps the raw stream matches its own input and reads
      // as green. Drop only that; `shell.error` and `shell.result` are
      // prose the player reads. ⭐ A `fatal` log line (the world reboots)
      // is on that topic too, and is for whoever is connected.
      const topic = typeof frame.topic === 'string' ? frame.topic : '';
      if (topic === 'session.link') {
        // ⭐ Kept whole: the connection payload carries the client-state
        // snapshot the first render reads (your settings, the navigation
        // card's memory).
        this.established = frame as Record<string, unknown>;
        this.drain(this.welcomeWaiters);
      }
      if (topic === 'shell.diagnostic' && !(Array.isArray(frame.tags) && frame.tags.includes('level:fatal'))) continue;
      if (typeof frame.body === 'string') this.proseFrames.push(frame.body);
    }
    this.drain(this.frameWaiters);
  }

  protected drain(waiters: (() => void)[]): void {
    const pending = waiters.splice(0, waiters.length);
    for (const w of pending) w();
  }

  /** Reject every command in flight (the socket is gone). */
  private failPending(why: string): void {
    for (const p of this.pendingDispatches.splice(0)) {
      if (p.timer) clearTimeout(p.timer);
      p.reject(new Error(why));
    }
    this.drain(this.frameWaiters);
  }

  /**
   * Send a command and resolve with its dispatch-response — the raw half of
   * {@link cmd}, with no prose and no one-in-flight rule: a command sent
   * while another is still running queues behind it, and envelopes resolve
   * in the order the commands were sent. No `timeoutMs` → it waits as long
   * as the act takes.
   */
  dispatch(text: string, timeoutMs?: number): Promise<DispatchResponseEnvelope> {
    return new Promise<DispatchResponseEnvelope>((resolve, reject) => {
      const entry: Pending<DispatchResponseEnvelope> = { resolve, reject, timer: null };
      if (timeoutMs !== undefined) {
        entry.timer = setTimeout(() => {
          const at = this.pendingDispatches.indexOf(entry);
          if (at >= 0) this.pendingDispatches.splice(at, 1);
          reject(new Error(this.unansweredWhy(text, timeoutMs)));
        }, timeoutMs);
      }
      this.pendingDispatches.push(entry);
      this.ws.send(JSON.stringify({ type: 'command', payload: { text } }));
    });
  }

  /** Why a command's envelope never came — a prompt waiting, or nothing. */
  private unansweredWhy(text: string, timeoutMs: number): string {
    // ⚠⚠ **An unanswered PROMPT is not a hang, and saying so is
    // worth the six lines.** A prompt arrives on its own frame and
    // lands in `this.prompts`; a pending dispatch is only ever
    // resolved by a dispatch-response, so a command that asked the
    // player a question waits out the full timeout and reports
    // "no dispatch-response" — indistinguishable from a wedged
    // server.
    //
    // It cost the base-class narrowing drive five rounds. `feel
    // rations` answered in 887 ms on a street and never answered
    // in the general store, which stocks `rations` at `par: 5` —
    // so the binder found six and asked which. The drive went
    // looking for a thermal defect that was never there.
    const pending = this.prompts[this.prompts.length - 1];
    return pending
      ? `wire: '${text}' raised a PROMPT and is waiting for an ` +
          `answer, not hanging (session '${this.handle}'). The ` +
          `prompt was: ${JSON.stringify(
            (pending as unknown as { payload?: unknown }).payload ?? pending
          ).slice(0, 400)}\n` +
          `    Answer it with awaitPrompt()/answerPrompt(), or make the ` +
          `target unambiguous — an MQL seed like 'me:i:<keyword>' ` +
          `binds to what you are carrying and nothing else.`
      : `wire: no dispatch-response for '${text}' within ` +
          `${timeoutMs}ms (session '${this.handle}')` +
          // A line that is shut answers nothing, whatever the world does.
          (this.isOpen() ? '' : ' — its connection is CLOSED');
  }

  /**
   * Type a command and await its dispatch-response.
   *
   * One command in flight per connection: the prose buffer is drained
   * before the send, so the frames this returns are this command's.
   *
   * ⚠⚠⚠ **The envelope ends the DISPATCH, not the OUTPUT — and this cost
   * a long diagnosis twice.** `emitDispatchResponse` fires when the
   * command finishes, but a controller's scenes travel to the socket on
   * their own, so a line can arrive after the envelope that reports the
   * outcome. Read the buffer the instant the envelope lands and you get
   * the PREVIOUS command's tail: `fulfill` answered "you drop
   * something", `read board` answered with a movement line, and `bank`
   * answered nothing at all. It looked exactly like an off-by-one in
   * the correlation — it is not; correlation is exact. Prose is simply
   * a second, slower channel.
   *
   * So outcomes stay clock-free (the envelope is exact, and every
   * `expectOk` / `expectNote` uses it) and only `said()` pays a bounded
   * settle. A test that asserts structurally pays nothing at all, which
   * is one more reason to prefer `notes` and `query()`.
   *
   * @param opts.timeoutMs how long to wait for the dispatch-response
   *   (default `WIRE_FRAME_TIMEOUT`, 30 s). The bench passes its own: on a
   *   loaded box a slow answer is a measurement, not a hang.
   */
  async cmd(text: string, opts: { timeoutMs?: number } = {}): Promise<CommandResult> {
    if (this.pendingDispatches.length > 0) {
      throw new Error(
        `wire: '${text}' was sent while another command is still in ` +
          `flight on session '${this.handle}'. Correlation is by ORDER, ` +
          `so one command per session at a time — await the previous ` +
          `cmd() first, or open a second session.`
      );
    }
    this.captureLast?.();
    this.captureLast = null;
    this.proseFrames.length = 0;
    this.onCommandStart();
    const envelope = await this.dispatch(text, opts.timeoutMs ?? FRAME_TIMEOUT_MS);
    let snapshot: string[] | null = null;
    const capture = (): void => {
      if (snapshot === null) snapshot = this.proseFrames.slice();
    };
    // If the next command starts before anyone reads this one's prose,
    // take what there is rather than losing it to the buffer drain.
    this.captureLast = capture;

    return {
      status: envelope.outcome.status,
      notes: envelope.outcome.notes.filter((n) => n.kind !== 'prompt-refresh'),
      text,
      said: async () => {
        this.onProseRead();
        if (snapshot === null) {
          await this.settle(SETTLE_QUIET_MS, SETTLE_CAP_MS);
          capture();
        }
        return plain((snapshot ?? []).join('\n'));
      },
    };
  }

  /** The prompt the world is waiting on, if any has arrived. */
  async awaitPrompt(timeoutMs = FRAME_TIMEOUT_MS): Promise<PromptEnvelope> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const next = this.prompts.shift();
      if (next) return next;
      if (Date.now() > deadline) {
        throw new Error(`wire: no prompt arrived within ${timeoutMs}ms`);
      }
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 250);
        this.promptWaiters.push(() => {
          clearTimeout(timer);
          resolve();
        });
      });
    }
  }

  /** Cancel an open prompt the way the client's dismiss would (`prompt-cancel`). */
  cancelPrompt(promptId: string): void {
    this.ws.send(JSON.stringify({ type: 'prompt-cancel', payload: { promptId } }));
  }

  /**
   * ⭐ Send a command whose honest answer may be a QUESTION. If the world
   * asks (a prompt arrives before the response), the prompt is cancelled —
   * the command then answers — and both come back: a prompt is proof the
   * verb was understood, which is what a step asking "does this word exist"
   * wants. Without a prompt it is exactly {@link cmd}.
   */
  async cmdOrPrompt(text: string, waitMs = 8_000): Promise<{ result: CommandResult; prompt: PromptEnvelope | null }> {
    const before = this.prompts.length;
    const pending = this.cmd(text);
    const settled = pending.then(
      () => true,
      () => true,
    );
    const deadline = Date.now() + waitMs;
    while (Date.now() < deadline) {
      if (this.prompts.length > before) {
        const prompt = this.prompts.splice(before, 1)[0]!;
        this.cancelPrompt(prompt.promptId);
        return { result: await pending, prompt };
      }
      if (await Promise.race([settled, new Promise<false>((r) => setTimeout(() => r(false), 200))])) break;
    }
    return { result: await pending, prompt: null };
  }

  /** Answer an open prompt the way the client's control would. */
  answerPrompt(promptId: string, response: unknown): void {
    this.ws.send(
      JSON.stringify({
        type: 'prompt-response',
        payload: { promptId, response },
      })
    );
  }

  /** The oldest prompt that has arrived and nobody has taken, without waiting. */
  takePrompt(): PromptEnvelope | undefined {
    return this.prompts.shift();
  }

  /**
   * Every line the world sent since the last take, as plain text lines,
   * and drop them — the program's prose read: it sends no command first,
   * so nothing a long act said after its answer was cut short is lost.
   */
  takeProse(): string[] {
    this.captureLast = null;
    // ⭐ The entities a client's renderer decodes (`Mml.text` escapes a
    // quote), decoded once and `&amp;` last — an agent reads `"laptop"`,
    // never `&quot;laptop&quot;`. `plain` itself keeps them: the wire
    // drives assert the escaped form.
    const entities: Record<string, string> = { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' };
    const lines = plain(this.proseFrames.join('\n'))
      .replace(/&(lt|gt|quot|apos|amp);/g, (_m, name: string) => entities[name] ?? _m)
      .split('\n')
      .map((l) => l.trimEnd())
      .filter((l) => l.trim() !== '');
    this.proseFrames.length = 0;
    return lines;
  }

  /** Wait for the socket to fall quiet (bounded) — before a prose read. */
  async quiet(quietMs = SETTLE_QUIET_MS, capMs = SETTLE_CAP_MS): Promise<void> {
    await this.settle(quietMs, capMs);
  }

  /** Resolve on the next frame of any kind, or after `ms`, whichever is first. */
  nextFrame(ms: number): Promise<void> {
    return new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, ms);
      this.frameWaiters.push(() => {
        clearTimeout(timer);
        resolve();
      });
    });
  }

  /** Still connected — `close()` has not been called and the socket is open. */
  isOpen(): boolean {
    return !this.closed && this.ws.readyState === WebSocket.OPEN;
  }

  /**
   * Sign out: the client's deliberate leave (close code `4000`). The body is
   * saved and leaves the world, and the next login materializes it from what
   * was saved (controllers-are-io D30). ⭐ This is what a finished test means.
   */
  close(): void {
    this.closeSocket(4000);
  }

  /**
   * ⚠ Lose the connection without signing out: the body stays where it stands,
   * linkdead, and a new socket reconnects to it. Only for a test about exactly
   * that, because each one leaves a body in the world for the rest of the run.
   */
  drop(): void {
    this.closeSocket(1000);
  }

  protected closeSocket(code: number): void {
    if (this.closed) return;
    this.closed = true;
    this.ws.close(code);
  }
}
