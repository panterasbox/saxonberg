/**
 * ReadingCatalogue — the self-warming home of the authored channel
 * roster (the `MaterialCatalogue` shape): ⭐ **the kernel's one infix
 * dictionary for platform verbs over pack rows.**
 *
 * Every `Reading` row under any root's `idea/reading/` subtree is stood
 * up as a live singleton and indexed by the token a player types. That
 * is the whole registration story for a channel: **install the pack,
 * get the channel**. No kernel list, no stanza in a platform view, no
 * boot sequencer line.
 *
 * ⭐ The same read keeps the **meter keepers** (power-utility S17): a
 * `MeterKeeper` row at `<root>/idea/meter/<kind>` is what the platform's
 * `power` verb asks a pack for a premises' meter. Its path is indexed by
 * kind in the same warm, and the keeper itself is stood up on use
 * ({@link meterKeeper}) — the `analyze` ↔ `Reading` split, one verb over.
 *
 * ⚠⚠ **It warms lazily as well as at `onCreate`.** The
 * reference-Idea-inert-at-boot trap has bitten this repo three times —
 * a roster nothing stands up reads null forever on a fresh process and
 * every consumer silently answers "no such thing". The verbs resolve a
 * channel on *every* dispatch, so the dispatch path must not depend on
 * boot order: {@link warmed} warms on the first miss and the second call
 * is an index read.
 *
 * ⭐ Idempotent by construction — `StuffApi.singleton` no-ops a row that
 * is already live — so a pack go-live re-warms and picks up new channels
 * without a restart.
 */

import type { NameAnswer } from '../../../api/grammar';
import { NameIndex } from '../../../lib/collections/NameIndex';
import { Idea } from '../../../lib/stuff/Idea';
import Reading from '../../../lib/instrument/Reading';
import { StuffApi } from '../../../api/stuff';
import { Template } from '../../../lib/stuff/Template';
import { MixinApi } from '../../../api/mixin';
import { METER_KEEPER_INFIX, type MeterKeeper } from '../../../lib/supply/MeterKeeper';
import type { VetoResult } from '../../../lib/errors';
import { TemplatePaths } from '../../../lib/paths';
import type { EvictionContext, Stuff } from '../../../lib/stuff/Stuff';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';

/** Where this singleton lives. */
export const READING_CATALOGUE_PATH = TemplatePaths.readingCatalogue;

/** The branches this dictionary reads, under any root: readings, then meter keepers. */
const DICTIONARY_INFIXES = [Reading.PATH_INFIX, METER_KEEPER_INFIX] as const;

const ReadingCatalogueBase = Idea;

export default class ReadingCatalogue extends ReadingCatalogueBase {
  /** The roster of channels the installed packs ship; nothing a player types changes it. */
  static boundaryRole: BoundaryRole = 'commons';

  /** channel token → the live Reading. Rebuilt by {@link warm}. */
  private byChannel = new Map<string, Reading>();

  /** The same readings, by the words they answer to; loaded with {@link byChannel}. */
  private byWord = new NameIndex<Reading>((a, b) => a.getChannel().localeCompare(b.getChannel()));

  /** meter kind → its keeper's row path (stood up on use). Rebuilt by {@link warm}. */
  private keeperRows = new Map<string, string>();

