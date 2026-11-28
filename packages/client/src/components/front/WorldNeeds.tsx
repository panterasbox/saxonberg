/**
 * WorldNeeds — the Play chamber's block, *The world needs* (front-page-sources
 * D21–D27): the economy's unmet demand, world-wide, as a stranger may read
 * it.
 *
 * ⭐ At most one line of each kind — a seat a player could apply for
 * (**Hiring**), a good a house buys and is short of (**Buying**), an open
 * gig (**Gig**) — each *kind · what · where*. The server ranks and picks;
 * this draws the rows it was sent, in the order sent. The wire row has no
 * field for a poster, a reward or a price, so none can be drawn.
 *
 * Real or absent: no rows → no block (lens 1 — a block that only says the
 * economy is quiet teaches nothing a missing block does not).
 */

import React from "react";
import styled from "styled-components";
import type { FrontNeedRow } from "@saxonberg/types";
import { useStore } from "../../store";
import { tokens } from "../ui";

const KIND_LABEL: Record<FrontNeedRow["kind"], string> = {
  hiring: "Hiring",
  buying: "Buying",
  gig: "Gig",
};

const Box = styled.div`
  padding: 9px 12px;
  background: ${tokens.color.surface};
  border: 1px solid ${tokens.color.border};
  border-radius: 3px;
`;

const Head = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px 9px;
  margin-bottom: 4px;

  > span:first-child {
    font-family: ${tokens.font.engraved};
    font-size: 11px;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: ${tokens.color.fgEmphasis};
  }
  > span:last-child {
    font-size: 12.5px;
    color: ${tokens.color.fgDim};
  }
`;

const Rows = styled.ul`
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 13px;
`;

const Row = styled.li`
  display: flex;
  gap: 9px;
  align-items: baseline;
  padding: 3px 0;
`;

const Kind = styled.span`
  flex: none;
  width: 64px;
  font-family: ${tokens.font.engraved};
  font-size: 10.5px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: ${tokens.color.fgMuted};
`;

const What = styled.span`
  min-width: 0;
  overflow-wrap: anywhere;
`;

const Where = styled.span`
  color: ${tokens.color.fgDim};
`;

export function WorldNeeds(): JSX.Element | null {
  const needs = useStore((s) => s.front?.needs);
  if (!needs || needs.length === 0) return null;
  return (
    <Box data-testid="world-needs">
      <Head>
        <span>The world needs</span>
        <span>— work and goods nobody is supplying yet.</span>
      </Head>
      <Rows>
        {needs.map((row) => (
          <Row key={`${row.kind}-${row.what}-${row.where}`} data-testid={`need-${row.kind}`}>
            <Kind>{KIND_LABEL[row.kind]}</Kind>
            <What>
              {row.what} <Where>· {row.where}</Where>
            </What>
          </Row>
        ))}
      </Rows>
    </Box>
  );
}
