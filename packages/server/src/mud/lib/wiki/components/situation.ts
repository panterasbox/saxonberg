/**
 * `<situation of="…">` — a situation people keep finding themselves in, on
 * its own page: the facts of it read from the kit as the page is read, so no
 * page restates one and none goes stale (religion D15, W7).
 *
 * ```
 * <situation of="the-promise">the rest of the author's paragraph</situation>
 * <situation file="the-promise"/>     where it is kept
 * <situation by="act"/>               every one, under both its acts
 * <situation by="involved"/>          every one, under who is in it
 * <situation by="manners"/>           what the game notices that is no story
 * ```
 *
 * ⭐ What the story IS about is open: what happens, the acts it pulls between,
 * who is in it, where it was heard before, the choice. How it can end, what
 * the game sees and does, and where it is told are each a fold at level 1,
 * which a player opens and a page with no reader never carries. ⛔ Nothing
 * here is ever above level 1: what nobody can open is a prohibition.
 *
 * The component annotates and the renderer's one gate decides (criterion 54).
 * It says which books tell a story, and never who keeps one: nothing it asks
 * could answer that.
 */

import { ProseApi } from '../../../api/prose';
import { StuffApi } from '../../../api/stuff';
import { Mml, type MmlNode } from '../../../api/mml';
import { GrammarApi } from '../../../api/grammar';
import { DETECTED_BEATS, type BeatShape } from '../../narrative/Beat';
import type { Situation } from '../../narrative/Situation';
import { WITNESSES_ROLE, type Trope, type TropeStep, type TropeWrite } from '../../narrative/Trope';
import { Disposition } from '../../trait/Disposition';
import BeatCatalogue from '../../../platform/idea/catalogue/BeatCatalogue';
import LawCatalogue from '../../../platform/idea/catalogue/LawCatalogue';
import SituationCatalogue from '../../../platform/idea/catalogue/SituationCatalogue';
import TextCatalogue from '../../../platform/idea/catalogue/TextCatalogue';
import TropeCatalogue from '../../../platform/idea/catalogue/TropeCatalogue';
import type { ComponentContext } from '../render';

const CATALOGUES = '/platform/idea/catalogue';
const DAY_S = 86_400;

export const component = class WikiSituation {
  static label = 'situation';

  static async render(
    props: Readonly<Record<string, string>>,
    children: readonly MmlNode[],
    _ctx: ComponentContext,
  ): Promise<readonly MmlNode[]> {
    const by = (props.by ?? '').trim();
    if (by === 'act' || by === 'involved') return [await listedBy(by)];
    if (by === 'manners') return [await manners()];
    const word = (props.of ?? props.file ?? '').trim();
    if (word === '') return [note('<situation> needs `of`, `file`, or `by` (act, involved, manners)')];
    const situation = (await situations().byWord(word)).find(({ path }) => path.endsWith(`/${word}`))?.value;
    if (situation === undefined) return [note(`no situation '${word}'`)];
    if (props.file !== undefined) return [text('Its file is '), link(`mudcmd:cat ${situation.path}`, situation.path), text('.')];
    return [
      strong(`${situation.name}.`), text(` ${situation.happens} `), ...opening(children), text('\n\n'),
      facts(situation), text('\n'),
      fold('how it can end', 'How it can end', [list(situation.endings.map((e) => [text(e.name)]))]),
      fold('what the game can see, and what it does about it', 'What the game can see, and what it does about it', await seen(situation)),
      fold('where it is told', 'Where it is told', await told(word)),
    ];
  }
};

// ---------- what is open ----------

/** The author's own words, run on from what happens. */
function opening(children: readonly MmlNode[]): MmlNode[] {
  // One paragraph, however its author's editor wrapped it.
  const out = children.map((c) => (c.kind === 'text' ? text(c.text.replace(/\s*\n\s*/g, ' ')) : c));
  const first = out[0];
  if (first?.kind === 'text') out[0] = text(first.text.replace(/^\s+/, ''));
  const last = out.at(-1);
  if (last?.kind === 'text') out[out.length - 1] = text(last.text.replace(/\s+$/, ''));
  return out;
}

