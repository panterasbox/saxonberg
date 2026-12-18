/**
 * ⭐ The look bench (species build, the plan's *describeFor cost* risk).
 *
 * `describeFor` runs for every viewer × target a scene names, so the rung
 * read (species W5, D12) has to stay cheap. This bench times one viewer
 * reading a room of forty bodies — twenty people, ten everyday animals (a
 * cat, known to everyone by sight) and ten unfamiliar creatures (a
 * lambret, read only as far as its family, with the look-alike scan over
 * the realm's whole list) — as ONE FRAME the way `look` asks: each body's
 * concise name, its presence line and its distinguishing form, in one
 * message rendered for the viewer (`Mml.toString(viewer)` — one frame).
 *
 * A benchmark shaped like a test, so it rides `pnpm test:gym` (the
 * `GYM_TESTS` list), never `pnpm test`. It prints CPU milliseconds per
 * group (median of seven rounds) — rendered as one message, and again asked
 * one call at a time outside any message; the assertions only pin what each group
 * READS, so a faster read that names something else fails here.
 *
 * ⚠ CPU time, on a shared box: compare runs taken under similar load, and
 * read anything under ±10 % as noise (docs/testing.md).
 */

import '../../../../../test-bootstrap';
import { it, expect, vi } from 'vitest';
import { BeliefStoreMixin, IDENTIFICATION } from '../../../../lib/belief/BeliefStore';
import { PerceptionMixin } from '../../../../lib/perception/Perception';
import { SensorMixin } from '../../../../lib/message/Sensor';
import { ContainableMixin } from '../../../../lib/spatial/Containable';
import { NamedMixin } from '../../../../lib/description/Named';
import { VisibleMixin } from '../../../../lib/description/Visible';
import { PerceptibleMixin } from '../../../../lib/description/Perceptible';
import { OrganismMixin } from '../../../../lib/species/Organism';
import { PersonaMixin } from '../../../../lib/character/Persona';
import { Agent } from '../../../../lib/stuff/Agent';
import { Idea } from '../../../../lib/stuff/Idea';
import { Stuff } from '../../../../lib/stuff/Stuff';
import { DocumentApi } from '../../../../api/document';
import { Mml } from '../../../../api/mml';
import type { Sensor } from '../../../../lib/message/Sensor';
import { VisionModality } from '../../modalities/VisionModality';
import Clade, { type CladeRank } from '../../species/Clade';
import AnimalKind from '../../species/Animal';
import type { FieldMarkSpec } from '../../../../lib/species/FieldMark';
import { makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';
import { buildModality } from '../../../../lib/perception/modalities/__tests__/test-helpers';
import { installV1QuantityTagTables } from '../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';

class Viewer extends BeliefStoreMixin(PerceptionMixin(SensorMixin(ContainableMixin(NamedMixin(Idea))))) {}
class Creature extends PerceptibleMixin(VisibleMixin(OrganismMixin(NamedMixin(ContainableMixin(Agent))))) {}
class Person extends PersonaMixin(PerceptibleMixin(VisibleMixin(OrganismMixin(NamedMixin(ContainableMixin(Agent)))))) {}

const SP = '/stuff/idea/species';
const A = `${SP}/animalia`;
const CH = `${A}/chordata`;
const MA = `${CH}/mammalia`;
const CA = `${MA}/carnivora`;
const PR = `${MA}/primates`;

/** Rounds per group; the median is reported. */
const ROUNDS = 7;
/** Frames per round. */
const FRAMES = 200;

function rung(path: string, rank: CladeRank, parent: string | null, folkName: string, marks: FieldMarkSpec[] = []): void {
  makeStuffAtPath(() => {
    const c = new Clade();
    c.setRank(rank);
    c.setParent(parent);
    c.setFolkName(folkName);
    c.setMarks(marks);
    return c;
  }, path);
}

function kind(path: string, name: string, clade: string, marks: FieldMarkSpec[] = []): AnimalKind {
  return makeStuffAtPath(() => {
    const s = new AnimalKind();
    s.setCommonNames([name]);
    s.setAdultMass(4);
    s.setClade(clade);
    s.setMarks(marks);
    return s;
  }, path);
}

/**
 * What `look` sends: one message naming each body three ways — its concise
 * name, its presence line, its distinguishing form.
 */
function lookOf(bodies: readonly Stuff[]): Mml {
  // Composed lazily, so each render resolves every name for its viewer.
  const refs = bodies.flatMap((b) => [Mml.actor(b), Mml.actor(b, { form: 'presence' }), Mml.actor(b, { form: 'distinguishing' })]);
  const strings = ['', ...refs.map(() => '\n')];
  return Mml.compose(Object.assign(strings, { raw: strings }) as TemplateStringsArray, ...refs);
}

/** The three names asked one call at a time, outside a message. */
function direct(viewer: Stuff, bodies: readonly Stuff[]): void {
  for (const b of bodies) {
    b.describeFor(viewer);
    b.describeFor(viewer, 'presence');
    b.describeFor(viewer, 'distinguishing');
  }
}

/** One frame: the message rendered for the viewer, as the fan-out does. */
function frame(viewer: Stuff & Sensor, look: Mml): void {
  look.toString(viewer);
}

function cpuMs(fn: () => void): number {
  const t0 = process.cpuUsage();
  fn();
  return process.cpuUsage(t0).user / 1000;
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
}

it('⭐ the look bench — forty bodies, one viewer, CPU per group', async () => {
  installV1QuantityTagTables();
  buildModality('vision');
  vi.spyOn(VisionModality.prototype, 'canSee').mockReturnValue(true);

  // The living tree as species-and-names ships it, six deep.
  rung(A, 'kingdom', null, 'an animal');
  rung(CH, 'phylum', A, '');
  rung(MA, 'class', CH, 'a mammal', [{ key: 'fur', words: 'a coat of fur', detail: 'detail' }]);
  rung(CA, 'order', MA, '');
  rung(`${CA}/felidae`, 'family', CA, '');
  rung(`${CA}/procyonidae`, 'family', CA, 'something like a cat', [
    { key: 'ringed-tail', words: 'a long tail ringed in bands', detail: 'detail' },
  ]);
  rung(PR, 'order', MA, '');
  rung(`${PR}/hominidae`, 'family', PR, '', [{ key: 'upright', words: 'an upright frame', detail: 'figure' }]);

  const troll = kind(`${SP}/troll`, 'troll', `${PR}/hominidae`, [{ key: 'tusks', words: 'tusks', detail: 'figure' }]);
  const cat = kind(`${SP}/cat`, 'cat', `${CA}/felidae`);
  const lambret = kind(`${SP}/lambret`, 'lambret', `${CA}/procyonidae`, [
    { key: 'glow', words: 'a faint glow along the tail', detail: 'detail', skill: 'novice' },
  ]);
  kind(`${SP}/ringtail`, 'ringtail', `${CA}/procyonidae`, [{ key: 'ringtail-ears', words: 'round ears', detail: 'detail' }]);

  // The realm's list is ~90 paths: forty resident kinds with marks of
  // their own (the look-alike scan's cheap reject), the rest not loaded.
  const knows = [MA, `${CA}/procyonidae`, `${SP}/cat`, `${SP}/troll`];
  for (let i = 0; i < 40; i++) {
    kind(`${SP}/filler-${i}`, `filler ${i}`, `${CA}/felidae`, [{ key: `filler-${i}`, words: `mark ${i}`, detail: 'detail' }]);
    knows.push(`${SP}/filler-${i}`);
  }
  for (let i = 0; i < 46; i++) knows.push(`${SP}/absent-${i}`);
  vi.spyOn(DocumentApi, 'read').mockResolvedValue({ getData: () => ({ knows }) } as never);
  await Stuff._recognitionFace()!.warmRungRead();

  const viewer = makeStuffAtPath(() => new Viewer(), '/v/bench');
  // Twenty kinds met once (not yet familiar): the viewer's own candidates.
  for (let i = 0; i < 20; i++) viewer.know(IDENTIFICATION, `${SP}/met-${i}`, { encounters: 1 });

  const people: Stuff[] = [];
  const animals: Stuff[] = [];
  const unfamiliar: Stuff[] = [];
  for (let i = 0; i < 20; i++) {
    const p = makeStuffAtPath(() => new Person(), `/obj/person-${i}`);
    p.setSpecies(troll);
    people.push(p);
  }
  for (let i = 0; i < 10; i++) {
    const c = makeStuffAtPath(() => new Creature(), `/obj/cat-${i}`);
    c.setSpecies(cat);
    animals.push(c);
  }
  for (let i = 0; i < 10; i++) {
    const c = makeStuffAtPath(() => new Creature(), `/obj/lambret-${i}`);
    c.setSpecies(lambret);
    unfamiliar.push(c);
  }

  // What each group reads — the bench is void if a faster read names something else.
  expect(people[0]!.describeFor(viewer)).toBe('a troll');
  expect(animals[0]!.describeFor(viewer)).toBe('a cat');
  expect(unfamiliar[0]!.describeFor(viewer)).toBe('something like a cat');
  expect(lookOf(animals).toString(viewer)).toContain('>a cat<');

  const everyone = [...people, ...animals, ...unfamiliar];
  const roomLook = lookOf(everyone);
  for (let k = 0; k < 50; k++) frame(viewer, roomLook); // warm the JIT

  const rows: Array<[string, readonly Stuff[]]> = [
    ['people (20)', people],
    ['everyday animals (10)', animals],
    ['unfamiliar creatures (10)', unfamiliar],
    ['the room (40)', everyone],
  ];
  const lines: string[] = [];
  for (const [label, bodies] of rows) {
    const look = lookOf(bodies);
    const runs: number[] = [];
    for (let r = 0; r < ROUNDS; r++) runs.push(cpuMs(() => { for (let f = 0; f < FRAMES; f++) frame(viewer, look); }));
    lines.push(`${label.padEnd(28)} ${median(runs).toFixed(1).padStart(8)} ms cpu / ${FRAMES} frames`);
  }
  // The same three names asked one call at a time, outside any message (a
  // chip list, a keyword match): no frame, so every read is worked out fresh.
  lines.push('— outside a frame (describeFor called directly) —');
  for (const [label, bodies] of rows) {
    const runs: number[] = [];
    for (let r = 0; r < ROUNDS; r++) runs.push(cpuMs(() => { for (let f = 0; f < FRAMES; f++) direct(viewer, bodies); }));
    lines.push(`${label.padEnd(28)} ${median(runs).toFixed(1).padStart(8)} ms cpu / ${FRAMES} frames`);
  }
  console.log(`LOOK BENCH\n${lines.join('\n')}`);
}, 600_000);
