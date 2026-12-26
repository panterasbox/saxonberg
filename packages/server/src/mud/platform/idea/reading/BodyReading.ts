/**
 * BodyReading — what a body can be read of: its pulse, its calm, and the whole
 * of it at once (`pulse`, `calm`, `body`; one row each).
 *
 * ⭐ The instrument is worn, and reads the wrist it is on. So a reading is
 * never of anybody but the wearer, and a watch in the hand, or on somebody
 * else, reads nothing for you. The figures are for the wearer's own eyes:
 * nothing in the game is decided by them.
 *
 * A pulse has an eye rung too, and it is anybody's: two fingers on a wrist.
 */

import Reading from '../../../lib/instrument/Reading';
import { CompetenceBand, type CompetenceBandName } from '../../../lib/advancement/CompetenceBand';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { Tooled } from '../../../lib/craft/Tool';
import type { CommandContext } from '../../../api/command';
import { GrammarApi } from '../../../api/grammar';
import { MessageApi } from '../../../api/message';
import { MixinApi } from '../../../api/mixin';
import { PerceptionApi } from '../../../api/perception';
import { Mml } from '../../../api/mml';

/** Zero degrees Celsius, K. */
const FREEZING_K = 273.15;

/** A pulse in a word, by how many times its kind's resting rate it is going. */
const PULSE_WORDS: ReadonlyArray<{ under: number; word: string }> = [
  { under: 0.8, word: 'slow' },
  { under: 1.3, word: 'steady' },
  { under: 2, word: 'quick' },
  { under: Infinity, word: 'racing' },
];

export default class BodyReading extends Reading {
  /** On the wrist of whoever is asking, and nowhere else. */
  protected override readsFor(instrument: Stuff, actor: Stuff): boolean {
    return MixinApi.isAttired(actor) && actor.wears(instrument);
  }

  protected override async measure(
    context: CommandContext,
    target: Stuff | null,
    _instrument: Stuff & Tooled,
    _band: CompetenceBandName,
    param: string,
  ): Promise<void> {
    const actor = this.actorOf(context);
    const subject = this.subjectOf(context, target, param);
    if (subject === null) return;
    if (subject !== actor) {
      context.refuse({ ok: false, reason: 'readings-are-the-wearers' });
      return;
    }
    const lines =
      this.channel === 'pulse' ? [this.pulseLine(actor)] : this.channel === 'calm' ? [this.calmLine(actor)] : this.bodyLines(actor);
    const said = lines.filter((l) => l !== '').join('\n');
    if (said === '') {
      this.decline(context, this.nothingToRead(actor), 'not-a-body');
      return;
    }
    this.report(context, Mml.text(said));
  }

  protected override async analyze(
    context: CommandContext,
    target: Stuff | null,
    band: CompetenceBandName,
    handTool: (Stuff & Tooled) | null,
    param: string,
  ): Promise<void> {
    if (this.channel !== 'pulse') return super.analyze(context, target, band, handTool, param);
    const actor = this.actorOf(context);
    const subject = this.subjectOf(context, target, param);
    if (subject === null) return;
    if (!PerceptionApi.canReach(actor, subject, { location: context.location ?? null })) {
      this.decline(context, Mml.compose`You can't reach ${Mml.actor(subject)}.`, 'out-of-reach');
      return;
    }
    const beat = MixinApi.isExerting(subject) ? subject.pulse() : null;
    if (beat === null || !MixinApi.isVitals(subject)) {
      this.decline(context, this.nothingToRead(subject), 'not-a-body');
      return;
    }
    const share = beat / Math.max(1, subject.getVitalBand('heartRate').baseline);
    const word = PULSE_WORDS.find((w) => share < w.under)!.word;
    const about = `${word} — somewhere ${this.roughly(beat, band)}`;
    const scene = MessageApi.scene(actor).topic('sense.reading');
    if (subject === actor) {
      scene.toSelf(Mml.compose`Your pulse is ${about}.`);
    } else {
      scene.toSelf(Mml.compose`${Mml.actor(subject).capitalized()}'s pulse is ${about}.`);
      // They are touched, and know it; what was counted is the counter's.
      if (MixinApi.isSensor(subject)) {
        scene.toTarget(subject, Mml.compose`${Mml.actor(actor).capitalized()} puts two fingers on your wrist.`);
      }
    }
    scene.send();
  }

  /** Whose body is asked about: the one named, or your own. A name nobody answers to is said, and `null`. */
  private subjectOf(context: CommandContext, target: Stuff | null, param: string): Stuff | null {
    if (target !== null || param === '') return target ?? this.actorOf(context);
    MessageApi.scene(context.commandGiver)
      .topic('sense.reading')
      .toSelf(Mml.compose`You don't see any '${param}' here.`)
      .send();
    context.note({ kind: 'empty-result', field: 'subject', query: param });
    return null;
  }

  private nothingToRead(subject: Stuff): Mml {
    return Mml.compose`There is nothing to read in ${Mml.actor(subject)}.`;
  }

  /**
   * A count without a watch, in the round number it is over: to the nearest
   * fifty by a stranger to it, twenty by somebody used to it, ten by a good one.
   */
  private roughly(beat: number, band: CompetenceBandName): string {
    const step = CompetenceBand.atOrAbove(band, 'proficient') ? 10 : CompetenceBand.atOrAbove(band, 'competent') ? 20 : 50;
    const over = Math.floor(beat / step) * step;
    const n = over === 0 ? step : over;
    return `${over === 0 ? 'under' : 'over'} ${GrammarApi.inWords(n).replace(/^one hundred/, 'a hundred')}`;
  }

  // ── the figures; `''` for what this body has none of ──

  private pulseLine(body: Stuff): string {
    const beat = MixinApi.isExerting(body) ? body.pulse() : null;
    return beat === null ? '' : `Pulse ${Math.round(beat)}.`;
  }

  private calmLine(body: Stuff): string {
    const calm = MixinApi.isEquanimity(body) ? body.equanimityLevelPct() : null;
    return calm === null ? '' : `Calm ${Math.round(calm)}.`;
  }

  /** Everything it knows: the body now, the last day's sleep, today's walking. */
  private bodyLines(body: Stuff): string[] {
    const warmth = MixinApi.isVitals(body)
      ? `Temperature ${(body.getVitalSign('coreTemperature').rawValue() - FREEZING_K).toFixed(1)}°.`
      : '';
    const drink = MixinApi.isMetabolic(body) ? `Blood alcohol ${body.getBAC().rawValue().toFixed(2)}%.` : '';
    const now = [this.pulseLine(body), warmth, drink, this.calmLine(body)].filter((l) => l !== '').join(' ');
    return [now, this.sleepLine(body), this.walkedLine(body)];
  }

  private sleepLine(body: Stuff): string {
    const sleptS = MixinApi.isSleepRegulation(body) ? body.sleptLastDayS() : null;
    if (sleptS === null || !MixinApi.isSleepRegulation(body)) return '';
    const hours = (s: number): number => Math.round(s / 3600);
    const short = hours(body.sleepShortS());
    return `Asleep ${hours(sleptS)} h of the last day${short > 0 ? `; you are short ${short} h` : ''}.`;
  }

  private walkedLine(body: Stuff): string {
    return MixinApi.isFooting(body) ? `Walked ${(body.walkedTodayM() / 1000).toFixed(1)} km today.` : '';
  }
}
