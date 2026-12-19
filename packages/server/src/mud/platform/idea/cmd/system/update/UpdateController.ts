/**
 * UpdateController — `update`: the version the world is running, when it
 * went live, and any scheduled reboot. It only reads, and comes with the
 * authoring surface every player character carries. The Prime Minister
 * also reads what the box's follower knows — what the last reboot
 * applied, what went live since, and what waits and why — which
 * `AppApi.updateStatus` includes for the seat alone: the lists' presence
 * is decided there, never here. The three summary lines read first —
 * live since the last reboot · new things only · waiting for a reboot,
 * each only when it names a merge — and the per-merge lines follow. Every line is a row's (`reasons/update/`).
 */

import type { CommandContext } from '../../../../../api/command';
import { CommandApi } from '../../../../../api/command';
import { AppApi, type FollowStatus, type MergeLine } from '../../../../../api/app';
import { RebootControllerBase, type RebootModel } from '../reboot/RebootControllerBase';

export default class UpdateController extends RebootControllerBase {
  async execute(_model: RebootModel, context: CommandContext): Promise<void> {
    const status = await AppApi.updateStatus();
    const v = status.version;
    // The null build has no line at all — never a made-up one.
    if (v.isKnown()) {
      await this.line(context, 'update-version', {
        version: v.label(),
        build: v.shortSha(),
        since: status.liveSince,
      });
    }
    if (status.follow !== null) await this.followLines(context, status.follow);
    const line = await this.scheduleLine(status.reboot);
    if (line !== null) this.say(context, line);
  }

  /** The Prime Minister's lines, in the transcript's order. */
  private async followLines(context: CommandContext, f: FollowStatus): Promise<void> {
    await this.summaryLines(context, f);
    if (f.refusal !== null) await this.line(context, 'update-cannot-follow', { why: f.refusal });
    if (f.appliedAtReboot.length > 0) {
      await this.line(context, 'update-applied-at-reboot', { merges: f.appliedAtReboot.map((m) => this.mergeWords(m)).join(', ') });
    }
    for (const m of f.live) {
      await this.line(context, 'update-live', {
        merge: this.mergeWords(m),
        files: m.reloaded === 0 ? '' : `${m.reloaded} file${m.reloaded === 1 ? '' : 's'}`,
        standing: m.need === 'new things only' ? 'yes' : '',
      });
    }
    for (const c of f.content) {
      await this.line(context, 'update-content', {
        merge: this.mergeNumber(c.merge),
        rows: `${c.held} row${c.held === 1 ? '' : 's'}`,
        packs: c.packs.map((p) => `pack status ${p}`).join(', '),
      });
    }
    if (f.failed !== null) await this.line(context, 'update-failed', { merge: this.mergeWords(f.failed) });
    if (f.held !== null) await this.line(context, 'update-held', { file: f.held.file });
    if (f.needsReboot !== null) {
      const row = this.needsRow(f.needsReboot);
      await this.line(context, row.code, row.facts);
    }
    if (f.behind !== null) {
      await this.line(context, 'update-behind', {
        blocker: f.behind.blocker.iid !== null ? `!${f.behind.blocker.iid}` : f.behind.blocker.sha.slice(0, 7),
        merges: f.behind.merges.map((m) => this.mergeWords(m)).join(', '),
      });
    }
    if (f.client !== null) await this.line(context, 'update-client', { merge: this.mergeNumber(f.client) });
    for (const k of f.keeping) {
      await this.line(context, 'update-keeping', {
        merge: this.mergeNumber(k.merge),
        rows: k.rows.length === 1 ? `the ${this.rowWords(k.rows[0]!)} row` : `${k.rows.length} rows`,
        kept: `${k.kept} ${k.kept === 1 ? 'is' : 'are'}`,
      });
    }
  }

  /** The three summary lines, each only when it names a merge. */
  private async summaryLines(context: CommandContext, f: FollowStatus): Promise<void> {
    const words = (ms: readonly MergeLine[]): string => ms.map((m) => this.mergeWords(m)).join(', ');
    const live = f.live.filter((m) => m.need !== 'new things only');
    const newThings = f.live.filter((m) => m.need === 'new things only');
    if (live.length > 0) await this.line(context, 'update-live-since', { merges: words(live) });
    if (newThings.length > 0) await this.line(context, 'update-new-things', { merges: words(newThings) });
    if (f.needsReboot !== null) await this.line(context, 'update-waiting', { merges: words([f.needsReboot]) });
  }

  /** *!889* — or the short sha of a commit no MR carried. */
  private mergeNumber(m: MergeLine): string {
    return m.iid !== null ? `!${m.iid}` : m.sha.slice(0, 7);
  }

  /** A row by its leaf, in words: `/stuff/thing/old-tumbler` → *old tumbler*. */
  private rowWords(path: string): string {
    return (path.split('/').pop() ?? path).replace(/-/g, ' ');
  }

  /** *!893 lamps* — or the short sha and subject of a commit no MR carried. */
  private mergeWords(m: MergeLine): string {
    return (m.iid !== null ? `!${m.iid} ${m.title}` : `${m.sha.slice(0, 7)} ${m.title}`).trim();
  }

  /** A need's reason row by its cause. */
  private needsRow(n: NonNullable<FollowStatus['needsReboot']>): { code: string; facts: Record<string, string> } {
    const merge = this.mergeWords(n);
    if (n.cause === 'size') return { code: 'update-needs-size', facts: { merge, files: String(n.reaches) } };
    if (n.cause === 'raised') return { code: 'update-needs-raised', facts: { merge, why: n.why } };
    if (n.cause === 'state' || n.cause === 'memory') return { code: `update-needs-${n.cause}`, facts: { merge } };
    if (n.cause === 'table' && n.tableKind !== null && n.tableKind !== 'core') {
      return { code: `update-needs-${n.tableKind}`, facts: { merge } };
    }
    return { code: 'update-needs-core', facts: { merge } };
  }

  /** One row's line, to the giver. */
  private async line(context: CommandContext, code: string, facts: Record<string, string>): Promise<void> {
    const worded = await CommandApi.wordReason(code, facts);
    if (worded !== null) this.say(context, worded.line);
  }
}
