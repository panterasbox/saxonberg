/**
 * GridReading — `analyze grid [<target>]`, the grid reading.
 *
 * Two readings, and the epoch is DERIVED in both — no "tech level" anywhere:
 *
 *  - **bare** — the premises you stand in: its power band, the feeder node that
 *    meters it, whether that node is live, and the locality's epoch (electric if
 *    its lighting draws from the grid, oil-lit if it burns oil, off-grid if
 *    neither);
 *  - **on a `LineAccess`** (a pole, a manhole) — the trace back up the line to
 *    the source, naming the first cut on the way (the dark stretch's break).
 *
 * ⭐ (power-utility W3) Bare names the premises — *The general store is a
 * commercial premises on terminus-main:avenue, and the line is live.* — and
 * ends with whether it is shed, whole or in part.
 *
 * ⭐ (power-utility W2) Both add the dispatch: bare, what the feeder is
 * carrying and from which sources, and the rate now; on a pole, each source
 * on the trace — what it is making (or, for an import, what it is
 * contracted for and carrying), its rate, cheapest first — and the rate.
 *
 * ⚠ The stanza is on the platform's shipped `analyze` view; this class is the
 * channel (`analyze ground`/`analyze water` do it the same way). A second
 * `analyze` view here would SHADOW the platform's silently.
 */

import { Watts } from '../../lib/Watts';
import Reading from '@saxonberg/server/mud/lib/instrument/Reading';
import type { CompetenceBandName } from '@saxonberg/server/mud/lib/advancement/CompetenceBand';
import type { CommandContext } from '@saxonberg/server/mud/api/command';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import type { Container } from '@saxonberg/server/mud/lib/spatial/Container';
import type { Tooled } from '@saxonberg/server/mud/lib/craft/Tool';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { MessageApi } from '@saxonberg/server/mud/api/message';
import { AddressApi } from '@saxonberg/server/mud/api/address';
import { ParcelApi } from '@saxonberg/server/mud/api/parcel';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { Mml } from '@saxonberg/server/mud/api/mml';
import { GrammarApi } from '@saxonberg/server/mud/api/grammar';
import GridCatalogue, { GRID_CATALOGUE_PATH, type TrunkDispatch } from '../GridCatalogue';
import PowerLedger, { POWER_LEDGER_PATH } from '../PowerLedger';

const TOPIC = 'sense.reading';

/** A line access point, duck-typed (a `LineAccess`). */
interface Liner {
  getNodeRef(): string;
}

function asLiner(target: Stuff): Liner | null {
  const duck = target as unknown as Partial<Liner>;
  return typeof duck.getNodeRef === 'function' ? (duck as Liner) : null;
}

export default class GridReading extends Reading {
  protected override async analyze(
    ctx: CommandContext,
    subject: Stuff | null,
    _band: CompetenceBandName,
    _handTool: (Stuff & Tooled) | null,
    _param: string,
  ): Promise<void> {
    const giver = ctx.commandGiver;
    if (subject !== null) {
      const liner = asLiner(subject);
      if (liner !== null) {
        await this.reportTrace(giver, liner.getNodeRef(), ctx);
        return;
      }
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(Mml.compose`${Mml.thing(subject)} tells you nothing about the grid.`)
        .send();
      return;
    }
    await this.reportHere(giver);
  }

  /** The premises you stand in, and its locality's derived epoch. */
  private async reportHere(giver: Stuff): Promise<void> {
    const scope = MixinApi.isContainable(giver) ? giver.getContainer() : null;
    if (!scope || !MixinApi.isContainer(scope as Stuff)) {
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(Mml.compose`You aren't anywhere to read the grid.`)
        .send();
      return;
    }
    const room = scope as Stuff & Container;
    const roomPath = room.getTemplatePath() ?? '';
    const power = ParcelApi.powerOf(roomPath);
    const epoch = await this.epochOf(room, power.feeder);
    const cat = await this.catalogue();
    const lit =
      power.feeder !== '' && cat !== null
        ? cat.energizedAtSync(power.feeder)
        : false;

    // ⭐ The article follows the word — *an electric*, *an oil-lit*, *an
    // off-grid* (it read "a electric" until the dispatch lines landed).
    const lines = [`This is ${GrammarApi.phrase(`${epoch} locality`).indefinite()}.`];
    if (power.band === 'off-grid') {
      lines.push('This premises draws no grid power.');
    } else if (power.feeder === '' || power.premises === null) {
      lines.push(`This premises' power band is ${power.band}.`);
      lines.push('No feeder line reaches it.');
    } else {
      // ⭐ (power-utility W3) The premises by name: *The general store is a
      // commercial premises on terminus-main:avenue, and the line is live.*
      const name = await this.premisesName(power.premises, roomPath);
      lines.push(
        `${GrammarApi.cap(name)} is ${GrammarApi.phrase(`${power.band} premises`).indefinite()} ` +
          `on ${power.feeder}, and the line is ${lit ? 'live' : 'dark'}.`,
      );
      if (lit && cat !== null) {
        const plan = await cat.dispatchAt(power.feeder);
        if (plan !== null) {
          lines.push(GridReading.carryingLine(plan));
          const rate = GridReading.rateLine(plan);
          if (rate !== null) lines.push(rate);
          lines.push(...GridReading.shedLines(plan, power.premises));
        }
      }
    }
    MessageApi.scene(giver).topic(TOPIC).toSelf(Mml.compose`${lines.join('\n')}\n`).send();
  }

