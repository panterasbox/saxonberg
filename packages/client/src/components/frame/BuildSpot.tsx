/**
 * `BuildSpot` — the running build and the reboot on screen (live-ops W4).
 *
 * Three pieces over one store slot (`buildState`, `BuildSource`'s answer)
 * and one set of words (`services/reboot.ts`):
 *
 * - **`VersionSpot`** — the status bar's right end: `2026.51 · alpha`, its
 *   tooltip *Saxonberg 2026.51 · alpha — build 4c758d6, 19 Dec.* through
 *   the one tooltip; during a countdown the same spot reads *Reboot in 5
 *   min*.
 * - **`RebootBanner`** — the phone has no status bar, so the countdown is a
 *   banner across the top.
 * - **`useRebootLine`** — the line the dropped row, the command bar and
 *   the reconnect banner read while the world reboots (*Rebooting — back
 *   in about 4 minutes*; past twice the estimate, *taking longer than
 *   usual*), or null when the link is down for any other reason.
 *
 * ⚠ Each ticks only while there is something to count: a clock that
 * moves for nothing is a render nobody asked for.
 */

import React from "react";
import styled from "styled-components";
import { useStore } from "../../store/index";
import { tokens } from "../ui";
import { Tip } from "../tooltip/Tip";
import {
  countdownLabel,
  isRebooting,
  rebootLine,
  versionLine,
  versionTip,
} from "../../services/reboot";

/** `Date.now()`, re-read every `periodMs` while `active`. */
export function useNow(active: boolean, periodMs = 1000): number {
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), periodMs);
    return () => window.clearInterval(t);
  }, [active, periodMs]);
  return now;
}

/**
 * The reboot line while the link is down because the world is rebooting;
 * null otherwise (a blip or a crash keeps today's wording).
 */
export function useRebootLine(): string | null {
  const down = useStore((s) => s.connection.link !== "connected");
  const state = useStore((s) => s.buildState);
  const active = down && isRebooting(state);
  const now = useNow(active, 1000);
  return active ? rebootLine(state, now) : null;
}

/** The countdown's words while one runs (*Reboot in 5 min*), else null. */
function useCountdown(): string | null {
  const state = useStore((s) => s.buildState);
  const now = useNow(Boolean(state?.reboot) && !state?.rebooting, 1000);
  return countdownLabel(state, now);
}

const Spot = styled.div<{ $counting: boolean }>`
  flex: none;
  color: ${(p) => (p.$counting ? tokens.color.warning : tokens.color.fgDim)};
  font-family: ${tokens.font.family};
  font-size: ${tokens.font.micro};
  white-space: nowrap;
`;

/** The status bar's right end. Absent until the server names a build. */
export function VersionSpot(): React.ReactElement | null {
  const build = useStore((s) => s.buildState?.build ?? null);
  const countdown = useCountdown();
  if (!build && !countdown) return null;
  const text = countdown ?? build!.version;
  const spot = (
    <Spot $counting={countdown !== null} data-testid="status-version" tabIndex={0}>
      {text}
    </Spot>
  );
  return build ? <Tip tip={{ header: { name: versionTip(build) } }}>{spot}</Tip> : spot;
}

const Banner = styled.div`
  box-sizing: border-box;
  width: 100%;
  padding: ${tokens.space.xs} ${tokens.space.md};
  background: ${tokens.color.surfaceAlt};
  border-bottom: 1px solid ${tokens.color.warning};
  color: ${tokens.color.fg};
  font-family: ${tokens.font.family};
  font-size: ${tokens.font.small};
  text-align: center;
`;

/** The phone's countdown, across the top. Absent when none runs. */
export function RebootBanner(): React.ReactElement | null {
  const countdown = useCountdown();
  if (!countdown) return null;
  return (
    <Banner role="status" aria-live="polite" data-testid="reboot-banner">
      {countdown}
    </Banner>
  );
}

const Line = styled.div`
  font-family: ${tokens.font.family};
  font-size: ${tokens.font.micro};
  color: ${tokens.color.fgDim};
`;

/** The phone pull-down's version line. Absent until the server names a build. */
export function PullDownVersion(): React.ReactElement | null {
  const build = useStore((s) => s.buildState?.build ?? null);
  if (!build) return null;
  return <Line data-testid="pulldown-version">{versionLine(build)}</Line>;
}
