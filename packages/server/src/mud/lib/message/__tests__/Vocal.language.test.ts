/**
 * Speech in a language (culture-language W4, D4): the listener decides.
 *
 * - a knower's frame carries the words; a non-knower's carries the unheard
 *   line and NO `payload.text` — the words never ride a frame to someone
 *   who cannot follow them;
 * - a set phrase reaches knower and non-knower alike as words;
 * - an animal (no Linguist) gets the unheard line;
 * - `--to`: the target hears *"… says to you in the hold tongue"* or
 *   *"… says something to you in the hold tongue."*;
 * - a speaker who does not know the language is refused
 *   `language-not-spoken`, and nobody hears anything;
 * - a common language is plain `say`, with no `meta.language`.
 *
 * `whisper` and `shout` take a language just like `say` (ruling 36): the
 * same refusal, the same set-phrase rule, their lines following `say`'s —
 * a whisper's bystander sees what a whisper shows them, with *in the hold
 * tongue* added — and never the words (ruling 37).
 *
 * A shout carries to the rooms within earshot (ruling 37): *"From the north,
 * someone shouts, "…""* while the words carry, *"From the north, a distant
 * shout."* past them, and the unheard line to a non-knower.
 *
 * The hold tongue is the SHIPPED cultures-pack row.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { parse as parseYaml } from 'yaml';
import { ContainableMixin } from '../../spatial/Containable';
import { SensorMixin } from '../Sensor';
import { VocalMixin } from '../Vocal';
import { NamedMixin } from '../../description/Named';
import { LinguistMixin } from '../../culture/Linguist';
import Place from '../../stuff/Place';
import Location from '../../place/Location';
import CartesianZone from '../../../platform/idea/zone/CartesianZone';
import { Idea } from '../../stuff/Idea';
import { ContainmentApi } from '../../../api/containment';
import { CultureApi } from '../../../api/culture';
import { StuffApi } from '../../../api/stuff';
import type { Language } from '../../culture/Language';
import { makeStuff, withRootContext, seedKernelContentStore } from '../../security/__tests__/test-setup';
import type { MessageFrame } from '@saxonberg/types';

const CULTURES = join(dirname(fileURLToPath(import.meta.url)), '../../../../../../content/cultures/content');
const HOLD = '/culture/ninefold-hold/languages/hold-tongue';
const TRADE = '/platform/languages/trade';

/** A person: Named + Linguist + Vocal + Sensor + Containable. */
class Person extends VocalMixin(LinguistMixin(SensorMixin(ContainableMixin(NamedMixin(Idea))))) {
  public received: MessageFrame[] = [];
  protected override handleMessage(frame: unknown): void {
    this.received.push(frame as MessageFrame);
  }
}

/** An animal: it hears, and it is no Linguist. */
class Animal extends SensorMixin(ContainableMixin(NamedMixin(Idea))) {
  public received: MessageFrame[] = [];
  protected override handleMessage(frame: unknown): void {
    this.received.push(frame as MessageFrame);
  }
}

let hold: Language;
let trade: Language;
let tolla: Person;
let bev: Person;
let ash: Person;
let dog: Animal;

async function person(name: string, room: Place, knowsHold: boolean): Promise<Person> {
  const p = makeStuff(() => new Person());
  p.setName(name);
  ContainmentApi.move(p, room);
  if (knowsHold) await withRootContext(p, 'learn', () => p.addLanguage(HOLD));
  return p;
}

const text = (f: MessageFrame | undefined) => (f?.payload as { text?: unknown } | undefined)?.text;

beforeEach(async () => {
  StuffApi.clearAll();
  const data = parseYaml(readFileSync(join(CULTURES, 'ninefold-hold/languages/hold-tongue.yaml'), 'utf8')) as Record<string, unknown>;
  hold = CultureApi.languages().remember(HOLD, CultureApi.languages().parse(data, HOLD));
  trade = CultureApi.languages().remember(
    TRADE,
    CultureApi.languages().parse({ name: 'the trade tongue', handle: 'trade', common: true }, TRADE),
  );
  const room = makeStuff(() => new Place());
  tolla = await person('Tolla', room, true);
  bev = await person('Bev', room, false);
  ash = await person('Ash', room, true);
  dog = makeStuff(() => new Animal());
  dog.setName('Rex');
  ContainmentApi.move(dog, room);
});

const actor = (p: Person) => `<thing stuff-id="${p.stuffId}">${p.getName()}</thing>`;

