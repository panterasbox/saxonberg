// DocumentLogic — the hot-reloadable logic singleton behind DocumentApi.
// (Doc comment on the class below so @internal lands on the reflection.)

import { OpsPaths, TemplatePathPrefixes } from '../../../lib/paths';
import { GrammarApi, type NameAnswer } from '../../../api/grammar';
import { ApiLogic } from "../../../lib/stuff/ApiLogic";
import { WorldClockApi } from "../../../api/worldclock";
import { ProseApi } from "../../../api/prose";
import { DefaultCalendar } from "../../../lib/time/DefaultCalendar";
import { Quantity } from "../../../lib/quantity";
import { CallSecurity, Unshadowable } from "../../../lib/security/decorators";
import { SecurityPolicies } from "../../../lib/security/SecurityPolicies";
import { AccessApi, type ReadersChange } from "../../../api/access";
import { ParcelApi } from "../../../api/parcel";
import type { ParcelOwner } from "../../../lib/parcel/ParcelRecord";
import { ProvenanceApi } from "../../../api/provenance";
import { ExecutionContextApi } from "../../../api/execution-context";
import {
  StoredDocument,
  type DocumentKeyQuery,
} from "../../../lib/document/StoredDocument";
import { Refusal } from "../../../lib/errors";
import { MixinApi } from "../../../api/mixin";
import type { Stuff } from "../../../lib/stuff/Stuff";
import type { Publisher } from "../../../lib/press/Publisher";
import type { CalendarEntryStored } from "../../../lib/calendar/CalendarEntry";
import type { Business } from "../Business";
import { RELEASE_DOCUMENT_KIND } from "../../../lib/press/Release";
import { CommandApi } from "../../../api/command";
import { ModerationApi } from "../../../api/moderation";
import { DiagnosticApi } from "../../../api/diagnostics";
import type { Registrar } from '../../../lib/document/Registrar';
import type { Berthed } from '../BerthExit';
import { DocumentKind, type FilingTransport } from '../../../lib/document/DocumentKind';
import DocumentKindCatalogue from '../catalogue/DocumentKindCatalogue';
import { PartWords, Text, type TextLine } from '../../../lib/document/Text';
import { createHash } from 'node:crypto';
import { Release } from '../../../lib/press/Release';
import {
  EDITIONS_DIR,
  type DocumentDiff,
  type DocumentDiffLine,
  type DocumentPages,
  type EditionData,
  type EditionRequest,
  type EditionTeaching,
} from '../../../lib/document/Edition';
import { DocumentCatalogue, type ServesDocuments, type ShippedBeside } from '../../../lib/document/DocumentCatalogue';
import { StuffApi } from '../../../api/stuff';
import { TrackedApi } from '../../../api/tracked';
import { PROGRAM_NAME_RE, PROGRAMS_BRANCH, type ProgramData } from '../../../lib/livestream/Program';
import { SerialQueue } from "../../../lib/SerialQueue";
import { ContentVersion } from "../../../lib/persistence/ContentVersion";

/** The kind a publishing organization's calendar is filed as (W8 C1a). */
const CALENDAR_DOCUMENT_KIND = "calendar";

const DocumentApiCallers = SecurityPolicies.FromModule("/api/document#DocumentApi",
);

/** The kind `enactLaw` reads its text from (floor S2). */
const BILL_KIND = 'bill';

/** The kind `saveSubjectFor` writes (floor S14). */
const SUBJECT_KIND = 'subject';

/* ─────────────────────────── impl ─────────────────────────── */
//
// All logic lives in module-private functions (the `ScriptLogic` /
// `CraftingLogic` precedent), so there are no intra-singleton `this.x()`
// calls to trip the gate.

/**
 * The acting author — transport-agnostic (in-world command-frame giver OR
 * a REST `tagActingAuthor` stamp), the anti-spoof source for the owner of
 * a write (memory: gated-api-actor-from-context). Never a parameter.
 */
function actingAuthor(): Stuff | null {
  return (ExecutionContextApi.getActingAuthor() as Stuff | null) ?? null;
}

/**
 * True when `path` lies in `actor`'s own home branch — the home its
 * identity owns (`ParcelApi.homePathFor`), so an owner owns exactly the
 * subtree the runtime banks under their name (a player's saved scripts,
 * drafts, subjects).
 *
 * Consumes the shared self-home rule via `ParcelApi.selfHomeOwnerOf` (the
 * property build generalized this base case into the `ownerOf` chain's
 * rung 2 — one `/home/<key>/` rule, kept in one place, not forked). The
 * ownership self-home yields a `player` owner at `/home/<key>`; this
 * actor owns it iff that is the actor's own home.
 */
function isOwnHomePath(actor: Stuff, path: string): boolean {
  const owner = ParcelApi.selfHomeOwnerOf(path);
  if (!owner || owner.kind !== "player") return false;
  const home = ParcelApi.homePathFor(actor.getIdentityPath());
  return home !== null && owner.templatePath === home;
}

/**
 * Access-gate a document mutation by path on PARCEL TITLE (content-packs
 * wave 2, D11): an owner always owns their own `/home/<self>/` branch
 * (no broader grant needed); otherwise `AccessApi.canAtPath` resolves
 * the covering title through `ParcelApi.ownerOf` — rung 1 a parcel, rung
 * 2 the self-home, rung 3 the state — and asks that owner's `can()`
 * dispatch. No zone walk, no `core` literal. Returns a denial message,
 * or null when permitted.
 */
async function gateMutation(
  actor: Stuff | null,
  path: string,
): Promise<string | null> {
  // who is acting must be who is named (call-security pass D5)
  AccessApi.requireActor(actor);
  if (actor !== null && isOwnHomePath(actor, path)) return null;
  if (!(await AccessApi.canAtPath(actor, "write-document", path))) {
    return "you don't have permission to write that document";
  }
  return null;
}

async function readImpl(path: string): Promise<StoredDocument | null> {
  return StoredDocument.findByPath(path);
}

/** The upper bound of a path subtree range: every path under `p/` sorts below it. */
const PATH_RANGE_END = '\uffff';

/** The path range a subtree `prefix/…` occupies — served by the unique path index. */
function subtreeRange(prefix: string): { $gte: string; $lt: string } {
  const under = prefix.endsWith('/') ? prefix : `${prefix}/`;
  return { $gte: under, $lt: under + PATH_RANGE_END };
}

/**
 * Every document whose path is `prefix` or lies under `prefix/` — a range
 * over the unique path index, never a collection scan.
 */
async function documentsUnder(prefix: string): Promise<StoredDocument[]> {
  const bare = prefix.endsWith('/') ? prefix.slice(0, -1) : prefix;
  return StoredDocument.find<StoredDocument>({
    $or: [{ path: bare }, { path: subtreeRange(prefix) }],
  });
}

/**
 * Every document under `prefix` — except a `secret` kind's, which is never
 * listed (a stream token is read by its exact path only).
 */
async function listImpl(prefix: string): Promise<StoredDocument[]> {
  return (await documentsUnder(prefix)).filter((d) => kindNamed(d.getKind())?.isSecret() !== true);
}

async function listOfKindImpl(kind: string): Promise<StoredDocument[]> {
  return StoredDocument.findByKind(kind);
}

/* ─────────────────────── the read gate (privacy-holes D3) ─────────────────────── */

/** The kind an edition is filed as — read by its exact path whatever its branch's readers. */
const EDITION_KIND = 'edition';

/**
 * ⭐ The `law` kind and its one reader (sanitation R1, risk 2). The kind is
 * deliberately NOT `catalogued` (a member's private draft is a law document
 * too, and a catalogued kind is served whatever its branch's readers), so the
 * funnel's per-kind forget never reached it: a holder's house rules saved at
 * runtime kept their old norms. A law write tells the reader, if it stands.
 */
const LAW_KIND = 'law';
const LAW_CATALOGUE = '/platform/idea/catalogue/LawCatalogue';

/** The one reader of law, when something has stood it up — it alone holds what a law write stales. */
async function forgetLaw(kind: string, path: string): Promise<void> {
  if (kind !== LAW_KIND) return;
  const reader = StuffApi.findByTemplatePath(LAW_CATALOGUE);
  if (reader instanceof DocumentCatalogue) reader.forget([path]);
}

/** A path without its trailing slash (the root stays `/`). */
function barePath(path: string): string {
  return path.length > 1 ? path.replace(/\/+$/, '') : path;
}

/**
 * ⭐ Is `doc` served whatever its branch's readers (D3)? A **catalogued**
 * kind is — its service serves it to the game, and a reader-dependent load
 * would poison a global cache — unless its declaration states
 * `readers: path` (a text: its catalogue asks the readers itself, on every
 * open); and an **edition read by its exact path**
 * is (paper.md: access by possession).
 */
function readsRegardless(doc: StoredDocument, byExactPath: boolean): boolean {
  if (kindNamed(doc.getKind())?.servedToAll() === true) return true;
  return byExactPath && doc.getKind() === EDITION_KIND;
}

/** The refusal a read the reader may not make answers. */
function readDenied(path: string): Refusal {
  return new Refusal('document-read-denied', { path });
}

/** Only the documents whoever is acting may read — a read over many SKIPS the rest. */
async function onlyReadable(docs: StoredDocument[]): Promise<StoredDocument[]> {
  const out: StoredDocument[] = [];
  for (const doc of docs) {
    if (readsRegardless(doc, false) || (await AccessApi.mayRead(doc.getPath()))) out.push(doc);
  }
  return out;
}

/**
 * ⭐ The gated `read` (D3): one named document, so a path whoever is acting
 * may not read REFUSES — whether or not a document is there, so a refusal
 * never tells what a private branch holds.
 */
async function readGated(path: string): Promise<StoredDocument | null> {
  const doc = await readImpl(path);
  // ⭐ An access token's record is its transport's alone, by exact path too:
  // it names whom a token acts as. Its logic reads it through
  // `accessTokenAt`; every other reader is refused, whatever the branch's
  // readers say.
  if (doc !== null && kindNamed(doc.getKind())?.filedBy() === 'access-token') throw readDenied(path);
  if (doc !== null && readsRegardless(doc, true)) return doc;
  agentReadGate(path);
  if (!(await AccessApi.mayRead(path))) throw readDenied(path);
  return doc;
}

/**
 * ⭐ The document tree's READ gate for an access token (cms D8): through a
 * token, a document is read only with `read` and inside the token's
 * extent — asked beside the reader's own gate, so a document served to
 * the game whoever reads (a catalogued kind, an edition by its path) is
 * the game's read, not the token's. Throws the token's refusal; a hand
 * passes.
 */
function agentReadGate(path: string): void {
  const refused = AccessApi.agentRefusal('read', path);
  if (refused !== null) throw refused;
}

/** May whoever is acting read the branch at `prefix`? Refuses when not. */
async function requireReadable(prefix: string): Promise<void> {
  const bare = barePath(prefix);
  agentReadGate(bare);
  if (!(await AccessApi.mayRead(bare))) throw readDenied(bare);
}

/**
 * The gated `list` (D3): a prefix whose own readers refuse whoever is acting
 * refuses; otherwise only what they may read (a private folder inside a
 * public tree contributes nothing).
 */
async function listGated(prefix: string): Promise<StoredDocument[]> {
  await requireReadable(prefix);
  return onlyReadable(await listImpl(prefix));
}

