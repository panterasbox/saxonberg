/**
 * AppBootstrap — orchestrates the full app boot sequence so
 * `index.ts` stays a thin entry point.
 *
 * Owns the dependency chain across the backend's prep systems:
 * Mongo connect → the content installer → PM hooks → command-view
 * preload → the boot manifest (the union of every applied pack's
 * `boot:` list) → warm/activate. There is no seeder: every row the
 * world starts with is a content pack's, and the packs' `requires:`
 * blocks are what the registries grant (content-packs wave 3, D6).
 * Each underlying manager keeps its narrow scope (`PackApi` installs,
 * `BootstrapManager` runs the manifest, etc.); this class is just the
 * sequencer.
 *
 * Throws on any step's failure; the entry point catches and exits.
 * Exit-code policy lives at the entry point, not here.
 */

import { PersistenceManager } from './PersistenceManager';
import { TwitchRelayReader } from './TwitchRelayReader';
import { YoutubeRelayReader } from './YoutubeRelayReader';
import { KickRelayReader } from './KickRelayReader';
import { MasterFollower } from './MasterFollower';
import { BootstrapManager } from './BootstrapManager';
import { ExecutionContextApi } from '../mud/api/execution-context';
import { CommandApi } from '../mud/api/command';
import { PackApi } from '../mud/api/pack';
import { WorldClockApi } from '../mud/api/worldclock';
import { TemplateApi } from '../mud/api/template';
import { DiagnosticApi } from '../mud/api/diagnostics';
import { DocumentApi } from '../mud/api/document';
import { SourceTreeApi } from '../mud/api/source-tree';
import { AppApi } from '../mud/api/app';
import { AppSettings } from '../mud/lib/config/AppSettings';
import { MixinApi } from '../mud/api/mixin';
import { PersistableApi } from '../mud/api/persistable';
import { RecordApi } from '../mud/api/record';
import { StandingApi } from '../mud/api/standing';
import { ResidencyApi } from '../mud/api/residency';
import { EmploymentApi } from '../mud/api/employment';
import { BankingApi } from '../mud/api/banking';
import { FloorApi } from '../mud/api/floor';
import { Zone } from '../mud/lib/zone/Zone';
import { Template } from '../mud/lib/stuff/Template';
import type { Stuff } from '../mud/lib/stuff/Stuff';
import { Document } from '../mud/lib/persistence/Document';
import { StuffApi } from '../mud/api/stuff';
import { SecurityApi, type ApiNeed } from '../mud/api/security';
import type { Marshaller } from '../mud/lib/persistence/Marshaller';
import UpdateEvent from '../mud/lib/update/UpdateEvent';
import type { PlannedStop } from './Backend';
// Registers the live `online`/`world` provider so MQL queries against
// admin-tier seeds reflect connected interactives. Imported here (off
// the eager command/MqlApi chain) to avoid the `ConnectionApi →
// ConnectionManager → Interactive → Idea` load-time cycle, and CALLED
// explicitly from `run()` (the no-module-scope-statements rule — the
// module declares; the boot lifecycle installs). This is the one
// sanctioned reach into the mql/ pipeline from outside the facade:
// routing it through api/mql.ts would drag in the resolver chain and
// reintroduce that very cycle.
// eslint-disable-next-line no-restricted-imports -- documented cycle-avoidance; provider registration that must bypass the facade's eager load chain

export interface AppBootstrapConfig {
  /** Mongo connection URI. */
  mongoUri: string;
  /** Database name within the Mongo cluster. */
  dbName: string;
}

