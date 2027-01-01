/**
 * ⭐⭐ **One birth path** (AC 1).
 *
 * A card exists because a **command** caused the server to push it.
 * The client no longer infers one from a changed query result, and it
 * cannot ask for one either.
 *
 * ⚠ **The strongest guarantee here is not a grep — it is the wire.**
 * `MqlSubscribeMessage` carries no field that could name a card; the
 * only thing a client may still open for itself is the widget shelf's
 * `chrome: 'self'` subscription, which is not a card. A source scan
 * cannot be defeated by a clever call site; a missing protocol field
 * cannot be used at all. The scans below are the second line.
 *
 * ⚠ Every scan asserts a COUNT. A guard that can pass by matching
 * nothing is not a guard (testing.md check 1).
 */

import '../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join, relative } from 'path';
import { CARD_IDS, SHIPPED_ARRANGEMENT_CARDS } from '@saxonberg/types';

const HERE = dirname(fileURLToPath(import.meta.url));
const SERVER_SRC = join(HERE, '..', '..', '..');
const CLIENT_SRC = join(SERVER_SRC, '..', '..', 'client', 'src');

function sourceFiles(root: string): string[] {
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) {
        if (entry === 'node_modules' || entry === 'dist') continue;
        walk(full);
        continue;
      }
      if (/\.(ts|tsx)$/.test(entry)) out.push(full);
    }
  };
  walk(root);
  return out;
}

const CONTENT_ROOT = join(SERVER_SRC, '..', '..', 'content');

/**
 * ⚠⚠ **A pack can mint a card, and the scans have to know it.**
 *
 * The card vocabulary stays kernel — `CardId` is a closed union in
 * `@saxonberg/types` — but since content packs began shipping `src/`,
 * the CONTROLLER that opens a row may live in a pack. `analyze ground`
 * is the first: the `survey` row is declared in the kernel catalogue and
 * opened from `trade-mining`.
 *
 * ⚠ A scan that walked only `src/mud` was wrong in BOTH directions. It
 * called `survey` an orphan no command could open (it was reachable),
 * and it would have let a pack mint a card with no declared site at all
 * (it was not looking). Widening it is the fix; the site list below is
 * still asserted as a set, so a pack mint is a deliberate edit here.
 */
function packSourceFiles(): string[] {
  const out: string[] = [];
  for (const pack of readdirSync(CONTENT_ROOT).sort()) {
    const src = join(CONTENT_ROOT, pack, 'src');
    if (!existsSync(src) || !statSync(src).isDirectory()) continue;
    out.push(...sourceFiles(src));
  }
  return out;
}

/** Stable id for a scanned file — kernel-relative, or `content/<pack>/…`. */
function idOf(file: string): string {
  return relative(SERVER_SRC, file)
    .replace(/\\/g, '/')
    .replace(/^(\.\.\/)+/, '');
}

