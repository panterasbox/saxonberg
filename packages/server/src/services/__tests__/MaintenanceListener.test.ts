/**
 * The maintenance state a zero writes is spent when the world opens: the
 * state file goes, and the static page the proxy serves between processes
 * keeps no `since` or estimate — so a later crash never shows a stale
 * *Back in about…* or *taking longer than usual*.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MaintenanceListener } from '../MaintenanceListener';

describe('MaintenanceListener — the last zero is spent at open', () => {
  let root: string;
  const before = process.env.SAXONBERG_ROOT;

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'maintenance-'));
    process.env.SAXONBERG_ROOT = root;
  });
  afterEach(() => {
    if (before === undefined) delete process.env.SAXONBERG_ROOT;
    else process.env.SAXONBERG_ROOT = before;
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('⭐ removes maintenance.json and strips the static page of its data', async () => {
    MaintenanceListener.writeState({ since: 1_700_000_000_000, estimateMs: 240_000, phase: 'alpha' }, 'Saxonberg 2026.51 · alpha');
    const dir = path.join(root, 'var');
    expect(fs.existsSync(path.join(dir, 'maintenance.json'))).toBe(true);
    expect(fs.readFileSync(path.join(dir, 'maintenance.html'), 'utf8')).toContain('1700000000000');

    const listener = MaintenanceListener.start(0);
    await listener.close();

    expect(fs.existsSync(path.join(dir, 'maintenance.json'))).toBe(false);
    const html = fs.readFileSync(path.join(dir, 'maintenance.html'), 'utf8');
    expect(html).toContain('Saxonberg is rebooting.');
    expect(html).not.toContain('1700000000000');
    expect(html).toContain('var since = 0, estimate = null');
  });
});