/** `text`, meaning only itself inside a pattern. */
function literally(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** The kinds never listed, as the store is asked to leave them out. */
function listable(): Record<string, unknown> {
  const secret = kinds().declared().filter((k) => k.isSecret()).map((k) => k.getName());
  return secret.length > 0 ? { kind: { $nin: secret } } : {};
}

/**
 * The gated listing of ONE folder (sweep-2 Q5): what {@link listGated} answers
 * of the documents directly in `folder`, without the tree beneath. One query
 * over the path index's range, and only a direct child is ever loaded.
 */
async function documentsInGated(folder: string): Promise<StoredDocument[]> {
  await requireReadable(folder);
  const bare = barePath(folder);
  const under = bare === '/' ? '/' : `${bare}/`;
  return onlyReadable(
    await StoredDocument.find<StoredDocument>({
      path: { $gte: under, $lt: under + PATH_RANGE_END, $regex: `^${literally(under)}[^/]+$` },
      ...listable(),
    }),
  );
}

/**
 * ⭐ The gated path MATCH (cms W2b): every document at or under `prefix`
 * whose path holds `needle`, case ignored — the CMS search's documents
 * arm. The match is the store's (one query over the path index's range,
 * never a load of the tree), and the read rule is the store's own,
 * applied to the matches only: a prefix the reader may not read refuses,
 * a secret kind is never listed, and each match passes `mayRead` (or is
 * served whoever reads) exactly as `list` asks it.
 */
async function listMatchingGated(prefix: string, needle: string): Promise<StoredDocument[]> {
  const bare = barePath(prefix);
  agentReadGate(bare);
  if (!(await AccessApi.mayRead(bare))) throw readDenied(bare);
  const escaped = literally(needle);
  const matched = await StoredDocument.find<StoredDocument>({
    $or: [{ path: bare }, { path: subtreeRange(prefix) }],
    path: { $regex: escaped, $options: 'i' },
  });
  return onlyReadable(matched.filter((d) => kindNamed(d.getKind())?.isSecret() !== true));
}

/**
 * ⭐ The immediate child FOLDERS under `prefix` holding a non-secret document
 * (D3, N5) — folder names are never private, so `ls /home` names every
 * member's folder while each folder's contents follow its readers. Refused
 * only when `prefix` itself refuses. A skip-scan over the unique path index:
 * one indexed query finds the first document of the next folder, and the
 * cursor jumps past that folder's whole range — never a load of the tree.
 */
async function foldersUnderImpl(prefix: string, limit = Infinity): Promise<string[]> {
  const bare = barePath(prefix);
  if (!(await AccessApi.mayRead(bare))) throw readDenied(bare);
  const under = bare === '/' ? '/' : `${bare}/`;
  const end = under + PATH_RANGE_END;
  const child = `^${literally(under)}[^/]+/`;
  const folders: string[] = [];
  let cursor = under;
  while (folders.length < limit) {
    const [next] = await StoredDocument.find<StoredDocument>(
      {
        path: { $gte: cursor, $lt: end, $regex: child },
        ...listable(),
      },
      { sort: { path: 1 }, limit: 1 },
    );
    if (next === undefined) break;
    const folder = under + next.getPath().slice(under.length).split('/')[0]!;
    folders.push(folder);
    cursor = `${folder}/${PATH_RANGE_END}`;
  }
  // ⭐ Under `/ops` a pen's NAME is public, as a folder's is (archive D59):
  // anyone may see that the platform has a bucket and two key shares; the
  // page — what it unlocks, who holds it — is its seat's (AccessLogic).
  if (isPenFolder(bare)) {
    for (const doc of await listImpl(bare)) {
      const rest = doc.getPath().slice(under.length);
      if (rest !== '' && !rest.includes('/') && !folders.includes(doc.getPath())) folders.push(doc.getPath());
    }
    folders.sort();
  }
  return folders;
}

/** Is `folder` one whose documents are named as folders are (`/ops` and beneath, archive D59)? */
function isPenFolder(folder: string): boolean {
  return folder === OpsPaths.Root || folder.startsWith(`${OpsPaths.Root}/`);
}

/**
 * ⭐ Does {@link foldersUnderImpl} of the folder above name `path`? — asked
 * of the one path (sweep-2 Q5): a non-secret document anywhere beneath it, or
 * a pen's own page under `/ops`. Refused only when the folder above refuses.
 */
async function isFolderImpl(path: string): Promise<boolean> {
  const bare = barePath(path);
  if (bare === '/') return true;
  const above = bare.slice(0, bare.lastIndexOf('/')) || '/';
  if (!(await AccessApi.mayRead(above))) throw readDenied(above);
  const [beneath] = await StoredDocument.find<StoredDocument>({ path: subtreeRange(bare), ...listable() }, { limit: 1 });
  if (beneath !== undefined) return true;
  const page = isPenFolder(above) ? await readImpl(bare) : null;
  return page !== null && kindNamed(page.getKind())?.isSecret() !== true;
}

/**
 * ⭐ Documents of `kind` found by one key of their catalogue card. One
 * query shape, served by the `{kind, 'keys.$**'}` wildcard index:
 * equality, or an inclusive range, on `keys.<key>`; an ordered read with no
 * bound still constrains the key (`$exists`) so the sort runs on the index
 * (and a document with no value for the key is not returned); a prefix is a
 * path range, never a regex.
 */
async function findByKeyImpl(
  kind: string,
  key: string,
  q: DocumentKeyQuery,
): Promise<StoredDocument[]> {
  const field = `keys.${key}`;
  let cond: unknown;
  if (q.eq !== undefined) {
    cond = kindNamed(kind)?.asked(key, q.eq) ?? q.eq;
  } else {
    const range: Record<string, unknown> = {};
    if (q.min !== undefined) range.$gte = q.min;
    if (q.max !== undefined) range.$lte = q.max;
    if (q.below !== undefined) range.$lt = q.below;
    cond = Object.keys(range).length > 0 ? range : { $exists: true };
  }
  const query: Record<string, unknown> = { kind, [field]: cond };
  // ⚠ The path is asked of what the card FOUND, never of the database beside
  // it: with a second predicate there the planner drops the card's bounds
  // (`kind_1_keys.$**_1`) and reads every document of the kind — 3,000 to
  // answer 10, measured (sweep-2 W9). A capped read still asks both, or the
  // cap would count what is then thrown away.
  const asked = q.prefix !== undefined && q.limit !== undefined;
  if (asked) query.path = subtreeRange(q.prefix!);
  const options: { sort?: Record<string, 1 | -1>; limit?: number } = {};
  if (q.order) options.sort = { [field]: q.order === 'asc' ? 1 : -1 };
  if (q.limit !== undefined) options.limit = q.limit;
  const found = await StoredDocument.find<StoredDocument>(query, options);
  if (q.prefix === undefined || asked) return found;
  const under = `${barePath(q.prefix)}/`;
  return found.filter((d) => d.getPath().startsWith(under) || d.getPath() === barePath(q.prefix!));
}

/**
 * Write a release document **owned by its publisher organization**.
 *
 * ⚠⚠ **This is an ownership bypass by construction, and the only thing
 * keeping it narrow is the shape of its signature plus its gate.**
 * `save` gates on self-home / covering zone / slice-walk, which admits the
 * *parcel owner* — not the comms director. Making every comms director a
 * landowner is obviously wrong, so the press path writes through here
 * instead, the way `PersistableApi` routes capture as the owning
 * principal.
 *
 * Three things keep it honest, and all three are load-bearing:
 *
 *   1. **It takes no caller-supplied owner.** It takes the publisher
 *      organization and derives the owner from it, so there is no
 *      parameter to lie in.
 *   2. **It refuses a path outside that publisher's own feed branch.**
 *      Otherwise a publisher could stamp its ownership anywhere in the
 *      tree.
 *   3. **The `kind` is fixed here, not passed.** It cannot be used to
 *      write anything but a release.
 *
 * The authorization that the caller may publish as this publisher is
 * `mayPublishAs`, in front of this — see `PressLogic`.
 */
/* ───────────────────────── the write funnel ───────────────────────── */

/** Where the kind declarations are served. */
const KIND_CATALOGUE = '/platform/idea/catalogue/DocumentKindCatalogue';

/** The kind catalogue (resident — `DocumentApi`'s need stands it at boot). */
function kinds(): DocumentKindCatalogue {
  return StuffApi.singletonSync(KIND_CATALOGUE, () => new DocumentKindCatalogue());
}

/** The declared kind named `name`, or null. */
function kindNamed(name: string): DocumentKind | null {
  return kinds().byName(name);
}

/** The resident service that reads `kind`, or null (nothing to forget). */
function residentService(kind: DocumentKind): ServesDocuments | null {
  const by = kind.servedBy();
  if (by === null) return null;
  if (by === KIND_CATALOGUE) return kinds();
  return (StuffApi.findByTemplatePath(by) as unknown as ServesDocuments | undefined) ?? null;
}

/**
 * ⭐ Check one document's MEANING with the service that reads its kind —
 * the resident service, else its class's `parse` read without standing it
 * up (a catalogue that warms in `onCreate` would read the store mid-install;
 * every `parse` reads only its arguments). A logic singleton's service path
 * names the feature (`/platform/idea/api/command`) and its class the logic
 * (`CommandLogic`). Then what it points at (`checkPointers`): `beside` answers
 * the documents being installed with it, which the store does not have yet.
 * Throws the service's error; a kind with no service, or a service with no
 * `parse`, passes.
 */
async function checkMeaningImpl(kind: DocumentKind, data: Record<string, unknown>, path: string, beside?: ShippedBeside): Promise<void> {
  const by = kind.servedBy();
  if (by === null) return;
  let service = residentService(kind);
  if (service === null) {
    let Cls = (await StuffApi.resolveExport(by, 'default')) as { prototype: ServesDocuments } | null;
    if (Cls === null && by.includes('/idea/api/')) {
      const leaf = by.slice(by.lastIndexOf('/') + 1);
      const logic = `${leaf.charAt(0).toUpperCase()}${leaf.slice(1)}Logic`;
      Cls = (await StuffApi.resolveExport(`${by.slice(0, by.lastIndexOf('/'))}/${logic}`, logic)) as {
        prototype: ServesDocuments;
      } | null;
    }
    if (Cls === null) throw new Error(`document kind '${kind.getName()}': its service ${by} resolves to no class`);
    service = Cls.prototype;
  }
  if (service.parse) service.parse(data, path);
  if (service.checkPointers) {
    await service.checkPointers(data, path, async (at) => {
      const shipped = beside?.(at) ?? null;
      if (shipped !== null) return shipped;
      const doc = await readImpl(at);
      if (doc === null || kindNamed(doc.getKind())?.filedBy() === 'access-token') return null;
      // What the writer may not read is as good as not there, and is not told apart.
      return readsRegardless(doc, true) || (await AccessApi.mayRead(at)) ? { kind: doc.getKind(), data: doc.getData() } : null;
    });
  }
}

/**
 * ⭐ A declaration edit the existing documents do not satisfy is refused,
 * naming them (D-A8): every document of the kind must still fit the new
 * `fields:`; a newly `unique` kind must have no word two documents share;
 * and a kind's filing may not change while any document of it exists —
 * they were written by some other path, by definition.
 */
async function vetDeclarationEdit(path: string, data: Record<string, unknown>): Promise<void> {
  const name = path.slice(path.lastIndexOf('/') + 1);
  const next = new DocumentKind(name, data);
  const before = kindNamed(name);
  const docs = await StoredDocument.findByKind(name);
  if (docs.length === 0) return;
  if ((before?.filedBy() ?? null) !== next.filedBy()) {
    throw new Refusal('kind-in-use', {
      kind: name,
      why: `its filing cannot change while ${docs.length} ${name} document(s) exist`,
    });
  }
  const misfits = docs.filter((d) => next.fieldFailures(d.getData()).length > 0).map((d) => d.getPath());
  if (misfits.length > 0) {
    throw new Refusal('kind-in-use', {
      kind: name,
      why: `these documents would not fit it: ${misfits.slice(0, 5).join(', ')}${misfits.length > 5 ? ' …' : ''}`,
    });
  }
  if (next.isUnique()) {
    const seen = new Map<string, string>();
    for (const d of docs) {
      for (const w of next.keywordsOf(d.getPath(), d.getData())) {
        const first = seen.get(w);
        if (first !== undefined && first !== d.getPath()) {
          throw new Refusal('kind-in-use', {
            kind: name,
            why: `'${w}' would name two documents — ${first} and ${d.getPath()}`,
          });
        }
        seen.set(w, d.getPath());
      }
    }
  }
}

/**
 * ⭐ A declaration may not be removed while documents of its kind that no
 * pack shipped exist (filed world state nobody could then write or keep
 * correctly). Shipped documents leave with their pack.
 */
async function vetDeclarationDelete(path: string): Promise<void> {
  const name = path.slice(path.lastIndexOf('/') + 1);
  const filed = await StoredDocument.find<StoredDocument>({ kind: name, sourcePack: { $in: [null] } });
  if (filed.length > 0) {
    throw new Refusal('kind-in-use', {
      kind: name,
      why: `${filed.length} ${name} document(s) no pack shipped still exist (${filed[0]!.getPath()}…)`,
    });
  }
}

/**
 * Who writes: the plain save, one of the filing transports, or the
 * legislature's enactment (floor S12) — which writes a plain-saved kind
 * (a law) with no titleholder acting.
 */
type WriteBy = 'save' | 'enactment' | FilingTransport;

/** A filing transport as `document-filed` words it — a kept record's is its keeper. */
function transportWords(transport: FilingTransport): string {
  return transport === 'kept' ? 'keeper' : transport;
}

/**
 * ⭐⭐ **The one write.** Every transport keeps its own authority check and
 * path scheme and then calls this — the only code that constructs or saves
 * a `StoredDocument`. In order: the kind is declared (else
 * `document-kind-undeclared`) → the data fits the kind's `fields:` → the
 * kind's service checks its meaning (`parse`) → the card is derived →
 * saved → the service forgets the path (the edit is live on the next read).
 */
async function writeDocument(req: {
  kind: string;
  path: string;
  owner: string;
  data: Record<string, unknown>;
  by: WriteBy;
  /** The stored row, when the transport already read it. */
  existing?: StoredDocument | null;
}): Promise<void> {
  const { path, data } = req;
  const kind = kindNamed(req.kind);
  if (kind === null) throw new Refusal('document-kind-undeclared', { path, kind: req.kind });
  // ⭐ A filed kind is written by its transport and only by it — the plain
  // save refuses (title on the path is not enough to write somebody's herd
  // record); a transport writing a kind it does not file is a defect.
  const filedBy = kind.filedBy();
  if (req.by === 'enactment') {
    // ⭐ D8: an enactment writes only the kind of the bill's frozen body —
    // a plain-saved kind; a filed kind is its transport's alone.
    if (filedBy !== null) {
      throw new Error(`DocumentApi: an enactment cannot write a ${kind.getName()} (it is filed by ${filedBy})`);
    }
  } else if (req.by === 'save') {
    if (filedBy !== null) {
      throw new Refusal('document-filed', { path, kind: kind.getName(), transport: transportWords(filedBy) });
    }
  } else if (filedBy !== req.by) {
    throw new Error(
      `DocumentApi: the ${req.by} transport cannot write a ${kind.getName()} ` +
        `(${filedBy === null ? 'it is not filed' : `it is filed by ${filedBy}`})`,
    );
  }
  // ⭐ …and what is ALREADY at the path is its transport's too: a plain save
  // of another kind over a filed record would replace it (finalize #1 — a
  // pen holder overwriting a kept hire, a case, a group with a plain save).
  // Read once, here, and handed on to the write below.
  const existing = req.existing !== undefined ? req.existing : await StoredDocument.findByPath(path);
  if (req.by === 'save' && existing !== null) {
    const held = kindNamed(existing.getKind())?.filedBy() ?? null;
    if (held !== null) throw new Refusal('document-filed', { path, kind: existing.getKind(), transport: transportWords(held) });
  }
  const shape = kind.fieldFailures(data);
  if (shape.length > 0) {
    const why = shape.join('; ');
    throw new Refusal('invalid-document', { path, why }, { message: why });
  }
  {
    try {
      await checkMeaningImpl(kind, data, path);
    } catch (err) {
      const why = err instanceof Error ? err.message : String(err);
      throw new Refusal('invalid-document', { path, why }, { message: why, cause: err });
    }
  }
  // ⭐ A ledger only grows (the constitution's A2): an immutable kind is
  // written once; a growing field keeps every earlier entry.
  const altered = kind.ledgerFailures(existing?.getKind() === kind.getName() ? existing.getData() : null, data);
  if (altered.length > 0) throw new Refusal('ledger-altered', { path, why: altered.join('; ') });
  if (kind.getName() === DocumentKind.BOOTSTRAP_NAME) await vetDeclarationEdit(path, data);
  // ⭐ A `unique` kind's word means one document (an emote, a formation):
  // a second claimant is refused here as at install.
  if (kind.isUnique()) {
    for (const word of kind.keywordsOf(path, data)) {
      const other = (await findByKeyImpl(kind.getName(), 'word', { eq: word, limit: 2 })).find(
        (d) => d.getPath() !== path,
      );
      if (other) {
        const why = `the ${kind.getName()} word '${word}' already names ${other.getPath()}`;
        throw new Refusal('invalid-document', { path, why }, { message: why });
      }
    }
  }
  const doc = existing ?? new StoredDocument();
  doc.path = path;
  doc.owner = req.owner;
  doc.kind = kind.getName();
  doc.data = data;
  doc.keys = kind.cardOf(path, data);
  await doc.save();
  await residentService(kind)?.forget([path]);
  await forgetLaw(kind.getName(), path);
  TrackedApi.kindWritten(kind.getName());
  // A declaration is read back at once — every later write asks it.
  if (kind.getName() === DocumentKind.BOOTSTRAP_NAME) await kinds().ensure(path);
  // ⭐ Screening (D13): a person's own save into a home, after it landed.
  if (req.by === 'save') await screenHomeWrite(path, data);
}

/** How deep screening walks a document's data, and how many characters it reads at most (Risk 12). */
const SCREEN_DEPTH = 8;
const SCREEN_CHARS = 1_000_000;

/** Every string in `value`, walked to {@link SCREEN_DEPTH} and cut at {@link SCREEN_CHARS} in all. */
function screenedStrings(value: unknown, depth = 0, out: string[] = [], budget = { left: SCREEN_CHARS }): string[] {
  if (budget.left <= 0 || depth > SCREEN_DEPTH) return out;
  if (typeof value === 'string') {
    out.push(value.slice(0, budget.left));
    budget.left -= value.length;
  } else if (Array.isArray(value)) {
    for (const item of value) screenedStrings(item, depth + 1, out, budget);
  } else if (value !== null && typeof value === 'object') {
    for (const item of Object.values(value as Record<string, unknown>)) screenedStrings(item, depth + 1, out, budget);
  }
  return out;
}

/**
 * ⭐ Screening (privacy-holes D13): a person's save at or under
 * `/home/<key>` that says one of the host's words files a flag on the home
 * for moderators. The write has already landed and is NEVER refused — the
 * filter governs shared spaces; private writing is not policed word by
 * word. The machine's own filings (papers, maps) are not a person's
 * writing, so only `by: 'save'` comes here. A flag that cannot be filed is
 * recorded as a diagnostic, never swallowed (P3), and never loses the
 * document.
 */
async function screenHomeWrite(path: string, data: Record<string, unknown>): Promise<void> {
  const key = /^\/home\/([^/]+)(?:\/|$)/.exec(path)?.[1];
  if (key === undefined) return;
  if (!screenedStrings(data).some((text) => ModerationApi.hostFilterRefusal(text) !== null)) return;
  try {
    await ModerationApi.flagHomeWrite(key);
  } catch (err) {
    // ⭐ It names neither the home nor the document, nor carries the
    // error's own message (D99): a diagnostic is broadcast on the event bus
    // and listed on the global channel, and either would map a home to
    // what was written there. No path, so it routes to no author — the
    // member is never told of screening. What is kept is the failure's kind
    // and where in the code it threw (the stack below its message line).
    const where = err instanceof Error && err.stack ? err.stack.split('\n').slice(1).join('\n') : null;
    await DiagnosticApi.record({
      path: null,
      severity: 'error',
      message: `DocumentApi: screening could not flag a home after a save (${err instanceof Error ? err.name : typeof err})`,
      stack: where,
    });
  }
}

async function saveReleaseImpl(
  publisher: Stuff & Publisher,
  path: string,
  data: Record<string, unknown>,
): Promise<void> {
  if (!MixinApi.isPublisher(publisher)) {
    throw new Error(
      "DocumentApi.saveRelease: the owner must be a publisher organization",
    );
  }
  const owner = publisher.getTemplatePath() ?? "";
  if (owner.length === 0) {
    throw new Error(
      "DocumentApi.saveRelease: the publisher has no durable path to own by",
    );
  }
  const feed = publisher.getFeedPath();
  if (feed.length === 0 || !path.startsWith(`${feed}/`)) {
    throw new Error(
      `DocumentApi.saveRelease: ${path} is not under ${owner}'s feed ` +
        `(${feed || "unauthored"})`,
    );
  }

  await writeDocument({ kind: RELEASE_DOCUMENT_KIND, path, owner: owner, data: data, by: 'release' });

  // Authorship is still the acting author's, keyed on the path — the
  // publisher owns the document, a person wrote it. DocumentLogic is an
  // admitted authoring transport (the `recordAuthoring` gate names
  // `/platform/idea/api/document`).
  await ProvenanceApi.recordAuthoring({ path });
}


/**
 * ⚠⚠ **The calendar transport** (front-page-sources W8 C1a) — a publishing
 * organization's calendar, `saveReleaseImpl`'s sibling on the same rails.
 * An Organization is a template singleton with no runtime store, so the
 * calendar it keeps is a document it owns, beside it. Rails, structural:
 * no caller-supplied owner or path (both derived from the publisher's own
 * durable path), the kind pinned, the Api face gated to `PressLogic`,
 * which asks `allowsPublishingBy` first.
 */
async function saveCalendarImpl(
  publisher: Stuff & Publisher,
  data: { entries: CalendarEntryStored[] },
): Promise<void> {
  if (!MixinApi.isPublisher(publisher)) {
    throw new Error("DocumentApi.saveCalendar: the holder must be a publisher organization");
  }
  const owner = publisher.getTemplatePath() ?? "";
  if (owner.length === 0) {
    throw new Error("DocumentApi.saveCalendar: the publisher has no durable path to own by");
  }
  const path = `${owner}/calendar`;
  await writeDocument({ kind: CALENDAR_DOCUMENT_KIND, path, owner, data: { entries: data.entries }, by: 'calendar' });
  await ProvenanceApi.recordAuthoring({ path });
}

/**
 * Write a document **owned by a Business** rather than by the acting
 * author — `saveReleaseImpl`'s twin, built to the same rails.
 *
 * ⚠⚠ **The second ownership bypass in this file**, and it exists for the
 * same reason as the first: `save` gates on parcel title, which admits
 * the *landowner*. A bill of lading is issued by a **clerk** on behalf of
 * a **carrier**, and making every clerk a landowner is precisely the
 * error `saveReleaseImpl`'s comment names. Titling each carrier an extent
 * does not work either — it works for the proprietor and fails for every
 * employee, and a player-run carrier cannot be given a group.
 *
 * Three rails, all load-bearing and all structural:
 *
 *   1. **No caller-supplied owner.** It takes the `Business` and derives
 *      the owner from its own durable path.
 *   2. **The path must lie under that business's own branch.** A carrier
 *      cannot stamp its ownership anywhere else in the tree — and this is
 *      also what makes a depot's records cover *exactly* what it handled,
 *      read by prefix (logistics D12/AC17).
 *   3. **The `kind` must be declared `filed: business`.**
 *
 * ⚠ Deliberately **no caller-module allowlist**, unlike `saveRelease`.
 * The callers are pack registries — the haulage trade's today, a second
 * trade's tomorrow — and a `FromModule` list here would be a kernel edit
 * every such pack needs, which the standing rule forbids (*a pack must
 * never need a kernel list edit*). The three rails above are the
 * containment; the caller list would have added friction to TypeScript,
 * which is already root.
 */
async function saveAsBusinessImpl(
  business: Stuff & Business,
  path: string,
  kind: string,
  data: Record<string, unknown>,
): Promise<void> {
  if (!MixinApi.isBusiness(business)) {
    throw new Error(
      'DocumentApi.saveAsBusiness: the owner must be a Business',
    );
  }
  const owner = business.getTemplatePath() ?? '';
  if (owner.length === 0) {
    throw new Error(
      'DocumentApi.saveAsBusiness: the business has no durable path to own by',
    );
  }
  if (!path.startsWith(`${owner}/`)) {
    throw new Error(
      `DocumentApi.saveAsBusiness: ${path} is not under ${owner}'s own branch`,
    );
  }
  if (kindNamed(kind)?.filedBy() !== 'business') {
    throw new Error(`DocumentApi.saveAsBusiness: '${kind}' is not a business-filed kind (filed: business)`);
  }

  await writeDocument({ kind: kind, path, owner: owner, data: data, by: 'business' });

  // Authorship is the acting author's, keyed on the path — the carrier
  // owns the paper, a person (or an NPC clerk) wrote it. Same split as
  // the release path.
  await ProvenanceApi.recordAuthoring({ path });
}

/**
 * The papers directory every instrument files under (the `instrument`
 * kind's `contentDir`).
 */
const PAPERS_DIR = 'papers';

/**
 * The branch a contract party's papers live under: a member's is their
 * own `/home/<key>` (the record store the runtime banks under their
 * name); a Business's or an Organization's is its own durable path.
 */
function papersBranchOf(partyKey: string): string {
  if (partyKey.startsWith(TemplatePathPrefixes.avatar)) return ParcelApi.homePathFor(partyKey) ?? '';
  return partyKey;
}

/**
 * ⚠⚠ **The instrument transport — the fourth ownership bypass** (with
 * `saveRelease`, `saveToRegister`, `saveAsBusiness`), economic bootstrap
 * D10. Files the readable paper behind a claim on `contracts` — the
 * Arrival Note, a loan, an unclaimed-property claim — under EACH PARTY'S
 * OWN branch, owned by that party, written by the machine.
 *
 * Why a bypass: the Note is written at `embody confirm` for a member the
 * machine is standing in for; a loan files under both the borrower's and
 * the lender's branches in one act; a discharge appends a line under a
 * player's home when a WAGE lands (the acting author is the payroll, not
 * the player); an escheat writes under an absentee who is not here.
 * `save`'s gate — the acting author owns the branch — is the wrong
 * question for every one of them.
 *
 * Its rails, all structural: **no caller-supplied owner** (derived from
 * the party's key by the one `/home/<key>` rule), **the path must lie
 * under that party's `papers/`**, **the `kind` is pinned** to
 * `instrument`, and it is **gated to one calling module** — the contract
 * logic, which is the one writer of `contracts` and therefore the only
 * thing that knows a claim exists to paper.
 */
async function saveInstrumentImpl(
  partyKey: string,
  path: string,
  data: Record<string, unknown>,
): Promise<void> {
  const owner = papersBranchOf(partyKey);
  if (owner.length === 0) {
    throw new Error('DocumentApi.saveInstrument: the party has no branch to file under');
  }
  if (!path.startsWith(`${owner}/${PAPERS_DIR}/`)) {
    throw new Error(
      `DocumentApi.saveInstrument: ${path} is not under ${owner}/${PAPERS_DIR}/`,
    );
  }
  await writeDocument({ kind: 'instrument', path, owner: owner, data: data, by: 'instrument' });
}

/** The directory a player's maps live under, inside their own home. */
const MAPS_DIR = 'map';


/**
 * ⚠⚠ **The map transport** — the fifth ownership bypass, and the only
 * one whose reason is the EXECUTION CONTEXT rather than the filing.
 *
 * A map is written when a player perceives a place, and arrival
 * auto-senses through `self.forceCommand('sense')`.
 * `getActingAuthor()` answers **null** inside a forced frame, so the
 * ordinary context gate would reach `canAtPath(null, …)` and fail
 * closed for the single most important write this kind has. The owner
 * is therefore derived from the viewer key the caller already holds.
 *
 * Rails, all structural: no caller-supplied owner, the path pinned
 * under that player's own `/home/<key>/map/`, the `kind` pinned, and
 * the Api face gated to `NavigationLogic`.
 */
async function saveMapImpl(
  ownerKey: string,
  localityAddress: string,
  data: Record<string, unknown>,
): Promise<void> {
  const owner = ParcelApi.homePathFor(ownerKey);
  if (owner === null) {
    throw new Error('DocumentApi.saveMap: no home branch to file under');
  }
  const locality = localityAddress.replace(/^\/+|\/+$/g, '');
  if (locality.length === 0) {
    throw new Error('DocumentApi.saveMap: no locality to file under');
  }
  const path = `${owner}/${MAPS_DIR}/${locality}`;
  await writeDocument({ kind: 'map', path, owner: owner, data: data, by: 'map' });
}

/** The branch every stream token lives under (the platform pack's root
 *  joined to the `stream-token` kind's content dir). */
const STREAM_TOKENS_BRANCH = '/platform/stream-tokens';

/** The document kind a stream token is stored as. */
const STREAM_TOKEN_KIND = 'stream-token';

/** A token's document path — `null` for anything that is not a sha256 hex. */
function streamTokenPath(hash: string): string | null {
  return /^[0-9a-f]{64}$/.test(hash) ? `${STREAM_TOKENS_BRANCH}/${hash}` : null;
}

/**
 * ⚠⚠ **The stream-token transport** (broadcast-ready D4) — the token
 * registry, writing its own book, and nothing else.
 *
 * A token names a player, and the WS upgrade has only the raw token: it
 * hashes it and READS the path. So the record cannot live on the player's
 * own branch (a path keyed by the player is unfindable from the token),
 * and no player may hold the pen on `/platform/stream-tokens/` (they could
 * mint a record naming somebody else). Rails, all structural: the Api face
 * is gated to `StreamLogic`, the path is pinned to a sha256 hex under the
 * branch, the kind is pinned, and the record's fields are taken typed.
 */
async function saveStreamTokenImpl(
  hash: string,
  record: { playerId: string; scope: string; issuedAt: number },
): Promise<void> {
  const path = streamTokenPath(hash);
  if (!path) throw new Error('DocumentApi.saveStreamToken: not a sha256 hex');
  if (record.playerId.length === 0) throw new Error('DocumentApi.saveStreamToken: no player');
  await writeDocument({ kind: STREAM_TOKEN_KIND, path, owner: STREAM_TOKENS_BRANCH, data: { playerId: record.playerId, scope: record.scope, issuedAt: record.issuedAt }, by: 'stream-token' });
}

/** Revoke a token by its hash. Returns whether a record existed. */
async function deleteStreamTokenImpl(hash: string): Promise<boolean> {
  const path = streamTokenPath(hash);
  if (!path) return false;
  const doc = await StoredDocument.findByPath(path);
  if (!doc || doc.getKind() !== STREAM_TOKEN_KIND) return false;
  await doc.delete();
  TrackedApi.kindWritten(STREAM_TOKEN_KIND);
  return true;
}

/** The branch every access token lives under (the MCP build, D1). */
const ACCESS_TOKENS_BRANCH = '/platform/access-tokens';

/** The document kind an access token is stored as. */
const ACCESS_TOKEN_KIND = 'access-token';

/** What an access token's record holds — the transport's typed fields. */
export interface AccessTokenFiling {
  playerId: string;
  userId: string;
  name: string;
  scopes: readonly string[];
  extent: string | null;
  issuedAt: number;
  expiresAt: number;
}

/** An access token's document path — `null` for anything that is not a sha256 hex. */
function accessTokenPath(hash: string): string | null {
  return /^[0-9a-f]{64}$/.test(hash) ? `${ACCESS_TOKENS_BRANCH}/${hash}` : null;
}

/**
 * ⚠⚠ **The access-token transport** (the MCP build, D1, P24) — the access
 * token logic, filing its own book, and nothing else.
 *
 * The door has only the raw secret: it hashes it and READS the path, so the
 * record cannot live on the person's own branch, and no person may hold
 * the pen on `/platform/access-tokens/` (they could file a grant naming
 * somebody else). Rails, all structural: the Api face is gated to
 * `AccessTokenLogic`, the path is pinned to a sha256 hex under the branch,
 * the kind is pinned, the fields are typed, and filing INSERTS — a path
 * already filed is a defect, never an overwrite. Every token is marked to
 * go with the account it names at the nightly reset.
 */
async function fileAccessTokenImpl(hash: string, record: AccessTokenFiling): Promise<void> {
  const path = accessTokenPath(hash);
  if (!path) throw new Error('DocumentApi.fileAccessToken: not a sha256 hex');
  if (record.playerId.length === 0) throw new Error('DocumentApi.fileAccessToken: no player');
  const existing = await StoredDocument.findByPath(path);
  if (existing) throw new Error('DocumentApi.fileAccessToken: that token is already filed');
  await writeDocument({
    kind: ACCESS_TOKEN_KIND,
    path,
    owner: ACCESS_TOKENS_BRANCH,
    data: {
      playerId: record.playerId,
      userId: record.userId,
      name: record.name,
      scopes: [...record.scopes],
      ...(record.extent !== null ? { extent: record.extent } : {}),
      issuedAt: record.issuedAt,
      expiresAt: record.expiresAt,
      wipedWithAccounts: true,
    },
    by: 'access-token',
    existing: null,
  });
}

/**
 * One stamp on a filed access token (P24): when it was last used (the
 * door, at most once a minute) or when it was revoked (`token revoke`).
 */
export interface AccessTokenStamp {
  field: 'lastUsedAt' | 'revokedAt';
  at: number;
}

/**
 * ⚠⚠ Stamp ONE field on a filed token (P24). Read inside the funnel;
 * nothing else on the record changes. Stamps on one token run one at a
 * time, in the token's own turn, so each reads what the last wrote. ⭐ A revoked token stays revoked: `last used` is never written
 * over a record that carries `revokedAt`. Whether a token was there.
 */
async function stampAccessTokenImpl(hash: string, stamp: AccessTokenStamp): Promise<boolean> {
  const path = accessTokenPath(hash);
  if (!path) return false;
  return StoredDocument.writes.run(path, async () => {
    const existing = await StoredDocument.findByPath(path);
    if (!existing || existing.getKind() !== ACCESS_TOKEN_KIND) return false;
    const data = existing.getData();
    if (stamp.field === 'lastUsedAt' && typeof data.revokedAt === 'number') return true;
    await writeDocument({
      kind: ACCESS_TOKEN_KIND,
      path,
      owner: ACCESS_TOKENS_BRANCH,
      data: { ...data, [stamp.field]: stamp.at },
      by: 'access-token',
      existing,
    });
    return true;
  });
}

/** The branch the engine files a commissioned image under (images plan D1). */
const ILLUSTRATIONS_BRANCH = '/platform/illustrations';

/** The document kind an image is stored as. */
const ILLUSTRATION_KIND = 'illustration';

/**
 * ⚠⚠ **The illustration transport** (images plan, P23–P24) — the
 * illustration logic, filing the images the Prime Minister's seat
 * commissions, and nothing else. The kind is filed, so no holder of
 * `/platform` (or of any pack root) can hang an image by saving a
 * document: what hangs on a subject is only ever what this door wrote.
 *
 * Rails, all structural: the Api face is gated to `IllustrationLogic`, the
 * path is pinned to a slug under the branch, the kind is pinned, and the
 * write goes through the one funnel (shape, meaning, the growing
 * `hangings` ledger). Find-or-create: a draft is filed `pending` and filed
 * again when it is drawn, failed or hung. Who may commission is the
 * logic's, asked before it calls.
 */
async function fileIllustrationImpl(id: string, data: Record<string, unknown>): Promise<void> {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) throw new Error('DocumentApi.fileIllustration: the id is not a slug');
  const path = `${ILLUSTRATIONS_BRANCH}/${id}`;
  const existing = await StoredDocument.findByPath(path);
  if (existing && existing.getKind() !== ILLUSTRATION_KIND) {
    throw new Error(`DocumentApi.fileIllustration: ${path} holds a ${existing.getKind()}`);
  }
  const before = existing ? existing.getData().hangings : undefined;
  const hungBefore = Array.isArray(before) ? before.length : 0;
  await writeDocument({
    kind: ILLUSTRATION_KIND,
    path,
    owner: ILLUSTRATIONS_BRANCH,
    data,
    by: 'illustration',
    existing,
  });
  // ⭐ Hanging an image is authorship (images G9, owner 2026-12-17): a write
  // that adds a hanging records an authoring event for whoever is acting —
  // the Prime Minister's seat approving it — through this admitted
  // transport (the `recordAuthoring` gate names `/platform/idea/api/document`).
  // Filing a draft, drawn or failed, is not.
  if (Array.isArray(data.hangings) && data.hangings.length > hungBefore) {
    await ProvenanceApi.recordAuthoring({ path });
  }
}

