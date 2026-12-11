/**
 * Terms — the alpha capital terms, readable signed out (capital-faucet D16).
 *
 * ⭐ A view of the front page, not a route library (the `Conduct`
 * precedent): `?terms` on the front page's own URL renders this in place of
 * the bands, and the back link is the front page. It reads the anonymous
 * `GET /api/front/terms` — the same page the game's `standing terms` prints:
 * the posted terms with their version and when they took effect, the draft
 * marked not in effect, or withdrawn.
 *
 * Real or absent, as the rest of the page: while loading or on a failure
 * there is the heading and the way back.
 */

import React from "react";
import styled from "styled-components";
import type { PublicCapitalTerms } from "@saxonberg/types";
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

const Status = styled.p`
  margin: 0 0 16px;
  font-size: ${tokens.font.small};
  line-height: 1.55;
  color: ${tokens.color.fgEmphasis};
  overflow-wrap: anywhere;
`;

const Para = styled.p`
  margin: 0 0 12px;
  font-size: ${tokens.font.small};
  line-height: 1.55;
  color: ${tokens.color.fgDim};
  overflow-wrap: anywhere;
  white-space: pre-line;
`;

/** Read the terms; `null` on any failure. */
async function readTerms(signal: AbortSignal): Promise<PublicCapitalTerms | null> {
  try {
    // ⚠ NOT 'include' — the route reads no session.
    const res = await fetch(`${SERVER_URL}/api/front/terms`, { credentials: "omit", signal });
    if (!res.ok) {
      console.warn(`[Terms] /api/front/terms answered ${res.status}`);
      return null;
    }
    return (await res.json()) as PublicCapitalTerms;
  } catch (err) {
    if (!signal.aborted) console.warn("[Terms] the capital terms read failed:", err);
    return null;
  }
}

export function Terms(): JSX.Element {
  const [terms, setTerms] = React.useState<PublicCapitalTerms | null>(null);

  React.useEffect(() => {
    const controller = new AbortController();
    void readTerms(controller.signal).then((t) => {
      if (!controller.signal.aborted) setTerms(t);
    });
    return () => controller.abort();
  }, []);

  return (
    <section aria-labelledby="fp-terms" data-testid="terms">
      <Nav href="/" data-testid="terms-back">
        ← The front page
      </Nav>
      <FrontHeading id="fp-terms">Alpha capital terms</FrontHeading>
      {terms ? (
        <>
          <Status data-testid="terms-heading" data-state={terms.state}>
            {terms.heading}
          </Status>
          {terms.pages
            .flatMap((page) => page.split(/\n\s*\n/))
            .filter((para) => para.trim() !== "")
            .map((para, i) => (
              <Para key={i}>{para.trim()}</Para>
            ))}
        </>
      ) : null}
    </section>
  );
}
