/**
 * arrival — where the visitor came from (stream arrival D7, D2).
 *
 * ⭐ Decided ONCE per tab, on a load that is not a sign-in's return, and kept
 * in `sessionStorage` so it survives the provider's round trip (which drops
 * the query): the **door** (the word a tagged link names), the **carrier**
 * whose video plays, and the program a link **asked** for.
 *
 * | the load                                             | door     | carrier        |
 * |------------------------------------------------------|----------|----------------|
 * | `?from=twitch` · `youtube` · `kick`                  | that     | that           |
 * | `?from=stream`, the referrer names a carrier         | `stream` | the referrer's |
 * | `?from=stream`, no such referrer                     | `stream` | Twitch         |
 * | no `from`; the referrer is twitch.tv / youtube.com / youtu.be / kick.com | that carrier's word | that |
 * | anything else                                        | none     | none           |
 *
 * `?watch=<name>` is kept only when it is a program's short name by
 * pattern, and only as a QUESTION to `/api/front`: the name used afterward
 * is the one the answer gives. Nothing a link supplies is ever a channel.
 *
 * The remembered sign-in method (`via=` on a successful return) only ORDERS
 * the buttons; the carrier both starts the video and orders them.
 *
 * `?ad=<path>` (hiring D16) is a separate fact, kept on ANY load that names
 * a well-formed ad path — not only the first — and taken once on entering
 * the world, where the game is asked `job ad <path>`.
 */

import type { ArrivalDoor, ProgramCarrier, ProgramListing, WatchTarget } from "@saxonberg/types";

/** What the tab knows of how the visitor arrived. */
export interface Arrival {
  door: ArrivalDoor | null;
  carrier: ProgramCarrier | null;
  /** The program a link asked for — a question, never an answer. */
  watch: string | null;
}

/** A sign-in provider's key. */
export type Provider = "google" | "twitch" | "kick";

const ARRIVAL_KEY = "saxonberg.arrival";
const PROVIDER_KEY = "saxonberg.lastProvider";
const NAME_RE = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])$/;
const CARRIERS: readonly ProgramCarrier[] = ["twitch", "youtube", "kick"];
const NONE: Arrival = { door: null, carrier: null, watch: null };

/** The carrier a referrer's host names, or null. */
function carrierOfReferrer(referrer: string): ProgramCarrier | null {
  let host = "";
  try {
    host = new URL(referrer).hostname.toLowerCase();
  } catch {
    return null;
  }
  const is = (domain: string): boolean => host === domain || host.endsWith(`.${domain}`);
  if (is("twitch.tv")) return "twitch";
  if (is("youtube.com") || is("youtu.be")) return "youtube";
  if (is("kick.com")) return "kick";
  return null;
}

/**
 * Read the door from one load (pure — D7's table). `search` is the page's
 * query, `referrer` the document's. A load carrying `auth=` is a sign-in's
 * RETURN and never decides (a Twitch OAuth return would read as *came from
 * Twitch*).
 */
export function readArrival(search: string, referrer: string): Arrival | null {
  const q = new URLSearchParams(search);
  if (q.has("auth")) return null;
  const from = (q.get("from") ?? "").toLowerCase();
  const watchRaw = (q.get("watch") ?? "").trim().toLowerCase();
  const watch = NAME_RE.test(watchRaw) ? watchRaw : null;
  const ref = carrierOfReferrer(referrer);
  if ((CARRIERS as readonly string[]).includes(from)) {
    return { door: from as ArrivalDoor, carrier: from as ProgramCarrier, watch };
  }
  if (from === "stream") return { door: "stream", carrier: ref ?? "twitch", watch };
  if (from === "" && ref) return { door: ref, carrier: ref, watch };
  return null;
}

/**
 * The tab's arrival — decided on the first load that can decide it, and
 * never re-made. Storage blocked (a private window) → no origin.
 */
