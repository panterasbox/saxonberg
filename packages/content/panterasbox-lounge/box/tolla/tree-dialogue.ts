/** `talk to tolla`: walks the tree in her row. */
type Value = string | number | boolean;
interface Guard { fact: string; op: 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte'; value: Value }
interface Effect { verb: string; [k: string]: any }
interface Choice { line: string; guard?: Guard[]; to?: string; effects?: Effect[] }
interface Node { beat?: string; choices?: Choice[]; terminal?: boolean }

export default class extends Brain {
  static kind = 'social' as const;
  static claims = ['voice', 'attention'];
  static interruptibleBy = [];

  async talk(who: Person) {
    const notes: Record<string, Value> = {};
    let at: string | undefined = this.config.entry.find((e: any) => this.all(e.guard, who, notes))?.node;
    while (at) {
      const node: Node = this.config.nodes[at];
      if (node.terminal) {
        if (node.beat) await this.say(node.beat, { to: who });
        return;
      }
      const choices = (node.choices ?? []).filter((c) => this.all(c.guard, who, notes));
      const picked = await this.ask(who, node.beat ?? '', choices.map((c) => c.line));
      if (picked === null) return;
      const choice = choices[picked]!;
      at = choice.to;
      for (const e of choice.effects ?? []) {
        if (e.verb === 'say') await this.say(e.line, { to: who });
        else if (e.verb === 'emote') await this.do(`;${e.emote} #${who.id}`);
        else if (e.verb === 'regard') this.feel(who, e.delta);
        else if (e.verb === 'call-out') await this.callOut(e.who);
        else if (e.verb === 'dispatch') await this.do(e.command.replaceAll('$player', `#${who.id}`));
        else if (e.verb === 'set-state') notes[e.key] = e.value;
        else if (e.verb === 'goto') at = e.node;
        else if (e.verb === 'end') return;
        else throw new Error(`the tree asks for '${e.verb}', which this script does not know`);
      }
    }
  }

  all(guards: Guard[] | undefined, who: Person, notes: Record<string, Value>): boolean {
    return (guards ?? []).every((g) => {
      const fact = this.fact(g.fact, who, notes);
      if (fact === undefined) return false;
      switch (g.op) {
        case 'eq': return fact === g.value;
        case 'ne': return fact !== g.value;
        case 'gt': return fact > g.value;
        case 'gte': return fact >= g.value;
        case 'lt': return fact < g.value;
        case 'lte': return fact <= g.value;
      }
    });
  }

  fact(name: string, who: Person, notes: Record<string, Value>): Value | undefined {
    if (name === 'regard') return this.look().people.find((p) => p.id === who.id)?.regard ?? who.regard;
    if (name === 'time:hour') return this.clock().hour;
    if (name.startsWith('state:')) return notes[name.slice(6)];
    if (name.startsWith('shift:')) return this.onShift(name.slice(6));
    return undefined;
  }
}
