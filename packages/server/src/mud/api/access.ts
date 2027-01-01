/**
 * AccessApi — thin facade over the `AccessRegistry` singleton.
 *
 * Stable caller-facing surface for the access substrate. Every method
 * delegates through the hot-reloadable {@link AccessLogic} singleton at
 * `/platform/idea/api/access` to the Registry; the Registry's methods carry
 * `@CallSecurity(AnyOf(FromModule('/api/access#AccessApi'),
 * FromTemplate('/platform/idea/api/access')))` so the security gate denies any
 * caller outside the access subsystem. External code that grabs the
 * Registry Stuff via `StuffApi.findByTemplatePath` cannot call its
 * methods; this Api is the only legitimate path.
 *
 * State lives on the Registry (cached refs, wizard playerId Set,
 * etc.); the cached pointer lives in the logic singleton's module scope
 * (a lookup convenience, not domain state). Reload of `api/access.ts` or
 * `obj/api/AccessLogic.ts` re-resolves the pointer; reload of
 * `obj/AccessRegistry.ts` re-clones the Stuff per HotReloadApi's pattern.
 *
 * The narrow-entry pattern: `AccessApi` is reachable from anywhere,
 * mediating every call into the Registry. State has one home, one
 * calling surface, and one structurally-enforced path between them.
 */

import { StuffApi } from './stuff';
import { ExecutionContextApi, OMNI_SCOPE } from './execution-context';
import { HotReloadApi } from './hot-reload';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import type { Stuff } from '../lib/stuff/Stuff';
import type { Refusal, RefusalFacts } from '../lib/errors';
import type { TokenScope } from '../lib/identity/AccessToken';
import type { ParcelOwner } from '../lib/parcel/ParcelRecord';
import type { PrivacyKind } from '../lib/social/Privacy';
import { AccessLogic } from '../platform/idea/api/AccessLogic';
import { fileURLToPath } from 'url';
import { SecurityApi } from './security';

const LOGIC_PATH = '/platform/idea/api/access';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/AccessLogic', import.meta.url)
);

/** Resolve the HMR-able AccessLogic singleton (sync). */
function logic(): AccessLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'AccessLogic'
      ) as typeof AccessLogic | null) ?? AccessLogic)()
  );
}

/**
 * Run an authority query as SYSTEM work (sandbox boundary).
 *
 * An access check asks the registry a question *about* the world — it
 * walks a resource's zone to its parcel to its owning group. Those are
 * field-resident objects, and the walk is a read on the framework's
 * behalf, not the caller reaching across the boundary into the world.
 * Without this, a player standing in their own circle can't be told
 * whether they may clone a template, because the check itself gets
 * boundary-denied on the zone it walks — the authoring loop the sandbox
 * exists for would refuse itself (found live).
 *
 * The answer is unaffected: the SUBJECT is still the caller, resolved
 * by identity (`AccessRegistry.memberKeyOf` reads `getIdentityPath`),
 * so a wire body is judged as the person wearing it — never widened.
 * Only the walk's reads are system-scoped.
 */
function asAuthorityQuery<T>(fn: () => Promise<T>): Promise<T> {
  // Root AS AccessApi, not as `null`: the logic singleton's gate
  // (`FromModule('/api/access#AccessApi')`) reads the caller off the
  // current frame's target, so a null-target root would erase this
  // facade's identity and the registry would deny its own facade.
  // ⭐ The aperture changes the SCOPE, never who is acting (tropes D3): the
  // act running carries on; with nobody acting, the boundary is named.
  const continuation = ExecutionContextApi.captureContinuation();
  const acting = continuation !== null
    ? { continuation }
    : { boundary: 'access' };
  return ExecutionContextApi.runRoot(AccessApi, 'access.query', fn, {
    acting,
    circleScope: OMNI_SCOPE,
  });
}

/**
 * The path-tree mutation vocabulary (content-packs slate A22.1): what a
 * write to one of the three path-addressed trees IS. Closed; only
 * `write-document` is wired this wave (the document store's gate), the
 * other two name the template and source trees for the gate that
 * follows them.
 */
