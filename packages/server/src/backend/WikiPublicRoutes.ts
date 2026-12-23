/**
 * WikiPublicRoutes — the wiki's public page (cms D17).
 *
 *   GET /wiki/:ns/:slug   (⭐ ANONYMOUS) → the page as HTML, or the 404 page
 *
 * ⭐ **Anonymous by construction**, as the front page and the press room are:
 * no session read, no cookie, no `req.user`. The read runs under its own
 * root with NOBODY acting (`{ boundary: 'wiki' }`), so the wiki's one gate
 * derives no reader and renders at the guest floor: every fragment above
 * level 0 is deleted inside `WikiApi.publicPage` before anything reaches
 * this file (D23). This file escapes and frames; it filters nothing.
 *
 * ⭐ **The frame is for a reader who runs no script** — a link preview's
 * crawler (Discord included) reads the `og:` tags off the first response,
 * so the page is HTML rendered here, never the client's bundle (C5).
 *
 * ⭐ **A small cache, one flight per path.** A page's composers panel can
 * scan every template row, and an anonymous URL must not be able to make
 * the box do that per request: a rendered page is reused for
 * {@link CACHE_MS}, concurrent requests for one path share one render, and
 * the cache holds at most {@link CACHE_SIZE} paths. The frame (which names
 * the request's own address in `og:url`) is built per request from the
 * cached page. No rate limiter and no setting (D17).
 *
 * Mounted before `express.static` and the SPA catch-all, so `/wiki/…`
 * never falls through to the client.
 */

import type { Express, Request, Response } from 'express';
import { ExecutionContextApi } from '../mud/api/execution-context';
import { Mml } from '../mud/api/mml';
import { WikiApi, type PublicWikiPage } from '../mud/api/wiki';

/** How long a rendered page is reused (D17). */
const CACHE_MS = 60_000;
/** The most paths the cache holds — past it, the oldest entry goes. */
const CACHE_SIZE = 256;
/** A path segment longer than this names no page. */
const MAX_SEGMENT = 120;
/** The site's name, as a link preview shows it. */
const SITE_NAME = 'Saxonberg';

/** One cached read: when it started, and its (possibly still running) answer. */
interface CacheEntry {
  at: number;
  page: Promise<PublicWikiPage | null>;
}

export class WikiPublicRoutes {
  static #cache = new Map<string, CacheEntry>();

  /** Mount the route. Call before `express.static` and the SPA catch-all. */
  public static setup(app: Express): void {
    // ⭐ NO `requireAuth` — deliberately.
    app.get('/wiki/:ns/:slug', async (req, res) => {
      const ns = String(req.params.ns ?? '');
      const slug = String(req.params.slug ?? '');
      const path = `/wiki/${ns}/${slug}`;
      if (ns.length > MAX_SEGMENT || slug.length > MAX_SEGMENT) {
        WikiPublicRoutes.notFound(res, path);
        return;
      }
      let page: PublicWikiPage | null;
      try {
        page = await WikiPublicRoutes.pageAt(path, Date.now());
      } catch (err) {
        console.error(`WikiPublicRoutes: ${path} did not render:`, err);
        res.sendStatus(500);
        return;
      }
      if (page === null) {
        WikiPublicRoutes.notFound(res, path);
        return;
      }
      res
        .status(200)
        .type('html')
        .set('Cache-Control', `public, max-age=${CACHE_MS / 1000}`)
        .send(WikiPublicRoutes.frame(page, WikiPublicRoutes.addressOf(req, page.path)));
    });

    console.info('WikiPublicRoutes: Routes configured');
  }

  /**
   * The page at `path` — from the cache while it is fresh, else one render
   * shared by every request that arrives while it runs. A failed render is
   * not kept: the next request tries again.
   */
  static pageAt(path: string, nowMs: number): Promise<PublicWikiPage | null> {
    const cache = WikiPublicRoutes.#cache;
    const held = cache.get(path);
    if (held && nowMs - held.at < CACHE_MS) return held.page;
    const page = ExecutionContextApi.runRoot(
      WikiPublicRoutes,
      'wiki.public',
      () => WikiApi.publicPage(path),
      { acting: { boundary: 'wiki' } },
    );
    cache.delete(path);
    cache.set(path, { at: nowMs, page });
    while (cache.size > CACHE_SIZE) {
      const oldest = cache.keys().next().value;
      if (oldest === undefined) break;
      cache.delete(oldest);
    }
    page.catch(() => {
      if (cache.get(path)?.page === page) cache.delete(path);
    });
    return page;
  }

  /** Forget every cached page (tests). */
  static clearCache(): void {
    WikiPublicRoutes.#cache.clear();
  }

  /** The page's own address on this site, as a preview names it. */
  private static addressOf(req: Request, path: string): string {
    return `${req.protocol}://${req.get('host') ?? ''}${path}`;
  }

  /** The 404 page: the requested path, said plainly. */
  private static notFound(res: Response, path: string): void {
    const line = `No wiki page at ${path}.`;
    res.status(404).type('html').send(WikiPublicRoutes.document(line, '', `<p>${Mml.toHtml(Mml.escape(line))}</p>`));
  }

  /** A page in the site's frame, with its link-preview tags. */
  static frame(page: PublicWikiPage, url: string): string {
    const title = `${page.title} — the Saxonberg wiki`;
    const head = [
      `<meta property="og:title" content="${Mml.escape(page.title)}">`,
      `<meta property="og:description" content="${Mml.escape(page.lead)}">`,
      `<meta property="og:site_name" content="${SITE_NAME}">`,
      `<meta property="og:type" content="article">`,
      `<meta property="og:url" content="${Mml.escape(url)}">`,
    ].join('\n');
    const guest = page.guestLine === null ? '' : `<p class="guest">${Mml.toHtml(page.guestLine)}</p>`;
    const main = [
      `<h1>${Mml.toHtml(Mml.escape(page.title))}</h1>`,
      `<article>${Mml.toHtml(page.bodyMml)}</article>`,
      guest,
    ].join('\n');
    return WikiPublicRoutes.document(title, head, main);
  }

  /** The site frame — the Saxonberg name, the page, the footer; no game chrome. */
  private static document(title: string, head: string, main: string): string {
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${Mml.escape(title)}</title>
${head}
<style>
body { margin: 0; background: #f6f2ea; color: #2b2620; font: 17px/1.6 Georgia, "Times New Roman", serif; }
header, main, footer { max-width: 44rem; margin: 0 auto; padding: 1rem 1.25rem; }
header { font-variant: small-caps; letter-spacing: 0.08em; border-bottom: 1px solid #d8cfbf; }
header a { color: inherit; text-decoration: none; }
article { white-space: pre-wrap; }
a { color: #7a3b1e; }
blockquote { margin: 1rem 0; padding: 0.5rem 1rem; border-left: 3px solid #d8cfbf; background: #efe8dc; }
pre, code { font-family: "IBM Plex Mono", Menlo, monospace; font-size: 0.9em; }
table { border-collapse: collapse; } th, td { border: 1px solid #d8cfbf; padding: 0.25rem 0.5rem; }
.guest { color: #6b6257; font-style: italic; }
footer { border-top: 1px solid #d8cfbf; }
</style>
</head>
<body>
<header><a href="/">${SITE_NAME}</a></header>
<main>
${main}
</main>
<footer><a href="/">Read this in the game</a></footer>
</body>
</html>
`;
  }
}