/** One filed token by its id (the hash) — the transport's own exact-path read. */
async function accessTokenAtImpl(hash: string): Promise<StoredDocument | null> {
  const path = accessTokenPath(hash);
  if (!path) return null;
  const doc = await readImpl(path);
  return doc !== null && doc.getKind() === ACCESS_TOKEN_KIND ? doc : null;
}

/** Every token filed for one character — a key read on the card, never listed. */
async function accessTokensOfImpl(playerId: string): Promise<StoredDocument[]> {
  if (playerId.length === 0) return [];
  return findByKeyImpl(ACCESS_TOKEN_KIND, 'playerId', { eq: playerId });
}

/** The document kind a program is stored under (stream arrival D10). */
const PROGRAM_KIND = 'program';

/**
 * ⚠⚠ **The program transport** (stream arrival D10) — the program
 * register, written by `StreamLogic` and nothing else.
 *
 * The owner holds the pen on a program's title and calendar, but a feed
 * may be written only by proof and the runner only by taking the chair, so
 * the title gate cannot express the write (*you file; you do not hold the
 * pen*). Rails, all structural: the Api face is gated to `StreamLogic`,
 * the path is pinned to a short name under `/platform/programs/`, the kind
 * is pinned, and the record's fields are taken typed. `create` INSERTS — a
 * name already taken is answered `'taken'`, by the store's unique path
 * index, never by a check that could race.
 */
