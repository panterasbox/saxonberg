/**
 * A stop does not wait on a connection nobody is using (front-page finalize):
 * a browser opens spare connections and may never send a request on one.
 */

import '../../test-bootstrap';
import { afterEach, describe, expect, it } from 'vitest';
import http from 'node:http';
import net, { type AddressInfo } from 'node:net';
import { Server } from '../Server';

const open: net.Socket[] = [];
afterEach(() => open.splice(0).forEach((s) => s.destroy()));

async function listening(handler: http.RequestListener): Promise<{ server: http.Server; port: number }> {
  const server = http.createServer(handler);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  return { server, port: (server.address() as AddressInfo).port };
}

describe('Server.closeHttp', () => {
  it('⭐ a connection that never sent a request does not hold the stop up', async () => {
    const { server, port } = await listening((_req, res) => res.end('ok'));
    const spare = net.connect(port, '127.0.0.1');
    open.push(spare);
    await new Promise<void>((r) => server.once('connection', () => r()));
    const cut = new Promise<void>((r) => spare.once('close', () => r()));
    const t0 = Date.now();
    await Server.closeHttp(server, 100);
    await cut;
    expect(Date.now() - t0).toBeLessThan(2_000);
  });

  it('a request under way finishes inside the grace', async () => {
    const { server, port } = await listening((_req, res) => void setTimeout(() => res.end('done'), 100));
    const answer = fetch(`http://127.0.0.1:${port}/`, { headers: { connection: 'close' } }).then((r) => r.text());
    await new Promise<void>((r) => server.once('request', () => r()));
    await Server.closeHttp(server, 5_000);
    expect(await answer).toBe('done');
  });
});
