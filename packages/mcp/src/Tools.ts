/**
 * The six tools (D11; `illustrate`, images D15) and the character they act through.
 *
 * ⚖ *You must be logged in to do anything* (owner, 2026-12-13): the program
 * opens its game connection when it starts — the token's sign-in, the
 * character arriving as at any login — and every tool acts through that
 * character: `tree`, `read`, `write` and `diagnostics` over the CMS's web
 * API (the game resolves the token's own loaded character, D3), `run` over
 * the connection itself. A connection lost mid-session (a world restart, a
 * revocation) is reopened once, on the next tool call; a reopen the game
 * refuses is that call's answer.
 *
 * D15 — `run`, a question and a long act (G6):
 *
 * - **A question.** A prompt that arrives before the command's answer
 *   returns the lines so far and the question's text; the NEXT `run` is sent
 *   as the prompt's answer (`prompt-response`), not as a command — what
 *   typing at an open prompt does.
 * - **A long act.** `run` waits at most {@link AgentOptions.capMs} (60 real
 *   seconds) for the answer, then returns the lines so far and *Still
 *   running.*; what arrives afterwards (the rest of the lines, the late
 *   answer's refusal) leads the next `run`'s answer. A `run` sent while an
 *   act still runs is sent as typed, and the game answers it as it would a
 *   person typing mid-act.
 */

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import type { DispatchResponseEnvelope, DiagnosticDoc, PromptEnvelope } from '@saxonberg/types';
import { ConnectRefused, type GameConnection } from './GameConnection';
import { Prose } from './Prose';
import { ILLUSTRATE_ACTIONS, Rest, RestRefused, TREES, type CommissionAsk, type IllustrateAction, type Tree } from './Rest';

/** What a tool answers: its lines, and whether the act did not go through. */
export interface ToolAnswer {
  text: string;
  isError: boolean;
}

export interface AgentOptions {
  rest: Rest;
  /** Open the game connection (the token's sign-in). */
  open: () => Promise<GameConnection>;
  /** How long `run` waits for an answer before *Still running.* (D15: 60 s). */
  capMs?: number;
  /** How long the socket must be quiet before a `run`'s lines are read, and the cap on that wait. */
  quietMs?: number;
  quietCapMs?: number;
}

/** One command sent: its answer, once it has come. */
interface Act {
  settled: boolean;
  envelope: DispatchResponseEnvelope | null;
  /** The answer comes after its `run` returned — it leads the next one. */
  detached: boolean;
}

/** What the `illustrate` tool is asked: the action, and the arguments it reads. */
export interface IllustrateAsk extends CommissionAsk {
  action: IllustrateAction;
  path?: string;
  draft?: number;
  since?: string;
}

/** A refusal the program words, from an answer that came late. */
interface LateRefusal {
  line: string;
  fragment: string;
}

const answer = (lines: string[], isError = false): ToolAnswer => ({ text: lines.join('\n'), isError });

/** The character the tools act through, and the state `run` carries between calls. */
export class Agent {
  private conn: GameConnection | null = null;
  private readonly capMs: number;
  private readonly quietMs: number;
  private readonly quietCapMs: number;
  /** The question the game is waiting on — the next `run` answers it. */
  private asking: { prompt: PromptEnvelope; act: Act } | null = null;
  /** Refusals that came after their `run` returned. */
  private late: LateRefusal[] = [];
  /** `run`s go one at a time: each reads the lines since the last. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly opts: AgentOptions) {
    this.capMs = opts.capMs ?? 60_000;
    this.quietMs = opts.quietMs ?? 200;
    this.quietCapMs = opts.quietCapMs ?? 4_000;
  }

  /** Sign the character in. Throws what the game said ({@link ConnectRefused}) or why it could not be reached. */
  async start(): Promise<void> {
    this.conn = await this.opts.open();
  }

  /** The line a refused start (or reopen) says. */
  static refusalOf(err: unknown): string {
    if (err instanceof ConnectRefused) return Prose.restError('read', 401, err.body);
    return Prose.line(Prose.REFUSED, (err as Error).message);
  }

