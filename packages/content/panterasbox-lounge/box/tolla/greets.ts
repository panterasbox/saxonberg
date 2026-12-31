/** A word for whoever comes in: the hold's greeting for a regular, the trade tongue for a stranger. */
interface Greeting { line: string; in?: string; aloud?: boolean; guard?: { fact: string; op: string; value: number }[] }

export default class extends Brain {
  static kind = 'social' as const;
  static claims = ['attention'];

  async act(who?: Person) {
    if (!who) return;
    const mine = (this.config.lines as (string | Greeting)[])
      .map((l) => (typeof l === 'string' ? { line: l } as Greeting : l))
      .filter((l) => (l.guard ?? []).every((g) => this.passes(g, who)));
    const said = this.pick(mine);
    if (!said) return;
    await this.say(said.line, {
      ...(said.aloud ? {} : { to: who }),
      // The row names the language by its path; `say --in` wants its short name.
      ...(said.in ? { language: said.in.split('/').pop()!.replace('-tongue', '') } : {}),
    });
  }

  passes(g: { fact: string; op: string; value: number }, who: Person): boolean {
    if (g.fact !== 'regard') return false;
    return g.op === 'lt' ? who.regard < g.value : g.op === 'gte' ? who.regard >= g.value : false;
  }
}