describe('say in a language', () => {
  it('a knower hears the words; a non-knower and an animal the unheard line, with no text', () => {
    expect(tolla.say('Dakkir ul brund.', undefined, hold)).toEqual({ ok: true });

    expect(tolla.received[0]!.body).toBe('You say in the hold tongue, <speech>"Dakkir ul brund."</speech>');
    expect(ash.received[0]!.body).toBe(`${actor(tolla)} says in the hold tongue, <speech>"Dakkir ul brund."</speech>`);
    expect(text(ash.received[0])).toBe('Dakkir ul brund.');

    for (const deaf of [bev, dog]) {
      const f = deaf.received[0]!;
      expect(f.body).toBe(`${actor(tolla)} says something in the hold tongue.`);
      expect(f.payload).toBeDefined();
      expect(text(f)).toBeUndefined();
      expect(JSON.stringify(f)).not.toContain('Dakkir');
    }
    // The language rides only a frame with the words in it (P17).
    for (const p of [tolla, ash]) expect(p.received[0]!.meta.language).toBe(HOLD);
    for (const p of [bev, dog]) expect(p.received[0]!.meta.language).toBeUndefined();
  });

  it('a set phrase reaches everyone as words', () => {
    tolla.say('Dakk brund.', undefined, hold);
    for (const p of [ash, bev, dog]) {
      expect(p.received[0]!.body).toBe(`${actor(tolla)} says in the hold tongue, <speech>"Dakk brund."</speech>`);
      expect(text(p.received[0])).toBe('Dakk brund.');
      expect(p.received[0]!.meta.language).toBe(HOLD);
    }
  });

  it('to a target: the target and the room each hear by what they know', () => {
    tolla.say('Dakkir ul brund.', bev, hold);
    expect(tolla.received[0]!.body).toBe(`You say to ${actor(bev)} in the hold tongue, <speech>"Dakkir ul brund."</speech>`);
    expect(bev.received[0]!.body).toBe(`${actor(tolla)} says something to you in the hold tongue.`);
    expect(text(bev.received[0])).toBeUndefined();
    expect(ash.received[0]!.body).toBe(
      `${actor(tolla)} says to ${actor(bev)} in the hold tongue, <speech>"Dakkir ul brund."</speech>`,
    );
    expect(dog.received[0]!.body).toBe(`${actor(tolla)} says something to ${actor(bev)} in the hold tongue.`);

    ash.received = [];
    tolla.say('Dakkir ul brund.', ash, hold);
    expect(ash.received[0]!.body).toBe(`${actor(tolla)} says to you in the hold tongue, <speech>"Dakkir ul brund."</speech>`);
  });

  it('a speaker who does not know it is refused, and nobody hears a thing', () => {
    expect(bev.say('Where is the ale?', undefined, hold)).toEqual({
      ok: false,
      reason: 'language-not-spoken',
      facts: { language: 'the hold tongue' },
    });
    for (const p of [tolla, bev, ash, dog]) expect(p.received).toHaveLength(0);
  });

  it('a common language is plain say, with no language stamp', () => {
    bev.say('Hello', undefined, trade);
    expect(bev.received[0]!.body).toBe('You say, <speech>"Hello"</speech>');
    expect(tolla.received[0]!.body).toBe(`${actor(bev)} says, <speech>"Hello"</speech>`);
    expect(tolla.received[0]!.meta.language).toBeUndefined();
    expect(text(dog.received[0])).toBe('Hello');
  });
});

