/**
 * HasLineMixin — **this person has a line and reaches it through what they
 * bear.**
 *
 * The Exchange build (aether-devices-slate § 12): a person's apps, licenses
 * and aether credentials live on their LINE — one `AetherLine`, the one host
 * of their software — never on the body and never on a device. A phone, the
 * guest's implant or a travel card is a carrier: a window onto the line
 * (`LineCarrierMixin`). Every working carrier borne shows it; there is no
 * pick (§ 12.1: two carriers borne both show a message). A shade reaches its
 * line by nature.
 *
 * Composed on `Avatar` — every player body: primary, shade, guest and the
 * sandbox bodies. ⚠ Never on an NPC (`Cast`, `Extra`): NPCs have no line,
 * and pay with physical cards (the requirements' collision).
 *
 * - **Issuing** a credential writes `getLine()` directly — no carrier needed.
 * - **Presenting** one needs a carrier: `lineShownTo(reader)`.
 * - **Running** an app's verb asks `appRefusal(app)` at the match.
 *
 * The carriers are DERIVED, the way the conferral substrate finds a borne
 * augment: what the body's slots hold, and the carried goods whose verbs sit
 * on its recency stack (every good lends `ring` outward). Nothing registers
 * itself.
 */

import type { MixinConstructor, FieldMeta } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { CommandContributions } from '../../api/command';
import { MixinApi } from '../../api/mixin';
import { StuffApi } from '../../api/stuff';
import { TemplatePaths } from '../paths';
import type { Refusal } from '../errors';
import type { AetherHosted } from './AetherHosted';
import type { LineCarrier } from './LineCarrier';
import { LineReach, type BlockedCarrier } from './LineReach';
import type AetherLine from '../../platform/idea/AetherLine';

/** The public shape of a person with a line. */
export interface HasLine {
  /** The live line, or `null` before it is opened. An issuer writes here with no carrier. */
  getLine(): AetherLine | null;
  /** Stand the line up: clone it, bind it to this person, restore its record. Idempotent. */
  openLine(): Promise<void>;
  /**
   * The key the line is filed under, or `null` for a line never filed (a
   * guest's, a sandbox body's).
   * @hook Default: the last segment of the identity path. `Avatar` answers
   *   `null` for a guest; the sandbox bodies answer `null`.
   */
  lineKey(): string | null;
  /** ⭐ How the line reaches this person right now, for `reader` (`null`: their own use). */
  lineReach(reader?: Stuff | null): LineReach;
  /** The line when it reaches this person for `reader`, else `null` — what a credential reader calls. */
  lineShownTo(reader: Stuff | null): AetherLine | null;
  /** Why `app`'s verb will not run now — reach first, then the line's own answer — or `null`. */
  appRefusal(app: Stuff & AetherHosted): Refusal | null;
  /** The aether sense active with no working borne tuner conferring it (a shade). */
  tunedByNature(): boolean;
  /** The carriers borne, working or not. */
  getCarriers(): readonly (Stuff & LineCarrier)[];
}

export function HasLineMixin<TBase extends MixinConstructor<Stuff>>(Base: TBase) {
  class HasLineMixin extends Base implements HasLine {
    static _mixinName = 'HasLineMixin';

    /** `apps` is the person's verb: their line, whatever carries it. */
    static commandContributions: CommandContributions = {
      self: ['platform/cmd/device/apps.yaml'],
      peers: [],
      environment: [],
    };

    static fieldMeta: FieldMeta = {
      // The line goes with its person (the destruct cascade, slot 2.5); its
      // record stays filed at the Exchange.
      _line: { ref: 'instance', lifetime: 'owned' },
    };

    /** The live line. Runtime — its record is filed by the Exchange, never on the body. */
    private _line: AetherLine | null = null;

    /** One open at a time. Runtime only. */
    private _opening: Promise<void> | null = null;

    getLine(): AetherLine | null {
      return this._line !== null && !this._line.isDestroyed() ? this._line : null;
    }

    openLine(): Promise<void> {
      if (this.getLine() !== null) return Promise.resolve();
      this._opening ??= this.standLine().finally(() => {
        this._opening = null;
      });
      return this._opening;
    }

    private async standLine(): Promise<void> {
      const me = this as unknown as Stuff;
      const line = await StuffApi.clone<AetherLine>(TemplatePaths.line);
      line.setAppUser(me);
      this._line = line;
      await line.restoreFor(me);
    }

    lineKey(): string | null {
      const id = (this as unknown as Stuff).getIdentityPath();
      if (!id) return null;
      const tail = id.slice(id.lastIndexOf('/') + 1);
      return tail.length > 0 ? tail : null;
    }

    lineReach(reader: Stuff | null = null): LineReach {
      const me = this as unknown as Stuff;
      const through: (Stuff & LineCarrier)[] = [];
      const blocked: BlockedCarrier[] = [];
      for (const carrier of this.getCarriers()) {
        const why = carrier.lineRefusalFor(me, reader);
        if (why === null) through.push(carrier);
        else blocked.push({ carrier, why });
      }
      const byNature = through.length === 0 && this.tunedByNature();
      return new LineReach(this.getLine(), through, byNature, blocked);
    }

    lineShownTo(reader: Stuff | null): AetherLine | null {
      return this.lineReach(reader).ok() ? this.getLine() : null;
    }

    /**
     * Why `app`'s verb will not run now — reach first, then the line's own
     * answer — or `null`.
     *
     * @nothing the app rides the field, or reaches and runs.
     */
    appRefusal(app: Stuff & AetherHosted): Refusal | null {
      // ⭐ An app that rides the field (Messages) is never gated here: its
      // verbs ask the person's comms, which HOLDS a line that cannot go yet
      // and sends it when it can (held, never silent — D8).
      if (this.getLine()?.appRidesField(app)) return null;
      const reach = this.lineReach(null);
      const why = reach.refusal(app);
      if (why !== null) return why;
      return this.getLine()?.appRefusal(app) ?? null;
    }

    tunedByNature(): boolean {
      const me = this as unknown as Stuff;
      if (!MixinApi.isActive(me, 'AetherMixin')) return false;
      // Tuned, and no borne device is what tunes it: tuned by nature.
      return !this.borne().some(
        (a) =>
          MixinApi.isAugment(a) &&
          a.conferralRefusal() === null &&
          a.confers().includes('AetherMixin'),
      );
    }

    getCarriers(): readonly (Stuff & LineCarrier)[] {
      return this.borne().filter((o): o is Stuff & LineCarrier => MixinApi.isLineCarrier(o));
    }

    /**
     * What this body bears: what its slots hold, and the carried things
     * whose verbs sit on its recency stack.
     */
    private borne(): Stuff[] {
      const me = this as unknown as Stuff;
      const out: Stuff[] = [];
      const add = (o: Stuff): void => {
        if (!out.includes(o)) out.push(o);
      };
      if (MixinApi.isSlotted(me)) {
        for (const occupants of me.getAllOccupants().values()) {
          for (const o of occupants) add(o);
        }
      }
      if (MixinApi.isCommandGiver(me)) {
        for (const o of me.getCommandSources('environment')) add(o);
      }
      return out;
    }

  }
  return HasLineMixin;
}