async function saveProgramImpl(
  name: string,
  data: ProgramData,
  mode: 'create' | 'update',
): Promise<'saved' | 'taken' | 'missing'> {
  if (!PROGRAM_NAME_RE.test(name)) throw new Error('DocumentApi.saveProgram: not a program name');
  if (data.owner.length === 0) throw new Error('DocumentApi.saveProgram: no owner');
  const path = `${PROGRAMS_BRANCH}/${name}`;
  const existing = await StoredDocument.findByPath(path);
  if (mode === 'create' && existing) return 'taken';
  if (mode === 'update' && (!existing || existing.getKind() !== PROGRAM_KIND)) return 'missing';
  try {
    await writeDocument({
      kind: PROGRAM_KIND,
      path,
      owner: PROGRAMS_BRANCH,
      data: {
        title: data.title,
        owner: data.owner,
        ownerName: data.ownerName,
        calendar: data.calendar.map((e) => ({ ...e })),
        feeds: { ...data.feeds },
        runner: data.runner,
      },
      by: 'program',
      existing,
    });
  } catch (err) {
    // A second create of one name in the same instant: the index decides.
    if (mode === 'create' && (err as { code?: unknown }).code === 11000) return 'taken';
    throw err;
  }
  return 'saved';
}

/** A player's home from their player id (the broadcast log's key). */
function homeOfPlayerId(playerId: string): string {
  return ParcelApi.homePathFor(`${TemplatePathPrefixes.avatar}${playerId}`) ?? '';
}

/**
 * The kinds the stream-record transport files, each with its key's shape and
 * the path and owner a key files at.
 */
const STREAM_RECORD_KINDS = {
  // One per streamer, keyed on the player id (a uuid; a test id is a word),
  // filed in the streamer's own home so the read gate admits them alone
  // (broadcast D59 — a home is its member's, privacy-holes D89).
  'broadcast-log': {
    key: /^[A-Za-z0-9_-]{1,64}$/,
    path: (key: string) => `${homeOfPlayerId(key)}/broadcast-log`,
    owner: (key: string) => homeOfPlayerId(key),
  },
  // One per account identity, keyed on the sha256 hex of `provider:subject`.
  'stream-arrival': {
    key: /^[0-9a-f]{64}$/,
    path: (key: string) => `/platform/stream-arrivals/${key}`,
    owner: () => '/platform/stream-arrivals',
  },
} as const;

/** A kind the stream-record transport files. */
type StreamRecordKind = keyof typeof STREAM_RECORD_KINDS;

/**
 * ⚠⚠ **The stream-record transport** (broadcast D1, D7) — a broadcast's
 * log and a first-ever arrival, written by `StreamLogic` and nothing else.
 *
 * Neither writer is the path's titleholder: a signal lands in the log with
 * no command frame, and an arrival is the realm's fact about an account,
 * filed where no player may hold the pen. Rails, all structural: the Api
 * face is gated to `StreamLogic`, the kind is pinned to the two, the path
 * is pinned to the kind's own shape over a key of the kind's shape, and the
 * data must fit the kind's `fields:` (the funnel checks it).
 */
async function saveStreamRecordImpl(
  kind: StreamRecordKind,
  key: string,
  data: Record<string, unknown>,
): Promise<void> {
  const rail = Object.prototype.hasOwnProperty.call(STREAM_RECORD_KINDS, kind)
    ? STREAM_RECORD_KINDS[kind]
    : null;
  if (rail === null) throw new Error(`DocumentApi.saveStreamRecord: '${String(kind)}' is not a stream record`);
  if (!rail.key.test(key)) throw new Error(`DocumentApi.saveStreamRecord: '${key}' is not a ${kind} key`);
  await writeDocument({ kind, path: rail.path(key), owner: rail.owner(key), data: { ...data }, by: 'stream-record' });
}

/** The branch every landing's berth roll lives under. */
const BERTHS_BRANCH = '/platform/berths';

/** The document kind a berth roll is stored under. */
const BERTH_ROLL_KIND = 'berth-roll';

/** A landing's roll, by its path — `null` for a path that names no landing. */
function berthRollPath(landingPath: string): string | null {
  const landing = landingPath.replace(/\/+$/, '');
  return landing.startsWith('/') && landing.length > 1 ? `${BERTHS_BRANCH}${landing}` : null;
}

/** The handles on a stored roll. */
function handlesOf(doc: StoredDocument | null): string[] {
  const lying = doc?.getData().lying;
  return Array.isArray(lying) ? lying.filter((h): h is string => typeof h === 'string' && h !== '') : [];
}