export class AppBootstrap {
  /**
   * Run the boot sequence in dependency order. Every step must
   * complete before the next begins; any failure throws and stops
   * boot.
   *
   * Sequence:
   *
   *   1. Mongo connect — every later step touches PM.
   *
   *   2. Install the content packs (`PackApi.install`): every shipped
   *      pack reconciled three-way into `content` / `documents` / the
   *      settings singleton, and its `requires:` granted — groups
   *      ensured, titles claimed. Runs FIRST after connect because
   *      PM.loadHooks below clones the DomainHook template out of
   *      `content`, and the boot manifest names installed rows.
   *
   *   3. Load PM hooks (folder/leaf invariant on Collections.Content,
   *      etc.) — clones the installed hook templates and registers
   *      them with the persistence pipeline. The packs must be
   *      installed before this runs.
   *
   *      Controllers are not pre-loaded; dispatch clones a fresh
   *      one per command via `StuffApi.clone('/platform/idea/cmd/<Name>')`.
   *
   *   4. Preload command YAMLs and resolve each `validators: [...]`
   *      spec into a live function. Validators are inert until this
   *      runs (`runValidators` early-returns on absent
   *      `_resolvedValidators`), so this MUST happen before the
   *      server accepts traffic.
   *
   *   5. Bootstrap runtime instances from the boot manifest — the
   *      union of every applied pack's `boot:` list. All prior steps
   *      must be complete; failures here prevent boot.
   */
  public static async run(config: AppBootstrapConfig): Promise<void> {
    const startedAt = Date.now();
    // Framework cross-module wiring (registry-class handoffs, the
    // security/shadow/command/stack seams). Idempotent; `BootstrapManager.run`
    // re-invokes it. Branch registration is NOT here — the five branch
    // classes self-register at their own module load (the hierarchy's
    // root invariant must populate before any construction, including
    // the lazy singletons built during seeding below).
    // ⭐ The world is CLOSED for the length of this sequence. NPC brains
    // wire at their host's `onCreate` (below, in
    // `BootstrapManager.run`) because a host must exist before it can
    // behave — but the schedules they arm are real-time, so without this
    // the cast starts acting minutes before the subsystems it acts
    // through are booted. It is not just a storm of failed beats in the
    // log: those beats starve THIS sequence's own awaited reads, and on
    // the drive that found it the server never reached `listen` at all.
    AppApi.closeWorld();

    BootstrapManager.installFrameworkWiring();

    // Wire the Document marshaller-resolution seam before any save/clone
    // path can run. Marshallers remain Idea-rooted Stuff (resolved via the
    // registry / singleton lazy-clone); Document stays free of a StuffApi
    // import and reaches them only through this seam.
    Document.setMarshallerResolver(
      (path) => StuffApi.findByTemplatePath<Marshaller<unknown, unknown>>(path),
      (path) => StuffApi.singleton<Marshaller<unknown, unknown>>(path)
    );

    console.info(`Connecting to MongoDB database '${config.dbName}'...`);
    await PersistenceManager.get().connect(config.mongoUri, config.dbName);
    console.info('MongoDB connection successful');
    // ⭐ The boot heals the indexes (#281): every index no
    // schema doc declares is dropped and named — the boot's act, never
    // `connect()`'s, so a script from an older checkout cannot drop a newer
    // world's index. Before the install: a stale unique index refuses rows.
    const indexesDropped = (await PersistenceManager.get().dropUndeclaredIndexes()).map(
      (d) => `${d.collection}.${d.name}`
    );

    // ⭐ The crash reading: the box's ledger before this boot
    // writes to it. A stop on purpose always leaves a `stop` row; any other
    // newest row means the last process ended without one. A ledger with no
    // rows is the box's first boot — no reading at all.
    const [last] = await UpdateEvent.find<UpdateEvent>({}, { sort: { at: -1 }, limit: 1 });
    const crash = last === undefined ? undefined : last.kind !== 'stop';

    // Content packs — reconcile every shipped `@saxonberg/content-*` pack
    // into the DB: the platform (pack zero — controllers, registries,
    // vocabularies, the Compact), base-library, species, the
    // object / arcane / corpo / lounge / wiki packs, and — in a test
    // world only — test-fixtures (the folded test localities). Three-way against each pack's
    // `pack_installs` record; conflicts are reported, never merged. Each
    // pack's `requires:` is granted here too — its groups ensured, its
    // titles claimed (kept where already held) — and its `boot:` list
    // recorded for the manifest below. Writes rows only — nothing is live
    // yet (BootstrapManager clones later), so no re-hydrate at boot. Runs
    // before `loadHooks` because everything (the DomainHook template, the
    // marshallers, the quantity tables) is the packs' content.
    const packResults = await PackApi.install();
    for (const r of packResults) {
      if (r.failure) {
        // Already logged loudly by the installer; the boot continues
        // WITHOUT this pack (a failed pack never bricks the boot).
        continue;
      }
      console.info(
        `PackApi: '${r.packId}' installed — ` +
          `${r.inserted.length} inserted, ${r.updated.length} updated, ` +
          `${r.deleted.length} deleted, ` +
          `${r.kept.length} kept, ${r.merged.length} merged, ${r.archived.length} archived, ` +
          `${r.conflicts.length} conflict(s), ` +
          `${r.pinnedSkipped} pinned (skipped), ` +
          `${r.quantityTables} quantity table(s)` +
          (Object.keys(r.documents).length > 0
            ? ', ' +
              Object.entries(r.documents)
                .map(([k, n]) => `${n} ${k} document(s)`)
                .join(', ')
            : '') +
          `, requires: ${r.requires.groupsCreated.length + r.requires.groupsFound.length} group(s) ` +
          `(${r.requires.groupsCreated.length} created), ` +
          `${r.requires.titlesGranted.length + r.requires.titlesKept.length + r.requires.titlesRegranted.length + r.requires.titleConflicts.length} title(s) ` +
          `(${r.requires.titlesGranted.length} granted, ${r.requires.titlesKept.length} kept, ` +
          `${r.requires.titlesRegranted.length} re-granted, ` +
          `${r.requires.titleConflicts.length} conflict)` +
          (r.requires.skippedSold.length > 0 ? `, ${r.requires.skippedSold.length} row(s) left out (extent sold)` : '') +
          `, boot: ${r.boot['sync-read']} sync-read + ${r.boot.producer} producer, ` +
          (r.staffed ? 'staffed' : 'UNSTAFFED')
      );
      // A capability pack says where each of its classes resolved — the
      // rung check's evidence, on the boot line (content-packs, D4).
      if (r.rung === 'capability') {
        const own = Object.entries(r.classOrigins).filter(([, o]) => o !== 'kernel');
        console.info(
          `PackApi: '${r.packId}' is a capability pack — ` +
            `${own.length} class(es) resolved into its src/` +
            (own.length > 0 ? `:\n` + own.map(([c, f]) => `    ${c} → ${f}`).join('\n') : '')
        );
      }
    }

    // App settings — warm the synchronous read cache from the
    // `app_settings` row at STEP ZERO of the warm order, immediately after
    // `PackApi.install()` (the `platform` pack merged the defaults above —
    // its `settings` kind is merge-missing, so an operator's `config`
    // value is never clobbered). Nothing between install and here feeds
    // it, and warming FIRST is what lets every boot-manifest
    // `onCreate` — including the self-warming catalogues — read
    // dials (`getCached` throws loudly when unwarmed; the seeded-literal
    // `dial()` fallbacks in the Logics are test-mode discipline only).
    // Warm-only — the values come from the pack's content/settings/*.yaml.
    // Awaits the Document directly — no boot method on AppApi (runtime
    // ops only), and not a manifest entry: it is a Document warm with no
    // template-backed row to ride.
    await AppSettings.warm();

    await PersistenceManager.get().loadHooks();
    // (The starter wiki pages are the `wiki-starter` pack's `wiki` kind,
    // submitted by `PackApi.install` above THROUGH the registry's own
    // create/edit path AS the pack — a page somebody has edited is a
    // compare-and-swap conflict, never a silent revert.)

    const cmd = await CommandApi.preloadAll();
    if (cmd.failed.length > 0) {
      throw new Error(
        `CommandApi.preloadAll: ${cmd.failed.length} command(s) failed: ` +
          cmd.failed.join(', ')
      );
    }
    console.info(`CommandApi: ${cmd.loaded} command YAML(s) preloaded`);
    if (cmd.withheld.length > 0) {
      console.info(
        `CommandApi: ${cmd.withheld.length} test-only view(s) withheld ` +
          `(not a test world): ${cmd.withheld.join(', ')}`
      );
    }

    // ⭐⭐ Every Api's dictionaries, stood ONCE, here (owner, load-on-use
    // review): each Api declares what its reads stand on (`static needs`),
    // and this loop is the one place they are readied — so no class, setter
    // or act ever readies its Api's data by hand. Before the manifest, so
    // the hosts it clones meet them resident.
    const declaring = (SecurityApi.decoratedApiClasses() as Array<{ needs?: readonly ApiNeed[] }>).filter(
      (a) => Array.isArray(a.needs) && a.needs.length > 0,
    );
    await StuffApi.ready(...declaring);
    console.info(`AppBootstrap: ${declaring.length} Api(s)' needs stood`);

    // ⭐ The manifest, the spawn sweep and the first roster pass are the
    // SYSTEM acting (call-security pass D3): nobody in the world asked for
    // them, and what they arm inherits it. The relay readers below are not
    // — their inbound traffic belongs to whoever it is from.
    const booted = await ExecutionContextApi.runAsSystem('boot', () => BootstrapManager.run());

    // The boot-time SPAWN sweep — the world stands at target on a fresh
    // boot, not a game-day later: every producer's floor row (a template
    // with an authored `censusKey` + home `container:`) is drawn until
    // its region declines. Enforce is the platform default; an operator
    // who flips `residency.spawn.mode` to observe gets a report only.
    // A deliberate POST-MANIFEST sequencer line (not a boot entry, P2):
    // it counts the live population the manifest just cloned, and the
    // manifest cannot express "after everything".
    const spawned = await ExecutionContextApi.runAsSystem('boot', () => ResidencyApi.spawnNow());
    console.info(
      `ResidencyApi: boot spawn sweep — ${spawned.placed} placed, ` +
        `${spawned.declined} region(s) at target of ${spawned.regions}`,
    );

    // ⭐⭐ The boot audit (money-sweep D9) — ONCE, after the warm, the pack
    // reconcile and the residency pin roll (the manifest), and before the
    // listener opens: the moment every snapshot the world will stand up at
    // boot has stood, and no person can act. A shortfall is written off on
    // the record; a surplus and an incomplete read post nothing and say so
    // (`reserve supply`, and the log). Before the roster pass, whose wages
    // move coin while it reads.
    await ExecutionContextApi.runAsSystem('boot', () => BankingApi.bootAudit());

    // ⭐⭐ The floor catches up (#319) — what ended while the server was down
    // is counted HERE, while no person can act: a guild's vote is weighed by
    // its members, and a group keeps no date for when one came. It also arms
    // each body's wake, which no process carries over. A sequencer line, not
    // a boot entry (P2): the bodies are other packs' documents, and nothing
    // stays resident for it.
    const floorsFrom = Date.now();
    const floors = await ExecutionContextApi.runAsSystem('boot', () => FloorApi.catchUp());
    console.info(
      `FloorApi: ${floors.length} bodies with something under way caught up in ${Date.now() - floorsFrom} ms` +
        `${floors.map((f) => ` · ${f.body} ${Math.round(f.tookMs)} ms${f.failed !== null ? ', FAILED' : ''}`).join('')}`,
    );

    // The IMMEDIATE employment roster pass — on-shift state must be
    // correct at boot. A deliberate POST-MANIFEST sequencer line (not a
    // boot entry, P2): the Businesses it walks are other packs' manifest
    // entries, which platform dependsOn edges cannot name without
    // coupling to optional packs. The RECURRING tick is the
    // EmploymentEngine singleton's (manifest-booted).
    ExecutionContextApi.runAsSystem('boot', () => EmploymentApi.tickRoster());

    // Twitch relay — install the outbound DI port + wire the presence-gated
    // EventSub reader. Inert until a channel is seeded AND a player tunes
    // in (and a reader token is configured); safe to boot unconditionally.
    TwitchRelayReader.get().boot();
    // YouTube read-only relay reader — presence-gated per-liveChatId. Inert
    // until a player tunes a live YouTube channel (and the env reader
    // account is configured); safe to boot unconditionally.
    YoutubeRelayReader.get().boot();
    // Kick read-only relay reader — webhook-subscription presence-gated.
    // Inert until a player tunes a Kick channel (and KICK_* env is
    // configured); safe to boot unconditionally.
    KickRelayReader.get().boot();

    // ⭐ Nobody is let in until the places the boot is standing up have stood
    // (owner, 2026-12-28; #303, #68). The roster pass brings up the houses
    // and what they reach, their kept goods one by one; a person who woke in
    // one of them the moment the doors opened waited 21 s for it. The world
    // is still closed and its clock still held, so nobody acts in a room
    // half laid down, and the port still answers with the maintenance page.
    await AppBootstrap.placesStood(booted);

    // ⭐ …and the world opens HERE, with every subsystem above booted, so
    // the first beat any brain runs meets a complete world.
    // The clock starts with it: it held at its restored instant through the
    // boot (the clock stands still while the world is down).
    WorldClockApi.resume();
    AppApi.openWorld();
    console.info('AppBootstrap: world open — the cast may act');

    // ⭐ The build that is running, read from the checkout,
    // and this boot on the box's ledger (the boot report's row): how long it took
    // and whether the stop before it was a crash.
    // A root of its own: `GitApi.head` admits only a root that names `boot`
    // with nothing above it.
    const version = await ExecutionContextApi.runRoot(null, 'system:boot', () => MasterFollower.get().build(), {
      acting: { system: 'boot' },
    });
    const tookMs = Date.now() - startedAt;
    // ⭐ The boot report: what the boot did to the database that
    // nobody asked it to — one block in the log, the same facts on the row.
    const report = {
      indexesDropped,
      titlesRegranted: packResults.flatMap((r) => r.requires.titlesRegranted.map((e) => `${r.packId}: ${e}`)),
      rowsLeftOut: packResults.flatMap((r) =>
        r.requires.skippedSold.map((s) => `${r.packId}: ${s.path} — held by ${s.heldBy}`)
      ),
      installErrors: packResults.flatMap((r) =>
        r.failure ? [`${r.packId}: ${r.failure.step} — ${r.failure.error}`] : []
      ),
    };
    await new UpdateEvent().fill({
      kind: 'boot',
      at: startedAt,
      sha: version.sha,
      version: version.stamp(),
      tookMs,
      ...(crash !== undefined ? { crash } : {}),
      ...report,
    }).save();
    console.info(
      `AppBootstrap: ${version.isKnown() ? `${version.label()} — build ${version.shortSha()}` : 'no build to name'}` +
        ` · booted in ${Math.round(tookMs / 1000)} s` +
        (crash === undefined ? ' · first boot on this ledger' : crash ? ' · the last stop was a CRASH' : ''),
    );
    const section = (title: string, lines: string[]): string =>
      `  ${title}: ${lines.length === 0 ? 'none' : lines.length}` + lines.map((l) => `\n    ${l}`).join('');
    const loud = report.indexesDropped.length + report.rowsLeftOut.length + report.installErrors.length > 0;
    (loud ? console.warn : console.info)(
      'AppBootstrap: the boot report\n' +
        [
          section('indexes dropped', report.indexesDropped),
          section('titles re-granted', report.titlesRegranted),
          section('rows left out', report.rowsLeftOut),
          section('install errors', report.installErrors),
        ].join('\n'),
    );

    // ⭐ Following master: inert unless `SAXONBERG_FOLLOW`
    // names a ref. After the boot row, so its first look reads this boot.
    MasterFollower.get().boot();
  }