  /** Sign the character out (a deliberate leave). */
  close(): void {
    this.conn?.close();
    this.conn = null;
  }

  /**
   * The connection, reopened once if it was lost — or the line saying why
   * the game would not take it back.
   */
  private async ensure(): Promise<string | null> {
    if (this.conn?.isOpen()) return null;
    this.asking = null;
    this.late = [];
    try {
      this.conn = await this.opts.open();
      return null;
    } catch (err) {
      this.conn = null;
      return Agent.refusalOf(err);
    }
  }

  async tree(tree: Tree, path: string): Promise<ToolAnswer> {
    return this.rest('read', async () => {
      const listing = await this.opts.rest.tree(tree, path);
      if (listing.entries.length === 0) return answer(['(empty)']);
      return answer(
        listing.entries.map((e) =>
          `${e.name}${e.kind === 'folder' ? '/' : ''}${e.version === undefined ? '' : `  (version ${e.version})`}`
        )
      );
    });
  }

  async read(tree: Tree, path: string): Promise<ToolAnswer> {
    return this.rest('read', async () => {
      const file = await this.opts.rest.read(tree, path);
      return answer([`Version ${file.version}.`, '', file.body]);
    });
  }

  async write(tree: Tree, path: string, content: string, version: string, kind?: string): Promise<ToolAnswer> {
    return this.rest('write', async () =>
      answer([Prose.saved(await this.opts.rest.write(tree, path, content, version, kind))])
    );
  }

  async diagnostics(path?: string): Promise<ToolAnswer> {
    return this.rest('read', async () => {
      const rows = await this.opts.rest.diagnostics(path);
      if (rows.length === 0) return answer(['No diagnostics.']);
      return answer(rows.map(Agent.diagnosticLine));
    });
  }

  /**
   * `illustrate` (images D15) — over the game's six routes, never `run`: a
   * token needs `run` to send a command, so an `illustrate`-only token
   * commissions here. The game's lines are said as it said them; who may
   * commission is the game's to ask, at the act.
   */
  async illustrate(ask: IllustrateAsk): Promise<ToolAnswer> {
    const lost = await this.ensure();
    if (lost !== null) return answer([lost], true);
    const rest = this.opts.rest;
    const path = ask.path ?? '';
    try {
      switch (ask.action) {
        case 'commission': {
          const commission: CommissionAsk = {};
          if (ask.pen !== undefined) commission.pen = ask.pen;
          if (ask.count !== undefined) commission.count = ask.count;
          if (ask.statement !== undefined) commission.statement = ask.statement;
          return answer((await rest.commission(path, commission)).lines);
        }
        case 'approve':
          return answer((await rest.approve(path, ask.draft ?? Number.NaN)).lines);
        case 'label':
          return answer((await rest.label(path)).lines);
        case 'pens':
          return answer((await rest.pens()).lines);
        case 'spend':
          return answer((await rest.spend(ask.since)).lines);
        case 'set':
          return answer((await rest.set(path)).lines);
      }
    } catch (err) {
      if (err instanceof RestRefused) return answer([Prose.illustrateError(err.status, err.body)], true);
      return answer([Prose.line(Prose.REFUSED, (err as Error).message)], true);
    }
  }

  /** One diagnostic as the CMS's pane shows it: severity, where, what. */
  private static diagnosticLine(d: DiagnosticDoc): string {
    const where = d.path ? `${d.path}${d.line != null ? `:${d.line}` : ''}` : '';
    return [d.severity, where, d.message].filter((s) => s !== '').join('  ');
  }

  /** A REST tool: through a live character, its refusals worded. */
  private async rest(op: 'read' | 'write', call: () => Promise<ToolAnswer>): Promise<ToolAnswer> {
    const lost = await this.ensure();
    if (lost !== null) return answer([lost], true);
    try {
      return await call();
    } catch (err) {
      if (err instanceof RestRefused) return answer([Prose.restError(op, err.status, err.body)], true);
      return answer([Prose.line(op === 'write' ? Prose.NOT_SAVED : Prose.REFUSED, (err as Error).message)], true);
    }
  }

