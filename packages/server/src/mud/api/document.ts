/**
 * DocumentApi — the read / save / list surface for the **path-addressed
 * document store**: the generic, owner-claimed tree of arbitrary JSON the
 * runtime hands a user to fill (the slate's source / template / **document**
 * triad).
 *
 * Thin, security-gated forwarding shell: the logic lives in the
 * hot-reloadable {@link DocumentLogic} singleton at `/platform/idea/api/document`,
 * reached synchronously via `StuffApi.singletonSync`. `dest
 * /platform/idea/api/document` reloads it.
 *
 * The store is **kind-agnostic** — it persists `{ path, owner, kind, data }`
 * and never inspects `data`; each `kind`'s consumer (e.g. the scripting
 * engine for `kind: 'msh'`) owns the meaning + any go-live behavior. The
 * owner is **always derived from `ExecutionContextApi`** (the in-world
 * command-frame giver or a transport's `tagActingAuthor` stamp), never a
 * parameter (memory: gated-api-actor-from-context); an owner owns their own
 * `/home/<self>/` branch.
 *
 * Distinct from the persistence `Document` base class it shares a word
 * with: a `Document` is *how* a row is saved; a `StoredDocument` is the
 * *owned-JSON-in-the-tree* concept this Api stores.
 */

import type {
  DocumentKeyQuery,
  StoredDocument,
} from "../lib/document/StoredDocument";
import type { Publisher } from "../lib/press/Publisher";
import type { CalendarEntryStored } from "../lib/calendar/CalendarEntry";
import type { Business } from "../platform/idea/Business";
import type { Stuff } from "../lib/stuff/Stuff";
import { StuffApi } from "./stuff";
import { HotReloadApi } from "./hot-reload";
import { DocumentLogic, type AccessTokenFiling, type AccessTokenStamp } from "../platform/idea/api/DocumentLogic";
import { fileURLToPath } from "url";
import { CallSecurity } from "../lib/security/decorators";
import { Mixins } from '../lib/mixin';
import type { Registrar } from '../lib/document/Registrar';
import type { DocumentDiff, DocumentPages, EditionRequest } from '../lib/document/Edition';
import type { Berthed } from '../platform/idea/BerthExit';
import type { ReadersChange } from './access';
import { SecurityPolicies } from "../lib/security/SecurityPolicies";
import { SecurityApi } from './security';
import type { ServesDocuments, ShippedBeside } from '../lib/document/DocumentCatalogue';
import type { ProgramData } from '../lib/livestream/Program';
import type { ApiNeed } from './security';
import DocumentKindCatalogue from '../platform/idea/catalogue/DocumentKindCatalogue';
import type { DocumentKind } from '../lib/document/DocumentKind';
import type { Display } from '../lib/display/Display';
import type { SerialQueue } from '../lib/SerialQueue';
import { ExecutionContextApi } from './execution-context';
import { PlayerApi } from './player';
import { MixinApi } from './mixin';

/** The installer — the one caller of the meaning check outside the store. */
const INSTALLER_CALLERS = SecurityPolicies.FromModule('/platform/idea/api/PackLogic#PackLogic');

/**
 * The path match's one caller: the CMS search (cms D2, W2b). The gate is
 * on the static — every logic method's caller is its own Api face.
 */
/** The shell's `cd`, which asks whether one path is a folder. */
const CD_CALLERS = SecurityPolicies.FromModule('/platform/idea/cmd/shell/CdController');

const CMS_SEARCH_CALLERS = SecurityPolicies.FromModule('/platform/idea/api/CmsLogic#CmsLogic');

/** Where the kind catalogue stands. */
const KIND_CATALOGUE = '/platform/idea/catalogue/DocumentKindCatalogue';

/**
 * ⚠⚠ **The release write transport's whole blast radius.** The transport
 * stamps an owner the ordinary `save` gate would never admit, so the set
 * of modules that may reach it is the entire safety argument — and it is
 * one module. If this widens, the document-store ownership story is
 * broken, not just for releases.
 *
 * The gate lives on the Api **static** rather than on the logic method:
 * every logic method's caller is its own Api face, so a policy there
 * would name `DocumentApi` and narrow nothing. (The `CompactApi.assignOffice`
 * → `OfficeController` precedent.)
 */
const RELEASE_TRANSPORT_CALLERS = SecurityPolicies.FromModule(
  "/platform/idea/api/PressLogic#PressLogic",
);

/**
 * ⚠⚠ The register transport's gate — **the register itself, writing its
 * own book, and nothing else.**
 *
 * A register's security property is that a subject can FILE against it
 * and cannot REWRITE what it says: *you file; you do not hold the pen.*
 * `save`'s ordinary gate admits the branch owner, which for a herdbook is
 * the trade — so a keeper drafting a head out could not write, and
 * granting them the branch would hand them the pen.
 *
 * ⭐ This used to be `FromTemplate('/trade/ranching/idea/HerdRegistry')`,
 * with the ranching branch and its owner as kernel constants beside it.
 * That is a pack's namespace hardcoded in the engine — the thing the pack
 * system exists to prevent — and it did not survive the second register.
 * The contract is now **relational and nameless**: the caller must be a
 * `Registrar`, and it must be the register it is writing for.
 *
 * ⚠ Declaring yourself a registrar buys nothing on its own: the impl
 * refuses any branch the register does not itself live under. See
 * {@link Registrar}.
 */
