/**
 * Conduct — the conduct code, readable signed out (moderation-go-live W5).
 *
 * ⭐ **A view of the front page, not a route library** (the `Archive`
 * precedent): `?conduct` on the front page's own URL renders this in place
 * of the bands, and the back link is the front page. It reads the anonymous
 * `GET /api/conduct` — the one canonical text the game's `help conduct`
 * and every sanction's rule number also read.
 *
 * Real or absent, as the rest of the page: while loading or on a failure
 * there is the heading and the way back.
 */

import React from "react";
import styled from "styled-components";
import type { PublicConductCode } from "@saxonberg/types";
import { SERVER_URL } from "../../config";
import { tokens } from "../ui";
import { FrontHeading } from "./Bands";

const Nav = styled.a`
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  font-size: 13px;
  color: ${tokens.color.fgEmphasis};
`;

const Para = styled.p`
  margin: 0 0 12px;
  font-size: ${tokens.font.small};
  line-height: 1.55;
  color: ${tokens.color.fgDim};
  overflow-wrap: anywhere;
`;

const Rules = styled.ol`
  list-style: none;
  margin: 0 0 16px;
  padding: 0;
  border-top: 1px solid ${tokens.color.borderMuted};
`;

const Rule = styled.li`
  padding: 9px 0;
  border-bottom: 1px solid ${tokens.color.borderMuted};
  font-size: ${tokens.font.small};
  line-height: 1.5;
  color: ${tokens.color.fgDim};
  overflow-wrap: anywhere;

  strong {
    color: ${tokens.color.fgEmphasis};
  }
`;

/** Read the code; `null` on any failure. */
async function readCode(signal: AbortSignal): Promise<PublicConductCode | null> {
  try {
    // ⚠ NOT 'include' — the route reads no session.
    const res = await fetch(`${SERVER_URL}/api/conduct`, { credentials: "omit", signal });
    if (!res.ok) {
      console.warn(`[Conduct] /api/conduct answered ${res.status}`);
      return null;
    }
    return (await res.json()) as PublicConductCode;
  } catch (err) {
    if (!signal.aborted) console.warn("[Conduct] the conduct code read failed:", err);
    return null;
  }
}

export function Conduct(): JSX.Element {
  const [code, setCode] = React.useState<PublicConductCode | null>(null);

  React.useEffect(() => {
    const controller = new AbortController();
    void readCode(controller.signal).then((c) => {
      if (!controller.signal.aborted) setCode(c);
    });
    return () => controller.abort();
  }, []);

  return (
    <section aria-labelledby="fp-conduct" data-testid="conduct">
      <Nav href="/" data-testid="conduct-back">
        ← The front page
      </Nav>
      <FrontHeading id="fp-conduct">{code?.title ?? "The conduct code"}</FrontHeading>
      {code ? (
        <>
          <Para>{code.status}</Para>
          <Para>{code.applies}</Para>
          <Para>{code.preamble}</Para>
          <Rules>
            {code.rules.map((r) => (
              <Rule key={r.number} data-testid="conduct-rule">
                <strong>
                  {r.number}. {r.title}
                </strong>{" "}
                {r.retired ? "(retired)" : r.text}
              </Rule>
            ))}
          </Rules>
          <Para>
            <strong>What this code does not cover:</strong> {code.notCovered}
          </Para>
          <Para>
            <strong>How it&apos;s enforced:</strong> {code.enforcement}
          </Para>
          <Nav href="/?moderation" data-testid="conduct-to-log">
            The public moderation log →
          </Nav>
        </>
      ) : null}
    </section>
  );
}
