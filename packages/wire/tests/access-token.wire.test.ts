/**
 * ⭐ Access tokens — the `token` verb over the real socket (the MCP build,
 * W2's smoke): issue, list and revoke answer `ok`, the secret line comes
 * once on its own frame, and each refusal carries its reason code on the
 * envelope's notes. The drive (step 1 onward, through the MCP itself) is
 * `mcp.dirty.wire.test.ts`.
 *
 * Fresh characters every run, so it runs twice in a shared world: a token
 * is filed under its own character and named per character.
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { HALL, Session, declareFile, expectNote, expectOk, plain, standIn } from '../src/harness';

declareFile({
  file: 'access-token.wire.test.ts',
  packs: ['platform', 'test-fixtures'],
});

let ana: Session;

beforeAll(async () => {
  ana = await standIn(HALL, 'tok-ana');
}, 300_000);

afterAll(() => {
  ana?.close();
});

suite('token — issue, list, revoke', () => {
  it('issues a token, showing its secret once', async () => {
    const r = await ana.cmd('token issue laptop --scope read,write:content,run --extent /world/testbed/annex --expires 30d');
    expectOk(r);
    const said = plain(await r.said()).replace(/&quot;/g, '"');
    expect(said).toMatch(/Token "laptop" issued: read, write:content, run, within \/world\/testbed\/annex, until \d{1,2} [A-Z][a-z]+\./);
    expect(said).toMatch(/sbg_[A-Za-z0-9_-]{43} {3}← shown once; for your own tools — never give it to anyone\./);
  });

  it('lists it without the secret', async () => {
    const r = await ana.cmd('token list');
    expectOk(r);
    const said = plain(await r.said());
    expect(said).toMatch(/laptop {3}read, write:content, run {3}\/world\/testbed\/annex {3}until \d{1,2} [A-Z][a-z]+ {3}never used/);
    expect(said).not.toMatch(/sbg_/);
  });

  it('refuses a name already held, a word that is not a scope, an unreadable or too-long expiry', async () => {
    expectNote(await ana.cmd('token issue laptop'), 'refused', { reason: 'token-name-taken' });
    expectNote(await ana.cmd('token issue phone --scope read,wrte'), 'refused', { reason: 'token-scope-unknown' });
    expectNote(await ana.cmd('token issue phone --expires soon'), 'refused', { reason: 'token-expires-unreadable' });
    expectNote(await ana.cmd('token issue phone --expires 3y'), 'refused', { reason: 'token-expires-max' });
  });

  it('revokes it; it is gone from the list; a name not held is refused', async () => {
    const r = await ana.cmd('token revoke laptop');
    expectOk(r);
    expect(plain(await r.said()).replace(/&quot;/g, '"')).toMatch(/Token "laptop" revoked\. It stops working now\./);
    expect(plain(await (await ana.cmd('token')).said())).toMatch(/You have no tokens\./);
    expectNote(await ana.cmd('token revoke phone'), 'refused', { reason: 'token-not-held' });
  });
});
