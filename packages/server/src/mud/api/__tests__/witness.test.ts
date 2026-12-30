/**
 * Witness pattern tests — exercises the optional Witness hooks on
 * Containable / Mobile / Container / Exitable / HasInteractive that
 * fire from the chokepoint Apis (`ContainmentApi.move`,
 * `Mobile.traverse`, `ConnectionApi.transfer` / `detach`).
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach } from 'vitest';
import { ContainmentApi, ContainmentError } from '../containment';
import { ConnectionApi } from '../connection';
import { ShadowApi } from '../shadow';
import { StuffApi } from '../stuff';
import { Stuff } from '../../lib/stuff/Stuff';
import { Shadow } from '../../lib/stuff/Shadow';
import { Idea } from '../../lib/stuff/Idea';
import {
  ContainableMixin,
  type Containable,
} from '../../lib/spatial/Containable';
import { DestructError, type VetoResult } from '../../lib/errors';
import { ContainerMixin, type Container } from '../../lib/spatial/Container';
import { ExitableMixin, type Exitable } from '../../lib/boundary/Exitable';
import { MobileMixin, type Mobile } from '../../lib/spatial/Mobile';
import Exit, { type TraversalGuard } from '../../lib/boundary/Exit';
import { buildAllModes } from '../../lib/locomotion/__tests__/test-helpers';
import { HasInteractiveMixin } from '../../lib/connection/HasInteractive';
import Interactive from '../../platform/idea/Interactive';
import { SecurityError } from '../../lib/security/errors';
import { Shadowing } from '../../lib/security/decorators';
import { makeStuff } from '../../lib/security/__tests__/test-setup';
import { LocomotionApi } from '../locomotion';
import { ExecutionContextApi } from '../execution-context';
import { LocomotionLogic } from '../../platform/idea/api/LocomotionLogic';

/** The bare crossing is a participant contract: run as a legitimate carrier. */
function asCarrier<T>(fn: () => Promise<T>): Promise<T> {
  return ExecutionContextApi.run(null, LocomotionLogic, 'carry', undefined, fn);
}

class HookableThing extends ContainableMixin(Idea) {
  public moves: Array<[
    (Stuff & Container) | null,
    (Stuff & Container) | null,
  ]> = [];
  public veto: VetoResult | null = null;

  canMove?(_to: (Stuff & Container) | null): VetoResult {
    return this.veto ?? { ok: true };
  }
  onMoved?(
    from: (Stuff & Container) | null,
    to: (Stuff & Container) | null
  ): void {
    this.moves.push([from, to]);
  }
}

class HookableBox extends ContainableMixin(ContainerMixin(Idea)) {
  public adds: Array<Stuff & Containable> = [];
  public removes: Array<Stuff & Containable> = [];
  public addVeto: VetoResult | null = null;
  public removeVeto: VetoResult | null = null;

  override canAddContainable(_item: Stuff & Containable): VetoResult {
    return this.addVeto ?? { ok: true };
  }
  override canRemoveContainable(_item: Stuff & Containable): VetoResult {
    return this.removeVeto ?? { ok: true };
  }
  onContainableAdded?(item: Stuff & Containable): void {
    this.adds.push(item);
  }
  onContainableRemoved?(item: Stuff & Containable): void {
    this.removes.push(item);
  }
}

describe('Containment Witness hooks (ContainmentApi.move)', () => {
  beforeEach(() => {
    ShadowApi._clearAllForTesting();
    StuffApi.clearAll();
  });

  it('fires onContainableAdded on the destination, onContainableRemoved on the source, onMoved on the item', () => {
    const item = makeStuff(() => new HookableThing());
    const source = makeStuff(() => new HookableBox());
    const dest = makeStuff(() => new HookableBox());

    ContainmentApi.move(item, source);
    expect(source.adds).toEqual([item]);
    expect(item.moves).toEqual([[null, source]]);

    ContainmentApi.move(item, dest);
    expect(source.removes).toEqual([item]);
    expect(dest.adds).toEqual([item]);
    expect(item.moves).toHaveLength(2);
    expect(item.moves[1]).toEqual([source, dest]);
  });

  it('detach fires onMoved(from, null) and onContainableRemoved on the source', () => {
    const item = makeStuff(() => new HookableThing());
    const source = makeStuff(() => new HookableBox());
    ContainmentApi.move(item, source);
    ContainmentApi.move(item, null);
    expect(source.removes).toEqual([item]);
    expect(item.moves[1]).toEqual([source, null]);
  });

  it('canAddContainable veto throws ContainmentError and rolls back', () => {
    const item = makeStuff(() => new HookableThing());
    const dest = makeStuff(() => new HookableBox());
    dest.addVeto = { ok: false, reason: 'full' };
    expect(() => ContainmentApi.move(item, dest)).toThrow(ContainmentError);
    expect(item.getContainer()).toBeNull();
    expect(dest.adds).toEqual([]);
  });

  it('canMove veto on the item itself blocks before any other hook fires', () => {
    const item = makeStuff(() => new HookableThing());
    const dest = makeStuff(() => new HookableBox());
    item.veto = { ok: false, reason: 'rooted' };
    expect(() => ContainmentApi.move(item, dest)).toThrow(/rooted/);
    expect(dest.adds).toEqual([]);
  });
});