/**
 * ⚠⚠ **The berth transport** — a ship's own line on a landing's roll.
 *
 * Rails, all structural: the Api face admits only the ship writing for
 * herself; the handle is hers (durable handle, else her row); whether she
 * lies there is READ off her (`getBerth()`), never taken from the caller;
 * the path and the kind are pinned; the owner is the landing. ⭐ Two ships
 * making fast at one quay in one tick each write the roll in its turn.
 */
async function saveBerthImpl(ship: Stuff & Berthed, landingPath: string): Promise<void> {
  const path = berthRollPath(landingPath);
  const handle = ship.getDurableHandle() ?? ship.getTemplatePath();
  if (path === null || !handle) {
    throw new Error(`DocumentApi.saveBerth: no roll for '${landingPath}' or no handle to write on it`);
  }
  const landing = landingPath.replace(/\/+$/, '');
  const lies = ship.getBerth() === landing;
  const write = async (): Promise<void> => {
    const doc = await StoredDocument.findByPath(path);
    const was = handlesOf(doc);
    const has = was.includes(handle);
    if (has === lies) return;
    if (doc === null && !lies) return;
    await writeDocument({
      kind: BERTH_ROLL_KIND,
      path,
      owner: landing,
      data: { lying: lies ? [...was, handle] : was.filter((h) => h !== handle) },
      by: 'berth',
      existing: doc,
    });
  };
  await StoredDocument.writes.run(path, write);
}

/** A landing's roll, read. */
async function berthRollOfImpl(landingPath: string): Promise<string[]> {
  const path = berthRollPath(landingPath);
  return path === null ? [] : handlesOf(await StoredDocument.findByPath(path));
}

/**
 * One player's maps under a locality prefix — theirs only.
 *
 * ⭐ A prefix read with NO JOIN is the whole reason the address keeps
 * its slashes in the path: the address tree nests, so `map terminus`
 * is every map filed under Terminus and nothing else.
 */
async function readMapsImpl(
  ownerKey: string,
  localityPrefix: string,
): Promise<Array<{ path: string; data: Record<string, unknown> }>> {
  const owner = ParcelApi.homePathFor(ownerKey);
  if (owner === null) return [];
  const prefix = localityPrefix.replace(/^\/+|\/+$/g, '');
  const base = prefix.length > 0
    ? `${owner}/${MAPS_DIR}/${prefix}`
    : `${owner}/${MAPS_DIR}`;
  const rows = await documentsUnder(base);
  return rows
    .filter((d) => d.kind === 'map')
    .map((d) => ({ path: d.path, data: d.data as Record<string, unknown> }));
}

/**
 * Write a document into a **register** (`DocumentApi.saveToRegister`) — a
 * book a society keeps about somebody else, owned by the register's branch.
 *
 * ⚠⚠ **An ownership bypass by construction** — `save` gates on self-home /
 * covering title, which admits the *branch owner*; a register's whole point
 * is that its subject is **not** the branch owner:
 *
 * > **You file; you do not hold the pen.**
 *
 * A keeper must be able to file about their own animals (a herd drafted
 * out and turned back in) while remaining unable to rewrite what the
 * record SAYS about them. Routing those writes through a pinned transport
 * is how that is arranged — the same arrangement the press path makes for
 * a comms director who is not a landowner.
 *
 * ⚠⚠ **Everything this refuses, it refuses structurally.** No allowlist,
 * no pack name: the branch, the owner and the kind all come off the
 * register, and the register may only administer a branch it lives under.
 */
async function saveToRegisterImpl(
  register: Stuff & Registrar,
  path: string,
  data: Record<string, unknown>,
): Promise<void> {
  if (!MixinApi.isRegistrar(register)) {
    throw new Error('DocumentApi.saveToRegister: that is not a register');
  }
  const owner = register.getRegisterOwner();
  const prefix = register.getRegisterPrefix();
  const kind = register.getRegisterKind();
  const seat = register.getTemplatePath() ?? '';

  if (owner.length === 0 || prefix.length === 0 || kind.length === 0) {
    throw new Error(
      'DocumentApi.saveToRegister: the register declares no branch, owner or kind',
    );
  }
  // ⭐⭐ **A register keeps its OWN book.** The owner has to be a branch
  // the register itself sits under, or a class could declare itself
  // registrar of somebody's home directory and file over it.
  if (seat !== owner && !seat.startsWith(`${owner}/`)) {
    throw new Error(
      `DocumentApi.saveToRegister: ${seat} does not sit under ${owner}, ` +
        'so it does not keep that branch\'s book',
    );
  }
  if (prefix !== owner && !prefix.startsWith(`${owner}/`)) {
    throw new Error(
      `DocumentApi.saveToRegister: ${prefix} is not under ${owner}`,
    );
  }
  if (!path.startsWith(`${prefix}/`)) {
    throw new Error(`DocumentApi.saveToRegister: ${path} is not in ${prefix}`);
  }
  // ⚠ The kind is pinned to the register's one kind, and must be a kind
  // the platform knows — a register cannot invent a vocabulary.
  if (kindNamed(kind)?.filedBy() !== 'register') {
    throw new Error(`DocumentApi.saveToRegister: ${kind} is not a register-filed kind (filed: register)`);
  }

  await writeDocument({ kind: kind, path, owner: owner, data: data, by: 'register' });
}

/** One path segment a kept record's folder or house may be. */
const KEPT_SEGMENT = /^[a-z0-9][a-z0-9-]*$/;

/**
 * One path segment a NAMED kept record's leaf may be: a word as above, or a
 * settings key (`banking.salesTaxRate`) — a local law is kept at
 * `<place>/<key>` (paths D13). Never a `.`-led or `/`-bearing segment.
 */
const KEPT_LEAF = /^[A-Za-z0-9][A-Za-z0-9_-]*(?:\.[A-Za-z0-9_-]+)*$/;

/** The highest record number filed directly under `folder` — 0 for none. */
async function highestKeptUnder(folder: string): Promise<number> {
  let top = 0;
  for (const doc of await documentsUnder(folder)) {
    const leaf = doc.getPath().slice(folder.length + 1);
    if (/^\d+$/.test(leaf)) top = Math.max(top, Number(leaf));
  }
  return top;
}

/** The stamp a kept record carries: the title holder of the path it is kept under. */
async function keptOwnerOf(parentPath: string): Promise<string> {
  const holder = await ParcelApi.ownerOf(parentPath);
  if (holder === null) return parentPath;
  return holder.kind === 'player' || holder.kind === 'organization' ? holder.templatePath : holderKeyOf(holder);
}

/** Where a kept record is filed — see {@link fileKeptImpl}. */
type KeptWhere = {
  folder?: string;
  n?: 'next' | number;
  leaf?: string;
  house?: string;
  /** Its readers, set in the filing's turn BEFORE it is written (finalize #5). */
  readers?: ReadersChange;
};

/**
 * ⭐ A kept record's readers, set as part of filing it (finalize #5): in the
 * folder's turn and before the write, so the record is never readable by
 * more than its keeper says — no window between the filing and a second
 * step, and nothing filed at all when the setting is refused.
 */
async function keptReaders(path: string, readers: ReadersChange | undefined): Promise<void> {
  if (readers !== undefined) await AccessApi.setReadersFor(path, readers, true);
}

/** `kind` declared `filed: kept`, or a thrown defect naming the door. */
function keptKind(act: string, kind: string): DocumentKind {
  const declared = kindNamed(kind);
  if (declared?.filedBy() !== 'kept') throw new Error(`DocumentApi.${act}: ${kind} is not a kept kind (filed: kept)`);
  return declared;
}

/**
 * ⚠⚠ **The kept transport** (paths D3, S3) — a record its keeper keeps
 * under its owner's path. Every refusal is structural: the kind must be
 * declared `filed: kept` (and the Api face admits only that kind's keeper
 * module); the path is DERIVED from `parentPath`, the kind and `where` —
 * `<parent>/<folder>[/<house>]/<n>` for a numbered record (`folder`
 * defaults to `<kind>s`), `<parent>/<leaf>` for a named one — never passed
 * whole; the owner stamped is the title holder of `parentPath`. With
 * `n: 'next'` the record takes the next number under its folder from the
 * ONE sequencer (inside the folder's turn); with a number it is filed again
 * at that number (the kind's `ledger` refuses anything but growth). A
 * numbered record carries its own number as `n`.
 */
async function fileKeptImpl(
  kind: string,
  parentPath: string,
  data: Record<string, unknown>,
  where: KeptWhere,
): Promise<{ path: string; n: number | null }> {
  keptKind('fileKept', kind);
  const parent = barePath(parentPath);
  if (!parent.startsWith('/') || parent === '/') {
    throw new Error(`DocumentApi.fileKept: '${parentPath}' is not a path a record is kept under`);
  }
  for (const segment of [where.folder, where.house]) {
    if (segment !== undefined && !KEPT_SEGMENT.test(segment)) {
      throw new Error(`DocumentApi.fileKept: '${segment}' is not one segment of a path`);
    }
  }
  if (where.leaf !== undefined && !KEPT_LEAF.test(where.leaf)) {
    throw new Error(`DocumentApi.fileKept: '${where.leaf}' is not one segment of a path`);
  }
  const owner = await keptOwnerOf(parent);
  if (where.leaf !== undefined) {
    if (where.n !== undefined || where.folder !== undefined || where.house !== undefined) {
      throw new Error('DocumentApi.fileKept: a named record takes no number, folder or house');
    }
    const path = `${parent}/${where.leaf}`;
    await StoredDocument.writes.run(path, async () => {
      await keptReaders(path, where.readers);
      await writeDocument({ kind, path, owner, data, by: 'kept' });
    });
    return { path, n: null };
  }
  const n = where.n;
  if (n === undefined || (n !== 'next' && (!Number.isInteger(n) || n < 1))) {
    throw new Error(`DocumentApi.fileKept: ${String(n)} is not a record number`);
  }
  const folder = [parent, where.folder ?? `${kind}s`, ...(where.house !== undefined ? [where.house] : [])].join('/');
  return StoredDocument.writes.run(folder, async () => {
    const number = n === 'next' ? (await highestKeptUnder(folder)) + 1 : n;
    const path = `${folder}/${number}`;
    await keptReaders(path, where.readers);
    await writeDocument({ kind, path, owner, data: { ...data, n: number }, by: 'kept' });
    return { path, n: number };
  });
}

/** See {@link DocumentApi.readKept}: the record at `path`, whoever is reading — null when none, or another kind. */
async function readKeptImpl(kind: string, path: string): Promise<StoredDocument | null> {
  keptKind('readKept', kind);
  const doc = await StoredDocument.findByPath(barePath(path));
  return doc !== null && doc.getKind() === kind ? doc : null;
}

/** See {@link DocumentApi.listKept}: every record of `kind` under `parentPath`, whoever is reading. */
async function listKeptImpl(kind: string, parentPath: string): Promise<StoredDocument[]> {
  keptKind('listKept', kind);
  const parent = barePath(parentPath);
  return (await documentsUnder(parent)).filter((d) => d.getKind() === kind && d.getPath() !== parent);
}

/** See {@link DocumentApi.findKept}: the records of `kind` found by one card key, whoever is reading. */
async function findKeptImpl(kind: string, key: string, q: DocumentKeyQuery): Promise<StoredDocument[]> {
  keptKind('findKept', kind);
  return findByKeyImpl(kind, key, q);
}

/**
 * See {@link DocumentApi.deleteKept}: the record of `kind` at `path` is
 * deleted by its keeper alone — false when there is none, or the path holds
 * another kind. No mutation gate: the keeper has already decided (the plain
 * `delete` refuses a kept kind, so whoever holds the path cannot).
 */
async function deleteKeptImpl(kind: string, path: string): Promise<boolean> {
  keptKind('deleteKept', kind);
  const at = barePath(path);
  const gone = await StoredDocument.writes.run(at, async () => {
    const doc = await StoredDocument.findByPath(at);
    if (doc === null || doc.getKind() !== kind) return false;
    await doc.delete();
    return true;
  });
  if (!gone) return false;
  await catalogueForImpl(kind)?.forget([at]);
  TrackedApi.kindWritten(kind);
  return true;
}

/** Where every path's readers setting is filed — outside the branch it governs (D2). */
const READERS_BRANCH = '/platform/readers';

/** The kind a readers setting is filed as. */
const READERS_KIND = 'readers';

/** A governed path's setting document — `null` for a path that is not a branch. */
function readersPath(path: string): string | null {
  const bare = barePath(path);
  return bare.startsWith('/') && bare.length > 1 ? `${READERS_BRANCH}${bare}` : null;
}

/**
 * ⚠⚠ **The readers transport** (privacy-holes D2) — a branch's readers
 * setting, filed outside the branch (the berth roll's shape: a branch's own
 * writers include its staff, and only its holder sets who reads it). Rails,
 * all structural: the Api face admits the access registry alone (which
 * decides who may set), the path and the kind are pinned, the owner is the
 * governed path, the fields are taken typed.
 */
async function saveReadersImpl(
  path: string,
  data: { mode: 'private' | 'public'; allow: string[]; holder?: Record<string, unknown> },
): Promise<void> {
  const at = readersPath(path);
  if (at === null) throw new TypeError(`DocumentApi.saveReaders: '${path}' is not a branch`);
  if (data.mode !== 'private' && data.mode !== 'public') {
    throw new TypeError(`DocumentApi.saveReaders: '${String(data.mode)}' is not a mode`);
  }
  await writeDocument({
    kind: READERS_KIND,
    path: at,
    owner: barePath(path),
    data: {
      mode: data.mode,
      allow: data.allow.filter((a) => typeof a === 'string' && a !== ''),
      ...(data.holder !== undefined ? { holder: { ...data.holder } } : {}),
    },
    by: 'readers',
  });
}

