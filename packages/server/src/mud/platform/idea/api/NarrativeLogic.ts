/**
 * ⭐⭐⭐ **NarrativeLogic** — the trope matcher (tropes D15–D19), behind
 * {@link NarrativeApi}. Mechanism only: it holds no reading. Every reading
 * is a `trope` document a roster pack ships; with none installed the
 * catalogue is empty and nothing characterizes anyone.
 *
 * Per occurrence (a beat a ledger writer or a kernel site hands over):
 *  1. the tropes whose closing step is this beat;
 *  2. bind the closing step's roles; check its `where`;
 *  3. look back at the earlier steps by asking the LEDGERS (D16) — nothing
 *     is cached, so a restart loses nothing; a `never` step blocks;
 *  4. check the cast (person / animal / institution / a stranger);
 *  5. diminish by the trope's own past trait rows (D17); write through the
 *     three existing doors, citing trope and act (D18); keep the telling in
 *     the chronicle, said aloud only when it runs against the grain (D19);
 *  6. hand the match to the law's schedule (`StandingApi.tropeMatched`,
 *     standing D18) — Play or a debt, only where the law adopted the trope.
 *
 * A failure inside never breaks the act that fired it: it is recorded
 * through `DiagnosticApi`.
 *
 * @internal
 */
import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { StuffApi } from '../../../api/stuff';
import { MixinApi } from '../../../api/mixin';
import { MessageApi } from '../../../api/message';
import { ProseApi } from '../../../api/prose';
import type { Mml } from '../../../api/mml';
import { RenownApi } from '../../../api/renown';
import { ScheduleApi } from '../../../api/schedule';
import { WorldClockApi } from '../../../api/worldclock';
import { DiagnosticApi } from '../../../api/diagnostics';
import { PersistApi } from '../../../api/persist';
import { StandingApi } from '../../../api/standing';
import type { Stuff } from '../../../lib/stuff/Stuff';
import TranscriptEntry from '../../../lib/advancement/TranscriptEntry';
import { ContractEvent } from '../../../lib/employment/ContractEvent';
import AccountabilityEvent from '../../../lib/accountability/AccountabilityEvent';
import DispositionEntry from '../../../lib/trait/DispositionEntry';
import { TraitBand } from '../../../lib/trait/TraitBand';
import { DIFFICULTIES, OUTCOMES } from '../../../lib/advancement/ActSignature';
import type { BeatOccurrence, BeatParam, BeatSource } from '../../../lib/narrative/Beat';
import type { Document } from '../../../lib/persistence/Document';
import { WITNESSES_ROLE, type Trope, type TropeStep, type TropeWrite } from '../../../lib/narrative/Trope';
import TropeCatalogue from '../catalogue/TropeCatalogue';
import { SerialQueue } from '../../../lib/SerialQueue';

const NarrativeApiCallers = SecurityPolicies.FromModule('/api/narrative#NarrativeApi');

/** A renown reaction is folded by a recompute a beat later (the blood gift's shape). */
const RENOWN_FOLD_DELAY_MS = 50;

/** The ordered vocabularies a `+` in a `where:` climbs. */
const ORDERED: Readonly<Record<string, readonly string[]>> = {
  difficulty: DIFFICULTIES,
  outcome: OUTCOMES,
};

/** Who filled each cast role — identity paths. */
type Binding = Record<string, string>;

function tropes(): TropeCatalogue {
  return StuffApi.singletonSync('/platform/idea/catalogue/TropeCatalogue', () => new TropeCatalogue());
}
// (`NarrativeApi.tropes()` stands the same singleton at the same path.)

/** Does the occurrence's param satisfy one `where:` value? */
function holds(key: string, want: BeatParam, got: BeatParam | undefined): boolean {
  if (got === undefined) return false;
  if (typeof want === 'string') {
    if (want.endsWith('+')) {
      const order = ORDERED[key];
      if (!order) return false;
      return order.indexOf(String(got)) >= order.indexOf(want.slice(0, -1)) && order.indexOf(String(got)) >= 0;
    }
    if (want.includes('|')) return want.split('|').includes(String(got));
  }
  return String(got) === String(want);
}