export function arrival(): Arrival {
  try {
    const kept = window.sessionStorage.getItem(ARRIVAL_KEY);
    if (kept) return JSON.parse(kept) as Arrival;
    const read = readArrival(window.location.search, document.referrer);
    if (read === null) {
      // A sign-in return decides nothing; any other load decides "none".
      if (!new URLSearchParams(window.location.search).has("auth")) {
        window.sessionStorage.setItem(ARRIVAL_KEY, JSON.stringify(NONE));
      }
      return NONE;
    }
    window.sessionStorage.setItem(ARRIVAL_KEY, JSON.stringify(read));
    return read;
  } catch {
    return NONE;
  }
}

/** Remember the method a sign-in SUCCEEDED with (`via=`) — never on a click. */
export function rememberProvider(via: string | null): void {
  if (via !== "google" && via !== "twitch" && via !== "kick") return;
  try {
    window.localStorage.setItem(PROVIDER_KEY, via);
  } catch {
    // Storage blocked: nothing to remember with.
  }
}

/** The remembered sign-in method, or null. */
export function lastProvider(): Provider | null {
  try {
    const v = window.localStorage.getItem(PROVIDER_KEY);
    return v === "google" || v === "twitch" || v === "kick" ? v : null;
  } catch {
    return null;
  }
}

/** The provider a carrier signs in with (YouTube → Google). */
export function providerOfCarrier(carrier: ProgramCarrier | null): Provider | null {
  if (carrier === "youtube") return "google";
  return carrier;
}

/**
 * The sign-in buttons' order (D7): the carrier's provider first, else the
 * remembered one, else Google · Twitch · Kick.
 */
export function providerOrder(
  carrier: ProgramCarrier | null,
  remembered: Provider | null,
): Provider[] {
  const base: Provider[] = ["google", "twitch", "kick"];
  const first = providerOfCarrier(carrier) ?? remembered;
  return first ? [first, ...base.filter((p) => p !== first)] : base;
}

/**
 * ⭐ The carrier the front page plays a live program on (front-page D17): the
 * arrival's own when the program has a feed there, else the first of the
 * program's proven feeds (Twitch · YouTube · Kick) — the broadcast that is set
 * and live plays for every visitor. Null when it is not live or has no feed.
 */
export function playingCarrier(
  listing: ProgramListing | null | undefined,
  a: Arrival = arrival(),
): ProgramCarrier | null {
  if (!listing?.live) return null;
  if (a.carrier && listing.feeds[a.carrier]) return a.carrier;
  return CARRIERS.find((c) => Boolean(listing.feeds[c])) ?? null;
}

/**
 * ⭐ *Continue watching inside* (front-page D17): the tab's arrival takes the
 * carrier the page is playing, so the shipped `--watch` path plays it inside
 * after sign-in. The door is left as it was (it orders the buttons).
 */
export function continueWatching(carrier: ProgramCarrier): void {
  try {
    const next: Arrival = { ...arrival(), carrier };
    window.sessionStorage.setItem(ARRIVAL_KEY, JSON.stringify(next));
  } catch {
    // Storage blocked: the page plays it; inside it does not.
  }
}

/** The game socket's URL with the tab's door on it (`from=`). */
export function withDoor(url: string, a: Arrival = arrival()): string {
  if (!a.door) return url;
  return `${url}${url.includes("?") ? "&" : "?"}from=${a.door}`;
}

/**
 * ⭐ The video a program's listing plays on `carrier` — field for field the
 * target the server writes when the character arrives watching (D4), so the
 * player's `src` does not change at the one moment this build protects.
 * Null when the program has no feed there.
 */
export function targetOfListing(
  listing: ProgramListing | null | undefined,
  carrier: ProgramCarrier | null,
): WatchTarget | null {
  if (!listing || !carrier) return null;
  const channel = listing.feeds[carrier];
  if (!channel) return null;
  return carrier === "youtube"
    ? { platform: "youtube", channelId: channel }
    : { platform: carrier, channel };
}