/**
 * The instrument transport's one caller: the contract logic — the one
 * writer of `contracts`, and so the only thing that knows a claim exists
 * to paper (economic bootstrap D10).
 */
const INSTRUMENT_TRANSPORT_CALLERS = SecurityPolicies.FromModule(
  "/platform/idea/api/ContractLogic#ContractLogic",
);

/**
 * ⚠⚠ **The map transport — the fifth ownership bypass**, and it exists
 * for a reason the other four do not share: **the writer runs inside a
 * FORCED frame**.
 *
 * A map is written when a player perceives a place, and arrival
 * auto-senses via `self.forceCommand('sense')`.
 * `ExecutionContextApi.getActingAuthor()` returns **null** when any
 * frame in the chain is forced — so the ordinary context gate would
 * reach `canAtPath(null, …)` and fail closed, every time, for the one
 * write that matters most. The owner therefore has to be DERIVED from
 * the viewer key the caller already holds, exactly as `saveInstrument`
 * derives it from a party key.
 *
 * Its rails, all structural: no caller-supplied owner, the path is
 * pinned under that player's own `/home/<key>/map/`, the `kind` is
 * pinned to `map`, and it is gated to one calling module — the
 * navigation logic, which owns the perception seams and is the only
 * thing that knows what somebody just saw.
 */
const MAP_TRANSPORT_CALLERS = SecurityPolicies.FromModule(
  "/platform/idea/api/NavigationLogic#NavigationLogic",
);

/**
 * ⚠⚠ **The stream-token transport's gate** — the token registry
 * (`StreamLogic`) and nothing else (broadcast-ready D4). A token record
 * names the player a broadcast or control socket acts for; whoever can
 * write one can open anybody's feed.
 */
const STREAM_TOKEN_TRANSPORT_CALLERS = SecurityPolicies.FromModule(
  "/platform/idea/api/StreamLogic#StreamLogic",
);

/**
 * ⚠⚠ **The access-token transport's gate** — the access-token logic and
 * nothing else (the MCP build, D1). A token record names the character an
 * agent acts as; whoever can file one can act as anybody.
 */
const ACCESS_TOKEN_TRANSPORT_CALLERS = SecurityPolicies.FromModule(
  "/platform/idea/api/AccessTokenLogic#AccessTokenLogic",
);

/**
 * ⚠⚠ **The illustration transport's gate** — the illustration logic and
 * nothing else (images plan, P23). What hangs on a subject is what this
 * door filed; whoever can file one can hang any picture on anything.
 */
const ILLUSTRATION_TRANSPORT_CALLERS = SecurityPolicies.FromModule(
  "/platform/idea/api/IllustrationLogic#IllustrationLogic",
);

/**
 * ⚠⚠ **The berth transport — the ship herself, writing her own line, and
 * nothing else**. A landing's roll of the ships lying
 * at it is the landing's, but each line on it is one ship's word about
 * herself — so the caller must be a voyaging craft and the craft it is
 * writing for (`saveToRegister`'s relational shape). It takes no flag:
 * whether she lies there is READ off her, so even she cannot write a
 * false line.
 */
const BERTH_TRANSPORT_CALLERS = SecurityPolicies.AllOf(
  SecurityPolicies.FromModule("/platform/idea/Ship", { includeSubclasses: true }),
  SecurityPolicies.SelfSubject(0),
);

/**
 * ⚠⚠ **The readers transport's gate — the access registry, and nothing
 * else** (privacy-holes D2). A readers setting decides who may read a
 * branch; whoever can file one can open anybody's home. The registry is
 * where the decision of who may set lives (`AccessApi.setReaders`).
 */
const READERS_TRANSPORT_CALLERS = SecurityPolicies.FromModule('/platform/idea/registry/AccessRegistry');

/**
 * ⭐ The subject logic alone writes a subject with no titleholder acting
 * (floor D22–D24): a subject the code that keeps it makes (a party's chat, a
 * committee's channel, a bill's), and a reader's fork under a subject whose
 * children are anyone's.
 */
const SUBJECT_WRITE_CALLERS = SecurityPolicies.FromModule('/platform/idea/api/SubjectLogic#SubjectLogic');

/** The legislature alone enacts a bill (floor S12, D8). */
const ENACTMENT_CALLERS = SecurityPolicies.FromModule('/platform/idea/api/FloorLogic#FloorLogic');

/**
 * ⭐⭐ **Who keeps each kept kind** (paths D3) — closed: each `filed: kept`
 * kind names the ONE engine module that files and reads it. The engine's
 * keepers of record kinds (code that ships with its logic), never things
 * the world creates: a second court, guild or board adds no entry.
 */
const KEPT_KEEPERS: Readonly<Record<string, string>> = {
  bill: '/platform/idea/api/FloorLogic#FloorLogic',
  election: '/platform/idea/api/FloorLogic#FloorLogic',
  delegation: '/platform/idea/api/FloorLogic#FloorLogic',
  hire: '/platform/idea/api/EmploymentLogic#EmploymentLogic',
  case: '/platform/idea/api/CourtLogic#CourtLogic',
  vote: '/platform/idea/api/VoteLogic#VoteLogic',
  group: '/platform/idea/api/GroupLogic#GroupLogic',
  gig: '/platform/idea/api/ContractLogic#ContractLogic',
  'local-law': '/platform/idea/api/AppLogic#AppLogic',
  // ⭐ A person's inbox and drafts, under their home (forums D13, D14).
  notice: '/platform/idea/api/SocialLogic#SocialLogic',
  // ⭐ How far an account has read of the sign-in screen (the inbox build, D4).
  'news-mark': '/platform/idea/api/SocialLogic#SocialLogic',
  draft: '/platform/idea/api/SubjectLogic#SubjectLogic',
  // ⭐ Who follows a subject, kept under the follower's home (forums audit fix wave).
  follow: '/platform/idea/api/SubjectLogic#SubjectLogic',
};

