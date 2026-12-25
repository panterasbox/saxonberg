/**
 * BillPanel — the Govern screen's PANEL: the opened bill (floor S19) — its
 * head and versions, its text, its diff against the law it amends, each
 * house's count and certification, the Prime Minister's part, the
 * positions by name, the buttons its stage takes (the viewer's own position
 * marked; the Prime Minister's to the Prime Minister alone), and its discussion.
 *
 * Every figure is `FloorApi.bill`'s, kept current by the floor source; a
 * button sends the sheet's command and the reply is the terminal's.
 */

import React from "react";
import styled from "styled-components";
import type { BillView, ForumSubjectRecord } from "@saxonberg/types";
import { useStore } from "../../store/index";
import { tokens } from "../ui";
import { MmlRenderer } from "../MmlRenderer";
import { useFloor, useFloorMine, useGovernBody, useWithin } from "./useFloor";
import { Act, ArgAct, Line, Opener, Row, Section, TextLine, type Preview, type Send } from "./GovernParts";
import {
  billActs,
  billHead,
  billHouseLine,
  cmd,
  countLines,
  discussionName,
  positionLine,
  primeMinisterLine,
  versionsLine,
} from "./floorWords";

const Panel = styled.aside`
  display: flex;
  flex-direction: column;
  gap: ${tokens.space.sm};
  padding: ${tokens.space.md};
  min-width: 0;
  overflow-y: auto;
`;

const Top = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: ${tokens.space.sm};
`;

const Title = styled.h3`
  margin: 0;
  font-size: ${tokens.font.title};
  color: ${tokens.color.fgEmphasis};
`;

const Close = styled.button`
  font: inherit;
  background: transparent;
  border: none;
  color: ${tokens.color.fgMuted};
  cursor: pointer;
  min-width: 2rem;
  min-height: 2rem;
`;

export interface BillPanelProps {
  n: number;
  subjects: readonly ForumSubjectRecord[];
  onSend: Send;
  onPreview: Preview;
}

export function BillPanel({ n, subjects, onSend, onPreview }: BillPanelProps): React.ReactElement {
  const within = useWithin();
  const snap = useFloor({ scope: "bill", bill: n, ...within });
  const setView = useStore((s) => s.setGovernView);
  const bill: BillView | null = snap?.scope === "bill" ? snap.bill : null;
  return (
    <Panel data-testid="bill-panel" data-bill={n}>
      <Top>
        <Title>Bill {n}</Title>
        <Close type="button" aria-label={`close bill ${n}`} data-testid="bill-panel-close" onClick={() => setView({ bill: null })}>
          ✕
        </Close>
      </Top>
      {bill !== null ? <BillBody bill={bill} subjects={subjects} onSend={onSend} onPreview={onPreview} /> : null}
    </Panel>
  );
}

function BillBody({
  bill,
  subjects,
  onSend,
  onPreview,
}: {
  bill: BillView;
  subjects: readonly ForumSubjectRecord[];
  onSend: Send;
  onPreview: Preview;
}): React.ReactElement {
  const setView = useStore((s) => s.setGovernView);
  const body = useGovernBody();
  const acts = billActs(bill, useFloorMine());
  const versions = versionsLine(bill);
  const changed = bill.diff.map((d, i) => ({ d, i })).filter(({ d }) => d.op !== " ");
  // Its discussion's subject, by its path, when this viewer may read it —
  // named as this viewer names it (`forum bill-12`, D155).
  const discussion = subjects.find((s) => s.path === bill.discussion) ?? null;
  const discussionWord = discussionName(bill.discussion, subjects.map((s) => s.path));
  return (
    <>
      <Line data-testid="bill-head">{billHead(bill)}</Line>
      {versions !== null ? <Line>{versions}</Line> : null}
      <Row data-testid="bill-acts">
        {acts.second ? <Act word="second" command={cmd.second(bill.n, body)} onSend={onSend} onPreview={onPreview} /> : null}
        {acts.position ? (
          <>
            <Act word="support" command={cmd.support(bill.n, body)} onSend={onSend} onPreview={onPreview} on={acts.held === "support"} />
            <Act word="oppose" command={cmd.oppose(bill.n, body)} onSend={onSend} onPreview={onPreview} on={acts.held === "oppose"} />
            <Act word="drop" command={cmd.drop(bill.n, body)} onSend={onSend} onPreview={onPreview} />
          </>
        ) : null}
        {acts.amend ? <Act word="amend" command={cmd.amend(bill.n, body)} onSend={onSend} onPreview={onPreview} /> : null}
        {acts.primeMinister ? <Act word="sign" command={cmd.sign(bill.n, body)} onSend={onSend} onPreview={onPreview} /> : null}
      </Row>
      {acts.primeMinister ? (
        <ArgAct word="veto" argName="reason" command={(r) => cmd.veto(bill.n, r, body)} onSend={onSend} onPreview={onPreview} />
      ) : null}
      {bill.houses !== null ? (
        <Section head="Houses" testId="bill-houses">
          {bill.houses.map((h) => (
            <Line key={h.house} data-house={h.house}>
              {billHouseLine(h)}
            </Line>
          ))}
          {bill.houses.map((h) =>
            countLines(h).map((line, i) => (
              <Line key={`${h.house}-count-${i}`} data-testid="bill-count" data-house={h.house}>
                {line}
              </Line>
            )),
          )}
          {bill.pm !== null ? <Line>{primeMinisterLine(bill.pm, bill.executive ?? "")}</Line> : null}
        </Section>
      ) : null}
      {bill.supporting.length > 0 || bill.opposing.length > 0 ? (
        <Section head="Positions" testId="bill-positions">
          {bill.supporting.length > 0 ? <Line>Supporting: {bill.supporting.map(positionLine).join(", ")}</Line> : null}
          {bill.opposing.length > 0 ? <Line>Opposing: {bill.opposing.map(positionLine).join(", ")}</Line> : null}
        </Section>
      ) : null}
      {/* ⭐ A provision's links and mentions as stamped at filing (owner, after W8/W9): each line is display MML. */}
      <Section head="Text" testId="bill-text">
        {bill.text.map((t, i) => (
          <TextLine key={i}>
            {bill.textMml[i] !== undefined ? (
              <MmlRenderer text={bill.textMml[i]!} onCommandClick={onSend} onCommandPreview={onPreview} />
            ) : (
              t
            )}
          </TextLine>
        ))}
      </Section>
      {bill.against !== null ? (
        <Section head={`Diff against ${bill.against}:`} testId="bill-diff">
          {changed.map(({ d, i }) => (
            <TextLine key={i} $op={d.op}>
              {d.op}{" "}
              {bill.diffMml[i] !== undefined ? (
                <MmlRenderer text={bill.diffMml[i]!} onCommandClick={onSend} onCommandPreview={onPreview} />
              ) : (
                d.text
              )}
            </TextLine>
          ))}
        </Section>
      ) : null}
      <Row>
        <Line>Discussion:</Line>
        {discussion !== null ? (
          // Opens its board on the stage (a page, not a command).
          <Opener
            type="button"
            data-testid="bill-discussion"
            onClick={() => setView({ page: { kind: "subject", path: discussion.path } })}
          >
            forum {discussionWord}
          </Opener>
        ) : (
          <Line>forum {discussionWord}</Line>
        )}
      </Row>
    </>
  );
}