/**
 * The closed set of path-targeted actions `canAtPath` is asked about. This
 * wave every action resolves alike (holding the covering title); the
 * action is a label for the audit and for a later per-action policy.
 */
export type TreeAction =
  | 'write-document'
  | 'write-template'
  | 'write-source'
  | 'install'
  | 'read'
  | 'broadcast'
  | 'teleport'
  | 'clone'
  | 'reload'
  | 'eval';

/**
 * The source-tree actions {@link AccessApi.sourceWriteRefusal} asks about —
 * every one a mutation of the source tree.
 */
export type SourceWriteAction = 'write' | 'rm' | 'mkdir';

/**
 * ⭐ **A code file is told by its extension** (wizard-axis D3). A `.ts`
 * under a pack's `source/` is as much the axis as one under the kernel's; a
 * `.yaml`, `.md` or `.json` anywhere is content. No content sniffing.
 */
const CODE_FILE_RE = /\.(ts|tsx|mts|cts|js|mjs|cjs)$/;

/**
 * ⭐ Who may read a path (privacy-holes D2) — the answer
 * {@link AccessApi.readersOf} gives. `from` is the folder whose setting
 * applies (`null`: the default — private at or under `/home/<key>`, public
 * everywhere else); `allow` the identity paths and group refs admitted
 * beside the holder; `holder` who holds the path (stored on a setting when
 * it was set; a home's member for a home's default; `null` otherwise).
 */
export interface ReadersAnswer {
  mode: 'private' | 'public';
  from: string | null;
  allow: readonly string[];
  holder: ParcelOwner | null;
  /** The same answer by name, as whoever asked is told it (W2's `title readers`). */
  told: ReadersTold;
}

/**
 * ⭐ A path's readers by NAME (privacy-holes W2) — what `title readers`
 * words, resolved in the model so the controller only picks rows. `holder`
 * is `you` when the asker holds it, else the person's, organization's or
 * group's own name (an organization's carries its article: *the general
 * store*); `allowed` names each allow entry; `followed` is set by an
 * `inherit` — the folder whose setting the path took once its own was
 * cleared (its nearest setting above, else the home it lies in, else its
 * parent folder) and that setting's mode; `allowedName` / `deniedName`
 * name whom this change's `--allow` / `--deny` resolved to.
 */
export interface ReadersTold {
  holder: { kind: 'you' | 'person' | 'organization' | 'group'; name: string } | null;
  allowed: readonly string[];
  followed: { folder: string; mode: 'private' | 'public' } | null;
  allowedName: string | null;
  deniedName: string | null;
}

/**
 * ⭐ One change to a path's readers (privacy-holes D2) — what
 * {@link AccessApi.setReaders} takes: a mode, a person or group named to
 * allow or to deny (a word, resolved in the model), or `inherit` (clear the
 * folder's own setting, so it follows its parent again).
 */
export interface ReadersChange {
  mode?: 'private' | 'public';
  allow?: string;
  deny?: string;
  inherit?: true;
}

export class AccessApi {
  /**
   * ⭐⭐ **Is `claimed` who is acting?** (call-security pass D4.) The first
   * statement of every protective method that takes "who is doing this"
   * as a parameter: the parameter is checked against who the engine says
   * is acting (`ExecutionContextApi.getActor`), compared as the same
   * object — never by an id or path a forgery could answer.
   *
   * Passes when they are the same, when the named system is acting, and
   * for a `null` claim (claiming nobody asks for the least — a method that
   * must not accept nobody refuses it itself). Otherwise records a
   * `call-security` diagnostic against the code that made the claim (its
   * keeper reads it in `errors`) and throws `Refusal('not-acting-for')`,
   * worded to the player by its row. Synchronous.
   */
  public static requireActor(claimed: Stuff | null): void {
    // The protective method that asked is the frame below this static's own.
    const stack = ExecutionContextApi.getCallStack();
    const asker = stack[stack.length - 2];
    const cls = (asker?.target as { constructor?: { name?: string } } | null)?.constructor?.name;
    const act = asker ? `${cls ?? '?'}.${asker.method}` : 'requireActor';
    logic().requireActor(claimed, act);
  }

