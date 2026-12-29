/** The server's word on what its reader asked not to have printed: a quiet feed's line, a log line under their level. */
const QUIET = "attention:quiet";

/** Is it for the terminal at all? A quiet line is only where it is kept: its channel, or `log`. */
export function prints(frame: { tags?: readonly string[] | undefined }): boolean {
  return frame.tags?.includes(QUIET) !== true;
}
