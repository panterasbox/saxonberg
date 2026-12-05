/**
 * PowerController — bare `power`: your premises' meter (power-utility S18).
 *
 * The keeper's `meterFor` answers a {@link MeterView} with every figure
 * already worded; this renders it — the header (the rate, or *not billed*,
 * or *power here is free*; *shed*; *short*), the draw and the day, each
 * appliance's line, the order and the enrollment — and any arrears, and a
 * credit the utility carries. A refusal (*This isn't
 * your meter.*, *There's no meter here.*) is its reason row's.
 */

import type { CommandContext } from '../../../../api/command';
import type {
  MeterLineView,
  MeterSourceView,
  MeterView,
} from '../../../../lib/supply/MeterKeeper';
import { PowerControllerBase, type PowerModel } from './PowerControllerBase';

export default class PowerController extends PowerControllerBase {
  async execute(model: PowerModel, context: CommandContext): Promise<void> {
    const keeper = await this.keeper(context);
    if (keeper === null) return;
    const answer = await keeper.meterFor(context.commandGiver, this.whereOf(model, context));
    if (!answer.ok) return this.refuse(context, answer);
    this.say(context, [
      ...this.render(answer.facts),
      ...this.arrears(answer.facts),
      ...this.credit(answer.facts),
    ]);
  }

  /** ⭐ A credit the utility could not pay at the settle, carried — never dropped. */
  private credit(view: MeterView): string[] {
    if (view.credit === null || view.utility === null) return [];
    return [`${view.utility} owes you ${view.credit} in credits.`];
  }

  /**
   * ⭐ Arrears (power-utility D12): what is owed, when it is collected, and
   * what it costs meanwhile — shed first.
   */
  private arrears(view: MeterView): string[] {
    if (view.arrears === null || view.utility === null) return [];
    return [
      `You owe ${view.utility} ${view.arrears}. It is collected at the next midnight your account can cover it; ` +
        `until then ${view.premises} is shed first when the feeder is short.`,
    ];
  }

  /** The meter, as the transcript lays it out. */
  private render(view: MeterView): string[] {
    const name = this.capitalized(view.premises);
    // ⭐ S11: a premises its own source carries — alone, or its backup.
    if (view.ownSource !== null && view.carrier !== 'feeder') {
      const source = this.sourceWords(view.ownSource);
      const header =
        view.carrier === 'own-source'
          ? `${name} · on its own source: ${source}`
          : [name, view.feeder, `${this.becauseWords(view)}; running on its backup: ${source}`].join(' · ');
      const drawing = view.supply === 'shed' || view.supply === 'dark' ? 'Drawing nothing.' : this.drawing(view);
      return [header, drawing, ...view.lines.map((line) => this.lineOf(line, view)), this.footer(view)];
    }
    if (view.supply === 'shed') {
      const by = view.utility === null ? '' : ` by ${view.utility}`;
      return [`${name} · shed${by}: the feeder is short. Drawing nothing.`];
    }
    if (view.supply === 'short') {
      const rate = view.rate === null ? '' : ` · the rate now is ${view.rate}`;
      return [
        `${name}${rate} · the feeder is short, and your posted loads are being shed:`,
        ...view.lines.map((line) => this.lineOf(line, view)),
        this.footer(view),
      ];
    }
    return [
      [name, view.band, view.feeder, ...this.rateWords(view)].join(' · '),
      this.drawing(view),
      ...view.lines.map((line) => this.lineOf(line, view)),
      this.footer(view),
    ];
  }

  /** *the mana converter, making 380 W of the 400 W it can* */
  private sourceWords(source: MeterSourceView): string {
    const of = source.of === null ? '' : ` of the ${source.of} ${source.plural ? 'they' : 'it'} can`;
    return `${source.label}, making ${source.making}${of}`;
  }

  /** Why the backup carries it: *the line is cut*, *the line is dark*, *shed by Terminus Power*. */
  private becauseWords(view: MeterView): string {
    switch (view.backupBecause) {
      case 'cut':
        return 'the line is cut';
      case 'shed':
        return view.utility === null ? 'shed' : `shed by ${view.utility}`;
      default:
        return 'the line is dark';
    }
  }

  /** The header's rate: the rate now, marked *not billed* in one pen; or free. */
  private rateWords(view: MeterView): string[] {
    if (view.billing === 'free') return ['power here is free'];
    if (view.rate === null) return [];
    const pen =
      view.billing === 'not-billed' && view.utility !== null
        ? ` (not billed: one pen with ${view.utility})`
        : '';
    return [`the rate now is ${view.rate} zorkmids a kWh${pen}`];
  }

  /** *Drawing 1.73 kW now; 14.6 kWh today, 2.19 zorkmids.* */
  private drawing(view: MeterView): string {
    const head = `Drawing ${view.drawFigure} ${view.drawUnit} now; ${view.kWh} kWh today`;
    if (view.cost === null) return `${head}.`;
    return view.billing === 'not-billed'
      ? `${head}, worth ${view.cost} zorkmids.`
      : `${head}, ${view.cost} zorkmids.`;
  }

  /** One appliance: its draw, kWh and cost in columns — or shed. */
  private lineOf(line: MeterLineView, view: MeterView): string {
    const label = `  ${line.label.padEnd(23)}`;
    if (line.shed) {
      const by = view.utility === null ? '' : ` by ${view.utility}`;
      return `${label}  off (shed${by})`;
    }
    const cost = line.cost === null ? '' : line.cost.padStart(7);
    return `${label} ${line.drawFigure.padStart(4)} ${line.drawUnit.padEnd(2)}${line.kWh.padStart(7)} kWh${cost}`;
  }

  /** *No posted order.  Not enrolled in Terminus Power's demand response.* */
  private footer(view: MeterView): string {
    const order = view.order.length > 0 ? `${this.orderList(view.order)}.` : 'No posted order.';
    if (view.utility === null) return order;
    const enrolled = view.enrolled
      ? `Enrolled in ${view.utility}'s demand response.`
      : `Not enrolled in ${view.utility}'s demand response.`;
    return `${order}  ${enrolled}`;
  }
}