  /**
   * ⭐⭐ **Is whoever is acting a reader of data these owners own?**
   * (privacy-holes D4.) True when the named system is acting, or the
   * actor's `getIdentityPath()` is one of `owners` — and nothing else: no
   * caller module, no frame walk, no seat. Nobody acting is not the
   * system, so it is false. The reader comes from the execution context,
   * never a parameter. Synchronous. Institution seats are each
   * subsystem's own leg, asked beside this one.
   */
  public static isReader(owners: readonly string[]): boolean {
    return logic().isReader(owners);
  }

  /**
   * {@link isReader}, or a worded refusal: throws `Refusal(reason, facts)`
   * when whoever is acting does not own the data. The `requireActor`
   * shape, for ownership of data rather than a claimed actor. Synchronous.
   */
  public static requireReader(
    owners: readonly string[],
    reason: string,
    facts?: RefusalFacts
  ): void {
    logic().requireReader(owners, reason, facts);
  }

  /**
   * ⭐ **What others see about a person, asked by their key** (privacy-holes
   * D8) — the gate of the by-key figure reads (standing, renown). Passes for
   * the system and for the subject themselves; for a person in the world,
   * by their `privacy.<kind>` (`showsTo`); an authored character's key (no
   * player) is public. A **player not in the world** answers only to
   * themselves and the system: their setting cannot be read synchronously,
   * so the read fails closed (`standing-not-yours`). Throws the kind's
   * `<kind>-kept-private` refusal naming them otherwise. Synchronous.
   */
  public static requireShown(subject: string, kind: PrivacyKind): void {
    logic().requireShown(subject, kind);
  }

  /**
   * ⭐⭐ **The world's own read, said out loud** (privacy-holes D4). Runs
   * `read` as the named system (`ExecutionContextApi.runAsSystem`), so a
   * gated read inside it admits the engine's machinery — a payroll, a
   * tally, a contest — when no person who owns the data is acting.
   *
   * Callable only from the Api tier and the logic singletons
   * (`SecurityPolicies.ApiOnly`): a pack, a controller, a thing and
   * `eval` are refused. ⚠ The rule for a site: the closure is the read
   * and nothing else, and what leaves it is a derived fact (a count, a
   * boolean, a band used in a contest) — never the rows handed back to
   * the caller's caller. Every call site is counted by `lint:world-reads`
   * against a ceiling, so each new one is a reviewed change.
   *
   * It lives on the Api itself, not the logic singleton, because the
   * frame push is the Api tier's to make (the frame-mutator allowlist).
   */
  @CallSecurity(SecurityPolicies.ApiOnly)
  public static asWorld<T>(system: string, read: () => T): T {
    return ExecutionContextApi.runAsSystem(system, read);
  }

  /**
   * ⭐⭐ **Who may read `path`** (privacy-holes D2): the nearest folder
   * setting at or above it, else the default — **private** at or under
   * `/home/<key>`, **public** everywhere else (`/home` itself is public).
   * The settings load whole on first use.
   */
  public static async readersOf(path: string): Promise<ReadersAnswer> {
    return asAuthorityQuery(() => logic().readersOf(path));
  }