function facts(s: Situation): MmlNode {
  return tag('table', [
    row('Between', [text(s.acts.join(' · '))]),
    row('Who is in it', [text(s.involved.join(' · '))]),
    row('Heard before', [text(s.heard.join(' · '))]),
    row('The choice', [text(s.choice)]),
  ]);
}

/** Every situation, under each of the words `by` gives it. */
async function listedBy(by: 'act' | 'involved'): Promise<MmlNode> {
  const under = new Map<string, Situation[]>();
  for (const s of await situations().roster()) {
    for (const word of by === 'act' ? s.acts : s.involved) under.set(word, [...(under.get(word) ?? []), s]);
  }
  return tag('table', [...under].sort(([a], [b]) => a.localeCompare(b)).map(([word, held]) =>
    row(word, held.flatMap((s, i) => [...(i === 0 ? [] : [text(' · ')]), link(`mudcmd:wiki ${pageOf(s)}`, s.name)]))));
}

/** ⭐ Folded whole: with no story to stand under, a trope that is manners is its name, what it sees and what it does. */
async function manners(): Promise<MmlNode> {
  const out: MmlNode[] = [];
  for (const trope of await tropes().manners()) out.push(strong(trope.title), text('\n'), await does(trope), text('\n\n'));
  return fold('the manners it notices', 'The manners it notices', out);
}

/** A situation's page is called by the situation's word. */
function pageOf(s: Situation): string {
  return `main:${s.path.slice(s.path.lastIndexOf('/') + 1)}`;
}

// ---------- what is folded ----------

/** Each ending the game can see: what it sees, and what it does. */
async function seen(s: Situation): Promise<MmlNode[]> {
  const out: MmlNode[] = [];
  const unseen: string[] = [];
  for (const ending of s.endings) {
    const trope = ending.trope === null ? undefined : (await tropes().byWord(ending.trope)).find(({ value }) => value.key === ending.trope)?.value;
    if (trope === undefined) unseen.push(ending.name);
    else out.push(strong(ending.name), text(' '), tag('em', [text(trope.title)]), text('\n'), await does(trope), text('\n\n'));
  }
  if (unseen.length > 0) out.push(text(out.length === 0 ? 'The game cannot see any of these: ' : 'The game cannot see these: '), text(unseen.join(' ')));
  return out;
}

/** What the game looks for, and everything it does when it finds it. */
async function does(trope: Trope): Promise<MmlNode> {
  const steps: string[] = [];
  for (const step of trope.plot) steps.push(await sees(step));
  const rows: MmlNode[] = [row('It sees', [text(steps.join('; then '))])];
  if (trope.telling !== null) rows.push(row('Your chronicle says', [...Mml.parseTree(said(trope).toString())]));
  if (trope.writes.length > 0) rows.push(row('It changes', [text(trope.writes.map(changes).join('; '))]));
  if (trope.repeat !== null) {
    const { window, falloff, per } = trope.repeat;
    rows.push(row('Again', [text(`within ${Math.round(window / DAY_S)} game days${per === undefined ? '' : ` with the same ${per}`}, it counts ${Math.round(falloff * 100)}% as much`)]));
  }
  for (const entry of (await laws().schedule(trope.key)).filter((e) => e.adopts(trope.digest()))) {
    rows.push(row('The law', [link('mudcmd:standing terms play', entry.inWords())]));
  }
  rows.push(row('Its file', [link(`mudcmd:cat ${trope.path}`, trope.path)]));
  return tag('table', rows);
}