  /** `run <command>` — one at a time. */
  run(command: string): Promise<ToolAnswer> {
    const next = this.queue.then(() => this.runOne(command));
    this.queue = next.catch(() => undefined);
    return next;
  }

  private async runOne(command: string): Promise<ToolAnswer> {
    const lost = await this.ensure();
    if (lost !== null) return answer([lost], true);
    const conn = this.conn!;

    let act: Act;
    if (this.asking !== null && !this.asking.act.settled) {
      // ⭐ The game asked; this line is the answer, the same as typing it.
      act = this.asking.act;
      act.detached = false;
      conn.answerPrompt(this.asking.prompt.promptId, Prose.answerTo(this.asking.prompt, command));
    } else {
      act = this.track(conn.dispatch(command));
    }
    this.asking = null;

    const how = await this.wait(conn, act);
    const lines = conn.takeProse();
    const late = this.late;
    this.late = [];
    for (const r of late) Agent.replace(lines, r);

    if (how === 'closed') {
      const why = await this.ensure();
      if (why !== null) lines.push(why);
      return answer(lines, true);
    }
    if (how === 'cap') {
      act.detached = true;
      lines.push(Prose.STILL_RUNNING);
      return answer(lines);
    }
    if (how !== 'done') {
      act.detached = true;
      this.asking = { prompt: how, act };
      lines.push(Prose.question(how));
      return answer(lines);
    }
    await conn.quiet(this.quietMs, this.quietCapMs);
    lines.push(...conn.takeProse());
    const envelope = act.envelope!;
    const refusal = Prose.refusedRunOf(envelope.outcome.notes);
    if (refusal !== null) Agent.replace(lines, refusal);
    return answer(lines, refusal !== null || envelope.outcome.status !== 'ok');
  }

  /** The game's own fragment of a refusal the program words, replaced by the prefixed line (appended when the fragment never came). */
  private static replace(lines: string[], refusal: LateRefusal): void {
    const at = lines.findIndex((l) => l.trim() === refusal.fragment);
    if (at >= 0) lines.splice(at, 1);
    lines.push(refusal.line);
  }

  private track(sent: Promise<DispatchResponseEnvelope>): Act {
    const act: Act = { settled: false, envelope: null, detached: false };
    sent.then(
      (envelope) => {
        act.settled = true;
        act.envelope = envelope;
        if (!act.detached) return;
        const refusal = Prose.refusedRunOf(envelope.outcome.notes);
        if (refusal !== null) this.late.push(refusal);
      },
      () => {
        act.settled = true;
      }
    );
    return act;
  }

  /** Until the answer, a question, the cap, or the connection's loss. */
  private async wait(
    conn: GameConnection,
    act: Act
  ): Promise<'done' | 'cap' | 'closed' | NonNullable<ReturnType<GameConnection['takePrompt']>>> {
    const deadline = Date.now() + this.capMs;
    for (;;) {
      if (act.settled) return act.envelope ? 'done' : 'closed';
      // ⚠ A prompt frame that asks nothing — the game's word that a question
      // was answered or withdrawn (`prompt-dismissed`) — is not a question:
      // taken for one, the answer to the real question came back empty and
      // the next `run` read its lines.
      const prompt = conn.takePrompt();
      if (prompt && Prose.asks(prompt)) return prompt;
      if (!conn.isOpen()) return 'closed';
      const left = deadline - Date.now();
      if (left <= 0) return 'cap';
      await conn.nextFrame(Math.min(left, 250));
    }
  }
}

const toResult = (a: ToolAnswer): CallToolResult => ({
  content: [{ type: 'text', text: a.text }],
  ...(a.isError ? { isError: true } : {}),
});