  /**
   * ⭐ **The homes `person` may read something of** (sweep-2 K18): their own,
   * and every home with a readers setting filed in it — any other home is its
   * member's alone, by the read rule itself. `null`: any home at all, for
   * somebody with a moderating seat, who may be inspecting one. Nobody
   * (`person` null) has none of their own. It NARROWS where a reader's
   * subjects are looked for; {@link mayRead} still decides each one. Gated to
   * the subject logic: it says whose home has something shared.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/SubjectLogic#SubjectLogic'))
  public static async homesOpenTo(person: Stuff | null): Promise<string[] | null> {
    return asAuthorityQuery(() => logic().homesOpenTo(person));
  }

  /**
   * ⭐⭐ **Set the readers of `path`** (privacy-holes D2) — only its holder
   * may: the member, for a home (and nobody else); an organization's
   * proprietor; a group's owner or admins; a player who holds its title.
   * Whoever is acting is the setter (never a parameter). Answers the
   * readers after the change, or the world's refusal: `title-not-held`,
   * `readers-already-public` (an allow on a public path),
   * `readers-nobody-named` (an allow or deny that names nobody).
   */
  public static async setReaders(
    path: string,
    change: ReadersChange
  ): Promise<ReadersAnswer | Refusal> {
    return asAuthorityQuery(() => logic().setReaders(path, change));
  }

  /**
   * ⭐⭐ **May whoever is acting read `path`?** (privacy-holes D3) — the one
   * rule for every document read. A public path admits everyone. A private
   * one admits, in order: the system; its holder (a home's member — and
   * ⚠ never the `/home` root's holder, so a home is its member's alone; an
   * organization's people; a group's members; a player owner); an `allow`
   * entry. The settings' own branch, `/platform/readers/…`, is always
   * public. The reader comes from the execution context, never a parameter.
   */
  public static async mayRead(path: string): Promise<boolean> {
    return asAuthorityQuery(() => logic().mayRead(path));
  }

  /**
   * ⭐ **May `person` read `path`?** — the one read rule, asked for somebody
   * who is not acting (floor D22: a subject's audience is its readers, asked
   * per person, so a chat line reaches exactly who may read the subject).
   * ⭐ Gated to its callers (D219, floor audit #8): asked of anyone, it
   * would tell who is in a private body or a guild's membership — the
   * subject logic (a chat line's audience), the forum source (a viewer's
   * rail), the floor's logic (who is told of a bill) and the social logic
   * (who a notice may tell).
   */
  @CallSecurity(
    SecurityPolicies.AnyOf(
      SecurityPolicies.FromModule('/platform/idea/api/SubjectLogic#SubjectLogic'),
      SecurityPolicies.FromModule('/platform/idea/registry/ForumSubscriptionRegistry'),
      SecurityPolicies.FromModule('/platform/idea/api/FloorLogic#FloorLogic'),
      SecurityPolicies.FromModule('/platform/idea/api/SocialLogic#SocialLogic'),
    ),
  )
  public static async mayReadAs(person: Stuff, path: string): Promise<boolean> {
    return ExecutionContextApi.runRoot(AccessApi, 'access.query', () => logic().mayRead(path), {
      acting: { actor: person },
      circleScope: OMNI_SCOPE,
    });
  }

  /**
   * ⭐ **Where among `paths` does `person` hold the pen?** — the title check
   * (`write-document`), asked AS them while they are not acting: a forum
   * push decides from it whether a body's raw `source` reaches its viewer
   * (forums D4/D5, the audit fix wave), so the answer is never taken about
   * somebody merely named, and the subject list's `held` for every subject
   * in one pass (W12c) — each distinct title owner asked once. Runs with
   * `person` acting and checks the claim like any act. Gated to the forum
   * source.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/registry/ForumSubscriptionRegistry'))
  public static async mayWriteAllAs(person: Stuff, paths: readonly string[]): Promise<Set<string>> {
    return ExecutionContextApi.runRoot(
      AccessApi,
      'access.query',
      async () => {
        AccessApi.requireActor(person);
        return logic().canAtPaths(person, 'write-document', paths);
      },
      { acting: { actor: person }, circleScope: OMNI_SCOPE },
    );
  }

  /**
   * ⭐ **Set the readers of a subject the code has just made** (floor S20,
   * P24) — the same change {@link setReaders} makes, by the code that made
   * the subject rather than its holder: a party's chat (private, its party
   * allowed), a committee's channel. Gated to the subject logic, which calls
   * it only for the path it has just written, and the kept transport
   * (`DocumentApi.fileKept`), for a record in the turn that files it and
   * BEFORE it is written (`keptRecord`: its setting starts from nobody, and
   * its holder may not change it) — a hire (paths D7: private, the
   * applicant allowed), a case (W7: private, the accused allowed), a gig's
   * paper on a board kept for one group (W8: private, the group allowed).
   * A path that is not one throws.
   */
  @CallSecurity(
    SecurityPolicies.AnyOf(
      SecurityPolicies.FromModule('/platform/idea/api/SubjectLogic#SubjectLogic'),
      SecurityPolicies.FromModule('/platform/idea/api/DocumentLogic#DocumentLogic'),
    ),
  )
  public static async setReadersFor(path: string, change: ReadersChange, keptRecord = false): Promise<void> {
    return asAuthorityQuery(() => logic().setReadersFor(path, change, keptRecord));
  }

