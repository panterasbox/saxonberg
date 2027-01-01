/**
 * ⭐ **The storage library loads when something is stored, not at the start**
 * (lazy places). Everything the server's entry brings in is imported; the
 * library is then not loaded, and is once an image or a copy goes to a bucket.
 */

import '../../test-bootstrap';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ArchiveStore } from '../ArchiveStore';
import { MediaStore } from '../MediaStore';

const library = vi.hoisted(() => ({ loads: 0, sent: [] as string[] }));
vi.mock('@aws-sdk/client-s3', () => {
  library.loads++;
  class PutObjectCommand {
    constructor(public input: { Key: string }) {}
  }
  class S3Client {
    public async send(command: { input: { Key: string } }): Promise<object> {
      library.sent.push(command.input.Key);
      return {};
    }
    public destroy(): void {}
  }
  return { PutObjectCommand, S3Client };
});

const dir = mkdtempSync(join(tmpdir(), 'storage-on-use-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
// The server's whole entry graph, on a busy box.
vi.setConfig({ testTimeout: 120_000 });

describe('the storage library', () => {
  it('is not loaded by the server starting, and is by a put', async () => {
    // What `index.ts` imports, less the `.env` it reads into the process.
    await import('../AppBootstrap');
    await import('../../services/Server');
    await import('../../services/MaintenanceListener');
    expect(library.loads).toBe(0);

    const media = new MediaStore({ url: 's3://pictures/live' });
    expect(await media.put('dave.png', new Uint8Array([1]), 'image/png')).toEqual({ ok: true });
    const landed = await new ArchiveStore({ dir, offBoxUrl: 's3://copies' }).land(new Uint8Array([2]), 0);
    expect(landed).toMatchObject({ box: true, offBox: true });
    expect(library.sent).toEqual(['live/dave.png', landed.name]);
    expect(library.loads).toBe(1);
  });
});
