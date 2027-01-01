/** What an author's script may use. This file is the whole of it. */

/** Somebody in the room, as she sees them. */
interface Person { id: string; name: string; /** What she thinks of them, -100..100. */ regard: number; /** Do they know her name? */ knowsMe: boolean }
/** Something in the room. */
interface Thing {
  id: string; row: string; words: string[];
  /** Free places to sit. */ seats: number;
  /** Does it sell anything? */ sells: boolean;
  /** What stands on it. */ holds: { id: string; row: string }[];
}
interface Room { place: string | null; me: { onShift: boolean; sitting: boolean }; people: Person[]; things: Thing[] }
/** Game time. `now` is seconds since the world began; `weekday` counts from 0. */
interface Clock { now: number; year: number; weekday: number; hour: number }
interface Visit { days: number[]; hours: [number, number] }
type Band = 'idle' | 'wanted' | 'pressing' | 'critical';
type Urgency = Band | { band: Band; because?: string };

declare class Brain {
  static kind?: 'threat' | 'body' | 'work' | 'social' | 'filler';
  static claims?: string[];
  static requiresFree?: string[];
  static presenceGated?: boolean;
  static interruptibleBy?: string[];
  config: any;

  urgency(): Urgency | Promise<Urgency>;
  act(who?: Person): void | Promise<void>;

  /** Do anything a player in her place could type. Gives back what came of it: `ok`, `declined`, `not understood`. */
  do(command: string): Promise<string>;
  look(): Room;
  clock(): Clock;
  /** The names of a culture's holidays that fall today. */ holidays(culture: string): Promise<string[]>;
  /** Walk there. True once she stands in it. */ goTo(place: string): Promise<boolean>;
  /** Is a colleague on shift now? */ onShift(who: string): boolean;
  /** Think better or worse of somebody. */ feel(who: Person, change: number): void;
  /** Say a line and offer answers. Gives back which was picked, or null if they left. */
  ask(who: Person, line: string, answers: string[]): Promise<number | null>;
  /** Call a colleague to where she stands. */ callOut(who: string): Promise<void>;
  /** Put out something of this pack's. */ setOut(row: string, on: Thing): Promise<{ id: string }>;
  /** Take it away again. False if somebody has moved it. */ takeDown(thing: { id: string }): boolean;
  /** Buy what she would like best. */ orderRound(): Promise<string | null>;
  /** Eat or drink it, and clear up. */ haveServing(serving: string): Promise<void>;

  say(line: string, how?: { to?: Person; language?: string }): Promise<string>;
  emote(line: string): Promise<string>;
  pick<T>(list: T[]): T;
}