/** Clear a branch's readers setting. Whether one existed. */
async function deleteReadersImpl(path: string): Promise<boolean> {
  const at = readersPath(path);
  if (at === null) throw new TypeError(`DocumentApi.deleteReaders: '${path}' is not a branch`);
  const doc = await StoredDocument.findByPath(at);
  if (!doc || doc.getKind() !== READERS_KIND) return false;
  await doc.delete();
  TrackedApi.kindWritten(READERS_KIND);
  return true;
}

/**
 * ⭐ A subject written by the code that keeps it (floor S20): the plain
 * write's funnel, pinned to the `subject` kind, with no title gate — its
 * one caller, `SubjectLogic`, asks its own rule first. Owned by whoever is
 * acting, if anyone.
 */
async function saveSubjectForImpl(path: string, data: Record<string, unknown>): Promise<void> {
  if (!path.startsWith('/')) throw new TypeError(`DocumentApi.saveSubjectFor: '${path}' is not a path`);
  const existing = await StoredDocument.findByPath(path);
  if (existing !== null && existing.getKind() !== SUBJECT_KIND) {
    throw new Error(`DocumentApi.saveSubjectFor: ${path} holds a ${existing.getKind()}, not a subject`);
  }
  await writeDocument({
    kind: SUBJECT_KIND,
    path,
    owner: actingAuthor()?.getIdentityPath() ?? '',
    data,
    by: 'save',
    existing,
  });
}

/** The kind a body that legislates is declared as (bodies plan B1). */
const BODY_KIND = 'body';

/**
 * ⭐ The body a bill was filed in (`<body>/bills/<n>`), its name and its
 * laws' root — refused unless the laws are the body's own: under its path,
 * or under a path whose titleholder is the body path's (bodies D133).
 */
async function lawsOfBillImpl(billPath: string): Promise<{ name: string; laws: string }> {
  const at = /^(\/.+)\/bills\/\d+$/.exec(billPath);
  const bodyDoc = at === null ? null : await StoredDocument.findByPath(at[1]!);
  if (at === null || bodyDoc === null || bodyDoc.getKind() !== BODY_KIND) {
    throw new Error(`DocumentApi.enactLaw: ${billPath} was not filed in a body`);
  }
  const bodyPath = at[1]!;
  const data = bodyDoc.getData();
  const laws = typeof data.laws === 'string' ? data.laws.replace(/\/+$/, '') : '';
  if (!laws.startsWith('/')) throw new Error(`DocumentApi.enactLaw: the body ${bodyPath} names no laws`);
  if (laws !== bodyPath && !laws.startsWith(`${bodyPath}/`)) {
    const [holder, lawsHolder] = await Promise.all([ParcelApi.ownerOf(bodyPath), ParcelApi.ownerOf(laws)]);
    if (holder === null || lawsHolder === null || JSON.stringify(holderKeyOf(holder)) !== JSON.stringify(holderKeyOf(lawsHolder))) {
      throw new Error(`DocumentApi.enactLaw: the body ${bodyPath} keeps its laws at ${laws}, which its holder does not hold`);
    }
  }
  return { name: typeof data.name === 'string' ? data.name : '', laws };
}

/** A titleholder as one comparable value. */
function holderKeyOf(owner: ParcelOwner): string {
  if (owner.kind === 'group') return `group:${owner.path}`;
  return owner.kind === 'office' ? `office:${owner.office}` : `${owner.kind}:${owner.templatePath}`;
}

/**
 * ⭐ Enact a bill (floor S12, D8): write its enacted version's frozen text to
 * the bill's target, in force — the next version, its enactment naming the
 * legislature and the bill. Pinned to a `bill` document on the record whose
 * last word is `enacted` (its caller, `FloorLogic`, has just filed that); the
 * target's existing document, if any, must be of `kind`. Returns the target.
 */
async function enactLawImpl(billPath: string, kind: string): Promise<string> {
  const bill = await StoredDocument.findByPath(billPath);
  if (bill === null || bill.getKind() !== BILL_KIND) {
    throw new Error(`DocumentApi.enactLaw: ${billPath} is not a bill`);
  }
  const record = bill.getData() as {
    target?: unknown;
    versions?: Array<{ version: number; body: Record<string, unknown> }>;
    events?: Array<{ kind: string; version?: number; atS?: number }>;
  };
  const enacted = (record.events ?? []).filter((e) => e.kind === 'enacted').at(-1);
  if (enacted === undefined || typeof enacted.version !== 'number' || typeof enacted.atS !== 'number') {
    throw new Error(`DocumentApi.enactLaw: bill ${billPath} has not been enacted`);
  }
  const body = (record.versions ?? []).find((v) => v.version === enacted.version)?.body;
  const target = typeof record.target === 'string' ? record.target : '';
  if (body === undefined || !target.startsWith('/')) {
    throw new Error(`DocumentApi.enactLaw: bill ${billPath} names no text or no target`);
  }
  // ⭐⭐ D133: a body enacts only into its own laws — checked here, at the
  // enactment, as well as when the floor reads the body (title moves). The
  // bill's body is the document two folders above it; the target lies under
  // that body's `laws`; and `laws` lies under the body's own path or under a
  // path its holder holds. Otherwise anyone holding a path could declare
  // `laws: /compact/law` and enact into it by their own majority.
  const legislature = await lawsOfBillImpl(billPath);
  if (target !== legislature.laws && !target.startsWith(`${legislature.laws}/`)) {
    throw new Error(`DocumentApi.enactLaw: bill ${billPath} would enact ${target}, outside its body's laws (${legislature.laws})`);
  }
  const calendar = DefaultCalendar.singleton();
  const when = calendar.formatDate(Quantity.of(enacted.atS, 's'), '{day} {month} {year}');
  // In the law's own turn: a save of it landing at once is read, never lost.
  await StoredDocument.writes.run(target, async () => {
    const existing = await StoredDocument.findByPath(target);
    if (existing !== null && existing.getKind() !== kind) {
      throw new Error(`DocumentApi.enactLaw: ${target} holds a ${existing.getKind()}, not a ${kind}`);
    }
    const prior = existing !== null ? String(existing.getData().version ?? '') : '';
    const priorN = /^v(\d+)$/.exec(prior);
    const version = `v${priorN !== null ? Number(priorN[1]) + 1 : 1}`;
    await writeDocument({
      kind,
      path: target,
      owner: existing?.getOwner() ?? '',
      data: {
        ...body,
        status: 'in-force',
        version,
        enactment: { process: 'enacted', body: `the ${legislature.name}`, when, deliberation: [billPath] },
      },
      by: 'enactment',
      existing,
    });
  });
  return target;
}

/**
 * ⭐ The document tree's agent gate (the MCP build, D5): through an access
 * token, the plain save and delete write only with `write:document` and
 * inside the token's extent. Throws the token's refusal; a hand passes.
 * ⚠ Asked by the plain `save`/`delete` only — never the filing transports:
 * a release an office files through `run` is the office's act, not
 * authoring a document.
 */
function agentGate(path: string): void {
  const refused = AccessApi.agentRefusal('write:document', path);
  if (refused !== null) throw refused;
}

/** The version stored at a path: the document's, or nothing stored. */
function versionOf(doc: StoredDocument | null): ContentVersion {
  return doc === null ? new ContentVersion(null) : doc.getVersion();
}

async function saveImpl(
  path: string,
  kind: string,
  data: Record<string, unknown>,
  expected?: string,
): Promise<string> {
  const actor = actingAuthor();
  const denial = await gateMutation(actor, path);
  if (denial !== null) throw new Refusal("document-access-denied", { path }, { message: denial });
  return StoredDocument.writes.run(path, async () => {
    // ⭐ The funnel refuses an undeclared kind, a shape the kind's `fields:`
    // refuses, and a meaning its service's `parse` refuses — the installer's
    // own check, so a row a pack could not ship is not stored by a save
    // either. ⛔ A command view that NAMES code (its `controller:`) is content
    // (wizard-axis D5): title over the path decided it above.
    const existing = await StoredDocument.findByPath(path);
    // ⭐ A writer who READ names what they read (cms D7): compared against
    // the document as stored now, inside this path's section.
    const stale = versionOf(existing).staleFor(expected);
    if (stale !== null) throw stale;

    // Persist (find-or-create). Owner = the acting author's durable path.
    await writeDocument({ kind: kind, path, owner: actor?.getIdentityPath() ?? "", data: data, by: 'save', existing });

    // Authorship — append a provenance row keyed on the path (author from
    // context, never a param). DocumentLogic is an admitted authoring
    // transport (the `recordAuthoring` gate names `/platform/idea/api/document`).
    await ProvenanceApi.recordAuthoring({ path });
    return versionOf(await StoredDocument.findByPath(path)).toString();
  });
}

/**
 * The catalogue serving `kind` — its declaration's `catalogued.by`, when
 * that service is resident. A catalogue nothing has stood up holds nothing
 * to forget; a kind read by path alone has none.
 */
function catalogueForImpl(kind: string): ServesDocuments | null {
  const declared = kindNamed(kind);
  if (declared === null) return null;
  const by = declared.servedBy();
  if (by === KIND_CATALOGUE) return kinds();
  return by ? ((StuffApi.findByTemplatePath(by) as unknown as ServesDocuments | undefined) ?? null) : null;
}

async function deleteImpl(path: string): Promise<boolean> {
  const actor = actingAuthor();
  const denial = await gateMutation(actor, path);
  if (denial !== null) throw new Refusal("document-access-denied", { path }, { message: denial });
  const doc = await StoredDocument.findByPath(path);
  if (!doc) return false;
  const kind = doc.kind;
  // ⭐ A kept record goes only by its keeper (`deleteKept`) — the pen at the
  // path is not enough to strike somebody's hire, a bill or a group.
  if (kindNamed(kind)?.filedBy() === 'kept') throw new Refusal('document-kept', { path, kind });
  if (kind === DocumentKind.BOOTSTRAP_NAME) await vetDeclarationDelete(path);
  await doc.delete();
  await catalogueForImpl(kind)?.forget([path]);
  await forgetLaw(kind, path);
  TrackedApi.kindWritten(kind);
  return true;
}

/* ─────────────────────────── paper ─────────────────────────── */

/**
 * A document's date in words — the world's calendar for a game-time kind,
 * the real calendar for an out-of-character one — or '' when undated.
 */
function dateWords(kind: DocumentKind, data: Record<string, unknown>): string {
  const at = kind.dateOf(data);
  if (at === null) return '';
  if (kind.dated()?.unit === 'real-ms') return new Date(at).toISOString().slice(0, 10);
  return DefaultCalendar.singleton().formatDate(Quantity.of(at, 's'));
}

/** One line of a record a register lists — its title, and its date when dated. */
function summaryLine(doc: StoredDocument): string {
  const kind = kindNamed(doc.getKind());
  const title = kind ? kind.titleOf(doc.getPath(), doc.getData()) : doc.getPath().split('/').pop() ?? '';
  const when = kind ? dateWords(kind, doc.getData()) : '';
  return when ? `${title} — ${when}` : title;
}

