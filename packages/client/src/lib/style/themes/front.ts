/**
 * The front page's palette (front-page W7) — the accepted design's colors
 * (`docs/design/front-page/accepted/Home.dc.html`, whose inline styles are the
 * spec), by what they paint.
 *
 * ⚠ **Not a ground, and deliberately not themed.** The front page is outside
 * the fiction and is shown before anybody has a theme: it wears the design's
 * navy and gold whatever a player later picks, the way the seal wears Old
 * Glory in every theme. So these values do not repaint on a theme change, and
 * that is the decision, not a missed migration. The official colors are the
 * shared invariant ones, so the seal red, the white and the panel's blue are
 * the flag's exactly.
 */

import { INVARIANT_GROUND } from "./invariant";

export const FRONT_PALETTE = {
  ground: "#071224",
  deep: "#040b17",
  lowerBand: "#0d1c38",
  /** The sign-in panel: Old Glory Blue. */
  panel: INVARIANT_GROUND.field,
  fg: "#f2f5fa",
  body: "#e3eaf6",
  soft: "#d5deec",
  muted: "#c6d3ea",
  dim: "#b9c7e0",
  gold: "#e0b93a",
  goldRule: "#c9a227",
  live: "#f0cd5c",
  rule: "#2b4070",
  rowRule: "#33497a",
  lowerRule: "#22355e",
  panelRule: "#4467a8",
  panelBorder: "#6d8cc6",
  control: "#5a71a3",
  barBorder: "#a9bee6",
  seal: INVARIANT_GROUND.red,
  ink: INVARIANT_GROUND.white,
  /** The mark's disc and the player's frame: pure black. */
  pitch: "#000000",
  greyed: "#471846",
  greyedFg: "#b9a3bf",
  greyedBorder: "#8a75a0",
  ring: "#7f9bd0",
} as const;
