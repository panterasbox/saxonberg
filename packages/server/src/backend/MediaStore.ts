/**
 * MediaStore — **where an image's bytes are put and read** (images plan D4,
 * D7): the public media collection the client loads every picture from.
 *
 *   - `s3://<bucket>[/<prefix>]` — `PutObject` / `GetObject` with the box's
 *     media credentials (`MEDIA_AWS_*`). Only the prod box holds them, so no
 *     other box ever writes the public collection (the requirements).
 *   - `file://<dir>` — the **stand-in** for tests: a directory that refuses
 *     to overwrite a key, the archive's pattern. One key is one image (D4):
 *     nothing is ever overwritten, here or in the bucket.
 *
 * A failed put or read is an answer (`ok: false`), never a throw: the
 * caller files the draft as failed.
 *
 * A backend class, outside the mudlib: it touches the filesystem and the
 * network. Reached only through `ImageClient`.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { S3Client } from '@aws-sdk/client-s3';

/** What the store needs to know. */
export interface MediaStoreConfig {
  /** `s3://bucket[/prefix]` or `file:///abs/dir`. */
  url: string;
  /** S3's region and the box's media credentials. */
  aws?: { region?: string; accessKeyId?: string; secretAccessKey?: string };
}

/** A put or a read that did not happen, and why. */
export interface MediaFailure {
  ok: false;
  failure: string;
}

/** A key is a bucket-relative path of plain segments — never absolute, never `..`. */
const KEY = /^[a-z0-9][a-z0-9._-]*(?:\/[a-z0-9][a-z0-9._-]*)*$/i;

export class MediaStore {
  readonly #config: MediaStoreConfig;
  #s3: S3Client | null = null;

  constructor(config: MediaStoreConfig) {
    if (!/^(s3|file):\/\//.test(config.url)) {
      throw new Error(`MediaStore: '${config.url}' is neither s3:// nor file://`);
    }
    this.#config = config;
  }

  /**
   * The store this env configures — `MEDIA_BUCKET_URL` and all three
   * `MEDIA_AWS_*` credentials set — or null.
   *
   * ⚠⚠ The credentials are kept in this store's `#` slot only: the access
   * key id and the secret are **deleted from the env** as they are read
   * (set or not, complete or not), like `IMAGE_PROVIDER_KEY`, so no game
   * code — an `eval`, a script — can read them.
   */
  static fromEnv(env: NodeJS.ProcessEnv = process.env): MediaStore | null {
    const url = env.MEDIA_BUCKET_URL;
    const region = env.MEDIA_AWS_REGION;
    const accessKeyId = env.MEDIA_AWS_ACCESS_KEY_ID;
    const secretAccessKey = env.MEDIA_AWS_SECRET_ACCESS_KEY;
    delete env.MEDIA_AWS_ACCESS_KEY_ID;
    delete env.MEDIA_AWS_SECRET_ACCESS_KEY;
    if (!url || !region || !accessKeyId || !secretAccessKey) return null;
    return new MediaStore({ url, aws: { region, accessKeyId, secretAccessKey } });
  }

  /** Put `bytes` at `key` — once; a key that is already there is refused. */
  async put(key: string, bytes: Uint8Array, contentType: string): Promise<{ ok: true } | MediaFailure> {
    if (!KEY.test(key)) return { ok: false, failure: `'${key}' is not a media key` };
    try {
      const { bucket, prefix, dir } = this.#where();
      if (dir !== null) {
        const file = this.#fileOf(dir, key);
        if (existsSync(file)) return { ok: false, failure: `${key} is already there` };
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, bytes);
        return { ok: true };
      }
      const { PutObjectCommand } = await import('@aws-sdk/client-s3');
      await (await this.#client()).send(
        new PutObjectCommand({ Bucket: bucket, Key: `${prefix}${key}`, Body: bytes, ContentType: contentType, IfNoneMatch: '*' }),
      );
      return { ok: true };
    } catch (err) {
      return { ok: false, failure: err instanceof Error ? err.message : String(err) };
    }
  }

  /** The bytes at `key` — a reference image to draw from. */
  async get(key: string): Promise<{ ok: true; bytes: Uint8Array } | MediaFailure> {
    if (!KEY.test(key)) return { ok: false, failure: `'${key}' is not a media key` };
    try {
      const { bucket, prefix, dir } = this.#where();
      if (dir !== null) {
        const file = this.#fileOf(dir, key);
        if (!existsSync(file)) return { ok: false, failure: `${key} is not there` };
        return { ok: true, bytes: new Uint8Array(readFileSync(file)) };
      }
      const { GetObjectCommand } = await import('@aws-sdk/client-s3');
      const out = await (await this.#client()).send(new GetObjectCommand({ Bucket: bucket, Key: `${prefix}${key}` }));
      if (!out.Body) return { ok: false, failure: `${key} is empty` };
      return { ok: true, bytes: await out.Body.transformToByteArray() };
    } catch (err) {
      return { ok: false, failure: err instanceof Error ? err.message : String(err) };
    }
  }

  /** The bucket and key prefix, or the stand-in's directory. */
  #where(): { bucket: string; prefix: string; dir: string | null } {
    const url = this.#config.url;
    if (url.startsWith('file://')) return { bucket: '', prefix: '', dir: fileURLToPath(url) };
    const rest = url.slice('s3://'.length);
    const slash = rest.indexOf('/');
    const bucket = slash < 0 ? rest : rest.slice(0, slash);
    const prefix = slash < 0 ? '' : `${rest.slice(slash + 1).replace(/\/+$/, '')}/`;
    return { bucket, prefix: prefix === '/' ? '' : prefix, dir: null };
  }

  /** A key's file under the stand-in's directory, never outside it. */
  #fileOf(dir: string, key: string): string {
    const file = normalize(join(dir, key));
    if (!file.startsWith(normalize(dir))) throw new Error(`MediaStore: '${key}' leaves the store`);
    return file;
  }

  /** ⭐ The storage library loads when an image is put or read, never at the start. */
  async #client(): Promise<S3Client> {
    const { S3Client } = await import('@aws-sdk/client-s3');
    return (this.#s3 ??= new S3Client({
      region: this.#config.aws?.region,
      credentials:
        this.#config.aws?.accessKeyId && this.#config.aws.secretAccessKey
          ? { accessKeyId: this.#config.aws.accessKeyId, secretAccessKey: this.#config.aws.secretAccessKey }
          : undefined,
    }));
  }
}
