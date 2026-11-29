/**
 * SoundnessReading — `analyze soundness <thing>`: press a blade into the
 * wood and leather of a thing and feel whether it is sound inside
 * (decomposition D16).
 *
 * ⭐ The eye cannot tell punky from soft — both have *gone soft* on `look`.
 * A blade can: it goes in a little way into soft wood, and to the hilt
 * into punky wood that was sound outside. So the channel's eye rung NEEDS
 * its hand tool (`handTool: cutting` — a knife, a billhook), and with none
 * bound it names the route rather than guessing.
 *
 * ⭐ **Competence resolves DETAIL, never ACCESS.** Anyone with a blade
 * learns whether a part is sound; the appraiser's band unfolds how deep it
 * goes:
 *
 *   - below competent — *sound*, or *soft*;
 *   - competent and above — *sound*, *soft at the surface*, *punky: sound
 *     outside, rotten within*, *rotted through*.
 *
 * Only parts whose material declares `rot` are pressed; iron tells a blade
 * nothing. A Weapon knife offers no tool capability and does not bind (D16)
 * — the rigging knife, the stock knife and the billhook do.
 *
 * See [docs/subsystems/instrumentation.md].
 */

import Reading from '../../../lib/instrument/Reading';
import type { Tooled } from '../../../lib/craft/Tool';
import {
  CompetenceBand,
  type CompetenceBandName,
} from '../../../lib/advancement/CompetenceBand';
import type { CommandContext } from '../../../api/command';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { Durable } from '../../../lib/material/Durable';
import { DecayLadder, type DecayMarkRecord } from '../../../lib/material/DecayMark';
import { MixinApi } from '../../../api/mixin';
import { GrammarApi } from '../../../api/grammar';
import { MaterialApi } from '../../../api/material';
import { Mml } from '../../../api/mml';

/** A part a blade can tell you about: its name (`null` = the whole) and its rot. */
interface Pressed {
  part: string | null;
  rot: DecayMarkRecord | null;
}

/** What a blade says of a rot band, coarse and fine. */
const COARSE: Record<string, string> = {
  soft: 'soft',
  punky: 'soft',
  'rotted through': 'rotted through',
};
const FINE: Record<string, string> = {
  soft: 'soft at the surface',
  punky: 'punky: sound outside, rotten within',
  'rotted through': 'rotted through',
};

export default class SoundnessReading extends Reading {
  protected override async analyze(
    context: CommandContext,
    subject: Stuff | null,
    band: CompetenceBandName,
    handTool: (Stuff & Tooled) | null,
    _param: string,
  ): Promise<void> {
    if (!subject || !MixinApi.isDurable(subject)) {
      this.decline(context, Mml.compose`That isn't anything a blade would tell you about.`, 'not-durable');
      return;
    }
    if (handTool === null) {
      this.decline(
        context,
        Mml.compose`Press a blade into it — a knife in your hand would tell you.`,
        'no-blade',
      );
      return;
    }
    const pressed = await this.pressable(subject);
    if (pressed.length === 0) {
      this.decline(context, Mml.compose`There is nothing in it a blade would tell you about.`, 'nothing-to-press');
      return;
    }
    const fine = CompetenceBand.atOrAbove(band, 'competent');
    const words = fine ? FINE : COARSE;
    let body = Mml.compose`You press ${Mml.thing(handTool)} into it.\n`;
    for (const p of pressed) {
      const said = p.rot ? (words[p.rot.band] ?? 'soft') : 'sound';
      const who = p.part === null ? 'It' : `The ${p.part}`;
      body = Mml.compose`${body}${GrammarApi.cap(`${who} is ${said}.`)}\n`;
    }
    this.report(context, body);
  }

  /**
   * ⭐ The engine's own read: the worst rot in the thing, as its rung on
   * the rot ladder (0 = sound, 1 = soft, 2 = punky, 3 = rotted through);
   * `null` when nothing in it can rot.
   */
  public override async truth(target: Stuff | null): Promise<number | null> {
    if (!target || !MixinApi.isDurable(target)) return null;
    const pressed = await this.pressable(target);
    if (pressed.length === 0) return null;
    const bands = new DecayLadder('rot').bands();
    return Math.max(...pressed.map((p) => (p.rot ? bands.indexOf(p.rot.band) + 1 : 0)));
  }

  /** Every part whose material rots (the whole, for one piece), with its rot mark. */
  private async pressable(thing: Stuff & Durable): Promise<Pressed[]> {
    const rotOf = (marks: DecayMarkRecord[]): DecayMarkRecord | null =>
      marks.find((m) => m.mechanism === 'rot') ?? null;
    if (MixinApi.isAssembled(thing) && !thing.isOnePiece()) {
      const out: Pressed[] = [];
      for (const line of thing.getParts()) {
        if (line.empty || !line.material) continue;
        const material = await MaterialApi.materials().ensure(line.material);
        if (!MixinApi.hasDegradation(material) || !material.suffers('rot')) continue;
        out.push({ part: line.part, rot: rotOf(line.decay ?? []) });
      }
      return out;
    }
    const material = MixinApi.isTangible(thing) ? thing.getMaterial() : null;
    if (!material || !MixinApi.hasDegradation(material) || !material.suffers('rot')) return [];
    return [{ part: null, rot: rotOf(thing.getDecayMarks('whole')) }];
  }
}