/** The five entities a prose render escapes, decoded: a page is plain text. */
function plainText(markup: string): string {
  return markup
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

/** A page break inside a paper template's output. */
const PAGE_BREAK = /<page\/>/;

/**
 * ⭐ Who holds `path`, in words, for a paper template that names `holder`
 * (archive D19): a seat when its title is an organization answering to an
 * office (`CompactApi.seatWords` — *the Archivist (Wren)*), else the holder
 * the readers rule names.
 */
async function holderWords(path: string): Promise<string> {
  const owner = await ParcelApi.ownerOf(path);
  if (owner?.kind === 'organization') {
    const org = await StuffApi.singleton<Stuff>(owner.templatePath);
    const authority = MixinApi.isOrganization(org) ? org.getAppointingAuthority() : null;
    if (authority?.kind === 'office') {
      const { CompactApi } = await import('../../../api/compact');
      return CompactApi.seatWords(authority.office);
    }
  }
  const { AccessApi } = await import('../../../api/access');
  const told = (await AccessApi.readersOf(path)).told.holder;
  if (told === null) return 'nobody';
  return told.kind === 'you' ? 'you' : told.name;
}

/**
 * ⭐ Render a stored document as pages, from its kind's declaration: a
 * `secret` kind is never paper (`null`); a kind with a `paper.template`
 * renders it (Liquid, over the document's data plus `title`, `date`,
 * `path`, `owner`, `owner_leaf` and — when named — `holder`; `<page/>`
 * breaks a page); anything else
 * prints its summary line — title and date. A document carrying `teaches`
 * (an edition) or a `recipeId` (a recipe) teaches it when read.
 */
async function pagesOfImpl(path: string): Promise<DocumentPages | null> {
  const doc = await StoredDocument.findByPath(path);
  if (doc === null) return null;
  const kind = kindNamed(doc.getKind());
  if (kind === null || kind.isSecret()) return null;
  return renderPages(kind, path, doc.getData(), doc.getOwner(), summaryLine(doc));
}

/**
 * A document's data rendered as paper by its kind — the one renderer
 * {@link pagesOfImpl} and {@link diffOfImpl} share, so a stored document and
 * a text that is not stored anywhere (a bill's frozen version) read the
 * same. `summary` is what a kind with no `paper.template` prints.
 */
async function renderPages(
  kind: DocumentKind,
  path: string,
  data: Record<string, unknown>,
  owner: string,
  summary: string,
): Promise<DocumentPages | null> {
  const title = kind.titleOf(path, data);
  const template = kind.paperTemplate();
  let pages: string[];
  if (template !== null) {
    const rendered = plainText(
      ProseApi.renderCompiled(ProseApi.compile(template), {
        ...data,
        title,
        date: dateWords(kind, data),
        path,
        owner,
        owner_leaf: owner.split('/').filter(Boolean).pop() ?? '',
        // Computed only when the template names it: it reads title.
        ...(/\bholder\b/.test(template) ? { holder: await holderWords(path) } : {}),
      }),
    );
    pages = rendered.split(PAGE_BREAK).map((p) => p.trim()).filter((p) => p !== '');
  } else {
    pages = [summary];
  }
  if (pages.length === 0) return null;
  const teaches = Array.isArray(data.teaches)
    ? (data.teaches as EditionTeaching[])
    : typeof data.recipeId === 'string' && data.recipeId !== ''
      ? [{ recipeId: data.recipeId, name: title }]
      : undefined;
  // An edition's pages are its words, so it says what tongue they are in.
  const language = kind.filedBy() === 'edition' && typeof data.language === 'string' ? data.language : '';
  return { title, pages, ...(teaches ? { teaches } : {}), ...(language !== '' ? { language } : {}) };
}

/** A rendering's lines, as a diff compares them: every page's lines, blank lines dropped. */
function linesOf(pages: DocumentPages | null): string[] {
  if (pages === null) return [];
  return pages.pages.flatMap((p) => p.split('\n')).map((l) => l.trimEnd()).filter((l) => l.trim() !== '');
}

/**
 * ⭐ The line diff of `before` into `after` (floor D9): a longest common
 * subsequence over whole lines — every line of either, in order, kept
 * (`' '`), removed (`'-'`) or added (`'+'`).
 */
function lineDiff(before: readonly string[], after: readonly string[]): DocumentDiffLine[] {
  const n = before.length;
  const m = after.length;
  // lcs[i][j]: the common subsequence's length of before[i..] and after[j..].
  const lcs: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i]![j] = before[i] === after[j] ? lcs[i + 1]![j + 1]! + 1 : Math.max(lcs[i + 1]![j]!, lcs[i]![j + 1]!);
    }
  }
  const out: DocumentDiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (before[i] === after[j]) {
      out.push({ op: ' ', text: before[i]! });
      i++;
      j++;
    } else if (lcs[i + 1]![j]! >= lcs[i]![j + 1]!) {
      out.push({ op: '-', text: before[i]! });
      i++;
    } else {
      out.push({ op: '+', text: after[j]! });
      j++;
    }
  }
  for (; i < n; i++) out.push({ op: '-', text: before[i]! });
  for (; j < m; j++) out.push({ op: '+', text: after[j]! });
  return out;
}

/**
 * See {@link DocumentApi.diffOf}: the document at `path` (nothing, when
 * `path` is null or holds none) against `data` read as a `kind` document —
 * both rendered as paper by the same renderer, compared line by line.
 */
async function diffOfImpl(path: string | null, kindName: string, data: Record<string, unknown>): Promise<DocumentDiff> {
  const kind = kindNamed(kindName);
  if (kind === null) throw new Refusal('document-kind-undeclared', { path: path ?? '', kind: kindName });
  if (kind.isSecret()) throw new Error(`DocumentApi.diffOf: a ${kindName} is never paper`);
  const doc = path === null ? null : await readGated(path);
  const beforeKind = doc === null ? null : kindNamed(doc.getKind());
  const before =
    doc === null || beforeKind === null || beforeKind.isSecret()
      ? null
      : await renderPages(beforeKind, doc.getPath(), doc.getData(), doc.getOwner(), summaryLine(doc));
  const where = path ?? '';
  const after = await renderPages(kind, where, data, '', kind.titleOf(where, data));
  const beforeLines = linesOf(before);
  const afterLines = linesOf(after);
  return {
    against: doc === null ? null : (before?.title ?? doc.getPath()),
    text: afterLines,
    lines: lineDiff(beforeLines, afterLines),
  };
}

/**
 * ⭐ Freeze a printing — the edition transport. Rails, all structural
 * (`saveAsBusiness`'s posture — its callers span the kernel and the
 * printing pack, so a module allowlist would be a kernel list every
 * printing trade needs): the **path is pinned** to
 * `<source>/editions/<hash of the pages>`, the **kind is pinned**, the
 * **owner is derived** from the source (its document's owner, or the
 * owner of the records under a register prefix) and never supplied, and a
 * second freeze of the same pages finds the same edition. Throws on a
 * source that names nothing — the caller checks first.
 */
async function freezeEditionImpl(req: EditionRequest): Promise<string> {
  const source = req.source.replace(/\/+$/, '');
  if (source.length === 0 || req.pages.length === 0) {
    throw new TypeError('DocumentApi.freezeEdition: a source and at least one page');
  }
  const sourceDoc = await StoredDocument.findByPath(source);
  const owner =
    sourceDoc?.getOwner() ??
    (await documentsUnder(`${source}/`)).find((d) => d.getOwner() !== '')?.getOwner() ??
    '';
  if (owner === '') {
    throw new TypeError(`DocumentApi.freezeEdition: ${source} names no document to print from`);
  }
  const hash = createHash('sha1').update(JSON.stringify(req.pages)).digest('hex').slice(0, 16);
  const path = `${source}/${EDITIONS_DIR}/${hash}`;
  if ((await StoredDocument.findByPath(path)) !== null) return path;
  const data: EditionData = {
    source,
    hash,
    title: req.title ?? source.split('/').filter(Boolean).pop() ?? 'a paper',
    pages: [...req.pages],
    frozenAtS: WorldClockApi.getNow().rawValue(),
    ...(req.turns !== undefined ? { turns: req.turns } : {}),
    ...(req.head !== undefined ? { head: req.head } : {}),
    ...(req.teaches && req.teaches.length > 0 ? { teaches: req.teaches } : {}),
    ...(req.language ? { language: req.language } : {}),
    ...(req.validUntilS !== undefined ? { validUntilS: req.validUntilS } : {}),
  };
  await writeDocument({ kind: 'edition', path, owner: owner, data: data as unknown as Record<string, unknown>, by: 'edition' });
  return path;
}

/** The kind a text, and each part of one, is filed as. */
const TEXT_KIND = 'text';

/** Who holds a path, as one word: a person is their home, however the record names them. */
function holderWord(owner: ParcelOwner | null): string | null {
  if (owner === null) return null;
  if (owner.kind === 'player') return `player:${ParcelApi.homePathFor(owner.templatePath) ?? owner.templatePath}`;
  if (owner.kind === 'office') return `office:${owner.office}`;
  return `${owner.kind}:${owner.kind === 'group' ? owner.path : owner.templatePath}`;
}

/** See {@link DocumentApi.printText}. */
async function printTextImpl(path: string, book: Stuff): Promise<string | null> {
  const headDoc = await readImpl(path);
  if (headDoc === null || headDoc.getKind() !== TEXT_KIND || headDoc.getData().title === undefined) return null;
  const readers = await AccessApi.readersOf(path);
  if (readers.mode === 'private') {
    const keeper = holderWord(await ParcelApi.ownerOf(book.getTemplatePath() ?? ''));
    if (keeper === null || keeper !== holderWord(await ParcelApi.ownerOf(path))) return null;
  }
  /** Whether everybody who may read the text may read what is at `at`. */
  const open = async (at: string): Promise<boolean> => {
    const theirs = await AccessApi.readersOf(at);
    return theirs.mode === 'public' || (readers.mode === 'private'
      && holderWord(theirs.holder) === holderWord(readers.holder) && readers.allow.every((who) => theirs.allow.includes(who)));
  };
  let text = new Text(headDoc.getData(), path);
  if (text.presents !== null) {
    const source = await readImpl(text.presents.path);
    if (source !== null && (readsRegardless(source, true) || (await open(text.presents.path)))) text = text.presenting(source.getData());
  }
  const words = new Map<string, readonly TextLine[]>();
  await Promise.all(text.ownDocuments().map(async (part) => {
    const doc = (await open(part.path)) ? await readImpl(part.path) : null;
    if (doc !== null && doc.getKind() === TEXT_KIND && doc.getData().title === undefined) words.set(part.at, new PartWords(doc.getData(), part.path).lines);
  }));
  return freezeEditionImpl({
    source: path,
    title: text.title,
    ...text.layoutOver(words).frozen(),
    ...(text.language !== null ? { language: text.language } : {}),
  });
}

/**
 * ⭐ The document `reader` may CALL UP by a word: the newest
 * standing release whose headline or publisher answers to it (an in-game
 * reader is a member — `members` and `public` both read; the press room's
 * `public` filter is the anonymous web's), else a paper of the reader's own
 * whose title does. Never a search of anyone else's papers. `reader` is
 * whoever is acting (the Api face asserts it, `requireActor`), and every
 * candidate passes the read rule for them (D94).
 */
/** How many of the newest releases `callUp` searches by word. */
const CALL_UP_RELEASE_WINDOW = 200;

async function callUpImpl(reader: Stuff, word: string): Promise<{ path: string; title: string } | null> {
  if (word.trim() === '') return null;
  // ⭐ Named by the one rule (naming overhaul D-C5 rule 3), never a
  // substring: a release answers to its headline and its press; newest
  // first over a bounded page, so a word several share calls up the most
  // recent (a tie in date order).
  const releases = (await findByKeyImpl(RELEASE_DOCUMENT_KIND, 'date', {
    order: 'desc',
    limit: CALL_UP_RELEASE_WINDOW,
  }))
    .map((d) => Release.fromDocument(d))
    .filter((r) => !r.isRetracted() && Release.publishedByOwner(r))
    .sort((a, b) => b.getPublishedAt() - a.getPublishedAt());
  // ⭐ Only what whoever is acting may read (D94) — the one read rule,
  // asked of each candidate, never assumed of a kind or a branch.
  const readable: Release[] = [];
  for (const r of releases) if (await AccessApi.mayRead(r.getPath())) readable.push(r);
  const firstOf = <T>(a: NameAnswer<T>): T | null => (a.kind === 'one' ? a.one : a.kind === 'tie' ? a.tie[0]! : null);
  const release = firstOf(
    GrammarApi.nameAmong(
      word,
      readable.map((r) => ({
        value: r,
        keywords: [r.getHeadline().toLowerCase(), r.owner.toLowerCase()],
        title: r.getHeadline(),
      })),
    ),
  );
  if (release !== null) return { path: release.getPath(), title: `"${release.getHeadline()}"` };
  const home = ParcelApi.homePathFor(reader.getIdentityPath());
  if (home === null) return null;
  const mine: Array<{ path: string; title: string }> = [];
  for (const d of await documentsUnder(`${home}/`)) {
    if (!(await AccessApi.mayRead(d.getPath()))) continue;
    const pages = await pagesOfImpl(d.getPath());
    if (pages !== null) mine.push({ path: d.getPath(), title: pages.title });
  }
  return firstOf(GrammarApi.nameAmong(word, mine.map((m) => ({ value: m, keywords: [m.title.toLowerCase()], title: m.title }))));
}

/**
 * ⭐ What a screen shows (D5): `path` read for its SHOWER, fixed at `show` —
 * public, or the shower's own home, or the shower is in the world (the Api
 * face runs this as them) and passes the read rule. `null` when there is
 * nothing to show them: no document, or one the shower may not read.
 */
async function shownOnImpl(
  path: string,
  shownBy: string | null,
): Promise<{ doc: StoredDocument; pages: DocumentPages | null } | null> {
  const doc = await readImpl(path);
  if (doc === null) return null;
  const home = ParcelApi.selfHomeOwnerOf(path);
  const showersOwn =
    shownBy !== null &&
    home?.kind === 'player' &&
    home.templatePath === ParcelApi.homePathFor(shownBy);
  if (!showersOwn && !readsRegardless(doc, true) && !(await AccessApi.mayRead(path))) return null;
  return { doc, pages: await pagesOfImpl(path) };
}

/**
 * DocumentLogic — the hot-reloadable logic singleton behind
 * {@link DocumentApi}.
 *
 * Lives at `/platform/idea/api/document` (a stateless `Stuff` singleton, no backing
 * `Template`); `DocumentApi`'s statics forward here via
 * `StuffApi.singletonSync`. All store logic lives in module-private
 * functions, so there are no intra-singleton `this.x()` calls to trip the
 * gate. Each public method carries the `FromModule` gate.
 *
 * @internal
 */
@Unshadowable
export class DocumentLogic extends ApiLogic {
  /** See {@link DocumentApi.settleWrites}. */
  @CallSecurity(DocumentApiCallers)
  public async settleWrites(): Promise<void> {
    // The keepers' turns first: what they file under way is a write below.
    await StoredDocument.keeperTurns.allSettled();
    await StoredDocument.writes.allSettled();
  }

  /** See {@link DocumentApi.checkMeaning}. */
  @CallSecurity(DocumentApiCallers)
  public checkMeaning(kind: DocumentKind, data: Record<string, unknown>, path: string, beside?: ShippedBeside): Promise<void> {
    return checkMeaningImpl(kind, data, path, beside);
  }

  /** See {@link DocumentApi.mayWrite}. The save's own gate, asked without a write. */
  @CallSecurity(DocumentApiCallers)
  public async mayWrite(actor: Stuff | null, path: string): Promise<boolean> {
    return (await gateMutation(actor, path)) === null;
  }

  /** See {@link DocumentApi.read}. */
  @CallSecurity(DocumentApiCallers)
  public async read(path: string): Promise<StoredDocument | null> {
    return readGated(path);
  }

