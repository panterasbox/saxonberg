/**
 * ⭐ The drive through the MCP (the MCP build, D13) — FIRST CUT (W5): the
 * program spawned with the SDK's stdio client against this run's world, its
 * five tools answering as an agent would call them. W6 grows it into the
 * requirements' thirteen-step drive.
 *
 * ⚠ The SDK's stdio child inherits only HOME LOGNAME PATH SHELL TERM USER, so
 * the world's address and the token are passed explicitly.
 */

import { fileURLToPath } from 'node:url';
import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { ANNEX, LOT, Session, SERVER_URL, declareFile, expectOk, uniqueHandle } from '../src/harness';

declareFile({
  file: 'mcp.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures'],
  dirtyReason: 'writes the annex lot row back through the MCP, and leaves an access-token document for its fresh character',
});

const MCP_DIR = fileURLToPath(new URL('../../mcp/', import.meta.url));

let client: Client;

async function call(name: string, args: Record<string, unknown>): Promise<{ text: string; isError: boolean }> {
  const r = await client.callTool({ name, arguments: args });
  const text = (r.content as Array<{ text: string }>).map((c) => c.text).join('\n');
  return { text, isError: r.isError === true };
}

beforeAll(async () => {
  const s = await Session.open(uniqueHandle('mcp'), { startLocation: LOT, parcels: [ANNEX] });
  const issued = await s.cmd(`token issue drive --scope read,write:content,run --extent ${ANNEX}`);
  expectOk(issued);
  const secret = /\b(sbg_[A-Za-z0-9_-]{43})\b/.exec(await issued.said())?.[1];
  if (!secret) throw new Error('no secret shown');
  s.close();
  client = new Client({ name: 'wire-mcp', version: '0' });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ['--import', 'tsx', 'src/main.ts'],
      cwd: MCP_DIR,
      env: { SAXONBERG_URL: SERVER_URL(), SAXONBERG_TOKEN: secret },
      stderr: 'inherit',
    })
  );
}, 300_000);

afterAll(async () => {
  await client?.close();
});

suite('the MCP — five tools against the world', () => {
  it('lists the five tools', async () => {
    const names = (await client.listTools()).tools.map((t) => t.name).sort();
    expect(names).toEqual(['diagnostics', 'read', 'run', 'tree', 'write']);
  });

  it('tree, read, write (saved and live, then stale), diagnostics, run', async () => {
    const tree = await call('tree', { tree: 'content', path: `${ANNEX}/place` });
    expect(tree.isError).toBe(false);
    expect(tree.text).toMatch(/^lot {2}\(version \w+\)$/m);

    const read = await call('read', { tree: 'content', path: LOT });
    const version = /^Version (\w+)\./.exec(read.text)?.[1] ?? '';
    expect(version).toMatch(/^[0-9a-f]{12}$/);
    const body = read.text.split('\n').slice(2).join('\n');
    expect(body).toMatch(/^class: /m);

    const saved = await call('write', { tree: 'content', path: LOT, content: body, version });
    expect(saved.text).toMatch(/^Saved; live\. Now version \w+\.$/);
    const stale = await call('write', { tree: 'content', path: LOT, content: `${body}\n`, version: 'abcdefabcdef' });
    expect(stale.text).toMatch(/^Not saved: changed since you read it \(now version \w+\)\. Read it again\.$/);

    const outside = await call('read', { tree: 'content', path: '/world/testbed/thing' });
    expect(outside.text).toBe(`Refused: this token reaches only ${ANNEX}.`);

    const diag = await call('diagnostics', { path: ANNEX });
    expect(diag.isError).toBe(false);

    const look = await call('run', { command: 'look' });
    expect(look.isError).toBe(false);
    expect(look.text).toMatch(/\S/);

    const say = await call('run', { command: 'say hello' });
    expect(say).toEqual({ text: "Refused: `say` can't be run through an agent.", isError: true });
  });
});
