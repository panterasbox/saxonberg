/**
 * Houses — *Make*, *Fund* and *Play*, with the Labor, Capital and Consumer
 * Houses under them (front-page W7; the requirements' block table).
 *
 * ⭐ **Real or absent.** Each house's heading, house and line always show;
 * the block beside them only from its slice of `/api/front`:
 *
 * - **Make** — the guild's ad (`hiring.guilds`): *<The guild> is taking
 *   applications*, the fixed line, each role that hires from it — its noun
 *   (hyphens as spaces), its seat's authored duty and employer, *N open*
 *   (headcount − holders) — and *Apply inside*. No ad open: nothing.
 * - **Fund** — the books' shown month (`fund.costs`): *<Month>'s
 *   running costs*, *estimated* until booked, *$raised of about $costs* and a
 *   real progress bar; then *Unclaimed Capital standing*, a bare number (0
 *   shows). No `fund` slice (unread): nothing — never a claimed zero.
 * - **Play** — goods and gigs, any house (`play`, D81): *Goods*, up to
 *   three open orders from every house, each naming its buyer and its pay
 *   (*Limes, two bags · Dave's Bar · 7z*), *Pays (zorkmids)* heading the figures once;
 *   *Gigs*, up to three open paid seats, each naming who is hiring and the
 *   seat's own pay phrase; *All N goods and jobs* when more are open. A list
 *   with nothing in it is absent; both empty: only *Take an order inside*.
 *
 * Every *… inside* link goes to the sign-in panel, never to a form;
 * *Apply inside* also keeps the guild's ad for after sign-in (D17).
 */

import React from "react";
import styled from "styled-components";
import type { FrontFundCosts, FrontGuild, FrontResponse } from "@saxonberg/types";
import { keepAdIntent } from "../../services/arrival";
import { FRONT, GoldLink, SERIF } from "./Bands";

const House = styled.section`
  border-top: 1px solid ${FRONT.rule};
  padding: 22px 0;
  display: flex;
  flex-wrap: wrap;
  gap: 14px 36px;
  align-items: flex-start;
`;

const Head = styled.div`
  flex: 1 1 250px;
  min-width: 0;
  display: flex;
  gap: 14px;
  align-items: flex-start;

  > div {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }
  h3 {
    margin: 0;
    font-family: ${SERIF};
    font-weight: 600;
    font-size: 24px;
    line-height: 1.2;
  }
  > div > div {
    font-size: 15px;
    font-weight: 600;
    color: ${FRONT.gold};
  }
  p {
    margin: 0;
    font-size: 15px;
    line-height: 1.45;
    color: ${FRONT.muted};
    max-width: 520px;
  }
`;

const Block = styled.div`
  flex: 1.9 1 340px;
  min-width: 0;
  display: flex;
  flex-direction: column;
`;

const Lead = styled.p`
  margin: 0;
  font-family: ${SERIF};
  font-weight: 600;
  font-size: 20px;
  line-height: 1.3;
`;

const Line = styled.p`
  margin: 4px 0 6px;
  font-size: 15px;
  line-height: 1.45;
  color: ${FRONT.muted};
`;

const Row = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 5px 0;

  > div:first-child {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 20px;
  }
`;

const What = styled.span`
  font-size: 17px;
  font-weight: 600;
`;

const By = styled.span`
  font-size: 15px;
  color: ${FRONT.dim};
`;

const Value = styled.span`
  font-size: 17px;
  font-weight: 600;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
`;

const Bar = styled.div`
  height: 10px;
  box-sizing: border-box;
  border: 1px solid ${FRONT.barBorder};
  background: ${FRONT.deep};
  border-radius: 2px;
  overflow: hidden;

  > div {
    height: 100%;
    background: ${FRONT.gold};
  }