describe('setContainer lockdown', () => {
  beforeEach(() => {
    ShadowApi._clearAllForTesting();
    StuffApi.clearAll();
  });

  it('rejects direct setContainer calls from outside ContainmentApi', () => {
    const item = makeStuff(() => new HookableThing());
    const env = makeStuff(() => new HookableBox());
    expect(() => item.setContainer(env)).toThrow(SecurityError);
  });

  it('rejects direct setContainer(null) — detach goes through ContainmentApi.move', () => {
    const item = makeStuff(() => new HookableThing());
    const env = makeStuff(() => new HookableBox());
    ContainmentApi.move(item, env);
    expect(() => item.setContainer(null)).toThrow(SecurityError);
    // The legitimate detach succeeds.
    expect(() => ContainmentApi.move(item, null)).not.toThrow();
  });
});

describe('Traversal Witness hooks (the act LocomotionApi.go, the bare Mobile.traverse)', () => {
  /** One shared log, so the test can read the ORDER the hooks ran in. */
  let log: string[] = [];

  class HookableLocation
    extends ExitableMixin(ContainableMixin(ContainerMixin(Idea)))
    implements Exitable
  {
    public entered: Array<[unknown, Exit]> = [];
    public exited: Array<[unknown, Exit]> = [];
    public enterVeto: VetoResult | null = null;
    public exitVeto: VetoResult | null = null;

    override canExit(_mover: Stuff & Mobile & Containable, _via: Exit): VetoResult {
      log.push('canExit');
      return this.exitVeto ?? { ok: true };
    }
    override canEnter(_mover: Stuff & Mobile & Containable, _via: Exit): VetoResult {
      log.push('canEnter');
      return this.enterVeto ?? { ok: true };
    }
    override onEntered(mover: Stuff & Mobile & Containable, via: Exit): void {
      log.push('onEntered');
      this.entered.push([mover, via]);
    }
    override onExited(mover: Stuff & Mobile & Containable, via: Exit): void {
      log.push('onExited');
      this.exited.push([mover, via]);
    }
  }

  class HookableMover extends MobileMixin(ContainableMixin(Idea)) {
    public traverses: Array<Exit> = [];
    public refusal: TraversalGuard | null = null;

    override beforeTraverse(_via: Exit): TraversalGuard {
      log.push('beforeTraverse');
      return this.refusal ?? { ok: true };
    }
    override onTraversed(via: Exit): void {
      log.push('onTraversed');
      this.traverses.push(via);
    }
  }

  /** An exit that logs its gate and its apply hook. */
  class LoggingExit extends Exit {
    public override async canTraverse(
      mover: Stuff & Containable,
      mode?: string,
    ): Promise<TraversalGuard> {
      log.push('gate');
      return super.canTraverse(mover, mode);
    }
    public override async applyTraversal(): Promise<boolean> {
      log.push('apply');
      return false;
    }
  }

  function scene(): {
    source: HookableLocation;
    dest: HookableLocation;
    mover: HookableMover;
    exit: Exit;
  } {
    const source = makeStuff(() => new HookableLocation());
    const dest = makeStuff(() => new HookableLocation());
    const mover = makeStuff(() => new HookableMover());
    ContainmentApi.move(mover, source);
    const exit = StuffApi.createSync(() => new LoggingExit({
      direction: 'north',
      source: source as unknown as Stuff & Container,
      destination: dest as unknown as Stuff & Container,
    }));
    return { source, dest, mover, exit };
  }

  beforeEach(() => {
    ShadowApi._clearAllForTesting();
    StuffApi.clearAll();
    buildAllModes();
    log = [];
  });

  it('⭐ the act runs ONE sequence, in order: gate → the mover → the place left → the bare crossing (the way → apply → the place entered → the move → the witnesses)', async () => {
    const { source, dest, mover, exit } = scene();
    const guard = await LocomotionApi.go(mover, exit, 'walk');
    expect(guard).toEqual({ ok: true });
    expect(log).toEqual([
      'gate',
      'beforeTraverse',
      'canExit',
      'gate',
      'apply',
      'canEnter',
      'onExited',
      'onEntered',
      'onTraversed',
    ]);
    expect(mover.traverses).toEqual([exit]);
    expect(source.exited).toHaveLength(1);
    expect(dest.entered).toHaveLength(1);
    expect(mover.getContainer()).toBe(dest);
  });

  it('a canEnter veto is RETURNED as the refusal, and nothing moves', async () => {
    const { source, dest, mover, exit } = scene();
    dest.enterVeto = { ok: false, reason: 'sealed' };
    const guard = await LocomotionApi.go(mover, exit, 'walk');
    expect(guard).toEqual({ ok: false, gate: 'veto', mode: 'walk', reason: 'sealed' });
    expect(mover.getContainer()).toBe(source);
    expect(dest.entered).toEqual([]);
  });

  it("the mover's beforeTraverse refuses with its own gate, before apply or the places are asked", async () => {
    const { source, mover, exit } = scene();
    mover.refusal = { ok: false, gate: 'breakaway', reason: 'held' };
    const guard = await LocomotionApi.go(mover, exit, 'walk');
    expect(guard).toEqual({ ok: false, gate: 'breakaway', mode: 'walk', reason: 'held' });
    expect(log).toEqual(['gate', 'beforeTraverse']);
    expect(mover.getContainer()).toBe(source);
  });

  it('⭐ the bare crossing (#375) asks the way and the place entered — never the mover\'s beforeTraverse nor the place left\'s canExit', async () => {
    const { dest, mover, exit } = scene();
    mover.refusal = { ok: false, gate: 'breakaway', reason: 'would refuse if asked' };
    const guard = await asCarrier(() => mover.traverse(exit, 'walk', { silent: true }));
    expect(guard).toEqual({ ok: true });
    expect(log).toEqual(['gate', 'apply', 'canEnter', 'onExited', 'onEntered', 'onTraversed']);
    expect(mover.getContainer()).toBe(dest);
  });

  it('a canExit veto refuses the ACT and nothing moves; the bare crossing does not ask it', async () => {
    const { source, dest, mover, exit } = scene();
    source.exitVeto = { ok: false, reason: 'swim for it' };
    const refused = await LocomotionApi.go(mover, exit, 'walk');
    expect(refused).toEqual({ ok: false, gate: 'veto', mode: 'walk', reason: 'swim for it' });
    expect(mover.getContainer()).toBe(source);
    const carried = await asCarrier(() => mover.traverse(exit, 'walk'));
    expect(carried).toEqual({ ok: true });
    expect(mover.getContainer()).toBe(dest);
  });

  it('⚠ an unadmitted caller cannot carry a body through a way — it must act (LocomotionApi.go)', async () => {
    const { source, mover, exit } = scene();
    // The gate throws at the call (the proxy), before a promise exists.
    expect(() => mover.traverse(exit, 'walk', { silent: true })).toThrow(SecurityError);
    expect(mover.getContainer()).toBe(source);
  });
});

