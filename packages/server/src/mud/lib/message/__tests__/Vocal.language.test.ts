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
 * tongue* added.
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
import { Idea } from '../../stuff/Idea';
import { ContainmentApi } from '../../../api/containment';
import { CultureApi } from '../../../api/culture';
import { StuffApi } from '../../../api/stuff';
import type { Language } from '../../culture/Language';
import { makeStuff, withRootContext } from '../../security/__tests__/test-setup';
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
    for (const p of [tolla, ash, bev, dog]) expect(p.received[0]!.meta.language).toBe(HOLD);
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
    expect(ash.received[0]!.body).toBe(
      `${actor(tolla)} whispers to ${actor(bev)} in the hold tongue, <speech>"Dakkir ul brund."</speech>`,
    );
    expect(text(ash.received[0])).toBe('Dakkir ul brund.');
    expect(dog.received[0]!.body).toBe(`${actor(tolla)} whispers something to ${actor(bev)} in the hold tongue.`);
    expect(JSON.stringify(dog.received[0])).not.toContain('Dakkir');
    for (const p of [tolla, ash, bev, dog]) {
      expect(p.received[0]!.meta.language).toBe(HOLD);
      expect(p.received[0]!.meta.acousticDb).toBe(30);
    }

    ash.received = [];
    tolla.whisper('Dakkir ul brund.', ash, hold);
    expect(ash.received[0]!.body).toBe(`${actor(tolla)} whispers to you in the hold tongue, <speech>"Dakkir ul brund."</speech>`);
  });

  it('a set phrase reaches everyone as words', () => {
    tolla.whisper('Dakk brund.', ash, hold);
    expect(ash.received[0]!.body).toBe(`${actor(tolla)} whispers to you in the hold tongue, <speech>"Dakk brund."</speech>`);
    for (const p of [bev, dog]) {
      expect(p.received[0]!.body).toBe(
        `${actor(tolla)} whispers to ${actor(ash)} in the hold tongue, <speech>"Dakk brund."</speech>`,
      );
      expect(text(p.received[0])).toBe('Dakk brund.');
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
    expect(text(dog.received[0])).toBe('Hello');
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
      expect(p.received[0]!.meta.language).toBe(HOLD);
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
