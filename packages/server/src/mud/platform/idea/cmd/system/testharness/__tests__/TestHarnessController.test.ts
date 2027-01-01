/**
 * The `testharness` controllers — the `testharness` verb, one controller
 * per act (the clock's and the weather's acts are nested stanzas). The clock half runs the
 * REAL TestHarnessApi (a unit test is a test environment, so the seams are
 * live): `clock` reads, `clock-advance 2h` moves, `clock-advance 3d` is
 * refused in the span rule's own words — ⭐ the same cap the harness
 * route meets, asserted here at the verb. The weather half stubs the Api
 * (a Locality is world content) and pins the grammar: kind, `--at`,
 * `--alive`, `unpin`, and the refusal of a kind that is not one.
 */

import '../../../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import TestHarnessClockController from '../TestHarnessClockController';
import TestHarnessClockAdvanceController from '../TestHarnessClockAdvanceController';
import TestHarnessWeatherController from '../environment/TestHarnessWeatherController';
import TestHarnessWeatherPinController from '../environment/TestHarnessWeatherPinController';
import TestHarnessWeatherUnpinController from '../environment/TestHarnessWeatherUnpinController';
import TestHarnessShipController from '../TestHarnessShipController';
import TestHarnessGravityController from '../environment/TestHarnessGravityController';
import TestHarnessAfflictController from '../TestHarnessAfflictController';
import TestHarnessSpeciesController from '../TestHarnessSpeciesController';
import TestHarnessRemoveController from '../TestHarnessRemoveController';
import TestHarnessStandingHistoryController from '../TestHarnessStandingHistoryController';
import TestHarnessBodyController from '../body/TestHarnessBodyController';
import TestHarnessBodyWoundController from '../body/TestHarnessBodyWoundController';
import TestHarnessBodySeverController from '../body/TestHarnessBodySeverController';
import TestHarnessBodyKillController from '../body/TestHarnessBodyKillController';
import TestHarnessDaylightPinController from '../environment/TestHarnessDaylightPinController';
import TestHarnessDaylightUnpinController from '../environment/TestHarnessDaylightUnpinController';
import TestHarnessBodyDyingController from '../body/TestHarnessBodyDyingController';
import TestHarnessSoilMoistureController from '../environment/TestHarnessSoilMoistureController';
import TestHarnessBeatController from '../TestHarnessBeatController';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { CommandApi } from '../../../../../../api/command';
import { CommandLineApi } from '../../../../../../api/command-line';
import { CommandDefinition } from '../../../../../../lib/command/CommandDefinition';
import { TestHarnessApi } from '../../../../../../api/test-harness';
import { WorldClockApi } from '../../../../../../api/worldclock';
import { MixinApi } from '../../../../../../api/mixin';
import { MessageApi } from '../../../../../../api/message';
import { Mml } from '../../../../../../api/mml';
import { makeStuff } from '../../../../../../lib/security/__tests__/test-setup';
import type { CommandContext } from '../../../../../../api/command';

