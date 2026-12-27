/**
 * PlaceSettingCatalogue — the singleton that serves the `place-setting`
 * documents (the patterns a surface is laid to: `plain`, `bar`, `hold`; any
 * pack's `content/place-settings/`), reached as
 * `ContainmentApi.placeSettings()`. What one IS: `lib/spatial/PlaceSetting.ts`.
 *
 * Loaded on use: by the word a person says, by a surface's own row, or all of
 * them for the line that lists them.
 */

import { DocumentCatalogue } from '../../../lib/document/DocumentCatalogue';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';
import type { ActRefusal } from '../../../lib/craft/ActPlan';
import type { Stuff } from '../../../lib/stuff/Stuff';
import { PlaceSetting, type SettingPiece } from '../../../lib/spatial/PlaceSetting';
import { Placements } from '../../../lib/spatial/Placement';
import { GrammarApi } from '../../../api/grammar';
import { MixinApi } from '../../../api/mixin';

const KEYS: readonly string[] = ['order', 'occasion', 'perPlace', 'shared'];
const PIECE_KEYS: readonly string[] = ['piece', 'kinds', 'where'];
/** What a table is laid to where neither it nor its place says. */
const PLAIN = '/base-library/place-settings/plain';

export type SettingAnswer =
  | { ok: true; setting: PlaceSetting }
  | ActRefusal<'no-such-setting', { word: string; known: string }>;

export default class PlaceSettingCatalogue extends DocumentCatalogue<PlaceSetting> {
  /** A reference catalogue everyone reads (the commons). */
  static boundaryRole: BoundaryRole = 'commons';

  protected readonly kind = 'place-setting';

  /** Validate a place-setting document at `path` (the installer's validator too); throws naming what is wrong. */
  public parse(data: Record<string, unknown>, path: string): PlaceSetting {
    const why = (r: string): never => {
      throw new Error(`place setting '${path}': ${r}`);
    };
    for (const key of Object.keys(data)) if (!KEYS.includes(key)) why(`has no '${key}' (${KEYS.join(', ')})`);
    const { order = Infinity, occasion = '' } = data;
    if (typeof order !== 'number') return why('order is a number');
    if (typeof occasion !== 'string') return why('occasion is a word');
    const piecesOf = (key: 'perPlace' | 'shared'): SettingPiece[] => {
      const list = data[key] ?? [];
      if (!Array.isArray(list)) return why(`${key} is a list of pieces`);
      return list.map((raw: unknown) => {
        const { piece, kinds, where = Placements.ON, ...rest } = (raw ?? {}) as Record<string, unknown>;
        if (Object.keys(rest).length > 0) why(`a piece has no '${Object.keys(rest)[0]}' (${PIECE_KEYS.join(', ')})`);
        if (typeof piece !== 'string' || piece === '') return why(`each of ${key} names its piece`);
        if (typeof where !== 'string' || !where.startsWith('/')) return why(`'${piece}' sits somewhere by a placement's path`);
        const doFor: unknown = kinds ?? [piece];
        if (!Array.isArray(doFor) || doFor.length === 0 || doFor.some((k) => typeof k !== 'string' || k === '')) {
          return why(`'${piece}' lists the kinds of thing that will do for it`);
        }
        return { piece, kinds: doFor as string[], where };
      });
    };
    const [perPlace, shared] = [piecesOf('perPlace'), piecesOf('shared')];
    if (perPlace.length + shared.length === 0) why('is made of no pieces');
    return new PlaceSetting(path, { order, occasion, perPlace, shared });
  }

  /**
   * ⭐ The setting to lay `surface` to: the one asked for by its word, else the
   * surface's own, else what the place's house rules say, else plain. ⛔ Never
   * anybody's culture: the game does not guess how a person eats.
   */
  public async settingFor(surface: Stuff, word = ''): Promise<SettingAnswer> {
    if (word !== '') {
      const all = (await this.all()).sort((a, b) => a.getOrder() - b.getOrder() || (a.word() < b.word() ? -1 : 1));
      const named = GrammarApi.nameAmong(
        `"${word}"`,
        all.map((s) => ({ value: s, keywords: [s.word()], title: s.word() })),
      );
      if (named.kind === 'one') return { ok: true, setting: named.one };
      const known = GrammarApi.joinList(all.map((s) => s.word()), { serial: false });
      return { ok: false, reason: 'no-such-setting', facts: { word, known } };
    }
    const own = MixinApi.isPlacing(surface) ? surface.getPlaceSetting() : '';
    return { ok: true, setting: own !== '' ? await this.ensure(own) : await this.ofPlace(surface) };
  }

  private async ofPlace(surface: Stuff): Promise<PlaceSetting> {
    const place = MixinApi.isContainable(surface) ? surface.getEnclosingPlace() : null;
    // ⚠ Imported on use: a place stands above a surface in the import graph.
    const [{ default: Location }, { Commons }] = await Promise.all([
      import('../../../lib/place/Location'),
      import('../../../lib/cleanliness/Commons'),
    ]);
    const word = place instanceof Location ? await new Commons(place).setting() : null;
    if (word !== null) {
      const [found] = await this.byWord(word);
      if (found) return found.value;
      const { DiagnosticApi } = await import('../../../api/diagnostics');
      await DiagnosticApi.record({
        path: place?.getTemplatePath() ?? surface.stuffId,
        severity: 'warning',
        message: `the house rules here lay a table as '${word}', and no setting goes by that; it is laid plain`,
      });
    }
    return this.ensure(PLAIN);
  }
}