/**
 * The kept doors' gate: the caller is the keeper of the kind it names
 * (every kept static takes the kind first). Checked at the Api face, where
 * the calling module is known — inside the logic every caller is this Api.
 */
const KEPT_CALLERS = SecurityPolicies.AnyOf(
  ...Object.entries(KEPT_KEEPERS).map(([kind, keeper]) =>
    SecurityPolicies.AllOf(
      SecurityPolicies.FromModule(keeper),
      SecurityPolicies.Custom((_caller, _target, _method, args) => args?.[0] === kind, `KeptKind(${kind})`),
    ),
  ),
);

/**
 * A screen reading what it shows — the display itself, for itself
 * (`saveBerth`'s relational shape): the reader is the person who showed it,
 * fixed at `show`, so another's code cannot make a screen read for it.
 */
const SHOWN_ON_CALLERS = SecurityPolicies.AllOf(
  SecurityPolicies.FromMixin(Mixins.Display),
  SecurityPolicies.SelfSubject(0),
);

// ⚠ The marker, deliberately: registrars are six rows' classes across five
// packs (kernel code may not name a pack class), and the self-subject bounds
// it — a register files only under itself (controllers-are-io D25).
const REGISTER_TRANSPORT_CALLERS = SecurityPolicies.AllOf(
  SecurityPolicies.FromMixin(Mixins.Registrar),
  SecurityPolicies.SelfSubject(0),
);

const LOGIC_PATH = "/platform/idea/api/document";
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL("../platform/idea/api/DocumentLogic", import.meta.url),
);

/** Resolve the HMR-able DocumentLogic singleton (sync). */
function logic(): DocumentLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        "DocumentLogic",
      ) as typeof DocumentLogic | null) ?? DocumentLogic)(),
  );
}

export class DocumentApi {
  /**
   * ⭐ The kind declarations stand at boot: every write and every paper read
   * asks its kind synchronously (the kernel's own citation — one
   * `listOfKind('kind')`, never a boot-list entry).
   */
  static readonly needs: readonly ApiNeed[] = [() => DocumentApi.kinds().ensureAll()];

  /**
   * ⭐ The kinds — every document kind's declaration (`<root>/kinds/<kind>`),
   * served by {@link DocumentKindCatalogue}: `byName(kind)` for the
   * declared {@link DocumentKind}, `declared()` for the roster.
   */
  static kinds(): DocumentKindCatalogue {
    return StuffApi.singletonSync(KIND_CATALOGUE, () => new DocumentKindCatalogue());
  }

  /**
   * ⭐ Check a document's MEANING with the service its kind's declaration
   * names (`catalogued.by` → `parse`) — the installer's check before any
   * write, the same the store's write funnel makes at every save. Throws
   * the service's error. ⚠ The installer's door only: `beside` is what it is
   * installing with it.
   */
  @CallSecurity(INSTALLER_CALLERS)
  static checkMeaning(kind: DocumentKind, data: Record<string, unknown>, path: string, beside?: ShippedBeside): Promise<void> {
    return logic().checkMeaning(kind, data, path, beside);
  }

  /**
   * ⭐ May `actor` write a document at `path`? The ORDINARY save's gate,
   * asked without writing: a person's own `/home/<self>/` branch, else the
   * title over the path. A transport that writes on an owner's behalf (a
   * program's title, stream arrival D11) asks this for the owner's pen, so
   * there is one rule for whose pen it is. `actor` must be who is acting.
   */
  static mayWrite(actor: Stuff | null, path: string): Promise<boolean> {
    return logic().mayWrite(actor, path);
  }

  /**
   * The stored document at `path`, or null. Callers read its getters.
   * ⭐ Gated (privacy-holes D3): a path whoever is acting may not read
   * throws `Refusal('document-read-denied')` — whether or not a document is
   * there. A catalogued kind and an edition read by its exact path are
   * served whatever their branch's readers — a catalogued kind that states
   * `readers: path` (a text) is not.
   */
  static read(path: string): Promise<StoredDocument | null> {
    return logic().read(path);
  }

  /**
   * Every document at or under `prefix` (the CMS tree's listing input) — a
   * range over the unique path index. ⭐ Gated (D3): a prefix whoever is
   * acting may not read refuses; otherwise only what they may read.
   */
  static list(prefix: string): Promise<StoredDocument[]> {
    return logic().list(prefix);
  }

  /**
   * Every document at or under `prefix` whose path holds `needle`, case
   * ignored — the CMS search's documents arm (cms D2, W2b). The match runs
   * in the store; the read gate is `list`'s, applied to the matches only:
   * a prefix whoever is acting may not read refuses, and only what they
   * may read is answered.
   */
  @CallSecurity(CMS_SEARCH_CALLERS)
  static listMatching(prefix: string, needle: string): Promise<StoredDocument[]> {
    return logic().listMatching(prefix, needle);
  }