describe('testharness controllers', () => {
  let ctx: CommandContext;
  let said: string[];
  let note: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    WorldClockApi._resetForTesting();
    said = [];
    const realText = Mml.text.bind(Mml);
    vi.spyOn(Mml, 'text').mockImplementation((s: string) => {
      said.push(s);
      return realText(s);
    });
    vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
      const b: Record<string, unknown> = {};
      b.topic = () => b;
      b.toSelf = () => b;
      b.send = () => {};
      return b as never;
    });
    note = vi.fn();
    ctx = {
      commandGiver: { getTemplatePath: () => '/platform/agent/Avatar/t' } as never,
      note,
    } as unknown as CommandContext;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    WorldClockApi._resetForTesting();
  });

  // ⭐ The view's routing (pinned against the shipped view below): the
  // subcommand word names the controller — `clock-advance`, `weather-pin`
  // (compound words; W16 flattened the nested stanzas).
  const BY_WORD = {
    clock: TestHarnessClockController,
    'clock-advance': TestHarnessClockAdvanceController,
    weather: TestHarnessWeatherController,
    'weather-pin': TestHarnessWeatherPinController,
    'weather-unpin': TestHarnessWeatherUnpinController,
    ship: TestHarnessShipController,
    gravity: TestHarnessGravityController,
    afflict: TestHarnessAfflictController,
    species: TestHarnessSpeciesController,
    vanish: TestHarnessRemoveController,
    'standing-history': TestHarnessStandingHistoryController,
    body: TestHarnessBodyController,
    'body-wound': TestHarnessBodyWoundController,
    'body-sever': TestHarnessBodySeverController,
    'body-kill': TestHarnessBodyKillController,
    'daylight-pin': TestHarnessDaylightPinController,
    'daylight-unpin': TestHarnessDaylightUnpinController,
    'body-dying': TestHarnessBodyDyingController,
    'soil-moisture': TestHarnessSoilMoistureController,
    beat: TestHarnessBeatController,
  } as const;
  const run = (m: Record<string, unknown>) => {
    const Ctrl = BY_WORD[m.subcommand as keyof typeof BY_WORD];
    return TestHarnessApi.actAs(ctx.commandGiver, () => makeStuff(() => new Ctrl()).execute(m as never, ctx));
  };
  const rejected = () =>
    note.mock.calls.map((c) => c[0]).find((n) => n.kind === 'controller-rejected');

  describe('clock', () => {
    it('a bare `clock` reads', async () => {
      await run({ subcommand: 'clock' });
      expect(said.join('\n')).toMatch(/Game time \d+s — day \d+, \d\d:\d\d/);
      expect(rejected()).toBeUndefined();
    });

    it('`clock-advance 2h` moves the clock two hours', async () => {
      const before = TestHarnessApi.clockNow();
      await run({ subcommand: 'clock-advance', value: '2h' });
      expect(TestHarnessApi.clockNow() - before).toBeGreaterThanOrEqual(7_200);
      expect(said.join('\n')).toMatch(/The clock moved 2h/);
    });

    it('⛔ `clock-advance 3d` is the span rule, in its own words — the clock unmoved', async () => {
      const before = TestHarnessApi.clockNow();
      await run({ subcommand: 'clock-advance', value: '3d' });
      expect(rejected()?.reason).toBe('test-refused');
      expect(rejected()?.detail).toMatch(/SPAN step.*\.soak\./s);
      expect(TestHarnessApi.clockNow() - before).toBeLessThan(60);
    });

    it('a duration that is not one token is refused, naming the forms', async () => {
      await run({ subcommand: 'clock-advance', value: 'tuesday' });
      expect(rejected()?.reason).toBe('test-usage');
    });
  });

  describe('weather', () => {
    beforeEach(() => {
      // The giver stands in a room at /test/here; the verb hands that PATH
      // to TestHarnessApi, which resolves the Locality (the route's walk).
      vi.spyOn(MixinApi, 'isContainable').mockReturnValue(true);
      (ctx as unknown as { commandGiver: unknown }).commandGiver = {
        getTemplatePath: () => '/platform/agent/Avatar/t',
        getContainer: () => ({ getTemplatePath: () => '/test/here' }),
      };
    });

    it('`weather-pin rain` pins the Locality the giver stands in, frozen', async () => {
      const pin = vi
        .spyOn(TestHarnessApi, 'pinWeather')
        .mockResolvedValue({ locality: '/test/here', pin: { type: 'rain', mode: 'frozen' } });
      await run({ subcommand: 'weather-pin', value: 'rain' });
      expect(pin).toHaveBeenCalledWith('/test/here', 'rain', 'frozen');
      expect(said.join('\n')).toMatch(/held at rain/);
    });

    it('`--at` names another place; `--alive` pins alive', async () => {
      const pin = vi
        .spyOn(TestHarnessApi, 'pinWeather')
        .mockResolvedValue({ locality: '/test/there', pin: { type: 'fog', mode: 'alive' } });
      await run({ subcommand: 'weather-pin', value: 'fog', at: '/test/there', alive: true });
      expect(pin).toHaveBeenCalledWith('/test/there', 'fog', 'alive');
    });

    it('`weather-unpin` releases it', async () => {
      const unpin = vi
        .spyOn(TestHarnessApi, 'unpinWeather')
        .mockResolvedValue({ locality: '/test/here', pin: null });
      await run({ subcommand: 'weather-unpin' });
      expect(unpin).toHaveBeenCalledWith('/test/here');
      expect(said.join('\n')).toMatch(/runs free again/);
    });

    it('a kind that is not a weather is refused naming the six', async () => {
      await run({ subcommand: 'weather-pin', value: 'sideways', at: '/x' });
      expect(rejected()?.reason).toBe('test-refused');
    });
  });

  describe('ship (harbors P25)', () => {
    it('`ship <path> at node:<path>` stages her lying at the node', async () => {
      const stage = vi
        .spyOn(TestHarnessApi, 'stageShip')
        .mockResolvedValue({ ship: '/test/hesper/structure', frame: '/test/sea', at: { frame: 'chart', at: null as never } });
      await run({ subcommand: 'ship', op: '/test/hesper/structure', value: 'at', cite: 'node:/test/sea/bar' });
      expect(stage).toHaveBeenCalledWith('/test/hesper/structure', { at: { node: '/test/sea/bar' } });
      expect(said.join('\n')).toMatch(/lies staged on \/test\/sea/);
    });

    it('`… at <frame> <cite>` stages her at a citation on a frame', async () => {
      const stage = vi
        .spyOn(TestHarnessApi, 'stageShip')
        .mockResolvedValue({ ship: '/s', frame: '/test/river', at: { frame: 'line', at: null as never } });
      await run({ subcommand: 'ship', op: '/s', value: 'at', cite: '/test/river estuary-1.2' });
      expect(stage).toHaveBeenCalledWith('/s', { at: { frame: '/test/river', cite: 'estuary-1.2' } });
    });

    it('without `at` and a place, the usage', async () => {
      await run({ subcommand: 'ship', op: '/s' });
      expect(rejected()?.reason).toBe('test-usage');
    });
  });

  describe('gravity · afflict · species (size and carrying drive 7, 15, 19)', () => {
    beforeEach(() => {
      vi.spyOn(MixinApi, 'isContainable').mockReturnValue(true);
      (ctx as unknown as { commandGiver: unknown }).commandGiver = {
        getTemplatePath: () => '/platform/agent/Avatar/t',
        getContainer: () => ({ getTemplatePath: () => '/test/here' }),
      };
    });

    it('`gravity 0` sets the room the giver stands in; `clear` inherits', async () => {
      const set = vi
        .spyOn(TestHarnessApi, 'setGravity')
        .mockResolvedValue({ place: '/test/here', own: 0, now: 0 });
      await run({ subcommand: 'gravity', value: '0' });
      expect(set).toHaveBeenCalledWith('/test/here', 0);
      expect(said.join('\n')).toMatch(/Gravity at \/test\/here is 0 m\/s²/);
      await run({ subcommand: 'gravity', value: 'clear', at: '/test/there' });
      expect(set).toHaveBeenLastCalledWith('/test/there', null);
    });

    it('`gravity` with no number is the usage, nothing set', async () => {
      const set = vi.spyOn(TestHarnessApi, 'setGravity');
      await run({ subcommand: 'gravity', value: 'heavy' });
      expect(rejected()?.reason).toBe('test-usage');
      expect(set).not.toHaveBeenCalled();
    });

    it('`afflict <body> <condition> [stage]` forwards the bound body, and reports how it reads', async () => {
      const aff = vi
        .spyOn(TestHarnessApi, 'afflict')
        .mockResolvedValue({ character: 'Tolla', condition: '/c/x', consciousness: 'unconscious' });
      const tolla = { name: 'Tolla', stuffId: 'm1' };
      await run({ subcommand: 'afflict', target: { stuff: tolla }, condition: '/c/x', amount: '2' });
      expect(aff).toHaveBeenCalledWith('#m1', '/c/x', 2);
      expect(said.join('\n')).toMatch(/unconscious/);
      // ⭐ Stage 0 relieves (organism-biology D16).
      await run({ subcommand: 'afflict', target: { stuff: tolla }, condition: '/c/x', amount: '0' });
      expect(aff).toHaveBeenLastCalledWith('#m1', '/c/x', 0);
      expect(said.join('\n')).toMatch(/relieved of/);
    });

    it('⭐ the body subcommands forward the BOUND body (organism-biology D16)', async () => {
      const cow = { name: 'a cow', stuffId: 'c1' };
      // ⭐ `perceiving` is a HANDLE, not a bind: the body read is often one
      // the wizard cannot see (a concealed hider).
      const rep = vi.spyOn(TestHarnessApi, 'bodyReport').mockResolvedValue({ body: 'a cow' } as never);
      await run({ subcommand: 'body', target: { stuff: cow }, other: '#w1' });
      expect(rep).toHaveBeenCalledWith('#c1', '#w1');
      expect(said.join('\n')).toMatch(/Body of a cow/);
      const wound = { body: 'a cow', site: 'body.torso', type: 'puncture', severity: 2, afflicted: true, missing: [] };
      const w = vi.spyOn(TestHarnessApi, 'woundBody').mockResolvedValue(wound);
      await run({ subcommand: 'body-wound', target: { stuff: cow }, part: 'body.torso', channel: 'point', amount: '2' });
      expect(w).toHaveBeenCalledWith('#c1', 'body.torso', 'point', 2);
      const sv = vi.spyOn(TestHarnessApi, 'severBodyPart').mockResolvedValue({ ...wound, type: 'avulsion' });
      await run({ subcommand: 'body-sever', target: { stuff: cow }, part: 'body.leg.frontLeft' });
      expect(sv).toHaveBeenCalledWith('#c1', 'body.leg.frontLeft', null);
      // ⭐ A target that bound no thing forwards what was typed — a player's
      // name a stranger cannot see by (the walk's crash on `stuffId`).
      await run({ subcommand: 'body-sever', target: { stuff: null, raw: 'Tolla' }, part: 'body.leg.frontLeft' });
      expect(sv).toHaveBeenLastCalledWith('Tolla', 'body.leg.frontLeft', null);
      // ⭐ The third word seals the stump (D7's burned crab).
      await run({ subcommand: 'body-sever', target: { stuff: cow }, part: 'body.leg.frontLeft', sealedBy: 'heat' });
      expect(sv).toHaveBeenLastCalledWith('#c1', 'body.leg.frontLeft', 'heat');
      const k = vi.spyOn(TestHarnessApi, 'killBody').mockResolvedValue({ body: 'a cow', alive: false });
      await run({ subcommand: 'body-kill', target: { stuff: cow } });
      expect(k).toHaveBeenCalledWith('#c1');
      expect(said.join('\n')).toMatch(/a cow is dead/);
    });

    it('⭐ `body-dying <body> <cause>` forwards the bound body and says whether the window opened (one-clock W7)', async () => {
      const wren = { name: 'Wren', stuffId: 'w1' };
      const st = vi.spyOn(TestHarnessApi, 'stageDying').mockResolvedValueOnce({
        body: 'Wren', asked: 'thirst', dying: true, cause: 'dehydration', remainingS: 3600,
      });
      await run({ subcommand: 'body-dying', target: { stuff: wren }, cause: 'thirst' });
      expect(st).toHaveBeenCalledWith('#w1', 'thirst');
      expect(said.at(-1)).toBe('Wren is dying of dehydration — 3600s left.');
      st.mockResolvedValueOnce({ body: 'Wren', asked: 'hypothermia', dying: false, cause: null, remainingS: null });
      await run({ subcommand: 'body-dying', target: { stuff: null, raw: 'Wren' }, cause: 'hypothermia' });
      expect(st).toHaveBeenLastCalledWith('Wren', 'hypothermia');
      expect(said.at(-1)).toBe('Wren is not dying — no hypothermia window opened.');
      // A refusal comes back in its own words.
      st.mockRejectedValueOnce(new Error("testharness body-dying: 'Wren' does not breathe"));
      await run({ subcommand: 'body-dying', target: { stuff: wren }, cause: 'asphyxiation' });
      expect(rejected()?.reason).toBe('test-refused');
      expect(rejected()?.detail).toMatch(/does not breathe/);
    });

    it('⭐ `soil-moisture <pot> <fraction>` forwards the pot and the number (one-clock W7)', async () => {
      const pot = { name: 'a small clay pot', stuffId: 'p1' };
      const sm = vi.spyOn(TestHarnessApi, 'setSoilMoisture').mockResolvedValue({ pot: 'a small clay pot', fraction: 0, pct: 0 });
      await run({ subcommand: 'soil-moisture', target: { stuff: pot }, amount: '0' });
      expect(sm).toHaveBeenCalledWith('#p1', 0);
      expect(said.at(-1)).toBe("a small clay pot's soil moisture — 0%.");
    });

    it('⭐ `beat <npc> <behavior>` forwards the bound NPC and the word (culture-language W9a)', async () => {
      const bartender = { name: 'the bartender', stuffId: 'b1' };
      const fb = vi
        .spyOn(TestHarnessApi, 'fireBehavior')
        .mockResolvedValueOnce({ npc: 'the bartender', behavior: '/lib/behavior/idles' });
      await run({ subcommand: 'beat', target: { stuff: bartender }, value: 'idles' });
      expect(fb).toHaveBeenCalledWith('#b1', 'idles');
      expect(said.at(-1)).toBe('the bartender: one beat of /lib/behavior/idles.');
      // A refusal comes back in its own words.
      fb.mockRejectedValueOnce(new Error("testharness beat: 'the bartender' has no behavior 'observes' — idles"));
      await run({ subcommand: 'beat', target: { stuff: bartender }, value: 'observes' });
      expect(rejected()?.reason).toBe('test-refused');
      expect(rejected()?.detail).toMatch(/no behavior 'observes'/);
    });

    it('`daylight-pin <fraction>` / `daylight-unpin` hold and release the day', async () => {
      const pin = vi.spyOn(TestHarnessApi, 'pinDaylight').mockImplementation(async (f) => ({ pin: f, bodies: 0 }));
      await run({ subcommand: 'daylight-pin', amount: '0.35' });
      expect(pin).toHaveBeenCalledWith(0.35);
      await run({ subcommand: 'daylight-unpin' });
      expect(pin).toHaveBeenLastCalledWith(null);
    });

    it('`vanish #<id>` forwards the id; with none, the usage', async () => {
      const rm = vi.spyOn(TestHarnessApi, 'removeThing').mockResolvedValue({ removed: 'a bowl' });
      await run({ subcommand: 'vanish', op: '#abc' });
      expect(rm).toHaveBeenCalledWith('#abc');
      expect(said.join('\n')).toMatch(/Removed a bowl/);
      await run({ subcommand: 'vanish' });
      expect(rejected()?.reason).toBe('test-usage');
    });

    it('`species <name> <species>` forwards; a refusal comes back in its own words', async () => {
      vi.spyOn(TestHarnessApi, 'setSpecies').mockRejectedValue(new Error("testharness species: '/x' is not a species"));
      await run({ subcommand: 'species', op: 'Tolla', value: '/x' });
      expect(rejected()?.reason).toBe('test-refused');
      expect(rejected()?.detail).toMatch(/is not a species/);
    });
  });

  describe('standing-history (db-performance drive 2)', () => {
    it('`standing-history 200` forwards the count and reports what it staged', async () => {
      const st = vi
        .spyOn(TestHarnessApi, 'stageStandingHistory')
        .mockResolvedValue({ subjects: 200, rows: 1400 });
      await run({ subcommand: 'standing-history', op: '200' });
      expect(st).toHaveBeenCalledWith(200);
      expect(said.join('\n')).toMatch(/200 past players have standing history \(1400 rows/);
    });

    it('a missing or bad count is the logic\'s refusal, in its own words', async () => {
      vi.spyOn(TestHarnessApi, 'stageStandingHistory')
        .mockRejectedValue(new Error('testharness standing-history: a count is a whole number from 1 to 5000 (got NaN)'));
      await run({ subcommand: 'standing-history' });
      expect(rejected()?.reason).toBe('test-refused');
      note.mockClear();
      await run({ subcommand: 'standing-history', op: 'lots' });
      expect(rejected()?.reason).toBe('test-refused');
      expect(rejected()?.detail).toMatch(/whole number/);
    });
  });

  describe('the shipped view routes each form to its controller', () => {
    const view = (() => {
      const path = fileURLToPath(
        new URL('../../../../../../../../../content/platform/documents/cmd/system/testharness.command-view.yaml', import.meta.url),
      );
      return CommandDefinition.fromYaml(readFileSync(path, 'utf-8'), 'platform/cmd/system/testharness.yaml');
    })();
    function bind(line: string): { controller?: string; model: Record<string, unknown> } {
      const parsed = CommandLineApi.parsePipeline(line).commands[0]!;
      const r = CommandApi.assemble(parsed, view, { commandGiver: {} as never, location: {} as never });
      if ('error' in r) throw new Error(`${line}: ${r.error}`);
      const key = r.model.subcommand;
      return {
        controller: key ? view.controllerForSubcommand(key) : view.resolvedController,
        model: r.model as unknown as Record<string, unknown>,
      };
    }
    const P = '/platform/idea/cmd/system/testharness/';

    it('clock / clock-advance', () => {
      expect(bind('testharness clock').controller).toBe(`${P}TestHarnessClockController`);
      const adv = bind('testharness clock-advance 2h');
      expect(adv.controller).toBe(`${P}TestHarnessClockAdvanceController`);
      expect(adv.model.value).toBe('2h');
    });

    it('weather / weather-pin --at --alive / weather-unpin', () => {
      expect(bind('testharness weather --at /x').controller).toBe(`${P}environment/TestHarnessWeatherController`);
      const pin = bind('testharness weather-pin fog --at /test/there --alive');
      expect(pin.controller).toBe(`${P}environment/TestHarnessWeatherPinController`);
      expect(pin.model).toMatchObject({ value: 'fog', at: '/test/there', alive: true });
      expect(bind('testharness weather-unpin').controller).toBe(`${P}environment/TestHarnessWeatherUnpinController`);
    });

    it('gravity · afflict · species', () => {
      const g = bind('testharness gravity 0 --at /test/there');
      expect(g.controller).toBe(`${P}environment/TestHarnessGravityController`);
      expect(g.model).toMatchObject({ value: '0', at: '/test/there' });
      const a = bind('testharness afflict Tolla /c/anesthesia 2');
      expect(a.controller).toBe(`${P}TestHarnessAfflictController`);
      expect(a.model).toMatchObject({ condition: '/c/anesthesia', amount: '2' });
      const sp = bind('testharness species Tolla /s/gnomus');
      expect(sp.controller).toBe(`${P}TestHarnessSpeciesController`);
      expect(sp.model).toMatchObject({ op: 'Tolla', value: '/s/gnomus' });
    });

    it('⭐ body · body-wound · body-sever · body-kill · daylight-pin (organism-biology D16)', () => {
      expect(bind('testharness body cow perceiving Tolla').controller).toBe(`${P}body/TestHarnessBodyController`);
      const w = bind('testharness body-wound wolf body.head.eye.left point 2');
      expect(w.controller).toBe(`${P}body/TestHarnessBodyWoundController`);
      expect(w.model).toMatchObject({ part: 'body.head.eye.left', channel: 'point', amount: '2' });
      expect(bind('testharness body-sever crab body.claw.left').controller).toBe(`${P}body/TestHarnessBodySeverController`);
      expect(bind('testharness body-kill cow').controller).toBe(`${P}body/TestHarnessBodyKillController`);
      expect(bind('testharness daylight-pin 0.35').model).toMatchObject({ amount: '0.35' });
      expect(bind('testharness daylight-unpin').controller).toBe(`${P}environment/TestHarnessDaylightUnpinController`);
      // ⛔ A channel that is not one is refused by the view's enum slot.
      expect(() => bind('testharness body-wound wolf body.head bite 2')).toThrow();
    });

    it('⭐ body-dying · soil-moisture (one-clock W7)', () => {
      const d = bind('testharness body-dying wren exsanguination');
      expect(d.controller).toBe(`${P}body/TestHarnessBodyDyingController`);
      expect(d.model).toMatchObject({ cause: 'exsanguination' });
      // ⛔ A crisis that is not one is refused by the view's enum slot.
      expect(() => bind('testharness body-dying wren boredom')).toThrow();
      const m = bind('testharness soil-moisture pot 0.25');
      expect(m.controller).toBe(`${P}environment/TestHarnessSoilMoistureController`);
      expect(m.model).toMatchObject({ amount: '0.25' });
    });

    it('⭐ beat (culture-language W9a)', () => {
      const b = bind('testharness beat bartender idles');
      expect(b.controller).toBe(`${P}TestHarnessBeatController`);
      expect(b.model).toMatchObject({ value: 'idles' });
    });

    it('standing-history', () => {
      const h = bind('testharness standing-history 200');
      expect(h.controller).toBe(`${P}TestHarnessStandingHistoryController`);
      expect(h.model).toMatchObject({ op: '200' });
    });

    it('ship', () => {
      const ship = bind('testharness ship /s at node:/test/sea/bar');
      expect(ship.controller).toBe(`${P}TestHarnessShipController`);
      expect(ship.model).toMatchObject({ op: '/s', value: 'at', cite: 'node:/test/sea/bar' });
    });
  });
});
