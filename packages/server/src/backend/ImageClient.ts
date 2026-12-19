/**
 * ImageClient — **who draws an image, and what it cost** (images plan D7,
 * D8, D9). The one place the image provider is named.
 *
 * ⭐ **Real or placeholder is decided once, here** ({@link configure}, at
 * backend start): real only when the provider key (`IMAGE_PROVIDER_KEY`)
 * AND the media store (`MEDIA_BUCKET_URL` and the three `MEDIA_AWS_*`
 * credentials) are all set — the prod box. Every other box (every dev box,
 * every test world) draws **placeholder drafts**: no provider call, no
 * spend, no bytes — `GET /media/local/<id>.svg` renders a labelled stand-in
 * ({@link placeholderSvg}) — and keeps its images to itself.
 *
 * ⚠⚠ The key is kept in a `#` slot and **deleted from `process.env`** at
 * configure, so no game code — an `eval`, a script — can read it; the media
 * store's access key id and secret likewise (`MediaStore.fromEnv`, read
 * here, keeps them in its own `#` slot).
 * `OPENAI_API_KEY` is never read: a dev box with the old key in its `.env`
 * stays placeholder.
 *
 * The provider's money is this class's (D8, P27): {@link generate} returns
 * `costUsd` from the provider's own usage and the price table below; the
 * illustration logic records a number and knows no provider. A policy
 * refusal is an answer (`refused: true`) — the logic re-draws a refused
 * name once from the pen's words (D9). The placeholder refuses a prompt
 * holding any name listed in `IMAGE_PLACEHOLDER_REFUSES` (`|`-separated):
 * the drive's staging of a refused author.
 *
 * A backend class, outside the mudlib: it touches the network. Reached only
 * by `IllustrationLogic` (and the routes, for the stand-in).
 */

import { MediaStore } from './MediaStore';
import { PLACEHOLDER_MODEL } from '../mud/lib/media/Illustration';

/** One image to draw. */
export interface ImageRequest {
  /** The draft's id — its key is {@link ImageClient.keyFor}. */
  id: string;
  prompt: string;
  model: string;
  /** The provider's size, `1024x1536`. */
  size: string;
  quality: string;
  /** Media keys of the images it is drawn FROM (its kind's plate). */
  references: readonly string[];
}

/** What came of it. */
export type ImageAnswer =
  | { ok: true; key: string; model: string; costUsd: number }
  | { ok: false; refused: boolean; failure: string };

/** What the provider charges, US dollars per million tokens (the provider's published rates). */
interface Price {
  textIn: number;
  imageIn: number;
  imageOut: number;
}

/**
 * ⚠ The price table (D8; plan R7 — the owner confirms the rates before the
 * walk's real commission). Matched by model-id prefix, longest first. One
 * row today: gpt-image-1's published rates, which the 2.6 family is priced
 * at until the owner states its own.
 */
const PRICES: ReadonlyArray<{ prefix: string; price: Price }> = [
  { prefix: 'gpt-image', price: { textIn: 5, imageIn: 10, imageOut: 40 } },
];

/** How long the provider is given to answer one image. */
const PROVIDER_TIMEOUT_MS = 180_000;

/** The provider's images endpoints. */
const PROVIDER = 'https://api.openai.com/v1/images';

/** What a failed draft says when the provider gave no image. */
const NO_ANSWER = 'the provider did not answer';

/** What a refused draft says. */
const REFUSED = 'the provider refused it';

export class ImageClient {
  static #current: ImageClient | null = null;

  /** The provider key — null on a placeholder box. Never in `process.env` after configure. */
  readonly #key: string | null;
  readonly #store: MediaStore | null;
  readonly #refuses: readonly string[];
  readonly #fetch: typeof fetch;

  private constructor(key: string | null, store: MediaStore | null, refuses: readonly string[], fetcher: typeof fetch) {
    this.#key = key && store ? key : null;
    this.#store = this.#key ? store : null;
    this.#refuses = refuses;
    this.#fetch = fetcher;
  }

  /**
   * ⭐ Decide, once, what this process draws with (D7) — and take the key
   * out of the environment. Called at backend start; a later call
   * replaces the client (tests).
   */
  static configure(env: NodeJS.ProcessEnv = process.env, fetcher: typeof fetch = fetch): ImageClient {
    const key = env.IMAGE_PROVIDER_KEY?.trim() || null;
    delete env.IMAGE_PROVIDER_KEY;
    const refuses = (env.IMAGE_PLACEHOLDER_REFUSES ?? '')
      .split('|')
      .map((n) => n.trim())
      .filter((n) => n !== '');
    ImageClient.#current = new ImageClient(key, MediaStore.fromEnv(env), refuses, fetcher);
    return ImageClient.#current;
  }