  /**
   * The documents directly in `folder` that whoever is acting may read —
   * {@link list} of one level, with nothing beneath it loaded. Refused when
   * `folder` itself is.
   */
  @CallSecurity(CMS_SEARCH_CALLERS)
  static documentsIn(folder: string): Promise<StoredDocument[]> {
    return logic().documentsIn(folder);
  }

  /**
   * ⭐ The immediate child folders under `prefix` that hold a document, as
   * full paths (privacy-holes N5) — folder names are never private, so a
   * listing names every folder while its contents follow its readers.
   * Refused only when `prefix` itself is. A skip-scan over the path index;
   * `limit` stops it at the first few (`1` asks whether there is any).
   */
  static foldersUnder(prefix: string, opts?: { limit?: number }): Promise<string[]> {
    return logic().foldersUnder(prefix, opts);
  }

  /**
   * ⭐ Is `path` a folder — would {@link foldersUnder} of the folder above
   * name it? One indexed read. Refused only when the folder above is.
   */
  @CallSecurity(CD_CALLERS)
  static isFolder(path: string): Promise<boolean> {
    return logic().isFolder(path);
  }

  /**
   * ⭐ What `display` shows of the document it was told to show, read for
   * the person who SHOWED it (privacy-holes D5): public, their own home, or
   * — when they are in the world — anything they may read. `null` when it
   * shows nothing: no document source, no document, or one its shower may
   * not read. Only a screen asks, for itself.
   */
  @CallSecurity(SHOWN_ON_CALLERS)
  static async shownOn(
    display: Stuff & Display,
  ): Promise<{ doc: StoredDocument; pages: DocumentPages | null } | null> {
    if (!MixinApi.isDisplay(display)) throw new TypeError('DocumentApi.shownOn: that is not a screen');
    const source = display.getShowing();
    if (source === null || source.kind !== 'document') return null;
    const by = display.getShownBy();
    const body =
      by !== null && PlayerApi.isAvatarIdentityPath(by)
        ? (PlayerApi.findAvatarByPlayerId(by.split('/').filter(Boolean).pop() ?? '') ?? null)
        : null;
    // The reader is the shower, fixed at `show`: in the world, the read runs
    // as them; absent, as no one (public, or their own home).
    return ExecutionContextApi.runRoot(
      DocumentApi,
      'document.shownOn',
      () => logic().shownOn(source.path, by),
      { acting: body !== null ? { actor: body } : { boundary: 'screen' } },
    );
  }

  /**
   * ⭐ The catalogue that SERVES `kind` — the one place its documents are
   * looked up (`joint` → `CraftingApi.joints()`, `placement` →
   * `ContainmentApi.placements()`, …), or `null` for a kind read by path
   * alone. An edit's go-live (the installer, a CMS save) forgets the
   * edited paths through it.
   */
  static catalogueFor(kind: string): ServesDocuments | null {
    return logic().catalogueFor(kind);
  }

  /**
   * Every document of `kind` — e.g. every release, for a warm rebuild. A
   * `secret` kind answers nothing: its documents are read by exact path.
   */
  static listOfKind(kind: string): Promise<StoredDocument[]> {
    return logic().listOfKind(kind);
  }

  /**
   * Every document of `kind` a pack SHIPPED — never one a person saved or
   * the engine filed. For a kind that is pack content only (a pen): a
   * document of it saved under somebody's home is not one.
   * With `at`, only the one at that path: one read, for a row asked by name.
   */
  static shippedOfKind(kind: string, at?: string): Promise<StoredDocument[]> {
    return logic().shippedOfKind(kind, at);
  }

  /**
   * ⭐ Documents of `kind` found by one key of their **catalogue card** —
   * the keys a kind declares, derived from each document's own data
   * (the kind's declaration — `DocumentKind.cardOf`). `q.eq` for equality, `q.min`/`q.max` for an
   * inclusive range, `q.order` to read in the key's order (the index serves
   * it), `q.prefix` to stay under one path, `q.limit` to cap. Not a second
   * identity: the path is the only name a document has; this is how it is
   * FOUND otherwise (`findByKey('release', 'date', {order: 'desc',
   * limit: 30})` — the press, newest first). A `secret` kind answers
   * nothing (its own transport reads its card).
   */
  static findByKey(
    kind: string,
    key: string,
    q: DocumentKeyQuery = {},
  ): Promise<StoredDocument[]> {
    return logic().findByKey(kind, key, q);
  }

  /**
   * ⚠⚠ **The release write transport — an ownership bypass by
   * construction.** Writes a `kind: 'release'` document **owned by its
   * publisher organization** rather than by the acting author.
   *
   * It exists because {@link DocumentApi.save} gates on self-home /
   * covering zone / slice-walk, which admits the *parcel owner* — not the
   * comms director, and making every comms director a landowner is
   * obviously wrong. Same shape as `PersistableApi` routing capture as the
   * owning principal.
   *
   * Its narrowness is the whole safety argument, and every clause of it
   * is load-bearing: it is **gated to one calling module** (`PressLogic`),
   * takes **no caller-supplied owner** (it takes the publisher it was
   * handed and derives the owner), **refuses a path outside that
   * publisher's own feed branch**, and **pins the `kind`** so it cannot
   * write anything else. The authorization that the caller may publish as
   * this publisher (`mayPublishAs`) sits in front of it.
   */
  @CallSecurity(RELEASE_TRANSPORT_CALLERS)
  static saveRelease(
    publisher: Stuff & Publisher,
    path: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    return logic().saveRelease(publisher, path, data);
  }

