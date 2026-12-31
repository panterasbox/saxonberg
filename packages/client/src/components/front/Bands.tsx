/**
 * Bands — the front page's parts, as the accepted design draws them
 * (`docs/design/front-page/accepted/Home.dc.html`; front-page W7).
 *
 * ⭐ **The design's inline styles are the spec.** Sizes, colors and spacing
 * here are copied from it, not mapped onto the app's tokens: the page is
 * outside the fiction and its palette is the design's (the navy ground, the
 * gold, the seal red). One container-query grid at 960px lays the top out —
 * the live section and the houses on the left, the sign-in panel on the
 * right, sticky — and on a phone the order is the SOURCE order: the live
 * section first when live, then sign-in, then the houses.
 *
 * Character select and creation still build on `Screen`, `SectionLabel` and
 * `Panel`; the archive, conduct, moderation-log and capital-terms views on
 * `FrontHeading`.
 */

import styled from "styled-components";
import { tokens } from "../ui";
import { FRONT_PALETTE } from "../../lib/style/themes/front";

/* ── The parts character select and creation share ─────────────── */

export const Screen = styled.div`
  min-height: 100vh;
  width: 100%;
  max-width: 100vw;
  overflow-x: hidden;
  background: ${tokens.color.surfaceSunken};
  color: ${tokens.color.fg};
  font-family: ${tokens.font.family};
  overflow-y: auto;
`;

export const SectionLabel = styled.div`
  font-family: ${tokens.font.engraved};
  font-size: ${tokens.font.label};
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: ${tokens.color.sectionLabel};
  margin-bottom: ${tokens.space.lg};
`;

export const Panel = styled.div`
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: ${tokens.space.lg};
  padding: ${tokens.space.xl};
  background: ${tokens.color.surface};
  border: 1px solid ${tokens.color.border};
  border-radius: ${tokens.radius.md};
`;

/* ── The design's palette and faces ────────────────────────────── */

/** The design's colors, by what they paint (the page's own palette — see its module). */
export const FRONT = FRONT_PALETTE;

export const SERIF = "Spectral, Georgia, serif";
export const SANS = "'Public Sans', system-ui, sans-serif";
export const MONO = "'IBM Plex Mono', monospace";

/** The design's horizontal padding: 3cqi, at least 16px, centering 1280px. */
const PAD_X = "max(16px, 3cqi, calc((100cqi - 1280px) / 2))";

/* ── The page ──────────────────────────────────────────────────── */

export const FrontPage = styled.div`
  container-type: inline-size;
  min-height: 100vh;
  background: ${FRONT.ground};
  color: ${FRONT.fg};
  font-family: ${SANS};
  font-size: 16px;
  line-height: 1.5;
  /* ⚠ clip, not hidden: hidden makes the page a scroll container,
     and the sign-in panel would stick to a box that never scrolls. */
  overflow-x: clip;
`;

export const HostBar = styled.div`
  background: ${FRONT.deep};
  padding: 0 ${PAD_X};
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  font-size: clamp(14px, 1.05cqi, 15px);
  color: ${FRONT.dim};

  a {
    color: ${FRONT.fg};
    font-weight: 700;
    text-decoration: none;
    display: inline-block;
    padding: 10px 0;
  }
`;

export const MastheadBand = styled.div`
  padding: clamp(22px, 2.2cqi, 32px) ${PAD_X};
  border-bottom: 2px solid ${FRONT.goldRule};
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 22px 48px;
`;

export const Identity = styled.div`
  display: flex;
  align-items: center;
  gap: clamp(14px, 1.7cqi, 24px);
  min-width: 0;

  > svg {
    width: clamp(60px, 6.4cqi, 92px);
    height: clamp(60px, 6.4cqi, 92px);
  }
  h1 {
    margin: 0;
    font-family: ${SERIF};
    font-weight: 600;
    font-size: clamp(34px, 4.2cqi, 60px);
    line-height: 1;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  p {
    margin: 0;
    font-family: ${SERIF};
    font-weight: 500;
    font-size: clamp(18px, 1.7cqi, 24px);
    line-height: 1.25;
  }
`;

export const IdentityWords = styled.div`
  display: flex;
  flex-direction: column;
  gap: clamp(6px, 0.7cqi, 10px);
  min-width: 0;
`;

export const Holder = styled.div`
  display: flex;
  align-items: center;
  gap: 16px;
`;

/** The seat holder's mark: a plain white `@` on black — no green, no glow. */
export const HolderMark = styled.div`
  width: 68px;
  height: 68px;
  border-radius: 50%;
  background: ${FRONT.pitch};
  border: 1px solid ${FRONT.control};
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: ${MONO};
  font-weight: 600;
  color: ${FRONT.ink};
  line-height: 1;
  font-size: 36px;
  flex: none;
  overflow: hidden;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
`;

export const HolderName = styled.div`
  font-family: ${SERIF};
  font-weight: 600;
  font-size: 28px;
  line-height: 1.15;
`;

export const HolderSeat = styled.div`
  font-size: 17px;
  font-weight: 600;
  color: ${FRONT.gold};
`;

/**
 * ⭐ The top grid (`.sxh-top`): one column; at 960px of container, the left
 * column and a 372px sign-in column spanning both rows, its panel sticky.
 */
