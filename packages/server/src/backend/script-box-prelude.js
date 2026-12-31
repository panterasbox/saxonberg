// SPIKE (tolla-in-a-box): what every box is given before an author's script. It runs INSIDE the box, so nothing
// here is trusted: it only makes the one raw function (`__door`) pleasant to call. The checks are ScriptBox.ts's.
(() => {
  const raw = globalThis.__door;
  delete globalThis.__door;
  const read = (s) => JSON.parse(s);
  const door = (name, ...args) => {
    const out = raw(name, JSON.stringify(args));
    return typeof out === 'string' ? read(out) : out.then(read);
  };
  const oneLine = (s) => String(s).replace(/\s*\n\s*/g, ' ');

  class Brain {
    config = {};
    urgency() { return 'idle'; }
    act() {}

    do(command) { return door('do', command); }
    look() { return door('look'); }
    clock() { return door('clock'); }
    holidays(culture) { return door('holidays', culture); }
    goTo(place) { return door('goTo', place); }
    onShift(who) { return door('onShift', who); }
    feel(who, change) { return door('feel', who.id, change); }
    ask(who, line, answers) { return door('ask', who.id, line, answers); }
    callOut(who) { return door('callOut', who); }
    setOut(row, on) { return door('setOut', row, on.id); }
    takeDown(thing) { return door('takeDown', thing.id); }
    orderRound() { return door('orderRound'); }
    haveServing(serving) { return door('haveServing', serving); }

    // Not doors: two commands with the typing done.
    say(line, { to, language } = {}) {
      return this.do('say ' + (to ? `--to #${to.id} ` : '') + (language ? `--in ${language} ` : '') + oneLine(line));
    }
    emote(line) { return this.do('emote ' + oneLine(line)); }
    pick(list) { return list[Math.floor(Math.random() * list.length)]; }
  }
  globalThis.Brain = Brain;

  const scripts = Object.create(null);
  return {
    load(name, Script, statics) {
      const old = scripts[name];
      const it = new Script();
      // A saved script keeps what the old one remembered.
      if (old) for (const k of Object.keys(old)) if (k !== 'config') it[k] = old[k];
      scripts[name] = it;
      const out = {};
      for (const k of JSON.parse(statics)) if (Script[k] !== undefined) out[k] = Script[k];
      out.has = ['urgency', 'act', 'endsShift', 'callsAt', 'talk'].filter((m) => typeof it[m] === 'function');
      return JSON.stringify(out);
    },
    configure(name, config) { scripts[name].config = JSON.parse(config); },
    run(name, method, args) {
      const out = scripts[name][method](...JSON.parse(args));
      const text = (v) => JSON.stringify(v === undefined ? null : v);
      return out && typeof out.then === 'function' ? out.then(text) : text(out);
    },
  };
})();
