/**
 * Who draws an image (images plan D7–D9): a box without the provider key AND
 * the media credentials draws placeholders — no call, no spend — and the key
 * never stays in the environment; the placeholder refuses the names it is
 * told to (the drive's staging); the real path speaks the provider's images
 * API (a stubbed fetch: no network, no spend), an edit when there is a
 * reference, and prices the draw from the provider's usage.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ImageClient, type ImageRequest } from '../ImageClient';
import { MediaStore } from '../MediaStore';

const REQ: ImageRequest = {
  id: 'abc-1',
  prompt: 'After John James Audubon: a plate.',
  model: 'gpt-image-2.6-sunburst',
  size: '1024x1024',
  quality: 'high',
  references: [],
};

/** A stand-in bucket — but MediaStore.fromEnv wants s3:// credentials, so the real-path tests build the env by hand. */
function realEnv(dir: string): NodeJS.ProcessEnv {
  return {
    IMAGE_PROVIDER_KEY: 'sk-test',
    MEDIA_BUCKET_URL: pathToFileURL(dir).href,
    MEDIA_AWS_REGION: 'us-west-2',
    MEDIA_AWS_ACCESS_KEY_ID: 'AKIA',
    MEDIA_AWS_SECRET_ACCESS_KEY: 'secret',
  };
}

const PNG = Buffer.from('not really a png');

/** A fetch that answers one image, and remembers what it was asked. */
function stubFetch(answer: { status: number; body: unknown }): { fetcher: typeof fetch; calls: Array<{ url: string; init: RequestInit }> } {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(answer.body), { status: answer.status });
  }) as unknown as typeof fetch;
  return { fetcher, calls };
}

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'media-'));
});

describe('⭐ real or placeholder, decided once (D7)', () => {
  it('a box with no key draws placeholders: no bytes, nothing spent, a local key', async () => {
    const client = ImageClient.configure({});
    expect(client.isPlaceholder()).toBe(true);
    expect(client.keyFor('abc-1')).toBe('local/abc-1.svg');
    expect(await client.generate(REQ)).toEqual({ ok: true, key: 'local/abc-1.svg', model: 'placeholder', costUsd: 0 });
  });

  it('⚠⚠ the key is taken out of the environment — and a key without the media credentials is still placeholder', () => {
    const env: NodeJS.ProcessEnv = { IMAGE_PROVIDER_KEY: 'sk-live' };
    const client = ImageClient.configure(env);
    expect(env.IMAGE_PROVIDER_KEY).toBeUndefined();
    expect(client.isPlaceholder()).toBe(true);
  });

  it('OPENAI_API_KEY is never read', () => {
    expect(ImageClient.configure({ OPENAI_API_KEY: 'sk-old' }).isPlaceholder()).toBe(true);
  });

  it('with the key and every media credential, real — and the key still leaves the environment', () => {
    const env = realEnv(dir);
    const client = ImageClient.configure(env);
    expect(client.isPlaceholder()).toBe(false);
    expect(env.IMAGE_PROVIDER_KEY).toBeUndefined();
    expect(client.keyFor('abc-1')).toBe('illustration/abc-1.png');
  });

  it('⚠⚠ the media credentials leave the environment too — and the box is still real', () => {
    const env = realEnv(dir);
    const client = ImageClient.configure(env);
    expect(env.MEDIA_AWS_ACCESS_KEY_ID).toBeUndefined();
    expect(env.MEDIA_AWS_SECRET_ACCESS_KEY).toBeUndefined();
    expect(client.isPlaceholder()).toBe(false);
    // An incomplete set is still taken out, and configures no store.
    const partial: NodeJS.ProcessEnv = { MEDIA_BUCKET_URL: 's3://b', MEDIA_AWS_SECRET_ACCESS_KEY: 'secret' };
    expect(MediaStore.fromEnv(partial)).toBeNull();
    expect(partial.MEDIA_AWS_SECRET_ACCESS_KEY).toBeUndefined();
  });

  it('the placeholder refuses a prompt naming what it is told to (D9 staging)', async () => {
    const client = ImageClient.configure({ IMAGE_PLACEHOLDER_REFUSES: 'John James Audubon|Thomas Kinkade' });
    expect(await client.generate(REQ)).toEqual({ ok: false, refused: true, failure: 'the provider refused it' });
    expect((await client.generate({ ...REQ, prompt: 'A plate.' })).ok).toBe(true);
  });

  it('renders a labelled stand-in, escaped', () => {
    const svg = ImageClient.configure({}).placeholderSvg('school of <Art> Deco · placeholder', 'wide');
    expect(svg).toContain('width="1536"');
    expect(svg).toContain('school of &lt;Art&gt; Deco · placeholder');
  });
});

