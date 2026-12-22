/**
 * ⭐ The line after a refused send's reason, per kind (owner, after W6):
 * *Your post / reply / line / edit is kept in the composer.* A line is
 * Chat mode's (W8): a channel's or a direct message's. A send of no named
 * kind has none. First match wins, so `chat edit` is an edit.
 */
const KEPT_LINES: ReadonlyArray<readonly [RegExp, string]> = [
  [/^forum\s+post\b/i, 'Your post is kept in the composer.'],
  [/^forum\s+reply\b/i, 'Your reply is kept in the composer.'],
  [/^(forum|chat)\s+edit\b/i, 'Your edit is kept in the composer.'],
  [/^(chat|dm)\b/i, 'Your line is kept in the composer.'],
];

/** The kept line for the command a composer sends, if its kind has one. */
export function keptLineFor(command: string | undefined): string | undefined {
  if (command === undefined) return undefined;
  const typed = command.trim();
  return KEPT_LINES.find(([kind]) => kind.test(typed))?.[1];
}