  /**
   * ⭐ **Set the readers a pack's title claim states** (bodies plan B14,
   * D153; the owner's G-B5) — the pack-side twin of {@link setReadersFor}:
   * the installer, applying a `requires.title` entry with `readers:`, sets
   * that mode on the claimed extent **only when the extent has no setting
   * of its own** (merge-missing — a holder's later `title readers` is never
   * overwritten by a reinstall). Gated to the installer, which passes only
   * the installing pack's own claims.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/PackLogic#PackLogic'))
  public static async setReadersForClaim(extent: string, mode: 'private' | 'public'): Promise<void> {
    return asAuthorityQuery(() => logic().setReadersForClaim(extent, mode));
  }

  /**
   * Path-targeted title check: may `subject` perform `action` at `path`
   * in a path-addressed tree? Resolves the covering title through
   * `ParcelApi.ownerOf` (rung 1 a parcel, rung 2 the self-home, rung 3
   * the state) and asks the `can()` dispatch of that owner — no zone
   * step, no `core` literal. NPCs and null subjects fail closed.
   */
  public static async canAtPath(
    subject: Stuff | null,
    action: TreeAction,
    path: string
  ): Promise<boolean> {
    return asAuthorityQuery(() => logic().canAtPath(subject, action, path));
  }

  /**
   * Resource-targeted slice walk. Returns true iff `subject` is a
   * member of any group owning the resource's zone-tree slice. NPCs
   * and null subjects fail closed. When the walk finds no owners,
   * is untitled — nobody's (content-packs wave 3).
   */
  public static async can(
    subject: Stuff | null,
    action: string,
    resource: Stuff | null
  ): Promise<boolean> {
    return asAuthorityQuery(() => logic().can(subject, action, resource));
  }

  /**
   * Role-gated check used when the target IS a Zone Template
   * (transfer ownership, mutate `accessGroups`, destruct the slice).
   * Requires `'owner'` role in the zone's primary `ownerGroup`.
   */
  public static async canMutateZone(
    subject: Stuff | null,
    zone: Stuff
  ): Promise<boolean> {
    return asAuthorityQuery(() => logic().canMutateZone(subject, zone));
  }

  /**
   * ⭐ Every extent `subject` holds — the within-your-extent pattern's one
   * seam (content-packs wave 3): each parcel whose holder admits the
   * subject (group membership, organization staff-or-head, a player
   * title), plus the subject's own `/home/<key>`. What `broadcast --at`,
   * `teleport`, `errors` and `find` reach. Sorted, deduplicated.
   */
  public static async heldExtents(subject: Stuff | null): Promise<string[]> {
    return asAuthorityQuery(() => logic().heldExtents(subject));
  }

  /**
   * Orthogonal wizard axis — **authoring TypeScript**, and nothing else
   * (owner, 2026-11-05). True iff `subject` is in the `'wizards'` group or
   * is an archwizard (the Prime Minister is both). It is asked in exactly
   * two places: {@link AccessApi.sourceWriteRefusal} (writing a code file)
   * and `eval` (typing code). Running code, reloading it, reading it,
   * naming it from a row, letting a room, setting a dial — none of those is
   * the axis; each is decided by a seat (title, an office) or by nothing.
   * ⛔ Never add a new caller: `lint:wizard-axis` fails on one.
   */
  public static async isWizard(subject: Stuff | null): Promise<boolean> {
    return logic().isWizard(subject);
  }

