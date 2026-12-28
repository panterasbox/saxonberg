/**
 * ⭐ What the server does with input that is no ordinary input — a frame, a
 * query, a duration, a setting, a name — over the real socket and the real
 * HTTP front. After each, the same world answers: `still()` reads the
 * process's own uptime, so a world that restarted between reads red.
 *
 * Fresh characters every run, so it runs twice in a shared world.
 */
import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { HALL, SERVER_URL, Session, declareFile, expectOk, plain, standIn } from '../src/harness';

declareFile({ file: 'input-limits.wire.test.ts', packs: ['platform', 'test-fixtures'] });

let ana: Session;
let bea: Session;
let uptime = 0;

/** The world answers, and it is the world that answered before. */
async function still(): Promise<void> {
  const res = await fetch(`${SERVER_URL()}/healthz`);
  expect(res.status).toBe(200);
  const now = ((await res.json()) as { uptime: number }).uptime;
  expect(now).toBeGreaterThan(uptime);
  uptime = now;
  expectOk(await ana.cmd('look'));
}

/** Put bytes on the socket as they are. */
function raw(s: Session, frame: string): void {
  (s as unknown as { ws: { send(data: string): void } }).ws.send(frame);
}

beforeAll(async () => {
  ana = await standIn(HALL, 'inp-ana');
  bea = await standIn(HALL, 'inp-bea');
}, 300_000);

afterAll(() => {
  ana?.close();
  bea?.close();
});

suite('input that is no ordinary input', () => {
  it('⭐ a frame that is JSON but no message', async () => {
    for (const frame of ['null', '[]', '7', '{}', '{"type":null}', '{"type":{"toString":1}}']) raw(ana, frame);
    await still();
  });

  it('⭐ a query key in brackets is a key, on every anonymous read', async () => {
    for (const path of [
      '/api/press/releases?limit[toString]=1',
      '/api/press/public?before[toString]=1',
      '/api/moderation/log?limit[toString]=1',
    ]) {
      const res = await fetch(`${SERVER_URL()}${path}`, { signal: AbortSignal.timeout(20_000) });
      expect([200, 400], path).toContain(res.status);
    }
    await still();
  });

  it('⭐ a duration past counting', async () => {
    await ana.cmd(`script "wait ${'9'.repeat(400)}s"`);
    await still();
  });

  it('⭐ a client value too large, and an oversized setting, are not kept', async () => {
    ana.writeClientState('console.tabs', 'x'.repeat(100_000));
    const set = await ana.cmd(`settings set prompt.format "${'x'.repeat(5_000)}"`);
    expect(set.status).not.toBe('ok');
    await still();
  });

  it('⭐ a template finds no file and no field', async () => {
    await ana.cmd(`settings set prompt.format "{% include 'package.json' %}"`);
    expect(plain(await (await ana.cmd('look')).said())).not.toContain('"dependencies"');
    await ana.cmd('settings unset prompt.format');
    expectOk(await ana.cmd('settings set social.presenceFormat "[{{ who.payload.stuff.user.playerIds }}{{ who | json }}] {{ who }}"'));
    await still();
  });

  it('the code tree lists source, and nothing that merely lies beside it', async () => {
    const said = plain(await (await ana.cmd('ls -s /server')).said());
    expect(said).toMatch(/package\.json/);
    expect(said).not.toMatch(/node_modules|\.env|\.generated/);
  });

  it("⭐ a lost card is one you carry: another person's body is refused, and their wallet still shows", async () => {
    const me = (await bea.query('me'))[0] as unknown as { stuffId: string };
    const r = await ana.cmd(`wallet freeze #${me.stuffId}`);
    expect(r.status).not.toBe('ok');
    expect(plain(await r.said())).not.toMatch(/fresh card is issued/);
    expect(plain(await (await bea.cmd('wallet')).said())).not.toMatch(/frozen/i);
    await still();
  });
});