/** Does `occ` satisfy `step`'s `where:`, and bind its roles consistently with `binding`? */
function bindStep(step: TropeStep, occ: BeatOccurrence, binding: Binding): Binding | null {
  if (occ.beat !== step.beat) return null;
  for (const [k, v] of Object.entries(step.where)) {
    if (!holds(k, v, occ.params[k])) return null;
  }
  const next: Binding = { ...binding };
  for (const [beatRole, castRole] of Object.entries(step.roles)) {
    const id = occ.roles[beatRole];
    if (!id) return null;
    if (next[castRole] !== undefined && next[castRole] !== id) return null;
    next[castRole] = id;
  }
  return next;
}

/** The live body of an identity, or `null` (an institution, someone not loaded). */
function bodyOf(id: string): Stuff | null {
  if (!id) return null;
  return StuffApi.findByIdentityPath(id)[0] ?? null;
}

/** The ledger rows an earlier step may be found in (D16) — read, never cached. */
async function lookBackRows(
  step: TropeStep,
  close: BeatOccurrence,
  binding: Binding,
  same: readonly string[],
): Promise<BeatOccurrence[]> {
  let rows: Array<{ occurrences(): BeatOccurrence[] }> = [];
  switch (step.beat) {
    case 'attempt':
    case 'aid': {
      const ownerRole = step.roles[step.beat === 'aid' ? 'helper' : 'worker'];
      const owner = ownerRole ? binding[ownerRole] : undefined;
      if (!owner) return [];
      const query: Record<string, unknown> = { owner };
      if (same.includes('definition') && typeof close.params.definition === 'string') {
        query.definition = close.params.definition;
      }
      rows = await TranscriptEntry.find<TranscriptEntry>(query);
      break;
    }
    case 'promise': {
      const id = close.params.contractId;
      if (typeof id !== 'string' || !id) return [];
      rows = await ContractEvent.findByContractId(id);
      break;
    }
    case 'harm':
    case 'yield': {
      const id = close.params.sessionId;
      if (typeof id !== 'string' || !id) return [];
      rows = await AccountabilityEvent.find<AccountabilityEvent>({ sessionId: id });
      break;
    }
    default:
      return [];
  }
  return rows.flatMap((r) => r.occurrences());
}

/** Bind every earlier step; `null` when one is missing or a `never` one happened. */
async function lookBack(trope: Trope, close: BeatOccurrence, binding: Binding, now: number): Promise<Binding | null> {
  let bound = binding;
  const closing = trope.closingStep();
  for (const step of trope.earlierSteps()) {
    // `same:` links two steps from either side; `within:` likewise.
    const same = [...new Set([...step.same, ...closing.same])];
    const within = step.within ?? closing.within;
    const candidates = (await lookBackRows(step, close, bound, same)).filter(
      (o) =>
        o.actId !== close.actId &&
        o.at <= now &&
        (within === null || now - o.at <= within) &&
        same.every((k) => String(o.params[k]) === String(close.params[k])),
    );
    let found: Binding | null = null;
    for (const o of candidates) {
      found = bindStep(step, o, bound);
      if (found) break;
    }
    if (step.never) {
      if (found) return null;
      continue;
    }
    if (!found) return null;
    bound = found;
  }
  return bound;
}

/** Is every cast condition met (D15 step 4)? */
function castHolds(trope: Trope, binding: Binding): boolean {
  for (const [role, cond] of Object.entries(trope.cast)) {
    const id = binding[role];
    if (id === undefined) continue;
    const body = bodyOf(id);
    if (cond.is === 'animal' && !(body && MixinApi.isBonded(body))) return false;
    if (cond.is === 'person' && !(body && MixinApi.isPersona(body) && !MixinApi.isBonded(body))) return false;
    if (cond.is === 'institution' && body && MixinApi.isPersona(body)) return false;
    if (cond.strangerTo !== undefined) {
      const other = bodyOf(binding[cond.strangerTo] ?? '');
      if (body && other && MixinApi.isBeliefStore(body) && body.recognizes(other)) return false;
    }
  }
  return true;
}

