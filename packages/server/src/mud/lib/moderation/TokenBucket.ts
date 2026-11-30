/**
 * TokenBucket — a refill bucket: `burst` tokens, refilled at `refillPerSec`,
 * one token per thing let through.
 *
 * The throttle shape the platform uses in two places — the stream relay's
 * per-player and global send buckets (`StreamRelay`, moved onto this class
 * in moderation-go-live W6) and automod's flood check — named once. A bucket is plain state and takes the clock as an
 * argument, so the automod can read it on the moderation clock and a test
 * can drive it without waiting.
 *
 * Module category: a named value object.
 */
export class TokenBucket {
  private readonly _burst: number;
  private readonly _refillPerSec: number;
  private _tokens: number;
  private _last: number;

  /**
   * A full bucket. ⚠ Throws on a burst under one or a negative refill — a
   * bucket that can never let anything through is a misconfiguration, not a
   * throttle.
   */
  constructor(burst: number, refillPerSec: number, now: number) {
    if (!(burst >= 1) || !(refillPerSec >= 0)) {
      throw new Error(`TokenBucket: burst ${burst} / refill ${refillPerSec}/s is not a bucket`);
    }
    this._burst = burst;
    this._refillPerSec = refillPerSec;
    this._tokens = burst;
    this._last = now;
  }

  /**
   * ⚠ A clock that moved BACK (the test world's sanction clock cleared)
   * refills nothing and restarts the refill from `now` — rather than
   * leaving the bucket frozen until the clock passes its old reading.
   */
  private refill(now: number): void {
    const elapsed = Math.max(0, now - this._last) / 1000;
    this._tokens = Math.min(this._burst, this._tokens + elapsed * this._refillPerSec);
    this._last = now;
  }

  /** Take one token at `now`; false when the bucket is empty (shaped, never thrown). */
  tryTake(now: number): boolean {
    this.refill(now);
    if (this._tokens < 1) return false;
    this._tokens -= 1;
    return true;
  }

  /** Milliseconds from `now` until one token is there to take (0 when one is). */
  waitMs(now: number): number {
    this.refill(now);
    if (this._tokens >= 1) return 0;
    if (this._refillPerSec === 0) return Number.POSITIVE_INFINITY;
    return Math.ceil(((1 - this._tokens) / this._refillPerSec) * 1000);
  }

  /** Is the bucket full at `now` — nothing taken that has not refilled (an idle bucket)? */
  isFull(now: number): boolean {
    this.refill(now);
    return this._tokens >= this._burst;
  }

  /** Tokens on hand at `now` (fractional). */
  tokensAt(now: number): number {
    this.refill(now);
    return this._tokens;
  }
}