describe('HasInteractive Witness hooks (ConnectionApi)', () => {
  class HookableHolder extends HasInteractiveMixin(Idea) {
    public linkdead = 0;
    onLinkdead?(): void {
      this.linkdead++;
    }
  }

  beforeEach(() => {
    ShadowApi._clearAllForTesting();
    StuffApi.clearAll();
  });

  it('fires onLinkdead on last detach', async () => {
    const holder = makeStuff(() => new HookableHolder());
    const interactive = await StuffApi.create(
      () => new Interactive('sock-1', 'sess-1', { _id: 'u1' } as never)
    );
    interactive.transferTo(holder);
    interactive.detach();
    expect(holder.linkdead).toBe(1);
  });
});

describe('Witness hooks via shadows', () => {
  beforeEach(() => {
    ShadowApi._clearAllForTesting();
    StuffApi.clearAll();
  });

  it('a shadow overrides the host onMoved when both are defined', () => {
    class HostItem extends ContainableMixin(Idea) {
      public called: Array<[unknown, unknown]> = [];
      onMoved?(
        from: (Stuff & Container) | null,
        to: (Stuff & Container) | null
      ): void {
        this.called.push([from, to]);
      }
    }
    class WrappingShadow extends Shadow {
      public seen: Array<[unknown, unknown]> = [];
      @Shadowing('onMoved')
      wrap(
        from: (Stuff & Container) | null,
        to: (Stuff & Container) | null
      ): void {
        this.seen.push([from, to]);
        // Don't call down — the host's own hook is replaced.
      }
    }
    const item = makeStuff(() => new HostItem());
    const dest = makeStuff(() => new HookableBox());
    const shadow = makeStuff(() => new WrappingShadow());
    ShadowApi.attach(item, shadow);
    ContainmentApi.move(item, dest);
    expect(shadow.seen).toEqual([[null, dest]]);
    // Host's own hook didn't fire — shadow replaced it.
    expect(item.called).toEqual([]);
  });
});