/** `falloff ^ n` over the trope's own trait rows in its window (D17). */
async function repetitionFactor(trope: Trope, binding: Binding, now: number): Promise<number> {
  const repeat = trope.repeat;
  if (!repeat) return 1;
  const chooserRole = trope.writes.find((w) => (w as { trait?: string }).trait !== undefined)?.to;
  const chooser = chooserRole ? binding[chooserRole] : undefined;
  if (!chooser) return 1;
  const toward = repeat.per ? binding[repeat.per] ?? '' : null;
  const rows = (await DispositionEntry.find<DispositionEntry>({ owner: chooser, trope: trope.key })).filter(
    (r) => (r.when ?? 0) >= now - repeat.window && (toward === null || r.counterparty === toward),
  );
  const firings = new Set(rows.map((r) => r.actId)).size;
  return repeat.falloff ** firings;
}

/**
 * The telling's variables — the cast's role names, never a number (D19
 * rule 1). ⭐ And the incident's own WORDS (sanitation D22): a string param
 * the seat passed — `place` (the place's name), `organism` — so a telling
 * says *the restroom* or *the café's restroom* from the incident, never a
 * row's hard-coded noun. A role of the same name wins.
 *
 * ⭐⭐ Lensed to the chronicle's OWNER (sanitation, finalize audit — the
 * earned-only disclosure): the owner's own role reads them; another party
 * reads the name the owner KNOWS them by, else — if the owner saw them in
 * the incident — the handle they were seen as, else *someone*. A true name
 * is never told to a reader who never learned it.
 */
function tellingVars(binding: Binding, close: BeatOccurrence, owner: Stuff): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const [key, value] of Object.entries(close.params)) {
    if (typeof value === 'string') vars[key] = value;
  }
  const ownerId = owner.getIdentityPath() ?? '';
  for (const [role, id] of Object.entries(binding)) {
    vars[role] = roleAsKnownTo(id, close, owner, ownerId);
  }
  return vars;
}

/** One party as the chronicle's owner may name them (see {@link tellingVars}). */
function roleAsKnownTo(id: string, close: BeatOccurrence, owner: Stuff, ownerId: string): string {
  if (id === ownerId) return owner.getPresentation();
  const known = MixinApi.isBeliefStore(owner) ? owner.knownNameOf(id) : null;
  if (known) return known;
  const saw = close.perceived === undefined || (close.perceived[ownerId] ?? []).includes(id);
  const body = bodyOf(id);
  if (saw && body) return body.handlePhrase().render();
  return 'someone';
}

/**
 * ⭐ Does this body's ledger key name it ALONE (species F1)? A generic
 * clone — a herd's head, an Extra — shares its row's identity, so whatever
 * is written about it would pool across every copy, and a role is a mask:
 * an Extra is never characterized — no trait, no regard held or about it,
 * no telling in a chronicle (sanitation decision 26, over every trope).
 */
function ownsItsIdentity(body: Stuff): boolean {
  const id = body.getIdentityPath();
  if (!id) return false;
  // A minted identity is its own (a player, a named animal) — whatever key
  // the persistence spine files its snapshot under (a player's durable
  // handle is `<row>#<key>`, never its identity: sanitation D91).
  if (id !== body.getTemplatePath()) return true;
  // Sharing its row's path, it is its own only as a singleton (a Cast
  // member); an Extra — a generic clone — has no durable handle.
  return body.getDurableHandle() === id;
}

/** The three kinds of write, told apart by their own fields (no member probe). */
function traitWrite(w: TropeWrite): Extract<TropeWrite, { trait: string }> | null {
  return typeof (w as { trait?: unknown }).trait === 'string' ? (w as Extract<TropeWrite, { trait: string }>) : null;
}
function regardWrite(w: TropeWrite): Extract<TropeWrite, { regard: number }> | null {
  return typeof (w as { regard?: unknown }).regard === 'number' ? (w as Extract<TropeWrite, { regard: number }>) : null;
}
function renownWrite(w: TropeWrite): Extract<TropeWrite, { renown: string }> | null {
  return typeof (w as { renown?: unknown }).renown === 'string' ? (w as Extract<TropeWrite, { renown: string }>) : null;
}

