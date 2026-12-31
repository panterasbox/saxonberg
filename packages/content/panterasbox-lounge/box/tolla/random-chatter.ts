/** A line to nobody in particular. */
export default class extends Brain {
  static claims = ['voice'];
  static requiresFree = ['voice', 'attention'];

  urgency() {
    return { band: 'wanted' as const, because: 'finds something to say' };
  }

  async act() {
    const line = this.pick(this.config.lines as string[]);
    if (line) await this.say(line);
  }
}
