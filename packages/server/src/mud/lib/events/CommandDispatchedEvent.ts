/**
 * CommandDispatchedEvent — fired once per genuine player command dispatch.
 *
 * Fired from `CommandGiverMixin._emitInputEcho` (the single-fire,
 * sensor-gated dispatch tail) when a giver issues a **recognized** command
 * (a verb bound — a parse failure carries no `verb`, so it never fires)
 * from an **interactive** origin (a real player, never NPC / programmatic /
 * cascaded).
 *
 * ⭐ It was the participation *capture* seam: the consumer and labor taps
 * credited standing from it. Both are gone (floor D28 — acting in the world
 * mints no standing at go-live); its one listener now is a settling ship,
 * counting the acts of the people aboard her.
 *
 * **Receive-gated.** This event's payload is a per-subject activity signal
 * that fires on *private* commands too (inventory / settings / whisper / dm
 * / char-gen), so its subscribe side stays locked via
 * `EventApi.restrictSubscribe` (`ConsumerLogic.lockDispatchEvent`, floor
 * D35) — no other subscriber may watch it (snoop prevention). Emit stays
 * open; only the blessed listener can hear it.
 *
 * Carries the giver's `stuffId` as `subjectId`. `at` is the game-time
 * witness; `realAt` the wall clock.
 */

export interface CommandDispatchedPayload {
  /** The giver's `stuffId`. */
  subjectId: string;
  /** The dispatch's `commandId` (the act key). */
  commandId: string;
  /** Game-time SECONDS witness (recorded for parity with renown). */
  at: number;
  /** Real-time epoch MILLISECONDS. */
  realAt: number;
}

export class CommandDispatchedEvent {
  static readonly KIND = 'command.dispatched';
  readonly kind = CommandDispatchedEvent.KIND;
  constructor(public readonly payload: CommandDispatchedPayload) {}
}