async function fire(trope: Trope, close: BeatOccurrence): Promise<void> {
  const now = WorldClockApi.getNow().rawValue();
  let binding = bindStep(trope.closingStep(), close, {});
  if (!binding) return;
  binding = await lookBack(trope, close, binding, now);
  if (!binding || !castHolds(trope, binding)) return;
  const factor = await repetitionFactor(trope, binding, now);
  const perOther = trope.repeat?.per ? binding[trope.repeat.per] ?? '' : '';
  let againstGrain: Stuff | null = null;
  let grainBand: string = TraitBand.FLOOR;

  for (const write of trope.writes) {
    const trait = traitWrite(write);
    const regard = regardWrite(write);
    const renown = renownWrite(write);
    if (trait) {
      const w = trait;
      const body = bodyOf(binding[w.to] ?? '');
      if (!body || !MixinApi.isDispositioned(body)) continue;
      // ⭐ Only a body whose ledger key names it ALONE: an Extra is skipped.
      if (!ownsItsIdentity(body)) continue;
      const valence = w.valence * factor;
      const position = await body.traitPosition(w.trait);
      if (position.band !== TraitBand.FLOOR && Math.sign(position.position) === -Math.sign(valence)) {
        againstGrain = body;
        grainBand = position.band;
      }
      await body.imprintFromTrope({
        disposition: w.trait,
        valence,
        trope: trope.key,
        actId: close.actId,
        counterparty: perOther,
      });
    } else if (regard) {
      const w = regard;
      const subject = bodyOf(binding[w.of] ?? '');
      // ⭐ Never regard ABOUT an Extra, nor held BY one (decision 26).
      if (!subject || !ownsItsIdentity(subject)) continue;
      const holders = w.to === WITNESSES_ROLE ? close.witnesses : [binding[w.to] ?? ''];
      for (const id of holders) {
        const holder = bodyOf(id);
        if (!holder || holder === subject || !ownsItsIdentity(holder)) continue;
        if (MixinApi.isBeliefStore(holder)) holder.adjustRegard(subject, w.regard * factor);
      }
    } else if (renown) {
      const w = renown;
      const subject = binding[w.to];
      if (!subject) continue;
      await RenownApi.append({
        subject,
        source: binding[w.from] ?? subject,
        kind: 'reaction',
        signal: { emote: w.renown, trope: trope.key, actId: close.actId, tags: [`trope:${trope.key}`] },
        locality: null,
      });
      ScheduleApi.schedule(RENOWN_FOLD_DELAY_MS, () => {
        RenownApi.recompute().catch((err: unknown) => console.error('narrative: renown fold failed', err));
      });
    }
  }

  if (trope.telling) await tell(trope, binding, close, perOther, againstGrain);
  // ⭐ The fourth write, declared in law (standing D18): the Standing Act's
  // Schedule C may pay the chooser Play for this match, or record a debt —
  // only for the version of the trope it adopted (its digest).
  await StandingApi.tropeMatched({
    key: trope.key,
    title: trope.title,
    digest: trope.digest(),
    beat: close.beat,
    binding,
    params: close.params,
    factor,
    actId: close.actId,
    at: close.at,
  });
  // ⭐ Acting against your own lean sits badly (mind D9), by how settled the
  // lean is (review 7): a defined one crossed is a start, an entrenched one a
  // fright — symmetric by design (the story is "this isn't like you", not
  // guilt). Felt as the word moving and nothing more; the telling is its line.
  if (againstGrain && MixinApi.isEquanimity(againstGrain)) {
    await againstGrain.jolt(grainBand === 'entrenched' ? 'fright' : 'start', 'against-the-grain', { silent: true });
  }
}

/** The trope's telling: recorded on each person bound, said aloud only against the grain. */
async function tell(
  trope: Trope,
  binding: Binding,
  close: BeatOccurrence,
  perOther: string,
  againstGrain: Stuff | null,
): Promise<void> {
  if (!trope.telling) return;
  for (const [role, id] of Object.entries(binding)) {
    const body = bodyOf(id);
    if (!body || !MixinApi.isPersona(body) || MixinApi.isBonded(body)) continue;
    // ⭐ No telling in an Extra's chronicle (decision 26).
    if (!ownsItsIdentity(body)) continue;
    // ⭐ Told as THIS owner knows the others (finalize audit).
    const text = told(trope.telling.text, tellingVars(binding, close, body)).toString();
    const who = Object.entries(binding).filter(([r]) => r !== role).map(([, other]) => other);
    const fields = { text, who, where: close.where, tags: [`trope:${trope.key}`] };
    if (trope.telling.keep === 'every') await body.recordDeed(fields);
    else if (trope.telling.keep === 'once') await body.recordChronicleOnce(`trope:${trope.key}`, fields);
    else await body.recordChronicleOnce(`trope:${trope.key}:${perOther || who.join(',')}`, fields);
  }
  // ⭐ Said aloud only when surprising (D19 rule 2): against the grain.
  if (againstGrain && MixinApi.isSensor(againstGrain)) {
    const line = told(trope.telling.text, tellingVars(binding, close, againstGrain));
    MessageApi.scene(againstGrain).topic('self.standing').toSelf(line).send();
  }
}