`;

/** The house's mark: the three rings, its own one filled in gold (Make left, Fund right, Play below). */
function Rings({ house }: { house: "make" | "fund" | "play" }): JSX.Element {
  const ring = (cx: number, cy: number, own: boolean): JSX.Element =>
    own ? (
      <circle key="own" cx={cx} cy={cy} r="18.7" fill={FRONT.goldRule} fillOpacity="0.22" stroke={FRONT.gold} strokeWidth="4" />
    ) : (
      <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="18.7" fill="none" stroke={FRONT.ring} strokeWidth="1.8" />
    );
  const rings: Array<[number, number, boolean]> = [
    [38.5, 39.9, house === "make"],
    [61.8, 39.9, house === "fund"],
    [50, 60.5, house === "play"],
  ];
  // The house's own ring is drawn last, over the other two.
  rings.sort((a, b) => Number(a[2]) - Number(b[2]));
  return (
    <svg width="44" height="44" viewBox="17 18 66 64" aria-hidden="true" style={{ display: "block", flex: "none" }}>
      {rings.map(([cx, cy, own]) => ring(cx, cy, own))}
    </svg>
  );
}

function HouseHead({
  house,
  name,
  chamber,
  line,
}: {
  house: "make" | "fund" | "play";
  name: string;
  chamber: string;
  line: string;
}): JSX.Element {
  return (
    <Head>
      <Rings house={house} />
      <div>
        <h3>{name}</h3>
        <div>{chamber}</div>
        <p>{line}</p>
      </div>
    </Head>
  );
}

/** The first letter capitalized. */
function cap(words: string): string {
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Whole dollars from cents, `$244`. */
function dollars(cents: number): string {
  return `$${Math.round(cents / 100).toLocaleString("en-US")}`;
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/**
 * Fund's running-costs row (G11): *December's running costs* · *estimated*
 * until booked · *$0 of about $244*, and the bar: support against costs.
 * Exported for the tests.
 */
export function costsRow(costs: FrontFundCosts): { what: string; by: string; value: string; label: string; share: number } {
  const month = MONTHS[Number(costs.month.slice(5, 7)) - 1] ?? costs.month;
  const raised = dollars(costs.supportCents);
  const of = dollars(costs.costsCents);
  return {
    what: `${month}'s running costs`,
    by: costs.estimated ? "estimated" : "",
    value: `${raised} of about ${of}`,
    label: `${raised} raised of about ${of}`,
    share: costs.costsCents > 0 ? Math.min(1, Math.max(0, costs.supportCents / costs.costsCents)) : 0,
  };
}

/** Make's block: the guild's ad and its roles. */
function MakeBlock({ guild }: { guild: FrontGuild }): JSX.Element {
  return (
    <Block data-testid="make-block">
      <Lead>{cap(guild.name)} is taking applications</Lead>
      <Line>The guild is how you qualify. Once you&apos;re in, you can be assigned to one or more of these roles.</Line>
      {guild.employers.map((e) => (
        <Row key={`${e.name}/${e.seat}`} data-testid="make-role">
          <div>
            <span style={{ minWidth: 0 }}>
              <What>{cap(e.seat.replace(/-/g, " "))}</What> <By>{e.line ? `${e.line}, for ${e.name}` : `for ${e.name}`}</By>
            </span>
            {e.of !== undefined ? <Value>{Math.max(0, e.of - e.filled)} open</Value> : null}
          </div>
        </Row>
      ))}
      <GoldLink $strong href="#signin" onClick={() => keepAdIntent(guild.ad)} data-testid="apply-inside">
        Apply inside
      </GoldLink>
    </Block>
  );
}

