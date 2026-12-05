/**
 * A part's condition moves something another subsystem already reads
 * (assembly AC 11): a lantern's cracked pane darkens it; a chair's failed
 * cushion leaves you on the bare frame.
 */
import '../../../test-bootstrap';
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import Lamp from '../thing/Lamp';
import Furniture from '../thing/Furniture';
import Vat from '../thing/Vat';
import Timber from '../thing/Timber';
import { MixinApi } from '../../api/mixin';
import { WorldClockApi } from '../../api/worldclock';
import { StuffApi } from '../../api/stuff';
import { Quantity } from '../../lib/quantity';
import { makeStuff } from '../../lib/security/__tests__/test-setup';
import type { PartLine } from '../../lib/craft/Assembled';
import { rememberShippedJoints } from '../../lib/craft/__tests__/joint-fixtures';

function line(part: string, role: PartLine['role'], failed = 0, condition = 1): PartLine {
  return { part, template: `/x/${part}`, count: 1, role, material: '', grade: 'fair', condition, failed, makers: [] };
}

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

beforeEach(() => {
  rememberShippedJoints();
});

describe('a part moves another subsystem', () => {
  it('⭐ a cracked pane lets out a fraction of the light; a sound one all of it', () => {
    vi.spyOn(Object.getPrototypeOf(Lamp.prototype), 'getEmittedFlux').mockReturnValue(
      Quantity.of(100, 'lumen'),
    );
    const lantern = makeStuff(() => new Lamp());
    lantern.recordAssembly([line('body', 'structural'), line('pane', 'facing')], []);
    expect(lantern.getEmittedFlux().rawValue()).toBeCloseTo(100, 6);
    lantern.recordAssembly([line('body', 'structural'), line('pane', 'facing', 1)], []);
    expect(lantern.getEmittedFlux().rawValue()).toBeCloseTo(35, 6);
  });

  it('⭐ a failed cushion leaves you on the bare frame; a worn frame rests worse', () => {
    vi.spyOn(Object.getPrototypeOf(Furniture.prototype), 'getRestQuality').mockReturnValue(0.8);
    const chair = makeStuff(() => new Furniture());
    chair.recordAssembly([line('frame', 'structural'), line('cushion', 'wear')], []);
    expect(chair.getRestQuality()).toBeCloseTo(0.8, 6);
    chair.recordAssembly([line('frame', 'structural'), line('cushion', 'wear', 1)], []);
    expect(chair.getRestQuality()).toBeCloseTo(0.4, 6);
    chair.recordAssembly([line('frame', 'structural', 0, 0.5), line('cushion', 'wear')], []);
    expect(chair.getRestQuality()).toBeCloseTo(0.4, 6);
  });

  it('⭐⭐ a cask left EMPTY dries out and its hoops ride loose — every stave sound', () => {
    let nowS = 1_000_000;
    WorldClockApi._setNowProviderForTesting(() => nowS);
    const cask = makeStuff(() => new Vat());
    cask.recordAssembly(
      [line('stave', 'structural')],
      [{ key: 'hooping', method: '/trade/coopering/joints/hooped', members: ['stave'], tension: 1, maker: '' }],
    );
    expect(cask.getClosure()).toBe('liquidTight'); // first empty read starts the clock
    const t0 = WorldClockApi.getNow().rawValue();
    while (WorldClockApi.getNow().rawValue() - t0 < 8 * 86_400) nowS += 10_000_000;
    expect(cask.getClosure()).toBe('open');
    expect(cask.failedLines()).toEqual([]);
    expect(cask.slackJoints().map((j) => j.key)).toEqual(['hooping']);
    WorldClockApi._resetForTesting();
  });

  it('⭐ ONE piece (repair D4): a carboy never weeps, a torch shines whole, a stool rests as it did', () => {
    let nowS = 1_000_000;
    WorldClockApi._setNowProviderForTesting(() => nowS);
    const carboy = makeStuff(() => new Vat());
    expect(carboy.isOnePiece()).toBe(true);
    expect(carboy.getClosure()).toBe('liquidTight');
    nowS += 30 * 86_400;
    expect(carboy.getClosure()).toBe('liquidTight');
    WorldClockApi._resetForTesting();

    vi.spyOn(Object.getPrototypeOf(Lamp.prototype), 'getEmittedFlux').mockReturnValue(
      Quantity.of(100, 'lumen'),
    );
    expect(makeStuff(() => new Lamp()).getEmittedFlux().rawValue()).toBeCloseTo(100, 6);

    vi.spyOn(Object.getPrototypeOf(Furniture.prototype), 'getRestQuality').mockReturnValue(0.8);
    const stool = makeStuff(() => new Furniture());
    expect(stool.getRestQuality()).toBeCloseTo(0.8, 6);
    // A one-piece thing is quiet about it (client-surface D10).
    expect(stool.getMarkupLong(stool)).not.toMatch(/one piece/);
  });

  it('⚠ a SAWN board is neither armour nor a weapon — every look line runs without throwing', () => {
    // The drive's first board: the protection-pips augmenter asked a stock
    // form for its weapon delivery and the whole query died.
    const board = makeStuff(() => new Timber());
    board.setConstructionForm('sawn');
    const text = MixinApi.getAllMarkupAugmenters(Timber).reduce(
      (t, augment) => augment(t, board, board),
      '',
    );
    expect(text).not.toMatch(/Protection|Delivers/);
  });
});
