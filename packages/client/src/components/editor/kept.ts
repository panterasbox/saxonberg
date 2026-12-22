/**
 * ⭐ The line after a refused send's reason, per kind (owner, after W6):
 * *Your post / reply / edit is kept in the composer.* A chat line's is
 * Chat mode's (W8); a send of no named kind has none.
 */
const KEPT_LINES: ReadonlyArray<readonly [RegExp, string]> = [
  [/^forum\s+post\b/i, 'Your post is kept in the composer.'],
  [/^forum\s+reply\b/i, 'Your reply is kept in the composer.'],
  [/^forum\s+edit\b/i, 'Your edit is kept in the composer.'],
];

/** The kept line for the command a composer sends, if its kind has one. */
export function keptLineFor(command: string | undefined): string | undefined {
  if (command === undefined) return undefined;
  const typed = command.trim();
  return KEPT_LINES.find(([kind]) => kind.test(typed))?.[1];
}
