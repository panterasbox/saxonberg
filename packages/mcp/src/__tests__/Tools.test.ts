/**
 * The tools over a fake game: the tree mapping and the CMS's statuses
 * (a fake `fetch`), and D15 over a fake socket — a question returns its
 * words and the next `run` is sent as its answer; a silent act returns
 * *Still running.* at the cap (injected: 50 ms for that one act, 60 s in the program)
 * and its late lines lead the next answer.
 */

import { EventEmitter } from 'node:events';
import type WebSocket from 'ws';
import { describe, expect, it } from 'vitest';
import { GameConnection } from '../GameConnection';
import { Rest } from '../Rest';
import { Agent } from '../Tools';

/** A socket the test scripts: every send is recorded and may be answered. */
class FakeSocket extends EventEmitter {
  readyState = 1;
  readonly sent: Array<{ type: string; payload: Record<string, unknown> }> = [];
  onSend: (msg: { type: string; payload: Record<string, unknown> }) => void = () => undefined;
  send(raw: string): void {
    const msg = JSON.parse(raw) as { type: string; payload: Record<string, unknown> };
    this.sent.push(msg);
    setTimeout(() => this.onSend(msg), 1);
  }
  close(): void {
    this.readyState = 3;
    this.emit('close');
  }
  frame(f: Record<string, unknown>): void {
    this.emit('message', JSON.stringify(f));
  }
  line(body: string, topic = 'shell.result'): void {
    this.frame({ topic, body });
  }
  answer(status = 'ok', notes: unknown[] = []): void {
    this.frame({ type: 'dispatch-response', frameId: 1, dispatchId: 'd', outcome: { status, notes } });
  }
}

interface Call {
  url: string;
  init: RequestInit;
}