  /**
   * ⚠⚠ Write a publishing organization's **calendar** — the `calendar`
   * document at `<publisher>/calendar`, owned by the publisher
   * (front-page-sources W8 C1a). `saveRelease`'s sibling and narrow the
   * same way: gated to `PressLogic` alone (which asks `allowsPublishingBy`
   * first), no caller-supplied owner or path, the kind pinned.
   */
  @CallSecurity(RELEASE_TRANSPORT_CALLERS)
  static saveCalendar(
    publisher: Stuff & Publisher,
    data: { entries: CalendarEntryStored[] },
  ): Promise<void> {
    return logic().saveCalendar(publisher, data);
  }

  /**
   * ⚠⚠ **Enact a bill** (floor S12, D8) — the `enactment` write: the
   * enacted version's frozen text, written to the law the bill names, in
   * force, its `version` the next and its `enactment` naming the legislature
   * and the bill. Gated to `FloorLogic`, which calls it only for a bill it
   * has just filed as enacted; the write refuses a bill whose record does
   * not say so, and a target that holds another kind than `kind`. Returns
   * the law's path. *Why not `save`:* nobody holds the pen at a law — only
   * the enactment process writes one.
   */
  @CallSecurity(ENACTMENT_CALLERS)
  static enactLaw(billPath: string, kind: string): Promise<string> {
    return logic().enactLaw(billPath, kind);
  }

  /**
   * ⚠⚠ **File a kept record** (paths S3, D3) — a record its keeper keeps
   * under its owner's path: a body's bill or election, an organization's
   * hire. The kind must be declared `filed: kept`, and ONLY that kind's
   * keeper module may call ({@link KEPT_KEEPERS}). The path is DERIVED,
   * never passed: `<parent>/<folder>[/<house>]/<n>` for a numbered record
   * (`folder` defaults to `<kind>s`, `house` a sub-folder), or
   * `<parent>/<leaf>` for a named one. `n: 'next'` takes the next number
   * under the folder from the one sequencer — inside the folder's turn, so
   * two filings in one moment never share a number; a number files the
   * record again there. A numbered record carries its number as `n`. The
   * owner stamped is the title holder of `parentPath`; the kind's `ledger`
   * refuses any change but growth; the plain `save` refuses the kind.
   * Answers the path and the number (null for a named record).
   */
  @CallSecurity(KEPT_CALLERS)
  static fileKept(
    kind: string,
    parentPath: string,
    data: Record<string, unknown>,
    where: {
      folder?: string;
      n?: 'next' | number;
      leaf?: string;
      house?: string;
      /** The record's readers, set in the filing's turn before it is written — never a second step. */
      readers?: ReadersChange;
    },
  ): Promise<{ path: string; n: number | null }> {
    return logic().fileKept(kind, parentPath, data, where);
  }

  /**
   * ⚠ **Read a kept record as its keeper** (paths S3) — the record of
   * `kind` at `path`, whoever is reading; null when there is none or the
   * path holds another kind. Not `read`: `read` asks the viewer's readers,
   * this asks nothing and admits only the kind's keeper, who projects what
   * the viewer may see.
   */
  @CallSecurity(KEPT_CALLERS)
  static readKept(kind: string, path: string): Promise<StoredDocument | null> {
    return logic().readKept(kind, path);
  }

  /**
   * ⚠⚠ **Delete a kept record as its keeper** (paths S3) — the record of
   * `kind` at `path`; false when there is none or the path holds another
   * kind. The plain {@link delete} refuses a kept kind (`document-kept`), so
   * a hire, a bill or a group goes only when its keeper strikes it — never
   * because somebody holds the pen at the path.
   */
  @CallSecurity(KEPT_CALLERS)
  static deleteKept(kind: string, path: string): Promise<boolean> {
    return logic().deleteKept(kind, path);
  }

  /**
   * ⭐ **The turns `kind`'s keeper takes at a path it keeps several records
   * under** — `keptTurns('draft').run('/home/ada', …)`: one change at a time under that
   * path, where one change is more than one record (a draft filed and the
   * folder pruned; a gig's row re-read and its paper re-filed). The store
   * holds the line, so a reloaded keeper never starts a second one. It is
   * outside the line a filing takes, so a keeper may file at the very path
   * whose turn it holds. ⚠ The kind is not in the key: two keepers who meet at
   * one path wait on each other. A turn never takes itself again.
   */
  @CallSecurity(KEPT_CALLERS)
  static keptTurns(kind: string): SerialQueue {
    return logic().keptTurns(kind);
  }

  /** ⚠ **Every kept record of `kind` under `parentPath`**, as its keeper reads them (see {@link readKept}). */
  @CallSecurity(KEPT_CALLERS)
  static listKept(kind: string, parentPath: string): Promise<StoredDocument[]> {
    return logic().listKept(kind, parentPath);
  }

  /** ⚠ **The kept records of `kind` found by one card key** (`findByKey`'s query), as their keeper reads them. */
  @CallSecurity(KEPT_CALLERS)
  static findKept(kind: string, key: string, q: DocumentKeyQuery): Promise<StoredDocument[]> {
    return logic().findKept(kind, key, q);
  }