/**
 * A telling rendered for one reader — a sentence, so its first letter is
 * raised AFTER the cast is substituted: a party seen but not known reads as
 * a lowercase handle (*a tall woman*), and a telling may open on one. The
 * handle itself stays lowercase mid-sentence.
 */
function told(text: string, vars: Record<string, string>): Mml {
  return ProseApi.format(text, vars).capitalized();
}

@Unshadowable
export class NarrativeLogic extends ApiLogic {
  /** See {@link NarrativeApi.recorded}. */
  @CallSecurity(NarrativeApiCallers)
  public async recorded(row: BeatSource & Document): Promise<void> {
    // Most rows are no beat (a wage leg, an escrow hold): nothing to read.
    if (row.occurrences().length === 0 || !row._id) return;
    if (!PersistApi.isConnected() && tropes().resident().length === 0) return;
    // ⭐ The STORED row is the truth — never the object we were handed.
    const cls = row.constructor as unknown as { findById(id: string): Promise<(BeatSource & Document) | null> };
    const stored = await cls.findById(row._id);
    if (!stored) {
      void DiagnosticApi.record({
        path: null,
        channel: 'narrative',
        severity: 'error',
        message: `a ${row.constructor.name} handed to the matcher is not in its ledger (${row._id})`,
      }).catch(() => undefined);
      return;
    }
    await this.match(stored.occurrences());
  }

  /** See {@link NarrativeApi.occurred}. */
  @CallSecurity(NarrativeApiCallers)
  public async occurred(occurrences: readonly BeatOccurrence[]): Promise<void> {
    // No store, no installed rows — no roster (a bare test world).
    if (!PersistApi.isConnected() && tropes().resident().length === 0) return;
    await this.match(occurrences);
  }

  /**
   * The beats waiting to be read, per CHOOSER — one at a time for each person,
   * in the order they came. ⚠ Matching reads the ledgers and then writes them
   * (has this been told to this person? how often did this trope fire for
   * them?), so two of one person's beats read at once both see "not yet" —
   * five pets in a second were told twice (the tropes drive, step 12). Keyed
   * by the beat's first role (the giver, the worker, the provider…): what a
   * trope counts and keeps is the chooser's, and two people's beats share
   * nothing a reading writes, so they need not wait on each other (a single
   * world-wide line made every NPC's work a delay on a player's telling).
   * Transient: a restart loses only the queue, never a row.
   */
  private matching = new SerialQueue();

  /** Queue each occurrence behind its chooser's earlier beats; resolves when all are read. */
  private async match(occurrences: readonly BeatOccurrence[]): Promise<void> {
    await Promise.all(
      occurrences.map((occ) => this.matching.run(Object.values(occ.roles)[0] ?? '', () => this.matchNow([occ]))),
    );
  }

  /** Match each occurrence against the tropes that close on its beat. */
  private async matchNow(occurrences: readonly BeatOccurrence[]): Promise<void> {
    for (const occ of occurrences) {
      let closing: readonly Trope[];
      try {
        closing = await tropes().closingOn(occ.beat);
      } catch (err) {
        // @quiet a roster that cannot be read is recorded; the act goes on.
        void DiagnosticApi.record({
          path: '/platform/idea/catalogue/TropeCatalogue',
          channel: 'narrative',
          severity: 'error',
          message: `the trope dictionary could not be read: ${(err as Error).message}`,
        }).catch(() => undefined);
        return;
      }
      for (const trope of closing) {
        try {
          await fire(trope, occ);
        } catch (err) {
          // @quiet the act that fired it must never break; the failure is recorded.
          void DiagnosticApi.record({
            path: `/morality/tropes/${trope.key}`,
            channel: 'narrative',
            severity: 'error',
            message: `trope '${trope.key}' on '${occ.beat}' (act ${occ.actId}): ${(err as Error).message}`,
          }).catch(() => undefined);
        }
      }
    }
  }

}