function fakeFetch(reply: (call: Call) => { status: number; body: unknown }, calls: Call[] = []): typeof fetch {
  return (async (url: string, init: RequestInit) => {
    const call = { url: String(url), init };
    calls.push(call);
    const { status, body } = reply(call);
    return new Response(JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
}

/** `capMs`: short only where an act is meant to outlast it; a loaded machine outlasts 50 ms by itself. */
function agentOver(sock: FakeSocket, fetcher: typeof fetch = fakeFetch(() => ({ status: 200, body: {} })), capMs = 5_000): {
  agent: Agent;
  opened: () => number;
} {
  let opens = 0;
  const agent = new Agent({
    rest: new Rest('http://game', 'sbg_secret', fetcher),
    open: async () => {
      opens++;
      sock.readyState = 1;
      return GameConnection.attach(sock as unknown as WebSocket);
    },
    capMs,
    quietMs: 10,
    quietCapMs: 100,
  });
  return { agent, opened: () => opens };
}

describe('the tree mapping', () => {
  it('code → source, content → content (as YAML), documents → document; the bearer on every call', async () => {
    const calls: Call[] = [];
    const rest = new Rest('http://game/', 'sbg_secret', fakeFetch(() => ({ status: 200, body: { entries: [] } }), calls));
    await rest.tree('code', '/platform');
    await rest.read('content', '/world/lot/thing/bench');
    await rest.read('documents', '/home/x/note');
    expect(calls.map((c) => c.url)).toEqual([
      'http://game/api/cms/tree?backend=source&path=%2Fplatform',
      'http://game/api/cms/read?backend=content&path=%2Fworld%2Flot%2Fthing%2Fbench&form=yaml',
      'http://game/api/cms/read?backend=document&path=%2Fhome%2Fx%2Fnote',
    ]);
    for (const c of calls) expect((c.init.headers as Record<string, string>).authorization).toBe('Bearer sbg_secret');
  });

  it('a content write is YAML and names its version', async () => {
    const calls: Call[] = [];
    const rest = new Rest('http://game', 's', fakeFetch(() => ({ status: 200, body: {} }), calls));
    await rest.write('content', '/a', 'data: {}\n', '3fa9c2e1');
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({
      backend: 'content',
      path: '/a',
      body: 'data: {}\n',
      version: '3fa9c2e1',
      form: 'yaml',
    });
  });

  it('a new document says its kind; a write that names none sends none', async () => {
    const calls: Call[] = [];
    const rest = new Rest('http://game', 's', fakeFetch(() => ({ status: 200, body: {} }), calls));
    await rest.write('documents', '/home/x/greet', 'ping', 'new', 'msh');
    await rest.write('documents', '/home/x/greet', 'stir', '3fa9c2e1');
    expect(calls.map((c) => JSON.parse(String(c.init.body)))).toEqual([
      { backend: 'document', path: '/home/x/greet', body: 'ping', version: 'new', kind: 'msh' },
      { backend: 'document', path: '/home/x/greet', body: 'stir', version: '3fa9c2e1' },
    ]);
  });
});

describe('where the bearer may go', () => {
  it('https anywhere, plain http only to this machine', () => {
    for (const ok of ['https://game.example', 'http://localhost:2010', 'http://127.0.0.1:2010', 'http://[::1]:2010']) {
      expect(Rest.urlRefusal(ok)).toBeNull();
    }
    for (const bad of ['http://game.example', 'http://10.0.0.5:2010', 'ws://game.example']) {
      expect(Rest.urlRefusal(bad)).toBe('SAXONBERG_URL must be https:// unless it is this machine.');
    }
  });
});

describe('a CMS status → its line', () => {
  const cases: Array<[string, number, unknown, string]> = [
    ['saved', 200, { backend: 'content', path: '/a', reloaded: true, version: '9c41d07e' }, 'Saved; live. Now version 9c41d07e.'],
    [
      'stale',
      409,
      { error: 'stale', reason: 'token-stale-version', version: '9c41d07e', message: 'Not saved: changed since you read it (now version 9c41d07e). Read it again.' },
      'Not saved: changed since you read it (now version 9c41d07e). Read it again.',
    ],
    ['revoked', 401, { error: 'token', reason: 'token-revoked', message: 'the token "laptop" is revoked.' }, 'Refused: the token "laptop" is revoked.'],
    ['no scope', 403, { error: 'denied', reason: 'token-scope-content', message: 'this token cannot write content.' }, 'Not saved: this token cannot write content.'],
    ['invalid', 400, { error: 'invalid', message: 'bad YAML' }, 'Not saved: bad YAML.'],
    ...[
      'Nothing was saved: say what kind of document it is. You can make: msh, text.',
      'Nothing was saved: this is a recipe, and the write says reason.',
    ].map((line): [string, number, unknown, string] => [line, 400, { error: 'invalid', message: line }, line]),
  ];
  it.each(cases)('write: %s', async (_name, status, body, line) => {
    const sock = new FakeSocket();
    const { agent } = agentOver(sock, fakeFetch(() => ({ status, body })));
    await agent.start();
    const out = await agent.write('content', '/a', 'data: {}', '3fa9c2e1');
    expect(out.text).toBe(line);
    expect(out.isError).toBe(status !== 200);
  });

  it('read: 403 outside the extent → Refused', async () => {
    const sock = new FakeSocket();
    const { agent } = agentOver(
      sock,
      fakeFetch(() => ({ status: 403, body: { error: 'denied', reason: 'token-extent-path', message: 'this token reaches only /world/lot.' } }))
    );
    await agent.start();
    expect((await agent.read('content', '/elsewhere')).text).toBe('Refused: this token reaches only /world/lot.');
  });

  it('read: the file and its version', async () => {
    const sock = new FakeSocket();
    const { agent } = agentOver(sock, fakeFetch(() => ({ status: 200, body: { version: '3fa9c2e1', body: 'class: X\n' } })));
    await agent.start();
    expect((await agent.read('content', '/a')).text).toBe('Version 3fa9c2e1.\n\nclass: X\n');
  });
});

describe('D15 — run, a question and a long act', () => {
  it('a plain command: its lines; a refusal the program words replaces the game’s fragment', async () => {
    const sock = new FakeSocket();
    const { agent } = agentOver(sock);
    await agent.start();
    sock.onSend = (m) => {
      if (m.payload.text === 'look') {
        sock.line('A yard.');
        sock.answer();
      } else {
        sock.line("`say` can't be run through an agent.", 'shell.error');
        sock.answer('declined', [{ kind: 'refused', reason: 'agent-refused', facts: { verb: 'say' } }]);
      }
    };
    expect(await agent.run('look')).toEqual({ text: 'A yard.', isError: false });
    expect(await agent.run('say hello')).toEqual({ text: "Refused: `say` can't be run through an agent.", isError: true });
  });

  it('⭐ a `fatal` log line is heard; the echo of what was typed and a quieter one are not', async () => {
    const sock = new FakeSocket();
    const { agent } = agentOver(sock);
    await agent.start();
    sock.onSend = () => {
      sock.frame({ topic: 'shell.diagnostic', body: 'look', tags: ['level:info', 'category:command'] });
      sock.frame({ topic: 'shell.diagnostic', body: 'unknown variable: $x', tags: ['level:warn', 'log:line'] });
      sock.frame({ topic: 'shell.diagnostic', body: 'The world reboots in 1 minute.', tags: ['level:fatal', 'log:line'] });
      sock.answer();
    };
    expect((await agent.run('look')).text).toBe('The world reboots in 1 minute.');
  });

  it('a question returns its words, and the next run is sent as its answer', async () => {
    const sock = new FakeSocket();
    const { agent } = agentOver(sock);
    await agent.start();
    sock.onSend = (m) => {
      if (m.type === 'command') {
        sock.frame({
          type: 'prompt',
          frameId: 2,
          promptId: 'p1',
          outcome: { notes: [{ kind: 'prompt-text', label: 'Lock what?', foreground: true }] },
        });
      } else {
        // ⭐ The game first says the question was answered — a prompt frame
        // that asks nothing — then answers.
        sock.frame({
          type: 'prompt',
          frameId: 3,
          promptId: 'p1',
          outcome: { notes: [{ kind: 'prompt-dismissed', reason: 'answered' }] },
        });
        sock.line('You lock the gate.');
        sock.answer();
      }
    };
    expect((await agent.run('lock')).text).toBe('Lock what?');
    expect((await agent.run('the gate')).text).toBe('You lock the gate.');
    expect(sock.sent.map((m) => [m.type, m.payload])).toEqual([
      ['command', { text: 'lock' }],
      ['prompt-response', { promptId: 'p1', response: 'the gate' }],
    ]);
  });

  it('a silent act returns Still running. at the cap; its late lines lead the next answer', async () => {
    const sock = new FakeSocket();
    const { agent } = agentOver(sock, undefined, 50);
    await agent.start();
    sock.onSend = (m) => {
      if (m.payload.text === 'fire kiln') sock.line('You stoke the kiln.');
      else {
        sock.line('A yard.');
        sock.answer();
      }
    };
    expect(await agent.run('fire kiln')).toEqual({ text: 'You stoke the kiln.\nStill running.', isError: false });
    sock.line('The kiln is fired.');
    sock.answer();
    expect((await agent.run('look')).text).toBe('The kiln is fired.\nA yard.');
  });

  it('a lost connection is reopened once, on the next call', async () => {
    const sock = new FakeSocket();
    const { agent, opened } = agentOver(sock);
    await agent.start();
    sock.onSend = () => {
      sock.line('A yard.');
      sock.answer();
    };
    sock.close();
    expect((await agent.run('look')).text).toBe('A yard.');
    expect(opened()).toBe(2);
  });
});

describe('illustrate (images D15) — over the six routes, never run', () => {
  it('each action calls its route with the bearer, and says the game’s lines', async () => {
    const calls: Call[] = [];
    const reply = (call: Call): { status: number; body: unknown } => {
      if (call.url.includes('/commission')) return { status: 200, body: { drafts: [1, 2], lines: ['Commissioned 2 drafts of Pilot.'] } };
      if (call.url.includes('/approve')) return { status: 200, body: { lines: ['Hung.'] } };
      return { status: 200, body: { lines: ['the lines'] } };
    };
    const sock = new FakeSocket();
    const { agent } = agentOver(sock, fakeFetch(reply, calls));
    await agent.start();
    const p = '/nature/idea/species/lambret';
    expect((await agent.illustrate({ action: 'commission', path: p, count: 2, statement: 'why' })).text).toBe(
      'Commissioned 2 drafts of Pilot.'
    );
    expect((await agent.illustrate({ action: 'approve', path: p, draft: 2 })).text).toBe('Hung.');
    for (const action of ['label', 'pens', 'set'] as const) {
      expect((await agent.illustrate({ action, path: p })).text).toBe('the lines');
    }
    expect((await agent.illustrate({ action: 'spend', since: '2026-12-01' })).text).toBe('the lines');
    expect(calls.map((c) => `${c.init.method} ${c.url}`)).toEqual([
      'POST http://game/api/illustration/commission',
      'POST http://game/api/illustration/approve',
      'GET http://game/api/illustration/label?path=%2Fnature%2Fidea%2Fspecies%2Flambret',
      'GET http://game/api/illustration/pens',
      'GET http://game/api/illustration/set?path=%2Fnature%2Fidea%2Fspecies%2Flambret',
      'GET http://game/api/illustration/spend?since=2026-12-01',
    ]);
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ path: p, count: 2, statement: 'why' });
    expect(JSON.parse(String(calls[1]!.init.body))).toEqual({ path: p, draft: 2 });
    for (const c of calls) expect((c.init.headers as Record<string, string>).authorization).toBe('Bearer sbg_secret');
    // Never a command: the socket carried nothing.
    expect(sock.sent).toEqual([]);
  });

  it('a refusal arrives in the game’s own words', async () => {
    const line = 'This token cannot commission images: it lacks the illustrate scope.';
    const sock = new FakeSocket();
    const { agent } = agentOver(
      sock,
      fakeFetch(() => ({ status: 403, body: { error: 'denied', reason: 'token-scope-illustrate', message: line } }))
    );
    await agent.start();
    const out = await agent.illustrate({ action: 'commission', path: '/nature/idea/species/lambret' });
    expect(out).toEqual({ text: line, isError: true });
  });
});
