/**
 * The running build and the reboot, as the client words them (live-ops W4).
 *
 * `BuildSource` sends the facts (`BuildState`: the build, a scheduled
 * reboot, and from the reboot's zero that the world is rebooting, since
 * when, with the measured estimate); everything a player reads about them
 * is worded here, once, so the status bar, the phone's banner and
 * pull-down, the dropped row, the command bar and the reconnect banner
 * cannot disagree.
 *
 * ⭐ The arithmetic is the client's: nothing on the server ticks per
 * second. A countdown is `reboot.at − now`; *back in about* is
 * `since + estimateMs − now`; *taking longer than usual* is past twice the
 * estimate (D16 — the maintenance page computes the same from the same two
 * numbers).
 */

import type { BuildState, StreamBuild } from "@saxonberg/types";

/**
 * The reconnect machine's fixed retry while the world is rebooting: short,
 * and never given up on (the player is already waiting; the backoff's
 * 30-second steps and its give-up are for a drop nobody announced).
 */
export const REBOOT_RETRY_MS = 3000;

/**
 * This bundle's own build (`VITE_BUILD_SHA`, stamped by CI's
 * `build-client`), or `undefined` for a bundle nobody stamped (a dev
 * server) — which then never offers a refresh, since it cannot know.
 */
export const BUNDLE_BUILD: string | undefined =
  typeof import.meta.env.VITE_BUILD_SHA === "string" && import.meta.env.VITE_BUILD_SHA
    ? import.meta.env.VITE_BUILD_SHA
    : undefined;

/** The line the world-is-back moment prints, and the once-only notice. */
export const NEWER_CLIENT_LINE = "A newer Saxonberg is ready — refresh when convenient.";
export const TAKING_LONGER_LINE = "Saxonberg is taking longer than usual to come back.";

/** Minutes, rounded up and never below one — *about 1 minute*, never *0*. */
function minutesUp(ms: number): number {
  return Math.max(1, Math.ceil(ms / 60_000));
}

/** The world is down for a reboot the server announced (its zero arrived). */
export function isRebooting(state: BuildState | null): boolean {
  return state?.rebooting != null;
}

/** Past twice the measured estimate — and never, with no estimate to be past. */
export function isTakingLonger(state: BuildState | null, now: number): boolean {
  const r = state?.rebooting;
  if (!r || r.estimateMs === null) return false;
  return now - r.since > 2 * r.estimateMs;
}

/**
 * The banner's line while the world reboots: *Rebooting — back in about 4
 * minutes*, or *Rebooting* with no measured reboot to estimate from, or
 * past twice the estimate *Saxonberg is taking longer than usual to come
 * back.* with no estimate.
 */
export function rebootLine(state: BuildState | null, now: number): string {
  const r = state?.rebooting;
  if (!r) return "Rebooting";
  if (isTakingLonger(state, now)) return TAKING_LONGER_LINE;
  if (r.estimateMs === null) return "Rebooting";
  const n = minutesUp(r.since + r.estimateMs - now);
  return `Rebooting — back in about ${n} ${n === 1 ? "minute" : "minutes"}`;
}

/**
 * The status bar's spot (and the phone's top banner) during a countdown:
 * *Reboot in 5 min*. null when no reboot is scheduled, or once the world
 * is already rebooting (the reboot line has the floor then).
 */
export function countdownLabel(state: BuildState | null, now: number): string | null {
  if (!state?.reboot || state.rebooting) return null;
  return `Reboot in ${minutesUp(state.reboot.at - now)} min`;
}

/** The version line: *Pantera's Box 2026.51 · alpha* — the game's name, *Saxonberg* when it has none. */
export function versionLine(build: StreamBuild): string {
  return `${build.name || "Saxonberg"} ${build.version}`;
}

/**
 * The status bar's tooltip: *Saxonberg 2026.51 · alpha — build 4c758d6, 19
 * Dec.* — the commit's short sha and its day, in Pacific time (the
 * version's own week is Pacific).
 */
export function versionTip(build: StreamBuild): string {
  const at = new Date(build.at);
  const day = Number.isFinite(at.getTime())
    ? at.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "America/Los_Angeles" })
    : null;
  return `${versionLine(build)} — build ${build.sha.slice(0, 7)}${day ? `, ${day}` : ""}.`;
}

/** *The world is back. Saxonberg 2026.51 · alpha.* */
export function backLine(state: BuildState | null): string {
  return state?.build ? `The world is back. ${versionLine(state.build)}.` : "The world is back.";
}

/**
 * The client build the box serves when it is not this bundle's own — the
 * one fact both the self-refresh and the once-only notice turn on. null
 * when they agree, or when either side cannot name its build.
 */
export function newerClient(state: BuildState | null, bundle: string | undefined): string | null {
  const served = state?.client;
  if (!served || !bundle) return null;
  return served === bundle ? null : served;
}