/** Fund's block: the month's running costs and the unclaimed standing. */
function FundBlock({ fund }: { fund: NonNullable<FrontResponse["fund"]> }): JSX.Element {
  const costs = fund.costs ? costsRow(fund.costs) : null;
  return (
    <Block data-testid="fund-block">
      {costs ? (
        <Row data-testid="fund-costs">
          <div>
            <span style={{ minWidth: 0 }}>
              <What>{costs.what}</What> {costs.by ? <By>{costs.by}</By> : null}
            </span>
            <Value>{costs.value}</Value>
          </div>
          <Bar
            role="progressbar"
            aria-label={costs.what}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(costs.share * 100)}
            aria-valuetext={costs.label}
            data-testid="fund-bar"
          >
            <div style={{ width: `${costs.share * 100}%` }} />
          </Bar>
        </Row>
      ) : null}
      <div style={{ display: "flex", flexDirection: "column", paddingTop: 10 }}>
        {fund.unclaimed !== undefined ? (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 20 }}>
              <What>Unclaimed Capital standing</What>
              <What data-testid="fund-unclaimed">{fund.unclaimed.toLocaleString("en-US")}</What>
            </div>
            <Line>Donations from Twitch, YouTube and Kick land here until the person who gave signs in.</Line>
          </>
        ) : null}
        <GoldLink $strong href="#signin" data-testid="claim-inside">
          Claim yours inside
        </GoldLink>
      </div>
    </Block>
  );
}

/** A list's name; the first list shown also heads the figures, once. */
function ListHead({ name, unit }: { name: string; unit?: boolean }): JSX.Element {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 16 }}>
      <Lead>{name}</Lead>
      {unit ? <By data-testid="play-unit">Pays (zorkmids)</By> : null}
    </div>
  );
}

/** Play's block (D81): goods and gigs from any house, then its link. */
function PlayBlock({ play }: { play: FrontResponse["play"] | null }): JSX.Element {
  const goods = play?.goods ?? [];
  const gigs = play?.gigs ?? [];
  const shown = goods.length + gigs.length;
  return (
    <Block data-testid="play-block">
      {goods.length > 0 ? (
        <div data-testid="play-goods" style={{ display: "flex", flexDirection: "column" }}>
          <ListHead name="Goods" unit />
          {goods.map((g, i) => (
            <Row key={`${i}-${g.words}`} data-testid="play-good">
              <div>
                <span style={{ minWidth: 0 }}>
                  <What>{g.words}</What> <By>{g.buyer}</By>
                </span>
                <Value>{g.pay}z</Value>
              </div>
            </Row>
          ))}
        </div>
      ) : null}
      {gigs.length > 0 ? (
        <div
          data-testid="play-gigs"
          style={{ display: "flex", flexDirection: "column", marginTop: goods.length > 0 ? 18 : 0 }}
        >
          <ListHead name="Gigs" unit={goods.length === 0} />
          {gigs.map((g, i) => (
            <Row key={`${i}-${g.house}-${g.words}`} data-testid="play-gig">
              <div>
                <span style={{ minWidth: 0 }}>
                  <What>{g.words}</What> <By>{g.house}</By>
                </span>
                <Value style={{ whiteSpace: "normal", textAlign: "right" }}>{g.pay}</Value>
              </div>
            </Row>
          ))}
        </div>
      ) : null}
      {play && play.total > shown ? (
        <GoldLink href="#signin" data-testid="play-more">
          All {play.total} goods and jobs
        </GoldLink>
      ) : null}
      <GoldLink $strong href="#signin" data-testid="order-inside">
        Take an order inside
      </GoldLink>
    </Block>
  );
}

/** The three houses, from the page's answer. */
export function Houses({ front }: { front: FrontResponse | null }): JSX.Element {
  const guilds = front?.hiring?.guilds ?? [];
  const play = front?.play ?? null;
  return (
    <>
      <House data-testid="house-make">
        <HouseHead
          house="make"
          name="Make"
          chamber="The Labor House"
          line="Help run the community as it grows. The work earns you a say."
        />
        {guilds.map((g) => (
          <MakeBlock key={g.ad} guild={g} />
        ))}
      </House>
      <House data-testid="house-fund">
        <HouseHead
          house="fund"
          name="Fund"
          chamber="The Capital House"
          line="Help cover what the game costs to run. It earns you a say and buys nothing else."
        />
        {front?.fund ? <FundBlock fund={front.fund} /> : null}
      </House>
      <House data-testid="house-play">
        <HouseHead
          house="play"
          name="Play"
          chamber="The Consumer House"
          line="You get this one just by showing up. You start with some money, a few places to spend it, and a few ways to earn more."
        />
        <PlayBlock play={play} />
      </House>
    </>
  );
}