  /**
   * ⚠⚠ **Write a subject document with no titleholder acting** (floor S20's
   * write half) — the plain write, find-or-create through the one funnel,
   * pinned to the `subject` kind. Gated to `SubjectLogic`, which calls it
   * only for a subject an institution's code makes (a party's chat, a
   * committee's channel, a bill's subject), the close of one, and a fork by
   * a reader whose parent lets anyone open children. *Why not `save`:* the
   * writer does not hold the pen at the path — that is the point.
   */
  @CallSecurity(SUBJECT_WRITE_CALLERS)
  static saveSubjectFor(path: string, data: Record<string, unknown>): Promise<void> {
    return logic().saveSubjectFor(path, data);
  }

  /**
   * File or update a document in a **register** — a book a society keeps
   * about somebody else (`Registrar`).
   *
   * ⚠⚠ **An ownership bypass, and narrow by CONSTRUCTION rather than by
   * allowlist.** It takes no owner and no kind: both are declared by the
   * register, the path must lie in the register's own branch, and the
   * register may only administer a branch it itself lives under. So it
   * cannot write anything a register was not already entitled to write,
   * and the kernel never learns which registers exist.
   *
   * ⭐ Why registers exist at all: a record about you must live on
   * somebody else's branch, or its subject can rewrite it — and a
   * herdbook is a **sales document**, which makes a self-kept one the
   * lemons fraud with the engine supplying the pen. Real herdbooks have
   * been kept by breed societies rather than by the men selling the bulls
   * since 1822, for exactly this reason.
   */
  @CallSecurity(REGISTER_TRANSPORT_CALLERS)
  static saveToRegister(
    register: Stuff & Registrar,
    path: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    return logic().saveToRegister(register, path, data);
  }

  /**
   * ⭐ Bring `ship`'s line on `landingPath`'s berth roll up to the truth:
   * her durable handle is on it iff she is made fast there now
   * (`getBerth() === landingPath`), struck off it otherwise. The roll is
   * one document per landing at `/platform/berths<landing path>`, kind
   * `berth-roll`, owned by the landing.
   *
   * ⚠⚠ An ownership bypass, narrow by construction: only the ship may
   * call it for herself ({@link BERTH_TRANSPORT_CALLERS}), it writes only
   * her own handle, and it takes no word from her about where she lies.
   */
  @CallSecurity(BERTH_TRANSPORT_CALLERS)
  static saveBerth(
    ship: Stuff & Berthed,
    landingPath: string,
  ): Promise<void> {
    return logic().saveBerth(ship, landingPath);
  }

  /**
   * The durable handles on `landingPath`'s berth roll, in the order they
   * came — `[]` for a landing nobody has made fast at.
   */
  static berthRollOf(landingPath: string): Promise<string[]> {
    return logic().berthRollOf(landingPath);
  }

  /**
   * ⚠⚠ **The business-filed-paper transport — `saveRelease`'s twin, and
   * one of the four ownership bypasses** (with `saveCalendar` and
   * `saveToRegister` above).
   * Writes a document **owned by a `Business`** rather than by the acting
   * author.
   *
   * A bill of lading is issued by a *clerk* on behalf of a *carrier*, and
   * {@link DocumentApi.save}'s gate admits the parcel owner — the
   * landowner, not the clerk. Titling each carrier an extent works for
   * the proprietor and fails for every employee, and a player-run carrier
   * cannot be given a group.
   *
   * Three rails, all structural: **no caller-supplied owner** (derived
   * from the business), **the path must lie under that business's own
   * branch** (which is also what makes a depot's records cover exactly
   * what it handled, read by prefix), and **the `kind` must declare
   * `filed: business`** — the kind's own row says so (`bill-of-lading`,
   * `warehouse-receipt`, `rate-card`, a venue's `venue-list`, …), so a new
   * business paper is a kind row, never a kernel edit.
   *
   * ⚠ Deliberately **no caller-module allowlist**, unlike `saveRelease`:
   * its callers are pack registries, and a `FromModule` list here would
   * be a kernel edit every paper-filing pack needs. See
   * [logistics.md](../../../docs/subsystems/logistics.md).
   */
  static saveAsBusiness(
    business: Stuff & Business,
    path: string,
    kind: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    return logic().saveAsBusiness(business, path, kind, data);
  }

  /**
   * ⭐ A stored document rendered as PAGES — what a sheet, a
   * book or a screen shows of it. Exhaustive over the closed kind table;
   * `null` for a kind that does not read as a page (a script, a map).
   * Gated like {@link DocumentApi.read} (privacy-holes D3).
   */
  static pagesOf(path: string): Promise<DocumentPages | null> {
    return logic().pagesOf(path);
  }

  /**
   * ⭐ A text set beside the document it would replace (floor S13, D9):
   * `data`, read as a `kind` document, rendered as paper by the same
   * renderer `pagesOf` uses, and the line diff from the document at `path`
   * (none when `path` is null or holds nothing — a new law) into it. A
   * longest common subsequence over whole lines. The read of `path` is the
   * gated read: a path whoever is acting may not read refuses.
   */
  static diffOf(path: string | null, kind: string, data: Record<string, unknown>): Promise<DocumentDiff> {
    return logic().diffOf(path, kind, data);
  }

  /**
   * ⭐ The document a reader may CALL UP by a word — to show on a
   * screen, to set in type, to print: the newest standing release whose
   * headline or publisher answers to it, else a paper of the reader's own.
   * `null` when nothing answers.
   */
  static callUp(reader: Stuff, word: string): Promise<{ path: string; title: string } | null> {
    return logic().callUp(reader, word);
  }