describe('whisper in a language (ruling 36)', () => {
  it('the target and each bystander hear by what they know', () => {
    expect(tolla.whisper('Dakkir ul brund.', bev, hold)).toEqual({ ok: true });
    expect(tolla.received[0]!.body).toBe(
      `You whisper to ${actor(bev)} in the hold tongue, <speech>"Dakkir ul brund."</speech>`,
    );
    expect(bev.received[0]!.body).toBe(`${actor(tolla)} whispers something to you in the hold tongue.`);
    expect(text(bev.received[0])).toBeUndefined();
    // ⭐ A bystander never gets the words, knower or not (ruling 37).
    for (const by of [ash, dog]) {
      expect(by.received[0]!.body).toBe(`${actor(tolla)} whispers something to ${actor(bev)} in the hold tongue.`);
      expect(text(by.received[0])).toBeUndefined();
      expect(JSON.stringify(by.received[0])).not.toContain('Dakkir');
    }
    // Only the whisperer's own line carries the words, so only it the language.
    for (const p of [tolla, ash, bev, dog]) {
      expect(p.received[0]!.meta.language).toBe(p === tolla ? HOLD : undefined);
      expect(p.received[0]!.meta.acousticDb).toBe(30);
    }

    ash.received = [];
    tolla.whisper('Dakkir ul brund.', ash, hold);
    expect(ash.received[0]!.body).toBe(`${actor(tolla)} whispers to you in the hold tongue, <speech>"Dakkir ul brund."</speech>`);
  });

  it('a set phrase reaches the target as words, and still no bystander', () => {
    tolla.whisper('Dakk brund.', bev, hold);
    expect(bev.received[0]!.body).toBe(`${actor(tolla)} whispers to you in the hold tongue, <speech>"Dakk brund."</speech>`);
    expect(text(bev.received[0])).toBe('Dakk brund.');
    for (const p of [ash, dog]) {
      expect(p.received[0]!.body).toBe(`${actor(tolla)} whispers something to ${actor(bev)} in the hold tongue.`);
      expect(text(p.received[0])).toBeUndefined();
    }
  });

  it('a speaker who does not know it is refused, and nobody hears a thing', () => {
    expect(bev.whisper('Where is the ale?', tolla, hold)).toEqual({
      ok: false,
      reason: 'language-not-spoken',
      facts: { language: 'the hold tongue' },
    });
    for (const p of [tolla, bev, ash, dog]) expect(p.received).toHaveLength(0);
  });

  it('a common language is plain whisper, with no language stamp', () => {
    bev.whisper('Hello', tolla, trade);
    expect(bev.received[0]!.body).toBe(`You whisper to ${actor(tolla)}, <speech>"Hello"</speech>`);
    expect(tolla.received[0]!.body).toBe(`${actor(bev)} whispers to you, <speech>"Hello"</speech>`);
    expect(tolla.received[0]!.meta.language).toBeUndefined();
    // A bystander sees that Bev whispered, and nothing she said (ruling 37).
    for (const by of [ash, dog]) {
      expect(by.received[0]!.body).toBe(`${actor(bev)} whispers something to ${actor(tolla)}.`);
      expect(text(by.received[0])).toBeUndefined();
      expect(JSON.stringify(by.received[0])).not.toContain('Hello');
    }
  });
});

describe('shout in a language (ruling 36)', () => {
  it('a knower hears the words; a non-knower and an animal the unheard line, with no text', () => {
    expect(tolla.shout('Dakkir ul brund.', undefined, hold)).toEqual({ ok: true });
    expect(tolla.received[0]!.body).toBe('You shout in the hold tongue, <speech>"Dakkir ul brund."</speech>');
    expect(ash.received[0]!.body).toBe(`${actor(tolla)} shouts in the hold tongue, <speech>"Dakkir ul brund."</speech>`);
    expect(text(ash.received[0])).toBe('Dakkir ul brund.');
    for (const deaf of [bev, dog]) {
      const f = deaf.received[0]!;
      expect(f.body).toBe(`${actor(tolla)} shouts something in the hold tongue.`);
      expect(text(f)).toBeUndefined();
      expect(JSON.stringify(f)).not.toContain('Dakkir');
    }
    for (const p of [tolla, ash, bev, dog]) {
      expect(p.received[0]!.meta.language).toBe([tolla, ash].includes(p as Person) ? HOLD : undefined);
      expect(p.received[0]!.meta.acousticDb).toBe(90);
    }
  });

  it('to a target: the target hears by what it knows', () => {
    tolla.shout('Dakkir ul brund.', bev, hold);
    expect(bev.received[0]!.body).toBe(`${actor(tolla)} shouts something to you in the hold tongue.`);
    expect(ash.received[0]!.body).toBe(
      `${actor(tolla)} shouts to ${actor(bev)} in the hold tongue, <speech>"Dakkir ul brund."</speech>`,
    );
  });

  it('a set phrase reaches everyone as words', () => {
    tolla.shout('Dakk brund.', undefined, hold);
    for (const p of [ash, bev, dog]) {
      expect(p.received[0]!.body).toBe(`${actor(tolla)} shouts in the hold tongue, <speech>"Dakk brund."</speech>`);
      expect(text(p.received[0])).toBe('Dakk brund.');
    }
  });

  it('a speaker who does not know it is refused, and nobody hears a thing', () => {
    expect(bev.shout('Where is the ale?', undefined, hold)).toEqual({
      ok: false,
      reason: 'language-not-spoken',
      facts: { language: 'the hold tongue' },
    });
    for (const p of [tolla, bev, ash, dog]) expect(p.received).toHaveLength(0);
  });

  it('a common language is plain shout, with no language stamp', () => {
    bev.shout('Hello', undefined, trade);
    expect(bev.received[0]!.body).toBe('You shout, <speech>"Hello"</speech>');
    expect(tolla.received[0]!.body).toBe(`${actor(bev)} shouts, <speech>"Hello"</speech>`);
    expect(tolla.received[0]!.meta.language).toBeUndefined();
  });
});