export const TopGrid = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 32px;
  padding: clamp(24px, 2.6cqi, 38px) ${PAD_X} clamp(28px, 3cqi, 44px);

  @container (min-width: 960px) {
    grid-template-columns: minmax(0, 1fr) 372px;
    grid-template-rows: auto 1fr;
    gap: 0 64px;

    > .sxh-live {
      margin-bottom: 36px;
    }
    > .sxh-left {
      grid-column: 1;
    }
    > .sxh-sign {
      grid-column: 2;
      grid-row: 1 / span 2;
    }
    .sxh-stick {
      position: sticky;
      top: 24px;
    }
  }
`;

export const LiveSection = styled.section`
  display: flex;
  flex-wrap: wrap;
  gap: 14px 28px;
  align-items: center;
  min-width: 0;
`;

export const LiveFrame = styled.div`
  flex: 1 1 340px;
  max-width: 560px;
  min-width: 0;
  aspect-ratio: 16 / 9;
  background: ${FRONT.pitch};
  box-sizing: border-box;

  > div {
    max-width: none;
    height: 100%;
    border-radius: 0;
  }
`;

export const LiveWords = styled.div`
  flex: 1 1 200px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;

  > span {
    font-weight: 700;
    color: ${FRONT.gold};
  }
  h2 {
    margin: 0;
    font-family: ${SERIF};
    font-weight: 600;
    font-size: 24px;
    line-height: 1.25;
  }
`;

export const LeftColumn = styled.div`
  min-width: 0;
  display: flex;
  flex-direction: column;
`;

export const About = styled.section`
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-bottom: clamp(28px, 2.6cqi, 38px);

  h2 {
    margin: 0;
    font-family: ${SERIF};
    font-weight: 600;
    line-height: 1.2;
    font-size: clamp(27px, 2.3cqi, 33px);
  }
  p {
    margin: 0;
    font-size: 18px;
    line-height: 1.55;
    max-width: 760px;
    color: ${FRONT.body};
    text-wrap: pretty;
  }
`;

export const ThreeWays = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-bottom: 20px;

  h2 {
    margin: 0;
    font-family: ${SERIF};
    font-weight: 600;
    font-size: 28px;
    line-height: 1.2;
  }
  p {
    margin: 0;
    font-size: 17px;
    max-width: 760px;
    color: ${FRONT.soft};
    text-wrap: pretty;
  }
`;

/**
 * A gold link. `$strong` is the house's call to action (*Apply inside*, 17px
 * bold); without it, a list's *more* link (16px).
 */
export const GoldLink = styled.a<{ $strong?: boolean }>`
  color: ${FRONT.gold};
  text-decoration: underline;
  text-underline-offset: 3px;
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  align-self: flex-start;
  font-size: ${(p) => (p.$strong ? "17px" : "16px")};
  font-weight: ${(p) => (p.$strong ? 600 : 400)};
`;

/* ── The lower band: the Office's notices and Coming up ────────── */

export const LowerBand = styled.div`
  background: ${FRONT.lowerBand};
  border-top: 1px solid ${FRONT.lowerRule};
  padding: clamp(28px, 3cqi, 42px) ${PAD_X};
  display: flex;
  flex-wrap: wrap;
  gap: 36px clamp(32px, 4.4cqi, 64px);
  align-items: flex-start;
`;

/** A lower-band section; `$grow` is its flex-grow (the notices 1.25, Coming up 1). */
export const ListSection = styled.section<{ $grow: number }>`
  flex: ${(p) => p.$grow} 1 340px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;

  h2 {
    margin: 0;
    font-family: ${SERIF};
    font-weight: 600;
    font-size: 28px;
    line-height: 1.2;
  }
`;

/** One dated row: the date column (`$date` px wide), then the words. */
export const DatedRow = styled.div<{ $date: number }>`
  border-top: 1px solid ${FRONT.rowRule};
  padding: 12px 0;
  display: grid;
  grid-template-columns: ${(p) => p.$date}px minmax(0, 1fr);
  gap: 16px;
  font-size: 17px;
  line-height: 1.45;

  > span:first-child {
    font-size: 15px;
    line-height: 1.65;
    color: ${FRONT.dim};
  }
  a {
    color: ${FRONT.gold};
    text-decoration: underline;
    text-underline-offset: 3px;
  }
`;

/* ── The footer ────────────────────────────────────────────────── */

export const FrontFooter = styled.footer`
  background: ${FRONT.deep};
  border-top: 1px solid ${FRONT.lowerRule};
  padding: 18px ${PAD_X} 20px;
  font-size: 14px;
  color: ${FRONT.dim};

  > p {
    margin: 0 0 4px;
    font-size: 15px;
    color: ${FRONT.body};
  }
  > div {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 24px;
  }
  a,
  span {
    color: ${FRONT.dim};
    display: inline-flex;
    align-items: center;
    min-height: 44px;
  }
  a {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
`;

/* ── The views shown in place of the page (archive, policies, …) ── */

export const ViewBand = styled.div`
  padding: clamp(24px, 2.6cqi, 38px) ${PAD_X} clamp(28px, 3cqi, 44px);
  max-width: 860px;
`;

/** A view's back link. */
export const BackLink = styled.a`
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  font-size: 16px;
  color: ${FRONT.gold};
  text-decoration: underline;
  text-underline-offset: 3px;
`;

/** A view's section heading (the archive, conduct, moderation log and capital terms). */
export const FrontHeading = styled.h2`
  margin: 0 0 9px;
  font-family: ${tokens.font.engraved};
  font-weight: 500;
  font-size: 13px;
  letter-spacing: 0.19em;
  text-transform: uppercase;
  color: ${tokens.color.fgEmphasis};
`;