  /** What this process draws with — a placeholder until {@link configure} says otherwise. */
  static current(): ImageClient {
    return (ImageClient.#current ??= new ImageClient(null, null, [], fetch));
  }

  /** Whether this box draws placeholders (no key, or no media store). */
  isPlaceholder(): boolean {
    return this.#key === null;
  }

  /** The key a draft's image is kept at — one immutable object per draft (D4). */
  keyFor(id: string): string {
    return this.isPlaceholder() ? `local/${id}.svg` : `illustration/${id}.png`;
  }

  /** ⭐ Draw one image. Never throws: a failure is an answer. */
  async generate(req: ImageRequest): Promise<ImageAnswer> {
    if (this.isPlaceholder()) {
      const refused = this.#refuses.some((name) => req.prompt.includes(name));
      if (refused) return { ok: false, refused: true, failure: REFUSED };
      return { ok: true, key: this.keyFor(req.id), model: PLACEHOLDER_MODEL, costUsd: 0 };
    }
    return this.#draw(req);
  }

  /**
   * A placeholder draft's stand-in (D7): a plain frame with `text` — the
   * draft's line — in it. No bytes are kept; the route renders it from the
   * record each time.
   */
  placeholderSvg(text: string, shape: 'wide' | 'tall' | 'square' = 'square'): string {
    const [w, h] = shape === 'wide' ? [1536, 1024] : shape === 'tall' ? [1024, 1536] : [1024, 1024];
    const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
      `<rect width="100%" height="100%" fill="#e8e4da"/>` +
      `<rect x="24" y="24" width="${w - 48}" height="${h - 48}" fill="none" stroke="#8a8376" stroke-width="4" stroke-dasharray="24 16"/>` +
      `<text x="50%" y="50%" text-anchor="middle" dominant-baseline="middle" font-family="sans-serif" font-size="40" fill="#5a5448">${escaped}</text>` +
      `</svg>`
    );
  }

  /** The real path: the provider's images API, an edit when there is a reference. */
  async #draw(req: ImageRequest): Promise<ImageAnswer> {
    const store = this.#store!;
    let response: Response;
    try {
      const signal = AbortSignal.timeout(PROVIDER_TIMEOUT_MS);
      const headers = { Authorization: `Bearer ${this.#key!}` };
      if (req.references.length > 0) {
        const form = new FormData();
        form.set('model', req.model);
        form.set('prompt', req.prompt);
        form.set('size', req.size);
        form.set('quality', req.quality);
        form.set('n', '1');
        for (const key of req.references) {
          const ref = await store.get(key);
          if (!ref.ok) {
            console.error(`ImageClient: the reference ${key} could not be read: ${ref.failure}`);
            return { ok: false, refused: false, failure: NO_ANSWER };
          }
          form.append('image[]', new Blob([ref.bytes], { type: 'image/png' }), key.slice(key.lastIndexOf('/') + 1));
        }
        response = await this.#fetch(`${PROVIDER}/edits`, { method: 'POST', headers, body: form, signal });
      } else {
        response = await this.#fetch(`${PROVIDER}/generations`, {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: req.model, prompt: req.prompt, size: req.size, quality: req.quality, n: 1 }),
          signal,
        });
      }
    } catch (err) {
      console.error('ImageClient: the provider did not answer', err);
      return { ok: false, refused: false, failure: NO_ANSWER };
    }
    const body = (await response.json().catch(() => null)) as ProviderBody | null;
    if (!response.ok) {
      if (ImageClient.#isRefusal(response.status, body)) return { ok: false, refused: true, failure: REFUSED };
      console.error(`ImageClient: the provider answered ${response.status}`, body?.error?.message ?? '');
      return { ok: false, refused: false, failure: NO_ANSWER };
    }
    const b64 = body?.data?.[0]?.b64_json;
    if (!b64) return { ok: false, refused: false, failure: NO_ANSWER };
    const key = this.keyFor(req.id);
    const put = await store.put(key, Buffer.from(b64, 'base64'), 'image/png');
    if (!put.ok) {
      console.error(`ImageClient: ${key} could not be stored: ${put.failure}`);
      return { ok: false, refused: false, failure: NO_ANSWER };
    }
    return { ok: true, key, model: req.model, costUsd: ImageClient.costOf(req.model, body?.usage ?? null) };
  }

  /** A policy refusal, as the provider words one. */
  static #isRefusal(status: number, body: ProviderBody | null): boolean {
    if (status !== 400) return false;
    const code = body?.error?.code ?? '';
    return code === 'moderation_blocked' || code === 'content_policy_violation';
  }

  /** ⭐ What a draw cost (D8): the provider's usage at the table's rates, to the cent's hundredth. */
  static costOf(model: string, usage: ProviderUsage | null): number {
    if (!usage) return 0;
    const price = [...PRICES].sort((a, b) => b.prefix.length - a.prefix.length).find((p) => model.startsWith(p.prefix))?.price;
    if (!price) return 0;
    const imageIn = usage.input_tokens_details?.image_tokens ?? 0;
    const textIn = usage.input_tokens_details?.text_tokens ?? Math.max(0, (usage.input_tokens ?? 0) - imageIn);
    const out = usage.output_tokens ?? 0;
    const usd = (textIn * price.textIn + imageIn * price.imageIn + out * price.imageOut) / 1_000_000;
    return Math.round(usd * 10_000) / 10_000;
  }
}

/** The provider's usage report. */
interface ProviderUsage {
  input_tokens?: number;
  output_tokens?: number;
  input_tokens_details?: { text_tokens?: number; image_tokens?: number };
}

/** The provider's answer, as far as this reads it. */
interface ProviderBody {
  data?: Array<{ b64_json?: string }>;
  usage?: ProviderUsage;
  error?: { code?: string; message?: string };
}
