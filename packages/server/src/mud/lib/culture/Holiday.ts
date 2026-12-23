/**
 * Holiday — a day on the game calendar a culture keeps (First Cut, 1
 * Ingot): an entry on its culture's row, read by `Culture`.
 *
 * ⭐ Everyone sees every culture's holidays (culture-slate ruling 15):
 * knowing one confers and measures nothing. The label names the people
 * (*First Cut (Ninefold Hold)*), so a calendar line never needs to know
 * whose it is.
 *
 * Here: the parsed shape. The date arithmetic (the next one after now,
 * whether today is one) arrives with the calendar's holiday lines.
 */

export class Holiday {
  public readonly name: string;
  /** The month's name on the game calendar (`Ingot`). */
  public readonly month: string;
  /** The day of that month, from 1. */
  public readonly day: number;
  /** The culture claim it expresses (`ethos.traditional`). */
  public readonly expresses: string | null;
  /** The culture that keeps it: its path and its name. */
  public readonly culturePath: string;
  public readonly cultureName: string;

  constructor(data: unknown, culturePath: string, cultureName: string) {
    const bad = (why: string): never => {
      throw new Error(`culture '${culturePath}': holiday ${why}`);
    };
    if (!data || typeof data !== 'object' || Array.isArray(data)) bad('must be { name, month, day }');
    const d = data as Record<string, unknown>;
    if (typeof d.name !== 'string' || d.name.trim() === '') bad("needs a 'name'");
    this.name = String(d.name).trim();
    if (typeof d.month !== 'string' || d.month.trim() === '') bad(`'${this.name}' needs a 'month'`);
    this.month = String(d.month).trim();
    if (typeof d.day !== 'number' || !Number.isInteger(d.day) || d.day < 1) bad(`'${this.name}' needs a 'day' from 1`);
    this.day = d.day as number;
    if (d.expresses !== undefined && (typeof d.expresses !== 'string' || d.expresses === '')) {
      bad(`'${this.name}' expresses must name a claim`);
    }
    this.expresses = typeof d.expresses === 'string' ? d.expresses : null;
    this.culturePath = culturePath;
    this.cultureName = cultureName;
  }

  /** How the calendar names it: *First Cut (Ninefold Hold)*. */
  public label(): string {
    return `${this.name} (${this.cultureName})`;
  }
}
