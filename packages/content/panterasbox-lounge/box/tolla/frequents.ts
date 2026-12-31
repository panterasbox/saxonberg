/** Off shift, a regular here on her nights: comes in, sits, has one drink, goes home. */
const HOUR = 3600;
const DAY = 24 * HOUR;

export default class extends Brain {
  static kind = 'social' as const;
  static claims = ['body'];
  static requiresFree = ['attention'];
  static presenceGated = false;

  visiting = false;
  cameFrom: string | null = null;
  orderedAt: number | null = null;
  serving: string | null = null;

  urgency() {
    switch (this.wants()) {
      case 'go': return { band: 'wanted' as const, because: 'heads out for a drink' };
      case 'sit': return { band: 'wanted' as const, because: 'looks for somewhere to sit' };
      case 'order':
      case 'have': return 'wanted';
      case 'leave': return { band: 'wanted' as const, because: 'settles up and heads out' };
      default: return 'idle';
    }
  }

  /** The bar brings her in at the hour. */
  callsAt() {
    return this.isMyNight(this.clock().now) ? this.config.place : null;
  }

  async act() {
    const room = this.look();
    switch (this.wants()) {
      case 'go':
        this.cameFrom ??= room.place;
        this.visiting = true;
        await this.goTo(this.config.place);
        return;
      case 'sit':
        await this.do(`sit #${this.freeSeat(room)!.id}`);
        return;
      case 'order':
        this.orderedAt = this.clock().now;
        this.serving = await this.orderRound();
        return;
      case 'have': {
        const serving = this.serving!;
        this.serving = null;
        await this.haveServing(serving);
        return;
      }
      case 'leave': {
        if (room.me.sitting) await this.do('stand');
        const home = this.config.home ?? this.cameFrom;
        this.visiting = false;
        this.cameFrom = null;
        if (home) await this.goTo(home);
      }
    }
  }

  wants(): 'go' | 'sit' | 'order' | 'have' | 'leave' | null {
    const room = this.look();
    if (room.me.onShift) return null;
    const here = room.place === this.config.place;
    if (!this.isMyNight(this.clock().now)) return here && this.visiting ? 'leave' : null;
    if (!here) return 'go';
    if (!room.me.sitting && this.freeSeat(room)) return 'sit';
    if (this.serving) return 'have';
    if (room.me.sitting && room.things.some((t) => t.sells) && !this.hasOrdered()) return 'order';
    return null;
  }

  freeSeat(room: Room) {
    return this.config.sit && room.things.find((t) => t.words.includes(this.config.sit) && t.seats > 0);
  }

  isMyNight(at: number): boolean {
    const day = Math.floor(at / DAY) % 7;
    const hour = Math.floor((at % DAY) / HOUR);
    return (this.config.visits as Visit[]).some(({ days, hours: [from, to] }) =>
      from < to
        ? days.includes(day) && hour >= from && hour < to
        : (days.includes(day) && hour >= from) || (days.includes((day + 6) % 7) && hour < to));
  }

  /** One round a visit: asked since, with her hours running all the while. */
  hasOrdered(): boolean {
    const now = this.clock().now;
    if (this.orderedAt === null || now - this.orderedAt >= DAY) return false;
    for (let t = this.orderedAt; t < now; t += HOUR) if (!this.isMyNight(t)) return false;
    return true;
  }
}
