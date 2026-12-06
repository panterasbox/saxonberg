/**
 * ModerationNode — **where an expression lands**, as moderation reads it.
 *
 * Every line a person says lands somewhere, and every somewhere sits in an
 * extent (moderation-slate § 3). A node is that somewhere named as a key:
 *
 * | key | what |
 * |---|---|
 * | `realm` | everywhere — the Constabulary's reach |
 * | `place:<path>` | a place, and every place beneath it in the path tree |
 * | `channel:<subject id>` | one persistent channel |
 * | `relay:<service>:<channel key>` | one relayed stream chat (Twitch, …) |
 *
 * One coverage rule, {@link ModerationNode.covers}: the realm covers
 * everything, a place covers itself and its sub-paths, a channel or a relay
 * covers only itself. It is the only coverage rule in the subsystem — a
 * sanction's reach, a seat's reach and a node mode all ask it.
 *
 * ⚠ Not `Extent` (that is title) and not `Scope` (reactions, MQL and the
 * sandbox all use that word). Module category: a named value object.
 */

/** The four kinds of node. */
export type ModerationNodeKind = 'realm' | 'place' | 'channel' | 'relay';

const PLACE_RE = /^place:(\/[^\s]*)$/;
const CHANNEL_RE = /^channel:([^\s:]+)$/;
const RELAY_RE = /^relay:([a-z]+):([^\s]+)$/;

export class ModerationNode {
  private readonly _key: string;
  private readonly _kind: ModerationNodeKind;
  /** The path, channel id or relay key after the kind prefix ('' for the realm). */
  private readonly _rest: string;

  /**
   * Build a node from its key. ⚠ Throws on a malformed key: a node is
   * written by code, never typed by a player, so a bad one is a defect.
   */
  constructor(key: string) {
    const k = String(key ?? '').trim();
    if (k === 'realm') {
      this._key = k;
      this._kind = 'realm';
      this._rest = '';
      return;
    }
    const place = PLACE_RE.exec(k);
    if (place) {
      // A trailing slash names the same place; normalize so `covers` is exact.
      const path = place[1]!.length > 1 ? place[1]!.replace(/\/+$/, '') : place[1]!;
      this._key = `place:${path}`;
      this._kind = 'place';
      this._rest = path;
      return;
    }
    if (CHANNEL_RE.test(k)) {
      this._key = k;
      this._kind = 'channel';
      this._rest = k.slice('channel:'.length);
      return;
    }
    if (RELAY_RE.test(k)) {
      this._key = k;
      this._kind = 'relay';
      this._rest = k.slice('relay:'.length);
      return;
    }
    throw new Error(`ModerationNode: '${k}' is not a node key (realm · place:<path> · channel:<id> · relay:<service>:<key>)`);
  }

  /** The stored form — what a record row carries in `node`. */
  key(): string {
    return this._key;
  }

  kind(): ModerationNodeKind {
    return this._kind;
  }

  /** The place's path, the channel's id or the relay's `<service>:<key>`; '' for the realm. */
  target(): string {
    return this._rest;
  }

  /**
   * ⭐ Does this node cover `other`? The realm covers every node; a place
   * covers itself and every place whose path is beneath it; a channel and a
   * relay cover only themselves. A place never covers a channel — a channel
   * is not anywhere in the path tree.
   */
  covers(other: ModerationNode): boolean {
    switch (this._kind) {
      case 'realm':
        return true;
      case 'place': {
        if (other._kind !== 'place') return false;
        if (this._rest === '/') return true;
        return other._rest === this._rest || other._rest.startsWith(`${this._rest}/`);
      }
      default:
        return other._key === this._key;
    }
  }

  /**
   * Words for the node when nothing better is known — the realm, a place's
   * leaf, a channel or a relay by its key. A caller that knows a channel's
   * name (the public log) words it itself.
   *
   * ⭐ A member's home (`place:/home/<key>` and beneath) is **a home** —
   * never its key, which names the member (privacy-holes D12): the public
   * log prints the node, and must never say whose.
   */
  label(): string {
    switch (this._kind) {
      case 'realm':
        return 'the realm';
      case 'place': {
        if (this.isHome()) return 'a home';
        const leaf = this._rest.slice(this._rest.lastIndexOf('/') + 1);
        return leaf === '' ? 'the realm' : leaf.replace(/[-_]/g, ' ');
      }
      case 'channel':
        return `a channel`;
      case 'relay': {
        const service = this._rest.slice(0, this._rest.indexOf(':'));
        return `${service.charAt(0).toUpperCase()}${service.slice(1)} chat`;
      }
    }
  }

  /** Is this node a member's home, or a place beneath one (`place:/home/<key>[/…]`)? */
  isHome(): boolean {
    return this._kind === 'place' && /^\/home\/[^/]+(?:\/|$)/.test(this._rest);
  }

  equals(other: ModerationNode): boolean {
    return other._key === this._key;
  }

  toString(): string {
    return this._key;
  }
}