  /**
   * The longest the doors wait for a place, ms. The launch world's take about
   * 20 s on a quiet development box; a slower
   * machine has several times that, and one place that never finishes keeps
   * everybody out for no longer. Far inside the ten minutes the box's
   * `update.sh` gives a restart.
   */
  private static readonly PLACES_LIMIT_MS = 120_000;

  /**
   * Wait for the places being stood up; name what is late in the log and to
   * whoever keeps it, and time the zones over it all and over what the boot
   * list named (`booted`).
   */
  private static async placesStood(booted: readonly string[]): Promise<void> {
    const from = Date.now();
    const { stood, late } = await ExecutionContextApi.runAsSystem('boot', () =>
      StuffApi.settled(AppBootstrap.PLACES_LIMIT_MS),
    );
    const took = `${((Date.now() - from) / 1000).toFixed(1)} s`;
    console.info(`AppBootstrap: the places stood in ${took}${stood.length > 0 ? ` — ${stood.join(', ')}` : ''}`);
    // ⭐ The zones over them on their own, so a heavy root shows: every place
    // waits for its zone and the zones above it.
    const over = [...new Set([...booted, ...stood, ...late].flatMap((path) => Template.ancestorPaths(path)))];
    const timed = over
      .flatMap((path) => StuffApi.findByIdentityPath<Stuff>(path))
      .filter((above) => above instanceof Zone)
      .map((zone) => ({ path: zone.getIdentityPath() ?? '', ms: zone.getStoodMs() ?? 0 }))
      .sort((a, b) => b.ms - a.ms);
    console.info(
      `AppBootstrap: ${timed.length} zones over what the start stood, made in ${timed.reduce((sum, z) => sum + z.ms, 0).toFixed(0)} ms` +
        (timed.length > 0 ? `, slowest ${timed.slice(0, 3).map((z) => `${z.path} ${z.ms.toFixed(0)} ms`).join(', ')}` : ''),
    );
    if (late.length === 0) return;
    console.warn(`AppBootstrap: the doors open without ${late.join(', ')} — not stood after ${took}`);
    for (const path of late) {
      await DiagnosticApi.record({
        path,
        severity: 'error',
        message: `the world opened without it: it was still being stood up ${took} into the wait. Whoever goes there waits for it.`,
      }).catch((err: unknown) => console.error(`AppBootstrap: the keeper of ${path} was not told:`, err));
    }
  }