  /** See {@link DocumentApi.list}. */
  @CallSecurity(DocumentApiCallers)
  public async list(prefix: string): Promise<StoredDocument[]> {
    return listGated(prefix);
  }

  /** See {@link DocumentApi.listMatching}. */
  @CallSecurity(DocumentApiCallers)
  public async listMatching(prefix: string, needle: string): Promise<StoredDocument[]> {
    return listMatchingGated(prefix, needle);
  }

  /** See {@link DocumentApi.documentsIn}. */
  @CallSecurity(DocumentApiCallers)
  public async documentsIn(folder: string): Promise<StoredDocument[]> {
    return documentsInGated(folder);
  }

  /** See {@link DocumentApi.foldersUnder}. */
  @CallSecurity(DocumentApiCallers)
  public async foldersUnder(prefix: string, opts?: { limit?: number }): Promise<string[]> {
    return foldersUnderImpl(prefix, opts?.limit);
  }

  /** See {@link DocumentApi.isFolder}. */
  @CallSecurity(DocumentApiCallers)
  public async isFolder(path: string): Promise<boolean> {
    return isFolderImpl(path);
  }

  /** See {@link DocumentApi.shownOn}. The face runs this as the shower, when they are here. */
  @CallSecurity(DocumentApiCallers)
  public async shownOn(
    path: string,
    shownBy: string | null,
  ): Promise<{ doc: StoredDocument; pages: DocumentPages | null } | null> {
    return shownOnImpl(path, shownBy);
  }

  /** See {@link DocumentApi.saveReaders}. Rails in `saveReadersImpl`. */
  @CallSecurity(DocumentApiCallers)
  public async saveReaders(
    path: string,
    data: { mode: 'private' | 'public'; allow: string[]; holder?: Record<string, unknown> },
  ): Promise<void> {
    return saveReadersImpl(path, data);
  }

  /** See {@link DocumentApi.deleteReaders}. */
  @CallSecurity(DocumentApiCallers)
  public async deleteReaders(path: string): Promise<boolean> {
    return deleteReadersImpl(path);
  }

  /** See {@link DocumentApi.catalogueFor}. */
  @CallSecurity(DocumentApiCallers)
  public catalogueFor(kind: string): ServesDocuments | null {
    return catalogueForImpl(kind);
  }

  /** See {@link DocumentApi.listOfKind}. */
  @CallSecurity(DocumentApiCallers)
  public async listOfKind(kind: string): Promise<StoredDocument[]> {
    // ⭐ A secret kind is never listed (P23): its documents are read by
    // their exact path, or by the one transport that keeps them.
    if (kindNamed(kind)?.isSecret() === true) return [];
    return onlyReadable(await listOfKindImpl(kind));
  }

  /** See {@link DocumentApi.shippedOfKind}. */
  @CallSecurity(DocumentApiCallers)
  public async shippedOfKind(kind: string, at?: string): Promise<StoredDocument[]> {
    if (kindNamed(kind)?.isSecret() === true) return [];
    // A pack's rows carry the installer's `sourcePack` stamp; nothing else does.
    const shipped = await StoredDocument.find<StoredDocument>({
      kind,
      ...(at !== undefined ? { path: barePath(at) } : {}),
      sourcePack: { $exists: true, $nin: [null] },
    });
    return onlyReadable(shipped);
  }

  /** See {@link DocumentApi.findByKey}. */
  @CallSecurity(DocumentApiCallers)
  public async findByKey(
    kind: string,
    key: string,
    q: DocumentKeyQuery = {},
  ): Promise<StoredDocument[]> {
    // ⭐ A secret kind is never found by its card from outside (P23).
    if (kindNamed(kind)?.isSecret() === true) return [];
    // ⭐ Asked of one branch, it answers as `list` does: a branch whoever is
    // acting may not read refuses, never an empty answer.
    if (q.prefix !== undefined) await requireReadable(q.prefix);
    return onlyReadable(await findByKeyImpl(kind, key, q));
  }

  /**
   * See {@link DocumentApi.saveRelease}. ⚠⚠ This is the ownership bypass.
   * The narrowing that matters lives on the **Api static** — every logic
   * method's caller is its own face, so a policy here would name
   * `DocumentApi` and narrow nothing.
   */
  @CallSecurity(DocumentApiCallers)
  public async saveRelease(
    publisher: Stuff & Publisher,
    path: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    return saveReleaseImpl(publisher, path, data);
  }

  /** See {@link DocumentApi.saveCalendar}. Rails in `saveCalendarImpl`. */
  @CallSecurity(DocumentApiCallers)
  public async saveCalendar(
    publisher: Stuff & Publisher,
    data: { entries: CalendarEntryStored[] },
  ): Promise<void> {
    return saveCalendarImpl(publisher, data);
  }

  /**
   * See {@link DocumentApi.saveToRegister}. ⚠⚠ One of the three
   * ownership bypasses (`saveRelease`, `saveAsBusiness`, this), and the
   * narrowing lives on the **Api static** for `saveRelease`'s reason
   * exactly.
   */
  /** See {@link DocumentApi.enactLaw}. */
  @CallSecurity(DocumentApiCallers)
  public async enactLaw(billPath: string, kind: string): Promise<string> {
    return enactLawImpl(billPath, kind);
  }

  /** See {@link DocumentApi.fileKept}. Rails in `fileKeptImpl`. */
  @CallSecurity(DocumentApiCallers)
  public async fileKept(
    kind: string,
    parentPath: string,
    data: Record<string, unknown>,
    where: KeptWhere,
  ): Promise<{ path: string; n: number | null }> {
    return fileKeptImpl(kind, parentPath, data, where);
  }

  /** See {@link DocumentApi.keptTurns}. */
  @CallSecurity(DocumentApiCallers)
  public keptTurns(kind: string): SerialQueue {
    keptKind('keptTurns', kind);
    return StoredDocument.keeperTurns;
  }

  /** See {@link DocumentApi.readKept}. */
  @CallSecurity(DocumentApiCallers)
  public async readKept(kind: string, path: string): Promise<StoredDocument | null> {
    return readKeptImpl(kind, path);
  }

  /** See {@link DocumentApi.deleteKept}. */
  @CallSecurity(DocumentApiCallers)
  public async deleteKept(kind: string, path: string): Promise<boolean> {
    return deleteKeptImpl(kind, path);
  }

  /** See {@link DocumentApi.listKept}. */
  @CallSecurity(DocumentApiCallers)
  public async listKept(kind: string, parentPath: string): Promise<StoredDocument[]> {
    return listKeptImpl(kind, parentPath);
  }

  /** See {@link DocumentApi.findKept}. */
  @CallSecurity(DocumentApiCallers)
  public async findKept(kind: string, key: string, q: DocumentKeyQuery): Promise<StoredDocument[]> {
    return findKeptImpl(kind, key, q);
  }

  /** See {@link DocumentApi.saveSubjectFor}. */
  @CallSecurity(DocumentApiCallers)
  public async saveSubjectFor(path: string, data: Record<string, unknown>): Promise<void> {
    return saveSubjectForImpl(path, data);
  }

  @CallSecurity(DocumentApiCallers)
  public async saveToRegister(
    register: Stuff & Registrar,
    path: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    return saveToRegisterImpl(register, path, data);
  }

  /**
   * See {@link DocumentApi.saveAsBusiness}. ⚠⚠ One of the three
   * ownership bypasses; its own three rails are in `saveAsBusinessImpl`.
   */
  @CallSecurity(DocumentApiCallers)
  public async saveAsBusiness(
    business: Stuff & Business,
    path: string,
    kind: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    return saveAsBusinessImpl(business, path, kind, data);
  }

  /** See {@link DocumentApi.saveMap}. Rails in `saveMapImpl`. */
  @CallSecurity(DocumentApiCallers)
  public async saveMap(
    ownerKey: string,
    localityAddress: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    return saveMapImpl(ownerKey, localityAddress, data);
  }

  /** See {@link DocumentApi.readMaps}. */
  @CallSecurity(DocumentApiCallers)
  public async readMaps(
    ownerKey: string,
    localityPrefix: string,
  ): Promise<Array<{ path: string; data: Record<string, unknown> }>> {
    return readMapsImpl(ownerKey, localityPrefix);
  }

  /** See {@link DocumentApi.saveStreamToken}. Rails in `saveStreamTokenImpl`. */
  @CallSecurity(DocumentApiCallers)
  public async saveStreamToken(
    hash: string,
    record: { playerId: string; scope: string; issuedAt: number },
  ): Promise<void> {
    return saveStreamTokenImpl(hash, record);
  }

  /** See {@link DocumentApi.fileIllustration}. Rails in `fileIllustrationImpl`. */
  @CallSecurity(DocumentApiCallers)
  public async fileIllustration(id: string, data: Record<string, unknown>): Promise<void> {
    return fileIllustrationImpl(id, data);
  }

  /** See {@link DocumentApi.fileAccessToken}. Rails in `fileAccessTokenImpl`. */
  @CallSecurity(DocumentApiCallers)
  public async fileAccessToken(hash: string, record: AccessTokenFiling): Promise<void> {
    return fileAccessTokenImpl(hash, record);
  }

  /**
   * See {@link DocumentApi.stampAccessToken}. ⭐ Stamps on one token run one
   * at a time, each after the last has settled: a stamp reads the whole
   * record and writes it back, so two at once could each write over the
   * other's field — a `last used` landing after a revoke would un-revoke.
   */
  @CallSecurity(DocumentApiCallers)
  public async stampAccessToken(hash: string, stamp: AccessTokenStamp): Promise<boolean> {
    return stampAccessTokenImpl(hash, stamp);
  }

  /** See {@link DocumentApi.accessTokenAt}. */
  @CallSecurity(DocumentApiCallers)
  public async accessTokenAt(hash: string): Promise<StoredDocument | null> {
    return accessTokenAtImpl(hash);
  }

  /** See {@link DocumentApi.accessTokensOf}. */
  @CallSecurity(DocumentApiCallers)
  public async accessTokensOf(playerId: string): Promise<StoredDocument[]> {
    return accessTokensOfImpl(playerId);
  }

  /** See {@link DocumentApi.deleteStreamToken}. */
  @CallSecurity(DocumentApiCallers)
  public async deleteStreamToken(hash: string): Promise<boolean> {
    return deleteStreamTokenImpl(hash);
  }

  /** See {@link DocumentApi.saveProgram}. Rails in `saveProgramImpl`. */
  @CallSecurity(DocumentApiCallers)
  public async saveProgram(
    name: string,
    data: ProgramData,
    mode: 'create' | 'update',
  ): Promise<'saved' | 'taken' | 'missing'> {
    return saveProgramImpl(name, data, mode);
  }

  /** See {@link DocumentApi.saveStreamRecord}. Rails in `saveStreamRecordImpl`. */
  @CallSecurity(DocumentApiCallers)
  public async saveStreamRecord(
    kind: 'broadcast-log' | 'stream-arrival',
    key: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    return saveStreamRecordImpl(kind, key, data);
  }

  /** See {@link DocumentApi.saveBerth}. Rails in `saveBerthImpl`. */
  @CallSecurity(DocumentApiCallers)
  public async saveBerth(ship: Stuff & Berthed, landingPath: string): Promise<void> {
    return saveBerthImpl(ship, landingPath);
  }

  /** See {@link DocumentApi.berthRollOf}. */
  @CallSecurity(DocumentApiCallers)
  public async berthRollOf(landingPath: string): Promise<string[]> {
    return berthRollOfImpl(landingPath);
  }

  /** See {@link DocumentApi.saveInstrument}. Rails in `saveInstrumentImpl`. */
  @CallSecurity(DocumentApiCallers)
  public async saveInstrument(
    partyKey: string,
    path: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    return saveInstrumentImpl(partyKey, path, data);
  }

  /** See {@link DocumentApi.pagesOf}. */
  @CallSecurity(DocumentApiCallers)
  public async pagesOf(path: string): Promise<DocumentPages | null> {
    await readGated(path);
    return pagesOfImpl(path);
  }

  /** See {@link DocumentApi.diffOf}. */
  @CallSecurity(DocumentApiCallers)
  public async diffOf(path: string | null, kind: string, data: Record<string, unknown>): Promise<DocumentDiff> {
    return diffOfImpl(path, kind, data);
  }

  /** See {@link DocumentApi.callUp}. */
  @CallSecurity(DocumentApiCallers)
  public async callUp(reader: Stuff, word: string): Promise<{ path: string; title: string } | null> {
    // who is acting must be who is named (call-security pass D5)
    AccessApi.requireActor(reader);
    return callUpImpl(reader, word);
  }

  /** See {@link DocumentApi.printText}. */
  @CallSecurity(DocumentApiCallers)
  public async printText(path: string, book: Stuff): Promise<string | null> {
    return printTextImpl(path, book);
  }

  /** See {@link DocumentApi.freezeEdition}. Rails in `freezeEditionImpl`. */
  @CallSecurity(DocumentApiCallers)
  public async freezeEdition(req: EditionRequest): Promise<string> {
    return freezeEditionImpl(req);
  }

  /** See {@link DocumentApi.save}. */
  @CallSecurity(DocumentApiCallers)
  public async save(
    path: string,
    kind: string,
    data: Record<string, unknown>,
    expected?: string,
  ): Promise<string> {
    agentGate(path);
    return saveImpl(path, kind, data, expected);
  }

  /** See {@link DocumentApi.delete}. */
  @CallSecurity(DocumentApiCallers)
  public async delete(path: string): Promise<boolean> {
    agentGate(path);
    return deleteImpl(path);
  }
}