/** The tools' descriptions — the contract an agent reads (G7, read at review). */
export const DESCRIPTIONS = {
  tree:
    'List a folder in one of the game\'s trees, as the CMS shows it: a folder ends in "/", a row or a document shows its version (a code file\'s comes with its read). ' +
    '`tree` is code, content or documents; `path` is a path within that tree (a content row\'s path has no extension).',
  read:
    'Read one file from a tree, with its version. A content row reads as the YAML an author writes (class:, extends:, data:). ' +
    'Keep the version: a write names it.',
  write:
    'Save a file and make it live, if the version you name is still the one stored. Name the version your read gave; ' +
    'to create a file that is not there yet, name the version "new". If it changed since you read it, nothing is saved — read it again. ' +
    'A new document also names its `kind` (msh for a script, text for a text): without one nothing is saved, and the answer lists the kinds you can make. ' +
    'A document that exists keeps its kind. A content row is written as YAML. Needs the token\'s write scope for the tree: write:content, write:document or write:source.',
  diagnostics:
    'What broke, as the CMS\'s diagnostics pane shows it: newest first, under `path` if you give one.',
  run:
    'Run a command as your character, as if typed in the game, and return what you would have seen. ' +
    'If the command asks a question, the question comes back and your next run is the answer. ' +
    'An act still going after 60 seconds returns what came so far and "Still running."; the rest leads your next answer. ' +
    'Some commands refuse agents: fighting, voting, speech and emotes, chat lines, and `token`.',
  illustrate:
    'Images, as the game\'s `illustrate` verb: `label` (the label of the subject at `path` — its image, drafts and history), ' +
    '`set` (every subject under `path`), `pens`, `spend` (the state\'s budget line, `since` a day as YYYY-MM-DD), ' +
    '`commission` (drafts of the subject at `path`; `pen`, `count` up to 4, `statement`) and `approve` (hang draft `draft` on it). ' +
    'Reading is open to anyone; commissioning and approving are the Prime Minister\'s seat\'s and need the token\'s illustrate scope.',
} as const;

export class Tools {
  /** Register the six tools on `server`, each acting through `agent`. */
  static register(server: McpServer, agent: Agent): void {
    const tree = z.enum(TREES).describe('code, content or documents');
    const path = z.string().describe('a path within the tree');
    server.registerTool(
      'tree',
      { title: 'tree', description: DESCRIPTIONS.tree, inputSchema: { tree, path } },
      async (a) => toResult(await agent.tree(a.tree, a.path))
    );
    server.registerTool(
      'read',
      { title: 'read', description: DESCRIPTIONS.read, inputSchema: { tree, path } },
      async (a) => toResult(await agent.read(a.tree, a.path))
    );
    server.registerTool(
      'write',
      {
        title: 'write',
        description: DESCRIPTIONS.write,
        inputSchema: {
          tree,
          path,
          content: z.string().describe('the whole file'),
          version: z.string().describe('the version your read gave, or "new" to create'),
          kind: z.string().optional().describe('a new document: what kind it is, as msh or text; leave it out for anything else'),
        },
      },
      async (a) => toResult(await agent.write(a.tree, a.path, a.content, a.version, a.kind))
    );
    server.registerTool(
      'diagnostics',
      {
        title: 'diagnostics',
        description: DESCRIPTIONS.diagnostics,
        inputSchema: { tree: tree.optional(), path: path.optional() },
      },
      async (a) => toResult(await agent.diagnostics(a.path))
    );
    server.registerTool(
      'run',
      {
        title: 'run',
        description: DESCRIPTIONS.run,
        inputSchema: { command: z.string().describe('the command, as you would type it') },
      },
      async (a) => toResult(await agent.run(a.command))
    );
    server.registerTool(
      'illustrate',
      {
        title: 'illustrate',
        description: DESCRIPTIONS.illustrate,
        inputSchema: {
          action: z.enum(ILLUSTRATE_ACTIONS).describe('commission, approve, label, pens, spend or set'),
          path: z.string().optional().describe('the subject\'s path (`/nature/idea/species/lambret`), or for `set` the path above'),
          pen: z.string().optional().describe('commission: the pen\'s key (default: the subject\'s own pen)'),
          count: z.number().optional().describe('commission: how many drafts (default 1, at most 4)'),
          statement: z.string().optional().describe('commission: why this pen for this subject, for its label'),
          draft: z.number().optional().describe('approve: the draft\'s number'),
          since: z.string().optional().describe('spend: a day, YYYY-MM-DD'),
        },
      },
      async (a) => toResult(await agent.illustrate(a))
    );
  }
}
