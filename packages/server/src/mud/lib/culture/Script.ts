/**
 * Script — a symbol system marks are written in: the value read from a
 * `script` document (`/platform/scripts/braille`,
 * `/culture/ninefold-hold/scripts/tally`).
 *
 * ⭐ Knowing a script is never a fact of its own: a person reads a script
 * when a language they know names it (or when it is `common`, the letters
 * everyone reads). Marks in a script you cannot read stay marks — the
 * shipped perceive/decode split.
 *
 * `described` is how a reader who cannot read it names it (*carved tally
 * script* — the city knows of it, as it knows the hold tongue by sound);
 * absent, the script cannot be named, and the reader gets the shipped
 * *"not in any script you know"* line.
 *
 * Constructed by `ScriptCatalogue.parse` (no statics); a malformed shape
 * throws here.
 */

export class Script {
  public readonly path: string;
  public readonly name: string;
  /** How a non-reader names it (*carved tally script*), or null: it cannot be named. */
  public readonly described: string | null;
  /** Everyone reads it (the common letters). */
  public readonly common: boolean;
  public readonly culture: string | null;
  /** The culture claim it expresses (`conditions.scarce.light`). */
  public readonly expresses: string | null;

  constructor(data: Record<string, unknown>, path: string) {
    const bad = (why: string): never => {
      throw new Error(`script '${path}': ${why}`);
    };
    this.path = path;
    if (typeof data.name !== 'string' || data.name.trim() === '') bad("'name' is required");
    this.name = String(data.name).trim();
    this.described = optional(data.described, 'described', bad);
    if (data.common !== undefined && typeof data.common !== 'boolean') bad('common must be true or false');
    this.common = data.common === true;
    this.culture = optional(data.culture, 'culture', bad);
    if (this.culture !== null && !this.culture.startsWith('/')) bad("'culture' must be an absolute path");
    this.expresses = optional(data.expresses, 'expresses', bad);
  }
}

function optional(v: unknown, field: string, bad: (why: string) => never): string | null {
  if (v === undefined || v === null) return null;
  if (typeof v !== 'string' || v.trim() === '') return bad(`'${field}' must be a non-empty string`);
  return v.trim();
}
