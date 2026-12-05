/**
 * RodneyLogController — `rodney log [--last]`: the broadcast log (broadcast
 * D1, D2; over {@link RodneyControllerBase}) — each chapter, mark, cut and
 * signal with its stream and recording time, and a mark's window. On air
 * it reads tonight's; `--last` reads the last one once it closed.
 */

import type { CommandContext } from '../../../../api/command';
import type { BroadcastLog, BroadcastLogEntry } from '../../../../lib/livestream/BroadcastLog';
import { RodneyControllerBase, type StreamModel } from './RodneyControllerBase';

export default class RodneyLogController extends RodneyControllerBase {
  async execute(model: StreamModel, context: CommandContext): Promise<void> {
    const giver = this.recorder(context);
    if (!giver) return;
    const onAir = giver.getStreamPhase() !== 'offline';
    if (!onAir && model.last !== true) return this.refuse(context, { ok: false, reason: 'not-on-air-log' });
    const log = await giver.getBroadcastLog();
    if (!log) return this.refuse(context, { ok: false, reason: 'no-broadcast-log' });
    const lines = [this.heading(log, giver.getBroadcastZone()), '  stream   recording'];
    for (const entry of log.getEntries()) lines.push(this.row(log, entry));
    return this.tell(context, lines.join('\n'));
  }

  /** `Tonight's broadcast — The Bobalu Show, started 19:02, live 0:41:12 so far`. */
  private heading(log: BroadcastLog, zone: string): string {
    const started = new Intl.DateTimeFormat('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone: zone,
    }).format(log.getStartedAt());
    const title = log.getTitle() ? ` — ${log.getTitle()},` : ',';
    const ended = log.getEndedAt();
    return ended === null
      ? `Tonight's broadcast${title} started ${started}, live ${log.clock(log.streamTime(Date.now()))} so far`
      : `Your last broadcast${title} started ${started}, ran ${log.clock(log.streamTime(ended))}`;
  }

  /** One entry: both times (recording blank without one), the kind, the label and a mark's window. */
  private row(log: BroadcastLog, entry: BroadcastLogEntry): string {
    const stream = log.clock(log.streamTime(entry.at));
    const rec = entry.rec === null ? '' : log.clock(entry.rec);
    const kind = entry.kind === 'chapter' ? 'chapter' : entry.kind === 'cut' ? 'cut' : 'mark';
    const label = this.label(entry);
    const window = log.streamWindow(entry);
    const tail = window ? ` ${label.padEnd(31)} ${log.clock(window.from)}–${log.clock(window.to)}` : ` ${label}`;
    return `  ${stream.padEnd(7)}  ${rec.padEnd(7)}  ${kind.padEnd(9)}${tail}`;
  }

  /** A chapter's number and name, a mark's or cut's label, or what a signal heard. */
  private label(entry: BroadcastLogEntry): string {
    const signal = entry.signal;
    if (signal?.source === 'chat') {
      return signal.ratio === null
        ? `(signal: chat — ${signal.count} lines)`
        : `(signal: chat ×${signal.ratio.toFixed(0)})`;
    }
    if (signal) {
      return signal.top
        ? `(signal: reactions — ${signal.top.count} ${signal.top.label}s)`
        : `(signal: reactions — ${signal.count})`;
    }
    if (entry.kind === 'chapter' && entry.n) return `${entry.n} · ${entry.label ?? ''}`;
    return entry.label ?? '';
  }
}