describe('the real path, against a stubbed provider (R7 — no network, no spend)', () => {
  const usage = { input_tokens: 1000, output_tokens: 4000, input_tokens_details: { text_tokens: 200, image_tokens: 800 } };

  it('draws with no reference through generations, keeps the bytes, and prices the usage', async () => {
    const { fetcher, calls } = stubFetch({ status: 200, body: { data: [{ b64_json: PNG.toString('base64') }], usage } });
    const answer = await ImageClient.configure(realEnv(dir), fetcher).generate(REQ);
    expect(calls[0]!.url).toBe('https://api.openai.com/v1/images/generations');
    expect((calls[0]!.init.headers as Record<string, string>).Authorization).toBe('Bearer sk-test');
    expect(JSON.parse(String(calls[0]!.init.body))).toMatchObject({ model: REQ.model, prompt: REQ.prompt, size: '1024x1024' });
    // 200 text × $5 + 800 image × $10 + 4000 out × $40, per million.
    expect(answer).toEqual({ ok: true, key: 'illustration/abc-1.png', model: REQ.model, costUsd: 0.169 });
    expect(readFileSync(join(dir, 'illustration/abc-1.png'))).toEqual(PNG);
  });

  it('draws FROM a reference through edits, sending its bytes', async () => {
    mkdirSync(join(dir, 'species'), { recursive: true });
    writeFileSync(join(dir, 'species/lambret.png'), Buffer.from('the plate'));
    const { fetcher, calls } = stubFetch({ status: 200, body: { data: [{ b64_json: PNG.toString('base64') }], usage } });
    const answer = await ImageClient.configure(realEnv(dir), fetcher).generate({ ...REQ, references: ['species/lambret.png'] });
    expect(calls[0]!.url).toBe('https://api.openai.com/v1/images/edits');
    const form = calls[0]!.init.body as FormData;
    expect(form.get('prompt')).toBe(REQ.prompt);
    expect(form.getAll('image[]')).toHaveLength(1);
    expect(answer.ok).toBe(true);
  });

  it('a policy refusal is an answer, not a failure of the provider', async () => {
    const { fetcher } = stubFetch({ status: 400, body: { error: { code: 'moderation_blocked', message: 'no' } } });
    expect(await ImageClient.configure(realEnv(dir), fetcher).generate(REQ)).toEqual({
      ok: false,
      refused: true,
      failure: 'the provider refused it',
    });
  });

  it('anything else is the provider not answering, and nothing is kept', async () => {
    const { fetcher } = stubFetch({ status: 503, body: { error: { message: 'busy' } } });
    expect(await ImageClient.configure(realEnv(dir), fetcher).generate(REQ)).toEqual({
      ok: false,
      refused: false,
      failure: 'the provider did not answer',
    });
    const thrower = (async () => {
      throw new Error('ECONNRESET');
    }) as unknown as typeof fetch;
    expect((await ImageClient.configure(realEnv(dir), thrower).generate(REQ)).ok).toBe(false);
  });
});

describe('MediaStore — one key, one image (D4)', () => {
  it('puts once, reads back, and refuses to overwrite or to leave the store', async () => {
    const store = new MediaStore({ url: pathToFileURL(dir).href });
    expect(await store.put('illustration/a.png', PNG, 'image/png')).toEqual({ ok: true });
    expect(await store.put('illustration/a.png', PNG, 'image/png')).toMatchObject({ ok: false });
    const read = await store.get('illustration/a.png');
    expect(read.ok && Buffer.from(read.bytes)).toEqual(PNG);
    expect(await store.put('../escape.png', PNG, 'image/png')).toMatchObject({ ok: false });
    expect(await store.get('illustration/missing.png')).toMatchObject({ ok: false });
  });

  it('is configured only by the bucket and all three credentials', () => {
    expect(MediaStore.fromEnv({ MEDIA_BUCKET_URL: 's3://b' })).toBeNull();
    expect(MediaStore.fromEnv(realEnv(dir))).not.toBeNull();
  });
});