  /**
   * ⭐⭐ **May `actor` mutate this source-tree path?** — the ONE write
   * predicate (wizard-axis D2). `null` = allowed; else the reason, in
   * words a refusal can show.
   *
   * - A **code file** (`.ts`, `.js`, … — {@link CODE_FILE_RE}) asks for the
   *   wizard axis AND title over the slice: authoring TypeScript.
   * - **Anything else** (a pack's content YAML, a doc, a directory) asks
   *   for title over the slice only — writing content is not authoring
   *   code.
   *
   * Title is `can(actor, action, resolveSourceFolderZone(path))`, the slice
   * walk every source-tree mutation already made. Every writer of the source
   * tree — the shell's `write -s`/`rm`/`mv`/`cp`/`mkdir`, the CMS, the
   * studio, `git publish`/`revert` — asks this, and nothing else asks the
   * wizard for a write.
   */
  public static async sourceWriteRefusal(
    actor: Stuff | null,
    sourceLogical: string,
    action: SourceWriteAction = 'write'
  ): Promise<string | null> {
    // who is acting must be who is named (call-security pass D5)
    AccessApi.requireActor(actor);
    if (actor === null) return 'nobody is acting';
    if (CODE_FILE_RE.test(sourceLogical) && !(await AccessApi.isWizard(actor))) {
      return `${sourceLogical} is TypeScript, and authoring code asks for the wizard axis`;
    }
    const slice = await AccessApi.resolveSourceFolderZone(sourceLogical);
    if (await AccessApi.can(actor, action, slice)) return null;
    // ⭐ A file under a namespace is titled by its NAMESPACE path:
    // `/server/src/mud/world/lounge/place/Bar.ts` and a
    // pack's `source/` file both read as `/world/…`, and title over that path
    // is the covering parcel's, as for the document tree. The slice walk
    // above starts from the sandbox display path, which no template row
    // ever sits at, and needs a FolderZone the venues no longer are — so
    // without this rung no title anywhere admitted a code write. A file
    // under no namespace (a pack's content YAML) keeps the walk alone.
    const { SourceTreeApi } = await import('./source-tree');
    const { ModuleApi } = await import('./module');
    const absolute = SourceTreeApi.resolvePath('/', sourceLogical, { home: '/' });
    const namespacePath = ModuleApi.moduleIdOfUrl(absolute);
    const underNamespace = namespacePath !== absolute.replace(/\.(ts|tsx|js|mjs|cjs)$/, '');
    if (underNamespace && (await AccessApi.canAtPath(actor, 'write-source', namespacePath))) return null;
    // ⭐ The refusal names who DOES hold it (paths W6: a wizard refused a
    // `/lib` edit is told the Ministry of Engineering holds the code).
    const by = underNamespace ? await AccessApi.#organizationHolding(namespacePath) : null;
    return by === null ? `you hold no title over ${sourceLogical}` : `you hold no title over ${sourceLogical} — it is held by ${by}`;
  }