  /**
   * Graceful-shutdown counterpart to `run()`. Owns the backend-layer
   * teardown that must run before the process exits — currently the
   * world-clock snapshot so the next boot resumes continuously.
   * Invoked from `Server.stop()`; kept here (not in `services/`) so
   * transport code stays free of engine concerns.
   */
  public static async shutdown(stop: PlannedStop | null = null): Promise<void> {
    // ⭐ Each phase timed (#197): a wire world's stop measured 40–70 s while
    // its capture took 1–5 s, so the line names where the rest went.
    const t0 = Date.now();
    const phases: string[] = [];
    let mark = t0;
    const lap = (name: string): void => {
      const now = Date.now();
      phases.push(`${name} ${now - mark} ms`);
      mark = now;
    };
    try {
      await WorldClockApi.shutdown();
    } catch (err) {
      console.error('AppBootstrap: world-clock shutdown failed:', err);
    }
    lap('clock');
    try {
      // Drain the record layer's write buffer. It is deliberately
      // async-batched — the frame write is the highest-volume one in the
      // system and must never sit on the render hot path — so a clean
      // shutdown is the one moment the last interval's worth of
      // scrollback can be saved rather than dropped.
      await RecordApi.flush();
    } catch (err) {
      console.error('AppBootstrap: record-layer flush failed:', err);
    }
    lap('record layer');
    try {
      // Keep the open play buckets (standing plan D8): the minutes of play
      // since each bucket opened are draw's raw facts, and a stop would
      // drop them. ⚠ A ROOT of its own, never `runAsSystem` (#197): the
      // stop arrives under the `stop` root, where `runAsSystem` pushes a
      // frame above it and `SystemRootOf('shutdown')` refused every stop.
      await ExecutionContextApi.runRoot(null, 'system:shutdown', () => StandingApi.flushPlay(), {
        acting: { system: 'shutdown' },
      });
    } catch (err) {
      console.error('AppBootstrap: play-bucket flush failed:', err);
    }
    lap('play buckets');
    // The world's persistable singletons — venue rooms, stock counters —
    // capture at establish and at the residency sweep; a stop between two
    // sweeps would lose everything consigned or placed since (the
    // libations live drive watched a dev restart empty the cash-and-carry
    // counter). Capture each one, best-effort, before the process ends.
    //
    // ⭐ ASKED, not remembered — but asked by the persistence subsystem,
    // not by this file. The sweep reads the whole registry, and that read
    // is gated on the calling function; a backend class has no dispatched
    // frame, so it could never be a recognized caller. The loop lives on
    // `PersistableLogic.captureAtShutdown`, which is also where the
    // knowledge of who wants a capture already lives.
    //
    // ⚠ This briefly kept a `PersistableRegistry` that hosts enrolled
    // themselves into. It was a third index of Stuff holding no fact the
    // objects did not already hold — and the loop re-derived every one of
    // them on read anyway (`isPersistable`, a null key, `isDestroyed`),
    // which is the tell that a cache is buying nothing.
    const r = await PersistableApi.captureAtShutdown();
    lap('capture');
    console.info(
      `AppBootstrap: shutdown captured ${r.captured} persistable host(s) in ${r.ms} ms (${r.failed} failed)`,
    );
    try {
      // ⭐ The content stores' writes in flight land before the process
      // ends (P32): a row, a document or a source file a writer is saving
      // is kept, not cut off mid-section. Last before the stop row, so a write
      // the save above queued is waited for too; each queue drains as it stands.
      await Promise.all([TemplateApi.settleWrites(), DocumentApi.settleWrites(), SourceTreeApi.settleWrites()]);
    } catch (err) {
      console.error('AppBootstrap: the content write queues did not settle:', err);
    }
    // ⭐ The stop on the box's ledger: the next boot reads it
    // and knows this was not a crash. A planned stop (a countdown ran — the
    // PM's `reboot`, or an armed signal) says why and who asked, and its
    // `at` is its ZERO, so the next boot's `at + tookMs` less it is the
    // reboot's measured span — the next estimate. An unwarned stop is
    // `planned: false`, at the moment it was written.
    try {
      const version = AppApi.version();
      await new UpdateEvent().fill({
        kind: 'stop',
        at: stop?.planned ? stop.since : Date.now(),
        sha: version.sha,
        version: version.stamp(),
        ...(stop?.reason ? { reason: stop.reason } : {}),
        ...(stop?.by ? { by: stop.by } : {}),
        saved: r.captured,
        saveMs: r.ms,
        planned: stop?.planned ?? false,
      }).save();
    } catch (err) {
      console.error('AppBootstrap: the stop row was not written (the next boot will read a crash):', err);
    }
    lap('stop row');
    console.info(`AppBootstrap: shutdown took ${Date.now() - t0} ms — ${phases.join(' · ')}`);
  }
}
