/**
 * StartScreen — the front page (the `unauthenticated` phase), as the accepted
 * design draws it (`docs/design/front-page/accepted/Home.dc.html`,
 * `SignIn.dc.html`; front-page W7).
 *
 * ⭐ **The page exists to get people to sign in; everything else on it is a
 * reason to.** It teaches the Compact by its own structure: three ways to
 * contribute — Make (the Labor House), Fund (the Capital House), Play (the
 * Consumer House) — each earning a say in its own house.
 *
 * ⚠ **Every block is real data or absent.** One anonymous read
 * (`/api/front`, every minute while the page shows) feeds the masthead, the
 * live section, the people inside, the houses and Coming up; the Office's
 * notices are their own read (`Latest`). A slice that is missing drops its
 * block alone — never a placeholder, never a claimed zero. Nothing is
 * awaited: the sign-in panel paints whether any of it answers.
 *
 * Layout (the design's inline styles are the spec): the host bar, the
 * masthead, then one container-query grid — at 960px the live section (when
 * live) and the houses on the left, the sign-in panel on the right and sticky;
 * on a phone the SOURCE order (the live section, sign-in, the houses) — then
 * the notices beside Coming up, then the footer.
 *
 * `?archive`, `?conduct`, `?moderation`, `?terms` (the capital terms),
 * `?policy=terms|privacy` and `?notice=<id>` show their view in place of the
 * page's body, read once at mount: each is a full navigation.
 */

import React, { useEffect, useState } from "react";
import type { FrontResponse } from "@saxonberg/types";
import { SERVER_URL } from "../config";
import { arrival, continueWatching, playingCarrier } from "../services/arrival";
import { versionLine } from "../services/reboot";
import { useStore } from "../store/index";
import { Seal } from "./frame/Seal";
import { Illustration } from "./doc/Illustration";
import { PlayerDock } from "./embed/PlayerDock";
import {
  About,
  FrontFooter,
  FrontPage,
  GoldLink,
  HolderMark,
  HolderName,
  HolderSeat,
  Holder,
  HostBar,
  Identity,
  IdentityWords,
  LeftColumn,
  LiveFrame,
  LiveSection,
  LiveWords,
  LowerBand,
  MastheadBand,
  ThreeWays,
  TopGrid,
  ViewBand,
  FRONT,
} from "./front/Bands";
import { Houses } from "./front/Houses";
import { SignInPanel } from "./front/SignInPanel";
import { Latest } from "./front/Latest";
import { ComingUp } from "./front/ComingUp";
import { Archive } from "./front/Archive";
import { Conduct } from "./front/Conduct";
import { Terms } from "./front/Terms";
import { ModerationLog } from "./front/ModerationLog";
import { Policy, policyOf } from "./front/Policy";
import { Notice, noticeOf } from "./front/Notice";
import { PRIVACY_HREF, TERMS_HREF } from "./front/AgeQuestion";

/**
 * ⭐ Fetch the front page's answer (`/api/front`, anonymous) — with the name
 * and carrier a link asked about — on mount and every minute while the page
 * shows (the people inside refresh with it). Never awaited.
 */
