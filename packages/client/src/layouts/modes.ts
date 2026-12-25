/**
 * MODE_REGISTRY — `(mode, arrangement) → component`.
 *
 * ⭐⭐ **This replaced `LAYOUT_REGISTRY`, and the replacement is the
 * point.** The cockpit has had two axes server-side since S3 —
 * `cockpit.mode` (what am I here to do) and an arrangement within it —
 * while the client went on swapping its whole frame off the single
 * `cockpit.layout` compatibility key, which S3's own types call *"a
 * compatibility projection, and it is meant to die"*.
 *
 * ⭐ `watch` is why the axes are two and not one: `livestream-viewer`
 * and `streamer` were never different activities, they were different
 * ARRANGEMENTS of one — which is exactly why
 * `LEGACY_LAYOUT_MIGRATION` is a mapping rather than a rename, and why
 * that collapse is lossy in the mode column and only the arrangement
 * column keeps them apart.
 *
 * ⚠ A (mode, arrangement) with no surface falls back to explore VISIBLY —
 * see `resolveMode` — because a mode that silently renders as another one
 * is indistinguishable from a mode that is finished. Every mode has its
 * default now (govern since the floor build, S19); a saved arrangement
 * the client cannot render is what falls back.
 */

import type { ComponentType } from "react";
import {
  COCKPIT_ARRANGEMENTS,
  LEGACY_LAYOUT_MIGRATION,
  type CockpitMode,
  type LayoutName,
} from "@saxonberg/types";
import type { LayoutProps } from "./types";
import {
  ExploreStage,
  ChatStage,
  PostStage,
  WatchViewerStage,
  WatchStreamerStage,
  BuildStage,
  GovernStage,
} from "./ModeStage";

export interface ArrangementDef {
  label: string;
  Component: ComponentType<LayoutProps>;
}

/**
 * Every arrangement the client can render, per mode.
 *
 * ⚠ Sparse where the server is sparse: a mode whose arrangement has no
 * component yet is absent here rather than aliased to something that
 * looks finished.
 */
export const MODE_REGISTRY: Partial<
  Record<CockpitMode, Record<string, ArrangementDef>>
> = {
  // ⭐ Every desktop mode composes the one stage (client-surface D9); each
  // keeps its shipped layout for the phone until the phone's own design.
  explore: { default: { label: "Explore", Component: ExploreStage } },
  chat: { default: { label: "Chat", Component: ChatStage } },
  // ⭐ The boards, Reddit-shaped (forums D24).
  post: { default: { label: "Post", Component: PostStage } },
  watch: {
    viewer: { label: "Viewer", Component: WatchViewerStage },
    streamer: { label: "Streamer", Component: WatchStreamerStage },
  },
  build: { default: { label: "Builder", Component: BuildStage } },
  // ⭐ The Compact's floor (floor S19): bills, the houses, the elections.
  govern: { default: { label: "Govern", Component: GovernStage } },
};

/** What `resolveMode` decided, including whether it had to fall back. */
export interface ResolvedMode {
  mode: CockpitMode;
  arrangement: string;
  def: ArrangementDef;
  /**
   * Set when the requested (mode, arrangement) has no component and this
   * is a stand-in. The frame renders a visible notice — a silent
   * substitution is how an unbuilt mode comes to look finished.
   */
  fallbackFrom: { mode: CockpitMode; arrangement: string } | null;
}

const FLOOR: CockpitMode = "explore";

/**
 * Resolve the frame to render from the server-authoritative cockpit
 * state.
 *
 * ⚠ **`cockpit.mode` is deliberately `null` for a legacy player.** The
 * server's `getCockpitMode()` reads that null as its cue to migrate a
 * stored `cockpit.layout` rather than assuming the default — so if the
 * pushed snapshot still carries the null, the client has to do the same
 * migration rather than silently landing everybody in `play`. That is
 * what the `legacyLayout` argument is for; it is read ONLY when `mode`
 * is absent, and never as a live source of truth.
 */
export function resolveMode(
  mode: CockpitMode | null | undefined,
  arrangements: Record<string, string> | undefined,
  legacyLayout: LayoutName | null | undefined,
): ResolvedMode {
  let effective: CockpitMode | null = mode ?? null;
  let requestedArrangement: string | null = null;

  if (effective === null && legacyLayout) {
    const migrated = LEGACY_LAYOUT_MIGRATION[legacyLayout];
    if (migrated) {
      effective = migrated.mode;
      requestedArrangement = migrated.arrangement;
    }
  }
  const resolvedMode: CockpitMode = effective ?? FLOOR;
  const arrangement =
    requestedArrangement ??
    arrangements?.[resolvedMode] ??
    COCKPIT_ARRANGEMENTS[resolvedMode]?.[0] ??
    "default";

  const found = MODE_REGISTRY[resolvedMode]?.[arrangement];
  if (found) {
    return { mode: resolvedMode, arrangement, def: found, fallbackFrom: null };
  }

  // A mode whose arrangement has no component. Fall back to the floor,
  // and SAY so.
  const floor = MODE_REGISTRY[FLOOR]!["default"]!;
  return {
    mode: FLOOR,
    arrangement: "default",
    def: floor,
    fallbackFrom: { mode: resolvedMode, arrangement },
  };
}
