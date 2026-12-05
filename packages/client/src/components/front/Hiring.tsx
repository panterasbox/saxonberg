/**
 * Hiring — Make's block on the front page (hiring D16, front-page-slate
 * § 4b): a box per guild with an ad open to apply, the employers that hire
 * from it hanging off it, and ALSO HIRING — up to three other open ads.
 *
 * ⭐ **Real or absent.** `/api/front` sends `hiring` only when an ad is
 * open; with no slice, no guild or no other ad, that part does not render.
 * No prose explains the model — the rows are the explanation.
 *
 * ⭐ **The link.** *apply to join →* and each ALSO HIRING line go to
 * `?ad=<the ad's document path>#fp-signin`: the page reloads with the ad
 * named (the arrival service keeps it through sign-in, character select
 * and enrollment, then the game sends `job ad <path>` once) and lands on
 * the sign-in panel. It never starts a provider on its own.
 *
 * Phone: one column — the guild box, then its employers, then ALSO HIRING
 * (the order the DOM already has; the breakpoint is `Bands.tsx`'s 640px).
 */

import React from "react";
import styled from "styled-components";
import type { FrontAd, FrontEmployer, FrontGuild } from "@saxonberg/types";
import { useStore } from "../../store";
import { tokens } from "../ui";

/** The link an ad's *apply* goes to (D16): the ad named, landing on sign-in. */
export function adHref(path: string): string {
  return `?ad=${encodeURIComponent(path)}#fp-signin`;
}

/** A name at the start of a line, its first letter raised (*the Constabulary* → *The Constabulary*). */
function leading(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1);
}

const Block = styled.div`
  margin-top: 10px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-size: 13px;
`;

const GuildBox = styled.section`
  box-sizing: border-box;
  padding: 10px 12px;
  border: 1px solid ${tokens.color.border};
  border-radius: 3px;
  background: ${tokens.color.surface};
`;

const GuildHead = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 16px;
  justify-content: space-between;

  h3 {
    margin: 0;
    font-family: ${tokens.font.engraved};
    font-weight: 500;
    font-size: 13px;
    letter-spacing: 0.14em;
    text-transform: uppercase;
  }
  a {
    color: ${tokens.color.fgEmphasis};
    min-height: 44px;
    display: inline-flex;
    align-items: center;
  }
`;

const GuildMeta = styled.div`
  color: ${tokens.color.fgDim};
`;

const Employers = styled.ul`
  list-style: none;
  margin: 8px 0 0;
  padding: 0 0 0 14px;
  border-left: 1px solid ${tokens.color.borderMuted};
`;

const EmployerRow = styled.li`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 2px 16px;
  padding: 4px 0;

  @media (max-width: 640px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

const HiredBy = styled.span`
  color: ${tokens.color.fgMuted};
  margin-right: 6px;
`;

const Seat = styled.div`
  color: ${tokens.color.fg};

  > div + div {
    color: ${tokens.color.fgDim};
  }
`;

const Also = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 2px 14px;

  > span {
    font-family: ${tokens.font.engraved};
    font-size: 12px;
    letter-spacing: 0.14em;
    color: ${tokens.color.fgMuted};
  }
  a {
    color: ${tokens.color.fgEmphasis};
  }

  @media (max-width: 640px) {
    flex-direction: column;
  }
`;

function Employer({ e }: { e: FrontEmployer }): JSX.Element {
  const seats = e.of !== undefined ? ` · ${e.filled} of ${e.of} seats filled` : "";
  return (
    <EmployerRow data-testid="hiring-employer">
      <div>
        <HiredBy>hired by</HiredBy>
        <span data-testid="hiring-employer-name">{leading(e.name)}</span>
      </div>
      <Seat>
        <div data-testid="hiring-employer-seat">{`${e.seat}${seats}`}</div>
        {e.line ? <div data-testid="hiring-employer-line">{e.line}</div> : null}
        <div data-testid="hiring-employer-pay">{e.paid ? "paid by the hour" : "unpaid"}</div>
      </Seat>
    </EmployerRow>
  );
}

function Guild({ g }: { g: FrontGuild }): JSX.Element {
  const meta = [
    ...(g.description ? [g.description] : []),
    `${g.members} ${g.members === 1 ? "member" : "members"}`,
    g.paid ? "membership is paid" : "membership is unpaid",
  ].join(" · ");
  return (
    <GuildBox data-testid="hiring-guild">
      <GuildHead>
        <h3 data-testid="hiring-guild-name">{g.name}</h3>
        <a href={adHref(g.ad)} data-testid="hiring-apply">
          apply to join →
        </a>
      </GuildHead>
      <GuildMeta data-testid="hiring-guild-meta">{meta}</GuildMeta>
      {g.employers.length > 0 ? (
        <Employers>
          {g.employers.map((e) => (
            <Employer key={`${e.name}#${e.seat}`} e={e} />
          ))}
        </Employers>
      ) : null}
    </GuildBox>
  );
}

function AlsoLine({ a }: { a: FrontAd }): JSX.Element {
  return (
    <a href={adHref(a.path)} data-testid="hiring-also-ad">
      {`${a.title} · ${a.where ?? "out of the fiction"}`}
    </a>
  );
}

export function Hiring(): JSX.Element | null {
  const hiring = useStore((s) => s.front?.hiring);
  if (!hiring || (hiring.guilds.length === 0 && hiring.also.length === 0)) return null;
  return (
    <Block data-testid="hiring">
      {hiring.guilds.map((g) => (
        <Guild key={g.ad} g={g} />
      ))}
      {hiring.also.length > 0 ? (
        <Also data-testid="hiring-also">
          <span>ALSO HIRING</span>
          {hiring.also.map((a) => (
            <AlsoLine key={a.path} a={a} />
          ))}
        </Also>
      ) : null}
    </Block>
  );
}