  /**
   * ⚠⚠ **The edition transport** — freeze the pages of a
   * printing as a `kind: 'edition'` document at
   * `<source>/editions/<hash>`, owned by the source's owner, and return
   * its path. Idempotent: the same pages freeze to the same edition. No
   * caller-supplied owner or path; no caller allowlist (its callers are
   * the kernel's stores and the printing pack — `saveAsBusiness`'s
   * reason). Throws on a source that names nothing.
   */
  static freezeEdition(req: EditionRequest): Promise<string> {
    return logic().freezeEdition(req);
  }

  /**
   * ⭐ Print a copy of the text at `path` for `book`, and return its edition;
   * null when there is no text there for it to print. ⭐⭐ What is printed is what
   * everybody who may read the text may read, whoever is acting: a copy is minted
   * by whoever first walks in, and is read by whoever holds it. A part fewer may
   * read is printed as one with no words yet. A text kept private is printed only
   * for a row its own holder keeps: a row naming somebody else's diary is a row
   * naming nothing.
   */
  @CallSecurity(SecurityPolicies.AllOf(SecurityPolicies.FromModule('/platform/thing/Book', { includeSubclasses: true }), SecurityPolicies.SelfSubject(1)))
  static printText(path: string, book: Stuff): Promise<string | null> {
    return logic().printText(path, book);
  }

  /**
   * ⚠⚠ **The instrument transport — the fourth ownership bypass** (economic
   * bootstrap D10). Files the readable paper behind a claim on `contracts`
   * under a PARTY'S own branch, owned by that party, written by the
   * machine: a member's at `/home/<key>/papers/…`, a business's or the
   * Treasury's at `<path>/papers/…`. No caller-supplied owner, the path
   * must lie under that party's `papers/`, the `kind` is pinned to
   * `instrument`, and it is gated to the contract logic — the one writer
   * of `contracts`.
   */
  @CallSecurity(INSTRUMENT_TRANSPORT_CALLERS)
  static saveInstrument(
    partyKey: string,
    path: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    return logic().saveInstrument(partyKey, path, data);
  }

  /**
   * ⭐⭐ Write one player's map of one locality.
   *
   * `ownerKey` is the viewer's identity path; the document lands at
   * `/home/<its basename>/map/<localityAddress>` and nowhere else. The
   * address keeps its slashes, so a coarser read is a prefix read with
   * no join — and copying one locality's map hands over nothing about
   * any other.
   *
   * See {@link MAP_TRANSPORT_CALLERS} for why the owner is derived
   * rather than taken from context: the writer runs inside a forced
   * frame, where the acting author is `null` by design.
   */
  @CallSecurity(MAP_TRANSPORT_CALLERS)
  static saveMap(
    ownerKey: string,
    localityAddress: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    return logic().saveMap(ownerKey, localityAddress, data);
  }

  /**
   * Read one player's maps under a locality prefix — theirs only.
   *
   * ⭐ The prefix read is what makes `map terminus` work with no join:
   * the address tree nests, so every map under Terminus is a path
   * prefix away.
   */
  @CallSecurity(MAP_TRANSPORT_CALLERS)
  static readMaps(
    ownerKey: string,
    localityPrefix: string,
  ): Promise<Array<{ path: string; data: Record<string, unknown> }>> {
    return logic().readMaps(ownerKey, localityPrefix);
  }

  /**
   * ⚠⚠ Write a stream token's record at `/platform/stream-tokens/<hash>`
   * — an ownership bypass, narrow by construction: gated to `StreamLogic`,
   * the path pinned to a sha256 hex, the kind pinned, the fields typed.
   * The raw token is never stored.
   */
  @CallSecurity(STREAM_TOKEN_TRANSPORT_CALLERS)
  static saveStreamToken(
    hash: string,
    record: { playerId: string; scope: string; issuedAt: number },
  ): Promise<void> {
    return logic().saveStreamToken(hash, record);
  }

  /**
   * ⚠⚠ Write a program's record at `/platform/programs/<name>` (stream
   * arrival D10) — an ownership bypass, narrow by construction: gated to
   * `StreamLogic`, the path pinned to a short name, the kind pinned, the
   * fields typed. `create` inserts and answers `'taken'` for a name already
   * filed; `update` answers `'missing'` for one that is not.
   */
  @CallSecurity(STREAM_TOKEN_TRANSPORT_CALLERS)
  static saveProgram(
    name: string,
    data: ProgramData,
    mode: 'create' | 'update',
  ): Promise<'saved' | 'taken' | 'missing'> {
    return logic().saveProgram(name, data, mode);
  }

  /**
   * ⚠⚠ Write a stream record (broadcast D1, D7) — a streamer's broadcast
   * log at `/home/<playerId>/broadcast-log`, or a first-ever arrival at
   * `/platform/stream-arrivals/<sha256>`. An ownership bypass, narrow by
   * construction: gated to `StreamLogic`, the kind pinned to the two, the
   * path pinned to the kind's own shape and key. Find-or-creates.
   */
  @CallSecurity(STREAM_TOKEN_TRANSPORT_CALLERS)
  static saveStreamRecord(
    kind: 'broadcast-log' | 'stream-arrival',
    key: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    return logic().saveStreamRecord(kind, key, data);
  }