/**
 * ⭐ What an entry asks to arrive watching (stream arrival D4) — the ONE
 * place the words are built, for the control's preview and its send alike:
 * the program's NAME (as the front page's answer gave it) and the carrier,
 * only while the arrival video is actually playing (live, a feed on that
 * carrier, not closed). Never a channel. Null when nothing is playing.
 */
export function arrivalWatching(
  listing: ProgramListing | null | undefined,
  closed: boolean,
  a: Arrival = arrival(),
): { program: string; carrier: ProgramCarrier } | null {
  if (closed || !listing?.live || !a.carrier) return null;
  if (!targetOfListing(listing, a.carrier)) return null;
  return { program: listing.name, carrier: a.carrier };
}

/** ` --watch <program> --<carrier>` for a command line, or "" (D4). */
export function watchSuffix(w: { program: string; carrier: ProgramCarrier } | null): string {
  return w ? ` --watch ${w.program} --${w.carrier}` : "";
}

/** A guest's socket URL with the two words on it (D4) — a guest runs no command. */
export function withGuestWatch(url: string, w: { program: string; carrier: ProgramCarrier } | null): string {
  if (!w) return url;
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}watch=${encodeURIComponent(w.program)}&carrier=${w.carrier}`;
}

/* ─────────── the ad a link named (hiring D16) ─────────── */

const AD_KEY = "saxonberg.adIntent";
/**
 * An ad's document path, by pattern: `<root>/ads/<leaf>` (hiring D2). A
 * link can only ever name an ad path; a well-formed path naming nothing is
 * the game's to refuse (`hiring-no-such-ad`), never the page's to guess.
 */
const AD_PATH_RE = /^(?:\/[a-z0-9][a-z0-9-]*)+\/ads\/[a-z0-9][a-z0-9-]*$/;

/** The ad a load names (`?ad=<path>`), by pattern — pure. Null when none or malformed. */
export function readAdIntent(search: string): string | null {
  const raw = (new URLSearchParams(search).get("ad") ?? "").trim();
  return AD_PATH_RE.test(raw) ? raw : null;
}

/**
 * ⭐ Keep the ad a load names (the front page's *apply* links) in
 * `sessionStorage`, so it survives the provider's round trip (which drops
 * the query), character select and enrollment; the `ad` key then leaves
 * the address bar, so a reload does not ask twice. A load naming none
 * leaves a kept one alone (a sign-in's return names none).
 */
export function captureAdIntent(): void {
  try {
    const params = new URLSearchParams(window.location.search);
    if (!params.has("ad")) return;
    const ad = readAdIntent(window.location.search);
    if (ad) window.sessionStorage.setItem(AD_KEY, ad);
    params.delete("ad");
    const rest = params.toString();
    window.history.replaceState({}, "", `${window.location.pathname}${rest ? `?${rest}` : ""}${window.location.hash}`);
  } catch {
    // Storage blocked: the link opens the page and nothing more.
  }
}

/**
 * ⭐ *Apply inside* (front-page D17): keep the guild's ad, as a `?ad=` link
 * would, so the game opens it on the first entry into the world.
 */
export function keepAdIntent(path: string): void {
  if (!AD_PATH_RE.test(path)) return;
  try {
    window.sessionStorage.setItem(AD_KEY, path);
  } catch {
    // Storage blocked: the person lands normally.
  }
}

/**
 * The kept ad, taken — returned once and forgotten, so the game asks for
 * it exactly once (`job ad <path>` on the first entry into the world).
 */
export function takeAdIntent(): string | null {
  try {
    const ad = window.sessionStorage.getItem(AD_KEY);
    window.sessionStorage.removeItem(AD_KEY);
    return ad && AD_PATH_RE.test(ad) ? ad : null;
  } catch {
    return null;
  }
}