  /** The organization holding title over `path`, by its name (`the Ministry of Engineering`), or null for any other holder. */
  static async #organizationHolding(path: string): Promise<string | null> {
    const { ParcelApi } = await import('./parcel');
    const holder = await ParcelApi.ownerOf(path);
    if (holder?.kind !== 'organization') return null;
    const { StuffApi } = await import('./stuff');
    const { MixinApi } = await import('./mixin');
    const org = await StuffApi.singleton(holder.templatePath).catch(() => null);
    return org !== null && MixinApi.isOrganization(org) ? org.getName() || holder.templatePath : holder.templatePath;
  }

  /**
   * ⭐ **May the agent acting do `need` at `path`?** (the MCP build, D5) —
   * `null` when no access token is acting, or when the token allows it;
   * else the `Refusal` that says why: the token lacks the scope
   * (`token-scope-<tree>`) or `path` is outside its extent
   * (`token-extent-path`), or it was revoked or expired since the door
   * (cms D9). `need` null asks the extent alone (a read); `path` null the
   * scope alone — a read at no path (`recall`, `query`, the console ring),
   * whose answer the extent then filters (cms D8).
   *
   * Asked FIRST by each tree's write funnel and by every read funnel; the
   * character's own gates run after it, unchanged — ⚖ a token adds no
   * trust, it only narrows. The same funnels serve an in-game writer
   * reached through `run`, so `run` does not get around a missing write
   * scope.
   */
  public static agentRefusal(need: TokenScope | null, path: string | null): Refusal | null {
    return logic().agentRefusal(need, path);
  }

  /**
   * Orthogonal archwizard axis — the conferral of the wizard axis. True iff
   * `subject` is in the `'archwizards'` group or holds the Prime
   * Minister's office (derived, never stored). Archwizards confer/revoke
   * wizard status via `wizard grant/revoke`, and every archwizard is a
   * wizard (wizard-axis D17).
   */
  public static async isArchwizard(subject: Stuff | null): Promise<boolean> {
    return logic().isArchwizard(subject);
  }

  /**
   * Narrow-entry mutation: add (`makeWizard=true`) or remove the player
   * from the `'wizards'` group. Gated to `WizardGrantController` and
   * `WizardRevokeController` (the `wizard grant/revoke` verb, one
   * controller per subcommand) via string-keyed `FromModule` policies —
   * string-keyed to avoid a value-level static-import cycle. Each
   * controller is cloned per execution, and `FromModule` matches it by
   * its class module id (code provenance), so the cloned instance is
   * admitted directly. ⚠ Named exactly — never `includeSubclasses` on
   * their base: a subclass anybody authors would inherit the entry. The *authority* (the giver's archwizard status) is
   * enforced by the verb's `requiresArchwizard` validator; this method is
   * the structurally single entry to the membership write. Returns true
   * iff membership changed.
   */
  @CallSecurity(
    SecurityPolicies.AnyOf(
      SecurityPolicies.FromModule('/platform/idea/cmd/author/wizard/WizardGrantController'),
      SecurityPolicies.FromModule('/platform/idea/cmd/author/wizard/WizardRevokeController')
    )
  )
  public static async setWizardMembership(
    playerId: string,
    makeWizard: boolean
  ): Promise<boolean> {
    return logic().setWizardMembership(playerId, makeWizard);
  }

  /**
   * ⭐⭐ **Re-establish the system groups after they have been deleted.**
   *
   * The nightly reset wipes `groups`, and the two tag-like system
   * groups (`wizards`, `archwizards`) live there beside the
   * player ones. They are minted in CODE by `AccessRegistry.onCreate`
   * at boot only, so without this the world comes back with no wizard
   * axis at all and no fix short of a restart. Title-holding groups are
   * NOT re-minted here — `PackApi.reprovision()` re-runs every pack's
   * `requires` phase for those (content-packs wave 3).
   */
  public static async reseedSystemGroups(): Promise<void> {
    await asAuthorityQuery(() => logic().reseedSystemGroups());
  }

  /**
   * Walk a source-tree path against the template tree
   * most-specific-first, returning the closest extant FolderZone
   * instance. Workspace controllers in source/mirror mode pass the
   * resolved zone as the access resource.
   */
  public static async resolveSourceFolderZone(
    sourcePath: string
  ): Promise<Stuff | null> {
    return logic().resolveSourceFolderZone(sourcePath);
  }

  /**
   * HMR seam: drop the cached Registry pointer so the next call
   * re-resolves. Called by the HotReloadApi when `api/access.ts` is
   * reloaded. Registry state itself is unaffected.
   * @internal
   */
  public static _resetRegistryRefForReload(): void {
    logic()._resetRegistryRefForReload();
  }
}

SecurityApi.decorateApiClass(AccessApi);