describe('a shout carries to the rooms within earshot (ruling 37)', () => {
  // A line of three rooms: the bar, the hall one room north (a 20 dB hop —
  // the words carry), the yard two rooms north (40 dB — a distant shout).
  let bar: Location;
  let hall: Location;
  let yard: Location;
  beforeEach(async () => {
    seedKernelContentStore();
    const zone = makeStuff(() => new CartesianZone());
    zone.setCellSize(1);
    bar = makeStuff(() => new Location());
    hall = makeStuff(() => new Location());
    yard = makeStuff(() => new Location());
    zone.addLocation(bar, 0, 0, 0);
    zone.addLocation(hall, 0, 1, 0);
    zone.addLocation(yard, 0, 2, 0);
    await bar.addBidirectionalExit(hall, 'north');
    await hall.addBidirectionalExit(yard, 'north');
    for (const p of [tolla, bev, ash, dog]) ContainmentApi.move(p, bar);
  });

  it('the room hears it as ever; the next room the words, from someone, with the direction; farther a distant shout', async () => {
    const near = await person('Nell', hall, false);
    const far = await person('Fenn', yard, false);
    tolla.shout('Last orders!');
    expect(tolla.received.map((f) => f.body)).toEqual(['You shout, <speech>"Last orders!"</speech>']);
    expect(bev.received.map((f) => f.body)).toEqual([`${actor(tolla)} shouts, <speech>"Last orders!"</speech>`]);
    expect(near.received.map((f) => f.body)).toEqual(['From the north, someone shouts, <speech>"Last orders!"</speech>']);
    expect(text(near.received[0])).toBe('Last orders!');
    expect(near.received[0]!.meta.acousticDb).toBe(70);
    expect(far.received.map((f) => f.body)).toEqual(['From the north, a distant shout.']);
    expect(text(far.received[0])).toBeUndefined();
    expect(JSON.stringify(far.received[0])).not.toContain('Last orders');
    expect(far.received[0]!.meta.acousticDb).toBe(50);
  });

  it('in a language: a non-knower next door hears someone shout something in it, and no words', async () => {
    const knower = await person('Kell', hall, true);
    const deaf = await person('Nell', hall, false);
    tolla.shout('Dakkir ul brund.', undefined, hold);
    expect(knower.received[0]!.body).toBe('From the north, someone shouts in the hold tongue, <speech>"Dakkir ul brund."</speech>');
    expect(text(knower.received[0])).toBe('Dakkir ul brund.');
    expect(deaf.received[0]!.body).toBe('From the north, someone shouts something in the hold tongue.');
    expect(text(deaf.received[0])).toBeUndefined();
    expect(JSON.stringify(deaf.received[0])).not.toContain('Dakkir');
    expect(knower.received[0]!.meta.language).toBe(HOLD);
    expect(deaf.received[0]!.meta.language).toBeUndefined();
  });

  it('a farther room never learns who shouted: no speaker or target on the frame', async () => {
    const near = await person('Nell', hall, true);
    const far = await person('Fenn', yard, false);
    tolla.shout('Last orders!', bev);
    tolla.shout('Dakkir ul brund.', undefined, hold);
    for (const f of [...near.received, ...far.received]) {
      const json = JSON.stringify(f);
      expect(json).not.toContain(tolla.stuffId);
      expect(json).not.toContain('Tolla');
      expect(json).not.toContain(bev.stuffId);
      expect(json).not.toContain('Bev');
      expect((f.payload as { speaker?: unknown }).speaker).toBeUndefined();
    }
    expect(near.received).toHaveLength(2);
    expect(far.received).toHaveLength(2);
    expect(far.received[1]!.meta.language).toBeUndefined();
  });

  it('a set phrase carries as words to everyone next door', async () => {
    const deaf = await person('Nell', hall, false);
    tolla.shout('Dakk brund.', undefined, hold);
    expect(deaf.received[0]!.body).toBe('From the north, someone shouts in the hold tongue, <speech>"Dakk brund."</speech>');
    expect(text(deaf.received[0])).toBe('Dakk brund.');
  });

  it('a whisper and a say stay in the room', async () => {
    const near = await person('Nell', hall, true);
    tolla.whisper('psst', bev);
    tolla.say('hello');
    expect(near.received).toHaveLength(0);
  });
});