  /** The trace up the line from a node to the source, naming the first cut. */
  private async reportTrace(
    giver: Stuff,
    nodeRef: string,
    _ctx: CommandContext,
  ): Promise<void> {
    const cat = await this.catalogue();
    if (cat === null || nodeRef === '') {
      MessageApi.scene(giver)
        .topic(TOPIC)
        .toSelf(Mml.compose`There is no line here to trace.`)
        .send();
      return;
    }
    const trace = await cat.traceFrom(nodeRef);
    const lines: string[] = [];
    if (trace.sources.length === 0) {
      lines.push('No line reaches this point — it draws from no source.');
    } else if (trace.firstCut === null) {
      const plan = await cat.dispatchAt(nodeRef);
      if (plan === null) {
        lines.push(`The line runs clear back to its source (${trace.sources.join(', ')}).`);
      } else {
        lines.push(...GridReading.sourcesLines(plan));
        const rate = GridReading.rateLine(plan);
        if (rate !== null) lines.push(rate);
      }
    } else {
      lines.push(`The line is broken at ${trace.firstCut}.`);
      lines.push(`Everything below the break is dark; splice it there to bring it back.`);
    }
    lines.push(`the line: ${[...trace.chain].join(' → ')}`);
    MessageApi.scene(giver).topic(TOPIC).toSelf(Mml.compose`${lines.join('\n')}\n`).send();
  }

  /**
   * ⭐ The locality's epoch, DERIVED from its lighting supply — never a flag:
   * electric if it draws from the grid, oil-lit if it burns oil, off-grid if it
   * lights nothing.
   */
  private async epochOf(
    room: Stuff & Container,
    premisesFeeder: string,
  ): Promise<string> {
    // ⭐ A premises that cites a feeder node IS on the grid — electric —
    // whatever its locality's lighting is (Mayfield Row is addressed outside
    // the city but the main reaches it). Only if nothing reaches the premises
    // does the locality's lighting supply decide: a FuelStore ⇒ oil-lit, else
    // off-grid.
    if (premisesFeeder !== '') return 'electric';
    try {
      const locality = await AddressApi.resolveLocalityFor(room);
      const funding = (
        locality as {
          getPublicLightingFunding?: () => { supply?: string } | null;
        } | null
      )?.getPublicLightingFunding?.();
      const supply = funding?.supply;
      if (supply === GRID_CATALOGUE_PATH) return 'electric';
      // ⭐⭐ `oil-lit`, and the word matters. A `FuelStore` holds LAMP
      // OIL: the town's lamps burn a liquid out of casks, and calling
      // that gas-lit was simply wrong — it named the wrong fuel, the
      // wrong supply chain and the wrong century.
      //
      // ⚠ `gas-lit` is RESERVED. A town is gas-lit when its supply
      // burns a GAS, which the fire build has just made possible (coal
      // gas off a retort, a gasometer to hold it) and which wants a gas
      // main and a `FuelStore` that stores gas — the power-utility
      // slate's. Spending the word on oil now would make the real thing
      // unnameable when it arrives.
      if (typeof supply === 'string' && supply !== '') return 'oil-lit';
      return 'off-grid';
    } catch {
      return 'off-grid';
    }
  }

