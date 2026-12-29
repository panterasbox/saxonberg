/**
 * ⭐ The trope dictionary (tropes D13–D19) — the singleton that serves the
 * `trope` documents a pack ships, and the endings of them the matcher reads.
 * What a trope IS: `lib/narrative/Trope.ts`.
 *
 * Loads WHOLE on the matcher's first ask (P7: load on use) and answers which
 * endings CLOSE on a beat. With no roster installed it is empty and the matcher
 * returns at once: that is the whole of *"pack absent ⇒ nothing characterizes"*.
 *
 * ⭐ A text names the trope it tells by its WORD (`tells: the-promise`), and
 * {@link byWord} finds it. A word nothing answers to is nobody's trope, and the
 * text reads as it would without it.
 *
 * ⛔⛔ One saved in somebody's home, or in a studio, is served to nobody: not by
 * its word, not on a page, and never to the matcher. Anybody may write there,
 * and the readings are the community's.
 */
import { DocumentCatalogue } from '../../../lib/document/DocumentCatalogue';
import { PersistApi } from '../../../api/persist';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import type { DetectedEnding } from '../../../lib/narrative/Ending';
import { Trope } from '../../../lib/narrative/Trope';

/** Where anybody may write their own. */
const PRIVATE_ROOTS: readonly string[] = ['/home/', '/studio/'];

export default class TropeCatalogue extends DocumentCatalogue<Trope> {
  /** Read from inside a circle, as every document family's catalogue is. */
  static boundaryRole: BoundaryRole = 'commons';

  protected readonly kind = 'trope';

  private _byClosingBeat: Map<string, DetectedEnding[]> | null = null;

  /**
   * ⭐ The endings whose closing step is `beat` — the matcher's first read.
   * Loads every trope document on the first ask and keeps them (`forget`
   * — an edit's go-live — drops the index too).
   */
  public async closingOn(beat: string): Promise<readonly DetectedEnding[]> {
    if (this._byClosingBeat === null) {
      const index = new Map<string, DetectedEnding[]>();
      // A world reads the store; a storeless test reads what it remembered.
      for (const ending of (PersistApi.isConnected() ? await this.all() : this.resident()).flatMap((t) => t.detected())) {
        const b = ending.closingStep().beat;
        index.set(b, [...(index.get(b) ?? []), ending]);
      }
      this._byClosingBeat = index;
    }
    return this._byClosingBeat.get(beat) ?? [];
  }

  public parse(data: Record<string, unknown>, path: string): Trope {
    return new Trope(data, path);
  }

  /** Every one a pack ships, by name. */
  public async roster(): Promise<Trope[]> {
    return (await this.all()).sort((a, b) => a.name.localeCompare(b.name));
  }

  public override async all(): Promise<Trope[]> {
    return (await super.all()).filter((t) => !this.isPrivate(t.path));
  }

  public override async byWord(word: string): Promise<Array<{ path: string; value: Trope }>> {
    return (await super.byWord(word)).filter(({ path }) => !this.isPrivate(path));
  }

  /** ⛔ One in a home is not kept: what is resident answers before the store is asked. */
  public override remember(path: string, value: Trope): Trope {
    this._byClosingBeat = null;
    return this.isPrivate(path) ? value : super.remember(path, value);
  }

  public override forget(paths?: readonly string[]): void {
    super.forget(paths);
    this._byClosingBeat = null;
  }

  private isPrivate(path: string): boolean {
    return PRIVATE_ROOTS.some((root) => path.startsWith(root));
  }
}
