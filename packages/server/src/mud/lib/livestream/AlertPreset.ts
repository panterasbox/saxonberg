/**
 * AlertPreset — one alert kind's look, sound and words, read off an
 * `alert-preset` pack document at `/platform/alert-presets/<kind>`
 * (broadcast D9).
 *
 * ⭐ A preset is a ROW, not code: its brand (whose mark the alert
 * carries), its animation, how long it holds the lower third, and two
 * forms — **linked** (the supporter's account is linked: the character is
 * named) and **unlinked** (the platform name, the mark in outline, the
 * door). `tip`, `arrival` and `verdict` are always a character's act and
 * have no unlinked form; every platform kind must have one.
 *
 * The words are Liquid over `name`, `platform`, `count`, `months`; they are
 * rendered by the caller once an alert leaves the queue (a burst's words
 * name its count), and handed back to `toAlert`. Read by path when an
 * alert is raised (P7), never warmed at boot.
 *
 * @internal
 */

import type {
  StreamAlert,
  StreamAlertAnimation,
  StreamAlertBrand,
  StreamAlertKind,
} from '@saxonberg/types';
import {
  STREAM_ALERT_ANIMATIONS,
  STREAM_ALERT_BRANDS,
  STREAM_ALERT_KINDS,
} from '@saxonberg/types';

/** One form of an alert: its words (Liquid), its sound, a burst's per-gift sound. */
export interface AlertForm {
  words: string;
  sound: string;
  each?: string;
}

/**
 * ⭐ An alert as raised, before it is worded (broadcast D14): which preset,
 * which form, and the Liquid variables its words read. It waits unworded in
 * the queue (a burst's words name its count) and is worded as it leaves.
 */
export interface AlertDraft {
  kind: StreamAlertKind;
  /** The linked form (the character named) or the unlinked one (the door). */
  linked: boolean;
  rehearsal: boolean;
  /**
   * The words' variables: `name` (the character, the platform display name,
   * a raid's channel — *Rehearsal* on a rehearsal), `platform` (the
   * unlinked door's), `months` (a resub), `line` (a verdict, as the court
   * worded it).
   */
  vars: { name: string; platform?: string; months?: number; line?: string };
  /** A raid's viewers, or the gifts one support event carried. */
  count?: number;
}

/** The platform an unlinked rehearsal names — YouTube's kinds, else Twitch. */
const REHEARSAL_PLATFORM: Partial<Record<StreamAlertKind, string>> = {
  member: 'YouTube',
  superchat: 'YouTube',
};

/** The kinds that are always a character's act — no unlinked form. */
const ALWAYS_LINKED: readonly StreamAlertKind[] = ['tip', 'arrival', 'verdict'];

/** An alert preset, read and validated. @internal */
export class AlertPreset {
  private constructor(
    private readonly kind: StreamAlertKind,
    private readonly brand: StreamAlertBrand,
    private readonly animation: StreamAlertAnimation,
    private readonly seconds: number,
    private readonly linked: AlertForm,
    private readonly unlinked: AlertForm | null,
  ) {}

