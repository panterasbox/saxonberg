/**
 * AnalyzePowerController — `analyze power [<target>]`, the **mechanical**
 * reading.
 *
 * ⭐⭐ **This verb exists because `ρ·g·Δh·Q·η` had three appearances and
 * no consumer.** A pump reads the equation as a bill, a water tower as a
 * deferred bill, and a turbine as income — and the third had nowhere to
 * go. `ControlStructure.generationW` shipped, computed real watts, and
 * **nothing in the tree ever called it**. The Wharfside aqueduct house
 * has carried `generates: true` since the water build with no way for
 * anybody to find out what it makes.
 *
 * Three readings, by what the target is:
 *
 *  - a **power source** (`PowerSourceMixin` — the aqueduct house, an
 *    intertie, anything a grid carries) words itself through
 *    `supplyReport`, so this reading never learns what kind of source it is
 *    (power-utility D1);
 *  - a **water-powered take** (`WaterPoweredMixin` — a mill race) — the
 *    reach it sits on, the flow passing now, its head, and the watts that
 *    makes;
 *  - a **consumer** (`PoweredMixin`) — the watts reaching it and, for a
 *    machine with a rate (`Comminuting`, `Pumping`), what that buys.
 *
 * ⭐ Every arm narrows on a kernel protocol, never a probed method (P4). A
 * grist mill lives in `trade-milling` and this pack has never heard of it;
 * it is readable because it composes the kernel's `PoweredMixin`, which is
 * what lets two packs meet with neither depending on the other.
 *
 * ⚠ The stanza is on the platform's shipped `analyze` view and the
 * controller is here: the instrumentation split, exactly as
 * `analyze ground` (mining) and `analyze water` (this pack) do it. A
 * second `analyze` view in this pack would SHADOW the platform's
 * silently — the nine shipped collisions are what that looks like.
 */

import { BiomeApi } from '@saxonberg/server/mud/api/biome';
import Reading from '@saxonberg/server/mud/lib/instrument/Reading';
import type { CompetenceBandName } from '@saxonberg/server/mud/lib/advancement/CompetenceBand';
import type {
  CommandContext,
  CommandModel,
} from '@saxonberg/server/mud/api/command';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { Tooled } from '@saxonberg/server/mud/lib/craft/Tool';
import type { MqlOneResult } from '@saxonberg/server/mud/api/mql';
import type { Container } from '@saxonberg/server/mud/lib/spatial/Container';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import type { WaterPowered } from '@saxonberg/server/mud/lib/supply/WaterPowered';
import type { PowerSource } from '@saxonberg/server/mud/lib/supply/PowerSource';
import type { Powered } from '@saxonberg/server/mud/lib/supply/Powered';
import { MessageApi } from '@saxonberg/server/mud/api/message';
import { AddressApi } from '@saxonberg/server/mud/api/address';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { WorldClockApi } from '@saxonberg/server/mud/api/worldclock';
import { Mml } from '@saxonberg/server/mud/api/mml';
import type WatercourseCatalogue from '../WatercourseCatalogue';
import { WATERCOURSE_CATALOGUE_PATH } from '../WatercourseCatalogue';

const TOPIC = 'sense.reading';

interface AnalyzePowerModel extends CommandModel {
  target?: MqlOneResult;
}

/** Watts, in the unit a person would actually say. */
function watts(w: number): string {
  if (w >= 1000) return `${(w / 1000).toFixed(1)} kW`;
  return `${Math.round(w)} W`;
}

export default class PowerReading extends Reading {
  protected override async analyze(
    ctx: CommandContext,
    subject: Stuff | null,
    _band: CompetenceBandName,
    _handTool: (Stuff & Tooled) | null,
    param: string,
  ): Promise<void> {
    // ⚠ Absent and bound-but-unresolved are DIFFERENT, and collapsing
    // them is how a bare verb silently reads the wrong thing. An empty
    // `param` with nothing bound is *the player said nothing*; a
    // non-empty one that bound nothing is *the player named something
    // that is not here*.
    const model = {
      target:
        subject !== null
          ? { stuff: subject, raw: param }
          : param === ''
            ? undefined
            : { stuff: null, raw: param },
    } as unknown as AnalyzePowerModel;
    const giver = this.actorOf(ctx);
    const target = model.target?.stuff ?? null;

    if (target === null) {
      await this.reportHere(ctx);
      return;
    }

    if (MixinApi.isPowerSource(target)) {
      await this.reportSource(target, ctx);
      return;
    }

    if (MixinApi.isWaterPowered(target)) {
      await this.reportGenerator(target, target, ctx);
      return;
    }

    if (MixinApi.isPowered(target)) {
      this.reportDriven(target, ctx);
      return;
    }

    ctx.note({
      kind: 'controller-rejected',
      reason: 'not-a-generator',
      detail: 'nothing to read power from',
    });
    MessageApi.scene(giver)
      .topic(TOPIC)
      .toSelf(
        Mml.compose`${Mml.thing(target)} neither makes power nor runs on it.`,
      )
      .send();
  }