function useFrontAnswer(): void {
  const setFront = useStore((s) => s.setFront);
  useEffect(() => {
    let live = true;
    const a = arrival();
    const q = new URLSearchParams();
    if (a.watch && a.carrier) {
      q.set("watch", a.watch);
      q.set("carrier", a.carrier);
    }
    const url = `${SERVER_URL}/api/front${q.toString() ? `?${q}` : ""}`;
    const read = (): void => {
      fetch(url, { credentials: "omit" })
        .then((r) => (r.ok ? (r.json() as Promise<FrontResponse>) : null))
        .then((body) => {
          if (live && body) setFront(body);
        })
        .catch(() => undefined);
    };
    read();
    const timer = window.setInterval(read, 60_000);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [setFront]);
}

/** Which view a load names in place of the page's body, or null for the page. */
type View =
  | { kind: "archive" | "conduct" | "moderation" | "terms" }
  | { kind: "policy"; name: "terms" | "privacy" }
  | { kind: "notice"; id: string };

function viewOf(search: string): View | null {
  const q = new URLSearchParams(search);
  const policy = policyOf(search);
  if (policy) return { kind: "policy", name: policy };
  const notice = noticeOf(search);
  if (notice) return { kind: "notice", id: notice };
  if (q.has("archive")) return { kind: "archive" };
  if (q.has("conduct")) return { kind: "conduct" };
  if (q.has("moderation")) return { kind: "moderation" };
  if (q.has("terms")) return { kind: "terms" };
  return null;
}

function ViewBody({ view }: { view: View }): JSX.Element {
  switch (view.kind) {
    case "archive":
      return <Archive />;
    case "conduct":
      return <Conduct />;
    case "moderation":
      return <ModerationLog />;
    case "terms":
      return <Terms />;
    case "policy":
      return <Policy name={view.name} />;
    case "notice":
      return <Notice id={view.id} />;
  }
}

export function StartScreen({ onAuthChanged = () => undefined }: { onAuthChanged?: () => void }): JSX.Element {
  useFrontAnswer();
  const front = useStore((s) => s.front);
  const facts = useStore((s) => s.serverFacts);
  const [view] = useState(() => viewOf(window.location.search));
  const show = front?.show ?? null;
  const masthead = front?.masthead ?? null;
  const live = show?.live === true;
  const carrier = playingCarrier(show);
  const feeds = show ? (["twitch", "youtube", "kick"] as const).filter((c) => show.feeds[c]) : [];

  return (
    <FrontPage data-testid="start-screen">
      <header>
        <HostBar>
          <PanterasBoxMark />
          <span>
            <a href="https://www.panterasbox.com">Pantera&apos;s Box</a>, running the Saxonberg platform
          </span>
        </HostBar>
        <MastheadBand>
          <Identity>
            <Seal size={92} id="sx-seal-door" />
            <IdentityWords>
              <h1>Saxonberg</h1>
              <p>Gamified government for digital communities.</p>
            </IdentityWords>
          </Identity>
          {masthead ? (
            <Holder data-testid="masthead">
              <HolderMark aria-hidden="true">
                {masthead.avatar ? (
                  // A player's own mark has no record, so no line (images G7).
                  <Illustration imageKey={masthead.avatar} testId="masthead-avatar" line={false} />
                ) : (
                  "@"
                )}
              </HolderMark>
              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <HolderName data-testid="masthead-name">{masthead.name}</HolderName>
                {masthead.seat ? (
                  <HolderSeat data-testid="masthead-seat">
                    {masthead.acting ? `Acting ${masthead.seat}` : masthead.seat}
                  </HolderSeat>
                ) : null}
              </div>
            </Holder>
          ) : null}
        </MastheadBand>
      </header>

      <main>
        {view ? (
          <ViewBand>
            <ViewBody view={view} />
          </ViewBand>
        ) : (
          <>
            <TopGrid>
              {live && show ? (
                <LiveSection className="sxh-left sxh-live" data-testid="live-section">
                  <LiveFrame>
                    <PlayerDock />
                  </LiveFrame>
                  <LiveWords>
                    <span>Live now</span>
                    <h2>{show.title}</h2>
                    <GoldLink
                      $strong
                      href="#signin"
                      onClick={() => {
                        if (carrier) continueWatching(carrier);
                      }}
                      data-testid="continue-watching"
                    >
                      Continue watching inside
                    </GoldLink>
                  </LiveWords>
                </LiveSection>
              ) : null}

              <div className="sxh-sign" id="signin" style={{ minWidth: 0 }}>
                <div className="sxh-stick">
                  <SignInPanel front={front} onAuthChanged={onAuthChanged} />
                </div>
              </div>

              <LeftColumn className="sxh-left">
                <About aria-labelledby="fp-what">
                  <h2 id="fp-what">What is Saxonberg?</h2>
                  <p>
                    A multiplayer text game you play in your browser. You make a character, explore, talk to whoever
                    is around, and earn and spend money. The government is part of the game, and the players run it.
                  </p>
                  <p>
                    The rules are written down in the Compact, and players can amend them. It&apos;s early days:
                    there&apos;s a lounge, a bar, a market street, and a community getting started.
                  </p>
                </About>
                <ThreeWays>
                  <h2>Three ways to contribute</h2>
                  <p>
                    Make, fund or play. Each one earns you a say in its own house, and it takes two of the three houses
                    to decide something. Pick any one, or do all three.
                  </p>
                </ThreeWays>
                <Houses front={front} />
              </LeftColumn>
            </TopGrid>

            <LowerBand>
              <Latest />
              <ComingUp events={front?.events} />
            </LowerBand>
          </>
        )}
      </main>

      <FrontFooter data-testid="front-footer">
        <p>
          Saxonberg is open source, and your community can run its own. Pantera&apos;s Box is the game studio that is
          its main contributor.
        </p>
        <div>
          <a href="https://www.panterasbox.com">panterasbox.com</a>
          {show
            ? feeds.map((c) => (
                <a key={c} href={carrierLinkOf(c, show.feeds[c]!)} target="_blank" rel="noreferrer" data-testid={`footer-${c}`}>
                  {CARRIER_LABEL[c]}
                </a>
              ))
            : null}
          <a href="https://gitlab.com/panterasbox/saxonberg" target="_blank" rel="noreferrer">
            Source (AGPL)
          </a>
          <a href="/?conduct" data-testid="footer-conduct">
            Conduct code
          </a>
          <a href="/?moderation" data-testid="footer-moderation-log">
            Moderation log
          </a>
          <a href="/?terms" data-testid="footer-capital-terms">
            Capital terms
          </a>
          <a href={`/${TERMS_HREF}`} data-testid="footer-terms">
            Terms of use
          </a>
          <a href={`/${PRIVACY_HREF}`} data-testid="footer-privacy">
            Privacy
          </a>
          {facts.build ? <span data-testid="footer-version">{versionLine(facts.build)}</span> : null}
          {front?.links?.discord ? (
            <a href={front.links.discord} target="_blank" rel="noreferrer" data-testid="footer-discord">
              Discord
            </a>
          ) : null}
          {front?.links?.publicRecord ? (
            <a href={front.links.publicRecord} target="_blank" rel="noreferrer" data-testid="footer-public-record">
              The public record
            </a>
          ) : null}
        </div>
      </FrontFooter>
    </FrontPage>
  );
}

const CARRIER_LABEL = { twitch: "Twitch", youtube: "YouTube", kick: "Kick" } as const;

/** Where a carrier shows a program's channel — the footer's links. */
function carrierLinkOf(carrier: "twitch" | "youtube" | "kick", channel: string): string {
  if (carrier === "twitch") return `https://www.twitch.tv/${encodeURIComponent(channel)}`;
  if (carrier === "kick") return `https://kick.com/${encodeURIComponent(channel)}`;
  return `https://www.youtube.com/channel/${encodeURIComponent(channel)}`;
}

/** The host's hex mark (the host bar). */
function PanterasBoxMark(): JSX.Element {
  return (
    <svg width="22" height="22" viewBox="0 0 100 100" aria-hidden="true" style={{ flex: "none" }}>
      <path d="M50 1 L92.4 25.5 L92.4 74.5 L50 99 L7.6 74.5 L7.6 25.5 Z" fill={FRONT.seal} />
      <path
        d="M50 4.5 L89.4 27.25 L89.4 72.75 L50 95.5 L10.6 72.75 L10.6 27.25 Z"
        fill="none"
        stroke={FRONT.ink}
        strokeWidth="3"
      />
      <g transform="translate(50 50) scale(0.72) translate(-50 -50)" fill={FRONT.ink}>
        <path d="M50 50 L17.09 31 L50 12 L82.91 31 Z" transform="translate(50 31) scale(0.895) translate(-50 -31)" />
        <path d="M50 50 L82.91 31 L82.91 69 L50 88 Z" transform="translate(66.46 59.5) scale(0.895) translate(-66.46 -59.5)" />
        <path d="M50 50 L50 88 L17.09 69 L17.09 31 Z" transform="translate(33.55 59.5) scale(0.895) translate(-33.55 -59.5)" />
      </g>
    </svg>
  );
}