/** What one step of a plot looks for, in the vocabulary's own words. */
async function sees(step: TropeStep): Promise<string> {
  const detected = (DETECTED_BEATS as Readonly<Record<string, BeatShape>>)[step.beat]?.description;
  const words = detected ?? (await beats().byWord(step.beat))[0]?.value.description.replace(/\.$/, '') ?? step.beat;
  const only = [
    ...Object.entries(step.where).map(([param, value]) => `${param}: ${String(value)}`),
    // `contractId` is *the same contract*.
    ...step.same.map((param) => `the same ${param.replace(/Id$/, '')}`),
    ...(step.within === null ? [] : [`within ${Math.round(step.within / DAY_S)} game days`]),
  ];
  return `${step.never ? 'never ' : ''}${words}${only.length === 0 ? '' : ` [${only.join(', ')}]`}`;
}

/** The chronicle's line, with the part each person plays where their name goes. */
function said(trope: Trope): Mml {
  const line = trope.telling!.text;
  const names = [...line.matchAll(/\{\{\s*(\w+)/g)].map((m) => m[1]!);
  return ProseApi.format(line, Object.fromEntries(names.map((n) => [n, Object.prototype.hasOwnProperty.call(trope.cast, n) ? `the ${n}` : '…']))).capitalized();
}

function changes(write: TropeWrite): string {
  const who = write.to === WITNESSES_ROLE ? 'whoever saw it' : `the ${write.to}`;
  if (write.kind === 'trait') return `${who} is more ${Disposition.poleLabel(write.trait, write.valence)} (${Math.abs(write.valence)})`;
  if (write.kind === 'regard') return `${who} thinks ${write.regard < 0 ? 'less' : 'more'} of the ${write.of} (${Math.abs(write.regard)})`;
  return `the ${write.from}'s ${write.renown} counts in ${who}'s renown`;
}

/** The published books that tell it, each a link that opens the place. */
async function told(word: string): Promise<MmlNode[]> {
  const places = await texts().telling(word);
  if (places.length === 0) return [text('No published book tells it yet.')];
  return [list(places.map(({ title, place, open }) =>
    place === '' ? [link(`mudcmd:${open}`, GrammarApi.cap(title))] : [link(`mudcmd:${open}`, place), text(`, in ${title}`)]))];
}

// ---------- the kit ----------

const situations = (): SituationCatalogue => StuffApi.singletonSync(`${CATALOGUES}/SituationCatalogue`, () => new SituationCatalogue());
const tropes = (): TropeCatalogue => StuffApi.singletonSync(`${CATALOGUES}/TropeCatalogue`, () => new TropeCatalogue());
const beats = (): BeatCatalogue => StuffApi.singletonSync(`${CATALOGUES}/BeatCatalogue`, () => new BeatCatalogue());
const laws = (): LawCatalogue => StuffApi.singletonSync(`${CATALOGUES}/LawCatalogue`, () => new LawCatalogue());
const texts = (): TextCatalogue => StuffApi.singletonSync(`${CATALOGUES}/TextCatalogue`, () => new TextCatalogue());

// ---------- markup ----------

function text(words: string): MmlNode {
  return { kind: 'text', text: words };
}

function tag(name: string, children: MmlNode[], attrs: Record<string, string> = {}): MmlNode {
  return { kind: 'tag', tag: name, attrs, children };
}

function strong(words: string): MmlNode {
  return tag('strong', [text(words)]);
}

function link(href: string, label: string): MmlNode {
  return tag('link', [text(label)], { href });
}

function list(items: MmlNode[][]): MmlNode {
  return tag('list', items.map((item) => tag('li', item)));
}

function row(head: string, cell: MmlNode[]): MmlNode {
  return tag('tr', [tag('th', [text(head)]), tag('td', cell)]);
}

/** A fold a player opens: its label while it is shut, its heading once it is open. */
function fold(label: string, heading: string, inside: MmlNode[]): MmlNode {
  return tag('spoiler', [tag('h3', [text(heading)]), ...inside], { level: '1', label });
}

/** The inline marker a component failure renders as. */
function note(detail: string): MmlNode {
  return tag('code', [text(`[wiki: ${detail}]`)]);
}