  /**
   * ⚠⚠ File `path`'s readers setting at `/platform/readers<path>`, kind
   * `readers` (privacy-holes D2) — an ownership bypass, narrow by
   * construction: gated to the access registry (which decides who may set),
   * the path and the kind pinned, the owner the governed path, the fields
   * typed.
   */
  @CallSecurity(READERS_TRANSPORT_CALLERS)
  static saveReaders(
    path: string,
    data: { mode: 'private' | 'public'; allow: string[]; holder?: Record<string, unknown> },
  ): Promise<void> {
    return logic().saveReaders(path, data);
  }

  /** Clear `path`'s readers setting — the same gate. Whether one existed. */
  @CallSecurity(READERS_TRANSPORT_CALLERS)
  static deleteReaders(path: string): Promise<boolean> {
    return logic().deleteReaders(path);
  }

  /**
   * ⚠⚠ File an image at `/platform/illustrations/<id>` (images plan D1,
   * D6) — find-or-create, gated to `IllustrationLogic`, the path pinned to
   * a slug under the branch, the kind pinned to `illustration`, through the
   * one write funnel (its shape, its meaning, its growing `hangings`).
   */
  @CallSecurity(ILLUSTRATION_TRANSPORT_CALLERS)
  static fileIllustration(id: string, data: Record<string, unknown>): Promise<void> {
    return logic().fileIllustration(id, data);
  }

  /**
   * ⚠⚠ File an access token's record at `/platform/access-tokens/<hash>`
   * (the MCP build, D1) — an ownership bypass, narrow by construction: gated
   * to `AccessTokenLogic`, the path pinned to a sha256 hex, the kind pinned,
   * the fields typed, and a path already filed refused. The secret is never
   * stored; the record goes with its account at the nightly reset.
   */
  @CallSecurity(ACCESS_TOKEN_TRANSPORT_CALLERS)
  static fileAccessToken(hash: string, record: AccessTokenFiling): Promise<void> {
    return logic().fileAccessToken(hash, record);
  }

  /**
   * Stamp one of two fields on a filed access token — `lastUsedAt` or
   * `revokedAt` — and nothing else (P24); one stamp at a time per token, and
   * never `lastUsedAt` over a revoked one. Whether a token was there.
   */
  @CallSecurity(ACCESS_TOKEN_TRANSPORT_CALLERS)
  static stampAccessToken(hash: string, stamp: AccessTokenStamp): Promise<boolean> {
    return logic().stampAccessToken(hash, stamp);
  }

  /**
   * One filed access token by its id (the sha256 hex of its secret), or
   * null — the transport's own exact-path read: `read` refuses an access
   * token's record to every other reader.
   */
  @CallSecurity(ACCESS_TOKEN_TRANSPORT_CALLERS)
  static accessTokenAt(hash: string): Promise<StoredDocument | null> {
    return logic().accessTokenAt(hash);
  }

  /**
   * Every access token filed for one character, revoked ones included — the
   * one reader of a secret kind's card (`findByKey` and `listOfKind` skip
   * secret kinds).
   */
  @CallSecurity(ACCESS_TOKEN_TRANSPORT_CALLERS)
  static accessTokensOf(playerId: string): Promise<StoredDocument[]> {
    return logic().accessTokensOf(playerId);
  }

  /** Revoke a stream token by its hash — the stream-token gate. */
  @CallSecurity(STREAM_TOKEN_TRANSPORT_CALLERS)
  static deleteStreamToken(hash: string): Promise<boolean> {
    return logic().deleteStreamToken(hash);
  }

  /**
   * Save a document's `data` (arbitrary JSON) and `kind` at `path`
   * (owner/scope encoded in the path). Find-or-creates. The mutation is
   * access-gated (an owner owns their own `/home/<self>/` branch; else the
   * covering zone / slice-walk `can(write)`), the owner is set from the
   * acting author, and authorship is appended to the provenance ledger
   * keyed on the path. The acting author is derived from context, never a
   * parameter. The store does **not** inspect `data` or run any
   * kind-specific go-live — that belongs to the kind's consumer.
   *
   * ⭐ `expected` is the version the writer READ (cms D6, D7): compared
   * against the document as stored, inside the path's write section, and
   * refused `stale-version` when it moved. Omitted (every save but a door
   * that read first), the save waits its turn and lands as before. Answers
   * the document's new version.
   */
  static save(
    path: string,
    kind: string,
    data: Record<string, unknown>,
    expected?: string,
  ): Promise<string> {
    return logic().save(path, kind, data, expected);
  }

  /**
   * Delete the document at `path`. The same mutation gate as `save`
   * (self-home, else the ownership stack); no provenance row — a
   * deletion is not authorship. Refuses a kept kind (`document-kept`) —
   * that goes by its keeper's {@link deleteKept}. Returns whether a row
   * existed.
   */
  static delete(path: string): Promise<boolean> {
    return logic().delete(path);
  }

  /**
   * ⭐ Resolves once every document write queued at the moment of the call
   * has landed (P32): the planned stop waits on it before the process
   * ends, so a write in flight is kept rather than cut. Only a root may
   * call it (`SystemRoot`, as `WorldClockApi.shutdown`: the stop runs
   * under its own root).
   */
  @CallSecurity(SecurityPolicies.SystemRoot)
  static settleWrites(): Promise<void> {
    return logic().settleWrites();
  }
}

SecurityApi.decorateApiClass(DocumentApi);
