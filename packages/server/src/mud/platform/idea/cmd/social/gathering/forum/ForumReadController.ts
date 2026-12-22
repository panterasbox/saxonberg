/**
 * ForumReadController — `forum read <board> [thread]` and the bare `forum <board>` fallthrough — a board's thread list or a thread's tree (over {@link ForumControllerBase}).
 */

import type { CommandContext } from '../../../../../../api/command';
import { Mml } from '../../../../../../api/mml';
import { ForumsApi } from '../../../../../../api/forums';
import type { EntrySort } from '../../../../../../api/forums';
import { ForumControllerBase, type ForumModel } from './ForumControllerBase';

/** An entry's id as typed — a full id or a prefix of 4+ (`#6b29…`): what `forum read <entry>` opens. */
const ENTRY_ID = /^#?[0-9a-f]{4,24}(…|\.\.\.)?$/i;

const VALID_SORTS = new Set<EntrySort>(['new', 'top', 'hot', 'controversial']);

export default class ForumReadController extends ForumControllerBase {
  async execute(model: ForumModel, context: CommandContext): Promise<void> {
    if (this.refuseUnlessForums(context)) return;
    const handle = (model.board ?? '').trim();
    if (!handle) return this.fail(context, 'board required', 'board-required');
    // ⭐ `forum read <entry>` — what a `[[thread:…]]` or `[[post:…]]` opens
    // (owner, after W2): the thread that entry is in, on its own board.
    // A board named like an id is still a board: an id that names no entry reads as a board's name.
    const found = ENTRY_ID.test(handle) ? await ForumsApi.findEntry(handle) : null;
    if (found !== null && !found.ok && found.reason === 'entry-ambiguous') return this.refuse(context, found);
    const opened = found !== null && found.ok ? found.entry : null;
    const named = await ForumsApi.resolveBoard(context.commandGiver, opened?.getSubject() ?? handle);
    // An entry on a board the reader may not read is no entry to them — its board's path is never said.
    if (!named.ok && opened !== null) return this.fail(context, `No entry '${handle}'.`, 'no-such-entry');
    if (!named.ok) return this.refuse(context, named);
    const board = named.board;
    const sort = this.parseSort(model.sort);

    const threadId = opened !== null ? opened.getThread() : (model.thread ?? '').trim();
    if (threadId) {
      const rootFound = opened !== null ? null : await ForumsApi.findEntry(threadId);
      if (rootFound !== null && !rootFound.ok && rootFound.reason === 'entry-ambiguous') return this.refuse(context, rootFound);
      const root = opened !== null ? await ForumsApi.getEntry(threadId) : rootFound !== null && rootFound.ok ? rootFound.entry : null;
      if (!root || root.getSubject() !== board.subject.getPath()) return this.fail(context, `No thread '${threadId}'.`, 'no-such-thread');
      const { posts } = await ForumsApi.readThread(root, sort);
      const lines = [`${this.rowLabel(root)} (#${await this.shortOf(root)}…)  ${await this.scoreLabel(root)}`];
      if (root.isLocked()) lines.push('Locked — no new replies.');
      lines.push('');
      lines.push(`  ${this.stripMml(await ForumsApi.renderBody(root))}`);
      for (const p of posts) {
        lines.push(`    ↳ #${await this.shortOf(p)}… ${await this.scoreLabel(p)} ${this.stripMml(await ForumsApi.renderBody(p))}`);
      }
      this.send(context, Mml.fromMarkup(`\n${lines.join('\n')}\n`));
      return;
    }

    const threads = await ForumsApi.readBoard(board, sort);
    if (threads.length === 0) {
      this.send(context, Mml.fromMarkup(`\nNo threads in ${handle}.\n`));
      return;
    }
    const lines = [`Threads in ${handle} (by ${sort}):`];
    for (const t of threads) {
      lines.push(`  #${await this.shortOf(t)}… ${await this.scoreLabel(t)} ${this.rowLabel(t)}`);
    }
    this.send(context, Mml.fromMarkup(`\n${lines.join('\n')}\n`));
  }

  /** A thread's title as a row shows it: the pin mark, the title, its flair. */
  private rowLabel(root: import('../../../../../../lib/forum/Entry').default): string {
    const pin = root.isPinned() ? '📌 ' : '';
    const flair = root.getFlair() !== null ? ` [${root.getFlair()}]` : '';
    return `${pin}${root.getTitle()}${flair}`;
  }

  private parseSort(raw: string | undefined): EntrySort {
    const s = (raw ?? '').trim().toLowerCase() as EntrySort;
    return VALID_SORTS.has(s) ? s : 'new';
  }

  /** Score label honoring the anti-snowball display gate (`···` = hidden). */
  private async scoreLabel(entry: import('../../../../../../lib/forum/Entry').default): Promise<string> {
    const display = await ForumsApi.displayScoreFor(entry);
    return display === null ? '[···]' : `[${display}]`;
  }

  /** Crude MML→text for CLI readouts (the GUI renders MML properly). */
  private stripMml(mml: string): string {
    return mml.replace(/<[^>]+>/g, '').trim();
  }
}