describe('a card is born on the server, or not at all', () => {
  it('⭐ the wire cannot name a card — only the one chrome subscription', () => {
    const typesFile = join(
      SERVER_SRC,
      '..',
      '..',
      'types',
      'src',
      'index.ts',
    );
    const text = readFileSync(typesFile, 'utf8');
    const start = text.indexOf('export interface MqlSubscriptionParams');
    expect(start).toBeGreaterThan(-1);
    const end = text.indexOf('\n}', start);
    const body = text.slice(start, end);

    // The one field a client may still name.
    expect(body).toContain("chrome?: 'self'");
    // …and nothing that would name a card.
    for (const forbidden of ['card?:', 'subject?:', 'hold?:', 'holdSubject?:']) {
      expect(body, `MqlSubscriptionParams must not carry ${forbidden}`).not.toContain(
        forbidden,
      );
    }
    // Not even by value: no CardId ever reaches this message.
    expect(body).not.toContain('CardId');
  });

  it('every server-side mint goes through CardApi.open or interactive.pushCard', () => {
    const files = [
      ...sourceFiles(join(SERVER_SRC, 'mud')),
      ...packSourceFiles(),
    ].filter((f) => !f.includes('__tests__'));
    expect(files.length).toBeGreaterThan(500);

    const sites: string[] = [];
    for (const file of files) {
      const rel = idOf(file);
      // The substrate itself is where minting is IMPLEMENTED.
      if (rel === 'mud/platform/idea/registry/CardRegistry.ts') continue;
      if (rel === 'mud/platform/idea/api/CardLogic.ts') continue;
      if (rel === 'mud/api/card.ts') continue;
      // The Interactive method surface (Phase E) is the substrate's
      // instance face — its forwards are the implementation, not a mint.
      if (rel === 'mud/platform/idea/Interactive.ts') continue;
      const text = readFileSync(file, 'utf8');
      for (const m of text.matchAll(
        /CardApi\.open\(|\.(pushCard|applyCardArrangement|showInTerminal)\(/g,
      )) {
        sites.push(`${rel}:${m[0].startsWith('CardApi') ? 'open' : m[1]!}`);
      }
      /*
       * ⚠ Nothing outside the substrate touches the registry directly.
       * The gate already refuses it at runtime; this catches an attempt
       * at review time, where it is cheaper to explain.
       */
      expect(text, `${rel} must not reach the CardRegistry directly`).not.toMatch(
        /findByTemplatePath<[^>]*CardRegistry/,
      );
    }

    /*
     * ⭐ Every shipped mint site, by name.
     *
     * Eight controllers open cards directly (nine calls — `look` opens
     * two). The libations build's `house stock` is born through a
     * DISPLAY: `display.show(...)` PUSHES the card to every viewer who
     * sees the screen (the holder among them) — the onlooker's card is a
     * fact the server pushes, so the display is a birth path, not a
     * second one. A display drives itself, so the mint site is the mixin. Three more apply an ARRANGEMENT: `cockpit mode`, `cockpit
     * layout`, and the client mixin's `openArrangement`, called from
     * `Avatar.enter` — which is what made a saved workspace something
     * you can simply return to rather than something you have to
     * switch modes twice to get back.
     *
     * ⭐ That third one moved from `Avatar.ts` to
     * `SaxonbergClient.ts`: a pushed card is PROTOCOL any client
     * renders, but *which cards an arrangement opens* is one client's
     * answer, so the site belongs with the vocabulary. And the
     * prompt substrate PUSHES, because a question is the one card
     * nobody types a command to get. And `sense` opens one because
     * ARRIVAL auto-senses — walking into a room is how most room cards
     * are born, and nobody types a command for that either.
     *
     * ⭐ `analyze soil` is the second pack site and the deliberate edit
     * this assertion exists to force. It is the same shape as the first
     * — a survey card that is a PROJECTION of the reader's own beliefs
     * about a piece of country, born from a command they typed — and
     * both ride the `survey` kind `analyze` already declares.
     *
     * Asserted as a SET so a new one is a deliberate edit here rather
     * than a silent widening.
     */
    expect(sites.sort()).toEqual(
      [
        'content/trade-farming/source/idea/reading/SoilSurveyReading.ts:open',
        'content/trade-mining/source/idea/reading/GroundReading.ts:open',
        'mud/lib/connection/SaxonbergClient.ts:applyCardArrangement',
        'mud/lib/display/Display.ts:pushCard',
        'mud/platform/idea/api/PromptLogic.ts:pushCard',
        'mud/platform/idea/cmd/author/CmsController.ts:open',
        // ⭐ images D14: `illustrate <thing>` opens the label's card,
        // `illustrate --set <path>` the set's — two calls, two kinds.
        'mud/platform/idea/cmd/author/illustrate/IllustrateController.ts:open',
        'mud/platform/idea/cmd/author/illustrate/IllustrateController.ts:open',
        'mud/platform/idea/cmd/author/StudioController.ts:open',
        // ⭐ the inbox build: `inbox` and `notifications` open one card, `log` its own.
        'mud/platform/idea/cmd/device/notifications/NotificationsListController.ts:open',
        'mud/platform/idea/cmd/shell/log/LogListController.ts:open',
        'mud/platform/idea/cmd/social/people/inbox/InboxListController.ts:open',
        'mud/platform/idea/cmd/perception/LookController.ts:open',
        'mud/platform/idea/cmd/perception/LookController.ts:open',
        // ⭐ `map` opens the navigator (client-surface, 2026-11-01).
        'mud/platform/idea/cmd/perception/MapController.ts:open',
        // ⭐ `read` opens a book, or a text on a phone, as a page.
        'mud/platform/idea/cmd/perception/ReadController.ts:open',
        'mud/platform/idea/cmd/perception/SenseController.ts:open',
        'mud/platform/idea/cmd/shell/cockpit/CockpitModeController.ts:applyCardArrangement',
        // ⭐ client-surface D6/D10: a terminal is a card, opened by
        // `cockpit terminal`; settings are a card, opened by `settings`.
        'mud/platform/idea/cmd/shell/cockpit/CockpitTerminalController.ts:showInTerminal',
        'mud/platform/idea/cmd/shell/client-layout/ClientLayoutRecallController.ts:applyCardArrangement',
        'mud/platform/idea/cmd/shell/settings/SettingsListController.ts:open',
        // ⭐ the which build: `which` / `which ~` open the one `which` card.
        'mud/platform/idea/cmd/shell/WhichController.ts:open',
        'mud/platform/idea/cmd/shell/WhichRelationsController.ts:open',
        'mud/platform/idea/cmd/social/people/WhoController.ts:open',
        // ⭐ standing plan W9: `standing receipt <#line>` opens one line as a card.
        'mud/platform/idea/cmd/social/people/standing/StandingReceiptController.ts:open',
        // ⭐ broadcast-ready D10: bare `rodney` (was `stream`) opens the controls card.
        'mud/platform/idea/cmd/stream/rodney/RodneyController.ts:open',
        'mud/platform/idea/cmd/system/git/GitStatusController.ts:open',
        'mud/platform/idea/cmd/system/help/HelpControllerBase.ts:open',
        'mud/platform/idea/cmd/system/press/PressReadController.ts:open',
        'mud/platform/idea/cmd/system/wiki/WikiControllerBase.ts:open',
      ].sort(),
    );
  });

  it('⚠ every `opens_card:` names a real card, and every mint is declared', () => {
    const yamls: string[] = [];
    const walk = (dir: string): void => {
      for (const entry of readdirSync(dir)) {
        const full = join(dir, entry);
        if (statSync(full).isDirectory()) walk(full);
        else if (entry.endsWith('.yaml')) yamls.push(full);
      }
    };
    // ⚠ Every pack's content, not just the platform's: a pack ships
    // command views of its own, and an `opens_card:` naming a card that
    // does not exist is exactly as broken there.
    for (const pack of readdirSync(CONTENT_ROOT).sort()) {
      const content = join(CONTENT_ROOT, pack, 'content');
      if (!existsSync(content) || !statSync(content).isDirectory()) continue;
      walk(content);
    }
    expect(yamls.length).toBeGreaterThan(50);

    const declared = new Set<string>();
    for (const file of yamls) {
      const text = readFileSync(file, 'utf8');
      for (const m of text.matchAll(/^opens_card:\s*(.+)$/gm)) {
        const raw = m[1]!.trim();
        const ids = raw.startsWith('[')
          ? raw.slice(1, -1).split(',').map((x) => x.trim())
          : [raw];
        for (const id of ids) {
          expect(
            (CARD_IDS as readonly string[]).includes(id),
            `${relative(SERVER_SRC, file)} declares unknown card '${id}'`,
          ).toBe(true);
          declared.add(id);
        }
      }
    }
    /*
     * Every row a command opens. `prompt` is the one that is PUSHED —
     * there is no verb for being asked a question — and it is the only
     * one absent here.
     */
    expect([...declared].sort()).toEqual(
      [
        // ⭐ The page a reader has open.
        'book',
        'cms',
        'git',
        // ⭐ An image's label and a set of them (images D14).
        'illustration',
        'illustration-set',
        // ⭐ The session's log, and what reached you (the inbox build).
        'log',
        // ⭐ `map` opens the navigator (client-surface, 2026-11-01).
        'map',
        'news',
        'notifications',
        // ⭐ One standing line opened (standing plan W9).
        'receipt',
        'settings',
        'stock',
        // ⭐ The stream controls (broadcast-ready D10).
        'stream',
        'studio',
        'subject',
        'survey',
        // ⭐ What you can type here (the which build).
        'which',
        'who',
        'wiki',
      ].sort(),
    );
  });

  /**
   * ⚠⚠ **Found by DRIVING.** A verb whose card is reachable only by an
   * arrangement contradicts the governing rule; a verb-level validator
   * makes it exactly that for anyone the validator refuses.
   *
   * `press` carried `requiresPublisher` at VERB level, so a player
   * holding no publishing position was refused *"there is nobody you
   * can press as"* for a bare `press` — a publishing answer to a
   * reading question. The gate moved to the publishing SUBCOMMANDS.
   */
  it('⚠⚠ no card-opening verb is gated by a verb-level validator its READ does not need', () => {
    const press = readFileSync(
      join(SERVER_SRC, '..', '..', 'content', 'platform', 'content', 'platform', 'cmd', 'system', 'press.yaml'),
      'utf8',
    );
    // The verb itself gates nothing — bare `press` is the read.
    expect(press).toMatch(/^validators: \[\]$/m);
    // ⭐ …and the read is its own shape now (controller-liquidity W7a):
    // it opens the card and gates nothing.
    const read = readFileSync(
      join(SERVER_SRC, '..', '..', 'content', 'platform', 'content', 'platform', 'cmd', 'system', 'press-read.yaml'),
      'utf8',
    );
    expect(read).toMatch(/^validators: \[\]$/m);
    expect(read).toMatch(/^opens_card: news$/m);
    // …and each publishing subcommand carries the gate itself. Three,
    // asserted as a count: a gate that quietly moved to two of three
    // would be a hole.
    expect(
      [...press.matchAll(/requiresPublisher/g)].length,
      'post / edit / retract must each carry the publisher gate',
    ).toBe(3);
  });

  it('the CLIENT never writes into the card set except from a card-* envelope', () => {
    const files = sourceFiles(CLIENT_SRC).filter(
      (f) => !f.includes('__tests__'),
    );
    expect(files.length).toBeGreaterThan(50);

    /*
     * ⚠ The store's own mutators are the seam. Only the envelope
     * handler in `useCardFeed` may call them — every other caller would
     * be the client inventing a card, which is the inference this build
     * retires.
     */
    const writers: string[] = [];
    for (const file of files) {
      const rel = relative(CLIENT_SRC, file).replace(/\\/g, '/');
      if (rel === 'store/cardFeedSlice.ts') continue;
      const text = readFileSync(file, 'utf8');
      if (/\.(openCard|closeCard|setCardRecords|setCardPinnedState)\(/.test(text)) {
        writers.push(rel);
      }
    }
    expect(writers).toEqual(['components/cards/useCardFeed.ts']);
  });
});

/**
 * ⭐⭐ **Every declared card kind has a way to be BORN.**
 *
 * The site list above enumerates eleven mint sites by name and would
 * have gone on passing forever with a card kind that had none — which
 * is exactly what happened: `prompt` was a full catalogue row with a
 * settle path, a client body and five green tests, and **`CardApi.push`
 * had zero production callers**. The card could not exist. Found by
 * driving `wiki create`: the prompt strip opened and the feed stayed
 * empty.
 *
 * ⚠ The list and this are different questions — *is every mint
 * accounted for* versus *is every kind reachable* — and a build needs
 * both. This one is the harder half to notice missing.
 */
describe('a declared card is a reachable card', () => {
  it('⭐ every CardId is minted by a command or shipped in an arrangement', () => {
    const files = [
      ...sourceFiles(join(SERVER_SRC, 'mud')),
      ...packSourceFiles(),
    ].filter((f) => !f.includes('__tests__'));
    const born = new Set<string>();

    // Named in a shipped arrangement — pushed at login / mode switch.
    for (const byArrangement of Object.values(SHIPPED_ARRANGEMENT_CARDS)) {
      for (const list of Object.values(byArrangement)) {
        for (const c of list) born.add(typeof c === 'string' ? c : c.cardId);
      }
    }

    // Minted directly by server code.
    for (const file of files) {
      const rel = idOf(file);
      if (rel === 'mud/platform/idea/registry/CardRegistry.ts') continue;
      if (rel === 'mud/platform/idea/api/CardLogic.ts') continue;
      if (rel === 'mud/api/card.ts') continue;
      const text = readFileSync(file, 'utf8');
      for (const m of text.matchAll(
        // ⚠ `[a-z-]`: a card id may be hyphenated (`illustration-set`).
        /CardApi\.open\(\s*[A-Za-z0-9_.]+\s*,\s*['"]([a-z-]+)['"]|\.pushCard\(\s*['"]([a-z-]+)['"]/g,
      )) {
        born.add((m[1] ?? m[2])!);
      }
      // Minted through a DISPLAY — `<screen>.show({ kind: 'card',
      // cardId: 'x' })` pushes via `CardApi.push` for every viewer who
      // sees the screen (display.md).
      for (const m of text.matchAll(
        /\.show\([^;]*?cardId:\s*['"]([a-z]+)['"]/g,
      )) {
        born.add(m[1]!);
      }
      // ⭐ A terminal is born by `cockpit terminal` and by every mode
      // entry (the primary) — `showInTerminal` / the mode's filter.
      if (/\.showInTerminal\(/.test(text)) born.add('terminal');
    }

    const orphans = CARD_IDS.filter((id) => !born.has(id));
    expect(
      orphans,
      `these card kinds are declared but nothing can open them: ${orphans.join(', ')}`,
    ).toEqual([]);
    // ⚠ A scan that matched nothing would pass identically.
    expect(born.size).toBeGreaterThanOrEqual(CARD_IDS.length);
  });
});