  /**
   * Build a preset from its row (the path's leaf is the kind). Throws
   * naming the kind on a malformed row — an authoring error, never a
   * quiet default.
   */
  public static fromData(kind: string, data: Record<string, unknown>): AlertPreset {
    if (!(STREAM_ALERT_KINDS as readonly string[]).includes(kind)) {
      throw new Error(`alert preset '${kind}': not an alert kind (${STREAM_ALERT_KINDS.join(', ')})`);
    }
    const k = kind as StreamAlertKind;
    const { brand, animation, seconds, linked, unlinked } = data;
    if (!(STREAM_ALERT_BRANDS as readonly unknown[]).includes(brand)) {
      throw new Error(`alert preset '${k}': 'brand' must be one of ${STREAM_ALERT_BRANDS.join(', ')}`);
    }
    if (!(STREAM_ALERT_ANIMATIONS as readonly unknown[]).includes(animation)) {
      throw new Error(`alert preset '${k}': 'animation' must be one of ${STREAM_ALERT_ANIMATIONS.join(', ')}`);
    }
    if (typeof seconds !== 'number' || !(seconds > 0)) {
      throw new Error(`alert preset '${k}': 'seconds' must be a positive number`);
    }
    const linkedForm = AlertPreset.formOf(k, 'linked', linked);
    let unlinkedForm: AlertForm | null = null;
    if (ALWAYS_LINKED.includes(k)) {
      if (unlinked !== undefined && unlinked !== null) {
        throw new Error(`alert preset '${k}': a ${k} is always a character's — it has no 'unlinked' form`);
      }
    } else {
      unlinkedForm = AlertPreset.formOf(k, 'unlinked', unlinked);
    }
    return new AlertPreset(
      k,
      brand as StreamAlertBrand,
      animation as StreamAlertAnimation,
      seconds,
      linkedForm,
      unlinkedForm,
    );
  }

  public getKind(): StreamAlertKind {
    return this.kind;
  }

  public getBrand(): StreamAlertBrand {
    return this.brand;
  }

  /** Whether the preset has an unlinked form (every platform kind does). */
  public hasUnlinked(): boolean {
    return this.unlinked !== null;
  }

  /** One form, a copy — null for the unlinked form of a kind that has none. */
  public form(linked: boolean): AlertForm | null {
    const f = linked ? this.linked : this.unlinked;
    return f ? { ...f } : null;
  }

  /**
   * ⭐ A rehearsal of this kind (`rodney alert <kind> [--unlinked]`): named
   * *Rehearsal* where the name goes. A kind that is always a character's
   * act (`tip`, `arrival`, `verdict`) rehearses its one, linked, form.
   */
  public rehearsal(unlinked: boolean): AlertDraft {
    const linked = !unlinked || this.unlinked === null;
    return {
      kind: this.kind,
      linked,
      rehearsal: true,
      vars: {
        name: 'Rehearsal',
        line: 'Rehearsal',
        ...(linked ? {} : { platform: REHEARSAL_PLATFORM[this.kind] ?? 'Twitch' }),
      },
    };
  }

  /**
   * The alert the overlay receives, with the words the caller rendered
   * from this preset's form. Throws for an unlinked alert of a kind with
   * no unlinked form — the caller asks `hasUnlinked` first.
   */
  public toAlert(o: {
    id: string;
    linked: boolean;
    words: string;
    count?: number;
    rehearsal: boolean;
  }): StreamAlert {
    const f = o.linked ? this.linked : this.unlinked;
    if (f === null) throw new Error(`alert preset '${this.kind}': no unlinked form`);
    const alert: StreamAlert = {
      id: o.id,
      alert: this.kind,
      brand: this.brand,
      animation: this.animation,
      linked: o.linked,
      words: o.words,
      sound: f.sound,
      seconds: this.seconds,
      rehearsal: o.rehearsal,
    };
    if (f.each !== undefined) alert.each = f.each;
    if (o.count !== undefined) alert.count = o.count;
    return alert;
  }

  /** Validate one form of a row. */
  private static formOf(kind: StreamAlertKind, which: 'linked' | 'unlinked', raw: unknown): AlertForm {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error(`alert preset '${kind}': '${which}' must be a map of words and sound`);
    }
    const { words, sound, each } = raw as Record<string, unknown>;
    if (typeof words !== 'string' || words.trim().length === 0) {
      throw new Error(`alert preset '${kind}': '${which}.words' must be a non-empty string`);
    }
    if (typeof sound !== 'string' || sound.trim().length === 0) {
      throw new Error(`alert preset '${kind}': '${which}.sound' must be a media key`);
    }
    if (each !== undefined && (typeof each !== 'string' || each.trim().length === 0)) {
      throw new Error(`alert preset '${kind}': '${which}.each' must be a media key`);
    }
    const form: AlertForm = { words, sound };
    if (typeof each === 'string') form.each = each;
    return form;
  }
}
