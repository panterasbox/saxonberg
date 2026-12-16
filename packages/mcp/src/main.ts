/**
 * The game MCP — a stdio MCP server an agent runs on its owner's machine
 * (D11). Two settings, from the environment:
 *
 * - `SAXONBERG_URL` — where the game is (default `http://localhost:2010`);
 * - `SAXONBERG_TOKEN` — an access token its owner issued in the game
 *   (`token issue …`).
 *
 * At start it signs the token's character in over a game connection (D3:
 * nothing acts until the character is logged in) and then serves five
 * tools; when it exits, the character leaves. A start the game refuses
 * exits with one line on stderr.
 *
 * ⚠ stdout is the protocol and nothing else writes to it: every word of
 * the program's own goes to stderr. Run it with `node --import tsx
 * src/main.ts` from this package (the README gives the repo-root form),
 * never through `pnpm run`, whose banner would corrupt the stream.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { GameConnection } from './GameConnection';
import { Rest } from './Rest';
import { Agent, Tools } from './Tools';

const url = process.env.SAXONBERG_URL ?? 'http://localhost:2010';
const secret = process.env.SAXONBERG_TOKEN ?? '';

const fail = (line: string): never => {
  process.stderr.write(`${line}\n`);
  process.exit(1);
};

if (secret === '') {
  fail('SAXONBERG_TOKEN is not set: issue a token in the game (token issue <name>) and set it.');
}

// The bearer goes over https, or plain http only to this machine.
const urlRefused = Rest.urlRefusal(url);
if (urlRefused !== null) fail(urlRefused);

const agent = new Agent({
  rest: new Rest(url, secret),
  open: () => GameConnection.connect(url, { authorization: `Bearer ${secret}` }),
});

try {
  await agent.start();
} catch (err) {
  fail(Agent.refusalOf(err));
}

const server = new McpServer({ name: 'saxonberg', version: '0.1.0' });
Tools.register(server, agent);

let leaving = false;
const leave = (): void => {
  if (leaving) return;
  leaving = true;
  agent.close();
  // Let the close frame (4000, a deliberate leave) reach the game.
  setTimeout(() => process.exit(0), 200);
};
process.stdin.on('end', leave);
process.on('SIGINT', leave);
process.on('SIGTERM', leave);

const transport = new StdioServerTransport();
transport.onclose = leave;
await server.connect(transport);