  /** The premises' name, from the meter keeper (the place at its extent). */
  private async premisesName(extent: string, fallbackPath: string): Promise<string> {
    const ledger = await StuffApi.singleton<Stuff>(POWER_LEDGER_PATH);
    return ledger instanceof PowerLedger
      ? ledger.premisesName(extent, fallbackPath)
      : extent;
  }

  private async catalogue(): Promise<GridCatalogue | null> {
    try {
      const cat = (await StuffApi.singleton(GRID_CATALOGUE_PATH)) as unknown as GridCatalogue;
      await cat.ensureCompiled();
      return cat;
    } catch {
      return null;
    }
  }

  // ---------- private helpers (folded in from module scope) ----------

  /**
   * *The feeder is carrying 41 kW: 30 from the aqueduct house, 11 from the
   * up-country intertie.* — the load, and each source carrying any of it,
   * cheapest first.
   */
  private static carryingLine(plan: TrunkDispatch): string {
    const parts = plan.dispatch
      .carriers()
      .map((p) => `${new Watts(plan.dispatch.carrying(p)).kilowattTenths()} from ${plan.readings.get(p)?.label ?? p}`);
    const head = `The feeder is carrying ${new Watts(plan.dispatch.servedW).kilowattTenths()} kW`;
    return parts.length > 0 ? `${head}: ${parts.join(', ')}.` : `${head}.`;
  }

  /**
   * *The rate now is 0.20, while the intertie is supplying.* — the rate, and
   * which dearer source set it when more than one is carrying. `null` when
   * nobody prices the trunk's power.
   */
  private static rateLine(plan: TrunkDispatch): string | null {
    if (plan.rate === null) return null;
    const carriers = plan.dispatch.carriers();
    const marginal = plan.dispatch.marginal;
    const why =
      carriers.length > 1 && marginal !== null
        ? `, while ${plan.readings.get(marginal)?.handle ?? marginal} is supplying`
        : '';
    return `The rate now is ${GridReading.zorkmids(plan.rate)}${why}.`;
  }

  /**
   * ⭐ (power-utility W3) Whether the premises you stand in is shed:
   * whole — *This premises is shed: the feeder is carrying 35 kW against 41
   * kW asked of it.* / *It comes back when supply returns.* — or some of its
   * posted loads — *This premises is partly shed: Terminus Power has
   * switched off its posted loads while the feeder is short.*
   */
  private static shedLines(plan: TrunkDispatch, extent: string): string[] {
    const d = plan.dispatch;
    if (d.isShedWhole(extent)) {
      return [
        `This premises is shed: the feeder is carrying ${new Watts(d.servedW).kilowattTenths()} kW against ${new Watts(d.loadW).kilowattTenths()} kW asked of it.`,
        'It comes back when supply returns.',
      ];
    }
    // Only a utility sheds posted loads — an enrolled premises is enrolled
    // with somebody.
    if (d.shedLinesOf(extent).length > 0 && plan.utility !== null) {
      return [
        `This premises is partly shed: ${plan.utility.getPresentation()} has switched off its posted loads while the feeder is short.`,
      ];
    }
    return [];
  }

  /**
   * The pole's source lines, cheapest first: what each is making — or, for an
   * import (its money leaves the realm), what it is contracted for and
   * carrying — and its rate; the first supplies first.
   */
  private static sourcesLines(plan: TrunkDispatch): string[] {
    const order = plan.dispatch.meritOrder;
    const out = [`The line runs clear back to its source${order.length === 1 ? '' : 's'}:`];
    order.forEach((path, i) => {
      const r = plan.readings.get(path);
      if (r === undefined) return;
      const carrying = plan.dispatch.carrying(path);
      const what =
        r.payee.kind === 'beyond'
          ? `contracted for ${new Watts(r.capacityW ?? r.outputW).kilowattTenths()} kW and carrying ${
              carrying > 0 ? `${new Watts(carrying).kilowattTenths()} kW` : 'none'
            }`
          : `making ${r.outputW > 0 ? `${new Watts(r.outputW).kilowattTenths()} kW` : 'nothing'}`;
      const rate =
        i === 0
          ? `it supplies first, at ${GridReading.zorkmids(r.rate)} zorkmids a kWh`
          : `${GridReading.zorkmids(r.rate)} zorkmids a kWh`;
      out.push(`  ${r.label}, ${what} (${rate})${i === order.length - 1 ? '.' : ';'}`);
    });
    return out;
  }

  /** A rate in zorkmids, to the hundredth — *0.15*. */
  private static zorkmids(rate: number): string {
    return rate.toFixed(2);
  }
}
