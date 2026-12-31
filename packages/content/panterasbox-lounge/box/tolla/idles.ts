/** Something to do with her hands when nothing else wants her. */
export default class extends Brain {
  static requiresFree = ['voice', 'attention'];

  urgency() {
    return { band: 'wanted' as const, because: 'turns back to the business of the room' };
  }

  async act() {
    const one = this.pick(this.config.pool as { kind: string; value: string }[]);
    if (!one) return;
    if (one.kind === 'say') await this.say(one.value);
    else if (one.kind === 'emote') await this.do(`;${one.value}`);
    else await this.emote(one.value);
  }
}