  /** Whether {@link warm} has completed at least once. */
  private warmedOnce = false;

  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }

  public canDestruct(): VetoResult {
    return {
      ok: false,
      reason: 'ReadingCatalogue is a system singleton; never destructed',
    };
  }

  public override async onCreate(_context?: unknown): Promise<void> {
    await this.warm();
  }

  /**
   * The channel a player typed, warming the roster if nothing has yet.
   * `null` when no installed pack ships that channel — which is the
   * honest answer, and what the verbs turn into *"there is no reading
   * called 'x'"*.
   *
   * ⚠ It takes RAW player text and normalizes it here, because every
   * caller has raw player text and there is exactly one right answer to
   * what `  Light ` means. This lived one tier up until the tier was
   * collapsed; a lookup key rule belongs to the index that is keyed by
   * it, or the next caller invents a second one.
   */
  public async warmed(channel: string): Promise<Reading | null> {
    const key = ReadingCatalogue.key(channel);
    if (key === '') return null;
    if (!this.warmedOnce) await this.warm();
    return this.byChannel.get(key) ?? null;
  }

  /**
   * ⭐⭐ The readings a player's words name (naming overhaul D-C5 rule 4):
   * a channel answers to its token (and its words), by the one rule —
   * article, plural, word start; a shared word is a tie the verb asks
   * between. Warms the roster first.
   */
  public async readingNamed(text: string): Promise<NameAnswer<Reading>> {
    if (!this.warmedOnce) await this.warm();
    return this.byWord.named(text);
  }

  /** Every channel installed, warming first. Alphabetical by token. */
  public async allWarmed(): Promise<Reading[]> {
    if (!this.warmedOnce) await this.warm();
    return [...this.byChannel.values()].sort((a, b) =>
      a.getChannel().localeCompare(b.getChannel()),
    );
  }

  /**
   * ⭐ The keeper of `kind`'s meters (`power`) — its row found under any
   * root's `idea/meter/` and stood up on use — or `null` where no installed
   * pack keeps that kind of meter (the honest answer: *There's no meter
   * here.*). Warms the roster first.
   */
  public async meterKeeper(kind: string): Promise<(Stuff & MeterKeeper) | null> {
    if (!this.warmedOnce) await this.warm();
    const path = this.keeperRows.get(kind);
    if (path === undefined) return null;
    const keeper = await StuffApi.singleton<Stuff>(path);
    return keeper !== null && MixinApi.isMeterKeeper(keeper) ? keeper : null;
  }

  /** The index as it stands, with no warm. Cold reads empty, honestly. */
  public peek(channel: string): Reading | null {
    return this.byChannel.get(ReadingCatalogue.key(channel)) ?? null;
  }

  /** The one normalization of a channel token. */
  private static key(channel: string): string {
    return channel.trim().toLowerCase();
  }

  /**
   * Stand up every authored `Reading` row as a live singleton and index
   * it by channel. Public so a pack go-live can re-warm. Returns the
   * count indexed.
   */
  public async warm(): Promise<number> {
    // One read of the dictionary's branches — readings and meter keepers.
    const templates = (
      await Promise.all(DICTIONARY_INFIXES.map((infix) => Template.findByPathInfix(infix)))
    ).flat();
    const index = new Map<string, Reading>();
    const keepers = new Map<string, string>();
    const isReading = new Map<string, boolean>();
    for (const tpl of templates) {
      if (tpl.abstract === true) continue; // a kind: never stood up (idea-rows D2.1)
      const kind = meterKindOf(tpl.path);
      if (kind !== null) {
        // A keeper is indexed by its kind and stood up on use.
        const prior = keepers.get(kind);
        if (prior !== undefined && prior !== tpl.path) {
          console.warn(
            `ReadingCatalogue: meter '${kind}' kept twice — '${prior}' keeps it, '${tpl.path}' ignored`,
          );
          continue;
        }
        keepers.set(kind, tpl.path);
        continue;
      }
      if (!isReading.has(tpl.class)) {
        isReading.set(tpl.class, await isReadingClass(tpl.class));
      }
      if (!isReading.get(tpl.class)) continue;
      try {
        const reading = await StuffApi.singleton<Reading>(tpl.path);
        const channel = reading.getChannel();
        if (channel === '') {
          console.warn(`ReadingCatalogue: '${tpl.path}' names no channel`);
          continue;
        }
        // ⚠ Two packs claiming one channel token is an authoring
        // collision, not a merge. First warmed wins and the second is
        // named, because a silent overwrite is how a trade's reading
        // disappears without anybody typing anything different.
        const prior = index.get(channel);
        if (prior && prior !== reading) {
          console.warn(
            `ReadingCatalogue: channel '${channel}' claimed twice — ` +
              `'${prior.getTemplatePath()}' keeps it, '${tpl.path}' ignored`,
          );
          continue;
        }
        index.set(channel, reading);
      } catch (err) {
        console.warn(`ReadingCatalogue: '${tpl.path}' failed to stand up:`, err);
      }
    }
    this.byChannel = index;
    this.byWord.replaceWith(
      [...index.values()].map((r) => ({
        value: r,
        keywords: [r.getChannel(), r.getChannel().replace(/-/g, ' ')],
        title: r.getChannel(),
      })),
    );
    this.keeperRows = keepers;
    this.warmedOnce = true;
    console.info(`ReadingCatalogue: ${index.size} reading channel(s) live`);
    return index.size;
  }

  /** Drop the index so the next read re-warms (a pack install / go-live). */
  public invalidateCache(): void {
    this.byChannel = new Map();
    this.byWord.replaceWith([]);
    this.keeperRows = new Map();
    this.warmedOnce = false;
  }
}

/**
 * The meter kind a keeper row's path names — the leaf right under
 * `idea/meter/` (`/system/energy/idea/meter/power` → `power`) — or `null`
 * for a row that is not a keeper's.
 */
function meterKindOf(path: string): string | null {
  const at = path.lastIndexOf(METER_KEEPER_INFIX);
  if (at < 0) return null;
  const leaf = path.slice(at + METER_KEEPER_INFIX.length);
  return leaf === '' || leaf.includes('/') ? null : leaf;
}

/** Does `classPath` resolve to a class extending `Reading`? */
async function isReadingClass(classPath: string): Promise<boolean> {
  try {
    const cls = (await StuffApi.loadClassByPath(classPath)) as {
      prototype?: unknown;
    };
    return typeof cls === 'function' && cls.prototype instanceof Reading;
  } catch {
    return false;
  }
}
