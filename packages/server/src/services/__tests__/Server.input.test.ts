/**
 * What the HTTP front takes from a caller: a query value is a string or a
 * list of strings, never an object the caller shaped. Read off the source
 * settings, on a bare Express app set as `Server` sets its own.
 */
import { describe, it, expect } from 'vitest';
import express from 'express';
import type { AddressInfo } from 'net';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';

const SERVER = readFileSync(fileURLToPath(new URL('../Server.ts', import.meta.url)), 'utf-8');

describe('Server — query values', () => {
  it('⭐ sets the simple parser before any middleware is mounted', () => {
    const set = SERVER.indexOf("this.app.set('query parser', 'simple')");
    expect(set).toBeGreaterThan(0);
    expect(set).toBeLessThan(SERVER.indexOf('this.app.use('));
  });

  it('a bracketed key is a key, not an object', async () => {
    const app = express();
    app.set('query parser', 'simple');
    app.get('/q', (req, res) => {
      res.json({ limit: req.query.limit ?? null, n: String(Number(req.query.limit)), many: req.query.a ?? null });
    });
    const server = app.listen(0);
    try {
      const { port } = server.address() as AddressInfo;
      const got = (await (await fetch(`http://127.0.0.1:${port}/q?limit[toString]=1&a=1&a=2`)).json()) as unknown;
      expect(got).toEqual({ limit: null, n: 'NaN', many: ['1', '2'] });
    } finally {
      server.close();
    }
  });
});
