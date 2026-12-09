/**
 * RodneyTickerController — `rodney ticker [<line…>] [--preset <name>]
 * [--clear]`: the crawl (broadcast D6, D20; over
 * {@link RodneyControllerBase}). Bare, it lists what the crawl is carrying
 * now and why each line is there; with a line or a preset it puts the
 * streamer's own line on it; `--clear` takes their lines off. The body
 * decides (`steerTicker` asks the line of the streamer first, as the topic
 * is asked); this parses and words the answer.
 */

import type { CommandContext } from '../../../../../api/command';
import { StreamApi } from '../../../../../api/stream';
import { RodneyControllerBase, type StreamModel } from './RodneyControllerBase';

/** A line put off air waits for the next broadcast. */
const WAITING = "On the crawl from your next broadcast's start until you clear it.";

export default class RodneyTickerController extends RodneyControllerBase {
  async execute(model: StreamModel, context: CommandContext): Promise<void> {
    const giver = this.host(context);
    if (!giver) return;
    if (model.clear === true) {
      const { cleared } = giver.steerTicker('clear');
      return this.tell(context, cleared === 0 ? 'You have no lines on the crawl.' : 'Your lines are off the crawl.');
    }
    const presetName = model.preset?.trim() ?? '';
    if (presetName !== '') {
      const preset = await StreamApi.tickerPreset(presetName);
      if (!preset) {
        const presets = await StreamApi.tickerPresets();
        return this.refuse(context, {
          ok: false,
          reason: 'no-ticker-preset',
          facts: { name: presetName, presets: presets.map((p) => p.name).join(', ') },
        });
      }
      const answer = giver.steerTicker('put', { text: preset.words, preset: preset.name });
      return this.tell(context, answer.onAir ? `On the crawl: "${preset.words}"` : WAITING);
    }
    const line = model.line?.trim() ?? '';
    if (line !== '') {
      const answer = giver.steerTicker('put', { text: line });
      return this.tell(context, answer.onAir ? 'On the crawl every pass until you clear it or the broadcast ends.' : WAITING);
    }
    const playerId = giver.getStreamerId();
    if (!playerId) return;
    const listing = await StreamApi.tickerListing(playerId);
    const minutes = `${listing.windowMinutes} minute${listing.windowMinutes === 1 ? '' : 's'}`;
    const rows = [
      ...listing.own.map((l) => ({ source: l.preset ? 'preset' : 'own', text: l.text })),
      ...listing.lines,
    ];
    const out = [`The crawl now (a line won't come back for ${minutes}):`];
    // The source column is as wide as the widest source (`arrivals`), and a gap.
    for (const row of rows) out.push(`  ${row.source.padEnd(13)}${row.text}`);
    if (listing.own.length === 0) out.push('Nothing of yours. `rodney ticker <line>` adds one.');
    return this.tell(context, out.join('\n'));
  }
}