describe('Destruct Witness hooks (StuffApi.destruct / forceDestruct)', () => {
  beforeEach(() => {
    ShadowApi._clearAllForTesting();
    StuffApi.clearAll();
  });

  class DestructHookable extends Idea {
    public veto: VetoResult | null = null;
    public destructCalled = 0;

    override canDestruct(): VetoResult {
      return this.veto ?? super.canDestruct();
    }
    override onDestruct(): void {
      this.destructCalled += 1;
    }
  }

  it('canDestruct veto throws DestructError and aborts the destroy chain', () => {
    const target = makeStuff(() => new DestructHookable());
    target.veto = { ok: false, reason: 'pinned' };
    expect(() => StuffApi.destruct(target)).toThrow(DestructError);
    expect(() => StuffApi.destruct(target)).toThrow(/pinned/);
    // The witness vetoed, so onDestruct never ran and the object
    // remains live in the registry.
    expect(target.destructCalled).toBe(0);
    expect(target.isDestroyed()).toBe(false);
  });

  it('onDestruct fires while target is still live, then destroy unregisters', () => {
    const target = makeStuff(() => new DestructHookable());
    StuffApi.destruct(target);
    expect(target.destructCalled).toBe(1);
    expect(target.isDestroyed()).toBe(true);
  });

  it('forceDestruct rejects calls from outside DestructController (narrow-entry pattern)', () => {
    // `forceDestruct` carries
    // `@CallSecurity(FromController(DestructController))` — the
    // narrow-entry pattern reserves this entry point for the verb
    // controller. Anything else (including a test file) is denied
    // by the gate before the body runs.
    const target = makeStuff(() => new DestructHookable());
    target.veto = { ok: false, reason: 'pinned' };
    expect(() => StuffApi.forceDestruct(target)).toThrow(
      /FromModule.*DestructController/,
    );
    expect(target.isDestroyed()).toBe(false);
    expect(target.destructCalled).toBe(0);
  });

  it('canDestruct absent → destruct proceeds normally', () => {
    class Bare extends Idea {}
    const target = makeStuff(() => new Bare());
    expect(() => StuffApi.destruct(target)).not.toThrow();
    expect(target.isDestroyed()).toBe(true);
  });
});

describe('forceMove narrow-entry gating (ContainmentApi.forceMove)', () => {
  beforeEach(() => {
    ShadowApi._clearAllForTesting();
    StuffApi.clearAll();
  });

  it('rejects calls from outside GotoController', () => {
    // `forceMove` carries
    // `@CallSecurity(FromModule('/platform/idea/cmd/author/GotoController'))`.
    // Anything else (including a test file) is denied by the gate
    // before the body runs.
    //
    // ⓘ It used to be an `AnyOf` over Goto AND Teleport. The TPA reform
    // moved object relocation onto `goto --subject` and `teleport` into
    // the tpa capability pack, which narrowed the gate to ONE arm — and
    // a kernel gate could not have named a pack's controller anyway.
    const item = makeStuff(() => new HookableThing());
    const dest = makeStuff(() => new HookableBox());
    expect(() => ContainmentApi.forceMove(item, dest)).toThrow(
      /GotoController/,
    );
    expect(item.getContainer()).toBeNull();
  });
});
