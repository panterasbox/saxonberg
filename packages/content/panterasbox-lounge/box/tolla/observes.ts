/** Keeps her people's new year: a lamp on the back bar, the count, the toast; and takes the lamp down after. */
interface Step { free?: string; say?: string; language?: string }

export default class extends Brain {
  static kind = 'social' as const;
  static claims = ['hands'];

  keeping = false;
  keptYear: number | null = null;
  lamp: { id: string } | null = null;

  async urgency() {
    return !this.keeping && (await this.toDo()) ? 'critical' : 'idle';
  }

  async act() {
    if (this.keeping) return;
    this.keeping = true;
    try {
      const todo = await this.toDo();
      if (todo === 'keep') await this.keep();
      else if (todo === 'clear') await this.clear(this.standing()!);
    } finally {
      this.keeping = false;
    }
  }

  /** Her shift is over: the lamp comes down, and she says so if she is by it. */
  async endsShift() {
    const lamp = this.lamp ?? this.standing();
    this.lamp = null;
    if (lamp) await this.clear(lamp);
  }

  async toDo(): Promise<'keep' | 'clear' | null> {
    if (!this.shelf()) return null;
    const today = (await this.holidays(this.config.culture)).includes(this.config.holiday);
    const working = this.look().me.onShift;
    const lit = this.standing();
    if (today && working && !lit && this.keptYear !== this.clock().year) return 'keep';
    return lit && !(today && working) ? 'clear' : null;
  }

  async keep() {
    this.lamp = await this.setOut(this.config.prop, this.shelf()!);
    this.keptYear = this.clock().year;
    for (const step of this.config.steps as Step[]) {
      if (step.free) await this.emote(step.free);
      else if (step.say) await this.say(step.say, { language: step.language });
    }
  }

  async clear(lamp: { id: string }) {
    const byIt = this.standing()?.id === lamp.id;
    if (byIt) await this.emote(this.config.endLine);
    this.takeDown(lamp);
  }

  shelf() { return this.look().things.find((t) => t.row === this.config.on); }
  standing() { return this.shelf()?.holds.find((t) => t.row === this.config.prop); }
}