  /** What is available where you stand, if the ground drains anywhere. */
  private async reportHere(ctx: CommandContext): Promise<void> {
    const giver = ctx.commandGiver;
    const scope = MixinApi.isContainable(giver) ? giver.getContainer() : null;
    if (!scope || !MixinApi.isContainer(scope as Stuff)) {
      ctx.note({
        kind: 'controller-rejected',
        reason: 'no-scope',
        detail: 'no scope to read power at',
      });
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(Mml.compose`You aren't anywhere to read power.`)
        .send();
      return;
    }

    const locality = await AddressApi.resolveLocalityFor(
      scope as Stuff & Container,
    );
    const reach = locality?.getReach() ?? null;
    if (reach === null) {
      // ⚠ Off the watershed is a normal state of the world — three
      // localities ship rootless on purpose.
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(
          Mml.compose`No water runs through this ground. There is no power to be had from it.`,
        )
        .send();
      return;
    }

    const reading = await this.flowAt(reach);
    if (reading === null) {
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(
          Mml.compose`This ground drains to ${reach}, but nothing here knows what is running through it.`,
        )
        .send();
      return;
    }

    // ⭐ The honest answer to "could I put a mill here": the flow is
    // half of it and the DROP is the other half, and this ground has no
    // drop of its own until somebody builds one. A weir is what turns a
    // river into power, which is the thing worth a player knowing.
    MessageApi.scene(giver)
      .topic(TOPIC)
      .toSelf(
        Mml.compose`${[
          `reach: ${reach}`,
          `${reading.m3s.toFixed(2)} m³/s passing`,
          `a fall of one metre here would make ${watts(
            this.wattsFor(1, reading.m3s),
          )}`,
        ].join('\n')}\n`,
      )
      .send();
  }

  /**
   * ⭐ A source a grid carries: it words itself (`supplyReport`) — the dam
   * its reach and head, an intertie its contract and import price.
   */
  private async reportSource(
    source: Stuff & PowerSource,
    ctx: CommandContext,
  ): Promise<void> {
    const report = await source.supplyReport(WorldClockApi.getNow().rawValue());
    MessageApi.scene(ctx.commandGiver)
      .topic(TOPIC)
      .toSelf(Mml.compose`${report.lines.join('\n')}\n`)
      .send();
  }

  /** A weir, a mill race: what it is making right now. */
  private async reportGenerator(
    target: Stuff,
    generator: WaterPowered,
    ctx: CommandContext,
  ): Promise<void> {
    const giver = ctx.commandGiver;
    const reach = generator.getReachRef();
    const reading = reach ? await this.flowAt(reach) : null;
    if (reading === null) {
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(
          Mml.compose`${Mml.thing(target)} sits on no reach anybody can read.`,
        )
        .send();
      return;
    }
    const w = generator.generationW(reading.m3s);
    const head = generator.getHeadM();
    MessageApi.scene(giver)
      .topic(TOPIC)
      .toSelf(
        Mml.compose`${[
          `reach: ${reach}`,
          `${reading.m3s.toFixed(2)} m³/s passing`,
          `${head.toFixed(0)} m of head`,
          w > 0
            ? `making ${watts(w)}`
            : `making nothing — it is not set to generate`,
        ].join('\n')}\n`,
      )
      .send();
  }

  /** A mill, a hammer, a pump: what reaches it and what that buys. */
  private reportDriven(driven: Stuff & Powered, ctx: CommandContext): void {
    const giver = ctx.commandGiver;
    const w = driven.availablePowerW();
    // Only a machine with a rate says what the power buys; anything else
    // that runs on power (a saw, a lamp) has no kilograms a minute.
    const rate =
      MixinApi.isComminuting(driven) || MixinApi.isPumping(driven)
        ? driven.throughputNow()
        : 0;
    MessageApi.scene(giver)
      .topic(TOPIC)
      .toSelf(
        Mml.compose`${[
          w > 0
            ? `${watts(w)} reaching it`
            : `no power reaching it at all`,
          rate > 0
            ? `${rate.toFixed(2)} kg a minute`
            : `it will not turn`,
        ].join('\n')}\n`,
      )
      .send();
  }

  /** ρ·g·Δh·Q·η for an arbitrary head — the "what if" arm. */
  private wattsFor(headM: number, m3s: number): number {
    // The same constants `ControlStructure.generationW` uses; a bare
    // reading has no structure to ask, so the standard figures stand in.
    const RHO = 1000;
    // (sugar D12) The world's gravity, not Earth's constant.
    const G = BiomeApi.standardGravity();
    const ETA = 0.85;
    return RHO * G * headM * m3s * ETA;
  }

  /** The drainage catalogue's reading, or null when it is not installed. */
  private async flowAt(
    reach: string,
  ): Promise<{ m3s: number } | null> {
    // ⚠ Not standing is a real answer (the caller says nothing knows the
    // flow); a failure inside the read is not, and propagates.
    const cat = await StuffApi.singleton<WatercourseCatalogue>(
      WATERCOURSE_CATALOGUE_PATH,
    ).catch(() => null);
    if (cat === null) return null;
    return cat.flowAt(reach, WorldClockApi.getNow().rawValue());
  }
}
