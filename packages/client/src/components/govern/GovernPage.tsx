/**
 * GovernPage — the Govern screen's STAGE (floor S19): the docket (the
 * default), a house, the elections, or a subject — a law or a room — by
 * its path, through the existing forum view (its board) with the terminal
 * pointed at its chat.
 *
 * Every figure is the floor source's (`useFloor`, `FloorApi`'s own reads);
 * every label the requirements' words (`floorWords`); every button the
 * sheet's command. Who may act is the model's answer, in the terminal.
 */

import React from "react";
import styled from "styled-components";
import type { ChamberView, ElectionView, ForumSubjectRecord } from "@saxonberg/types";
import { useStore } from "../../store/index";
import { tokens } from "../ui";
import { ForumView } from "../ForumView";
import { SubjectHeader } from "../social/SubjectHeader";
import { defaultSurface, isForumSurface, organizerOf } from "../social/surfaces";
import { openForumBoard } from "../../store/forumActions";
import { useFloor, useFloorMine, useGovernBody, useWithin } from "./useFloor";
import {
  Act,
  ArgAct,
  HouseBar,
  Line,
  Num,
  Opener,
  Page,
  PageTitle,
  Row,
  Section,
  type Preview,
  type Send,
} from "./GovernParts";
import {
  awaitingLine,
  chamberHead,
  closingLine,
  reopenedLine,
  cmd,
  docketHouseLine,
  electionHead,
  floorLine,
  heldItem,
  membersLine,
  rankingsLine,
  recentLine,
  roundLine,
  seatsTitle,
  seekingLine,
  speakerLine,
  waitingItem,
  yourBallotLine,
  floorTime,
} from "./floorWords";

/** What the stage shows. */
export type GovernStagePage =
  | { kind: "docket" }
  /** A house by its short name (`Capital`, the page's title) and its key (the word a command types). */
  | { kind: "house"; house: string; key: string }
  | { kind: "elections" }
  | { kind: "subject"; path: string };

/**
 * The screen's state: the stage's page, the bill opened in the panel, and
 * the body it shows — its path, absent for the default body (bodies D157).
 */
export interface GovernView {
  page: GovernStagePage;
  bill: number | null;
  body?: string;
}

export interface GovernPageProps {
  subjects: readonly ForumSubjectRecord[];
  onSend: Send;
  onPreview: Preview;
}

export function GovernPage({ subjects, onSend, onPreview }: GovernPageProps): React.ReactElement {
  const page = useStore((s) => s.governView.page);
  switch (page.kind) {
    case "docket":
      return <DocketPage onSend={onSend} onPreview={onPreview} />;
    case "house":
      return <HousePage houseKey={page.key} onSend={onSend} onPreview={onPreview} />;
    case "elections":
      return <ElectionsPage onSend={onSend} onPreview={onPreview} />;
    case "subject":
      return <SubjectPage path={page.path} subjects={subjects} onSend={onSend} onPreview={onPreview} />;
  }
}

/* ───────────────────────── the docket ───────────────────────── */

const HouseRow = styled(Row)`
  padding-left: 2.5ch;
  flex-wrap: nowrap;
`;

const Indent = styled.div`
  padding-left: 2.5ch;
  display: flex;
  flex-direction: column;
  gap: ${tokens.space.xs};
`;

function DocketPage({ onSend, onPreview }: { onSend: Send; onPreview: Preview }): React.ReactElement {
  const body = useGovernBody();
  const within = useWithin();
  const snap = useFloor({ scope: "docket", ...within });
  const elections = useFloor({ scope: "election", ...within });
  const open = useStore((s) => s.setGovernView);
  if (snap?.scope !== "docket") return <Page data-testid="govern-docket" />;
  const d = snap.docket;
  const executive = d.executive;
  const openBill = (n: number) => () => open({ bill: n });
  return (
    <Page data-testid="govern-docket">
      <PageTitle>The floor</PageTitle>
      <Section head={d.floor.length === 0 ? "On the floor: none." : "On the floor"} testId="docket-floor">
        {d.floor.map((b) => (
          <div key={b.n} data-bill={b.n}>
            <Row>
              <Num>{b.n}</Num>
              <Opener type="button" onClick={openBill(b.n)} onMouseEnter={() => onPreview(cmd.bill(b.n, body))} onMouseLeave={() => onPreview(null)}>
                {floorLine(b)}
              </Opener>
            </Row>
            <Indent>
              {(b.houses ?? []).map((h) => (
                <HouseRow key={h.house}>
                  <HouseBar support={h.quorumMet ? h.supportShare : 0} oppose={h.quorumMet ? h.opposeShare : 0} />
                  <Line>{docketHouseLine(h)}</Line>
                </HouseRow>
              ))}
            </Indent>
          </div>
        ))}
      </Section>
      <Section head={d.seeking.length === 0 ? "Seeking a second: none." : "Seeking a second"} testId="docket-seeking">
        {d.seeking.map((b) => (
          <Row key={b.n} data-bill={b.n}>
            <Num>{b.n}</Num>
            <Opener type="button" onClick={openBill(b.n)} onMouseEnter={() => onPreview(cmd.bill(b.n, body))} onMouseLeave={() => onPreview(null)}>
              {seekingLine(b)}
            </Opener>
            <Act word="second" command={cmd.second(b.n, body)} onSend={onSend} onPreview={onPreview} />
          </Row>
        ))}
      </Section>
      {/* A body with no executive awaits nobody (bodies D131): its bills pass by its own majority. */}
      {executive !== null ? (
      <Section
        head={d.awaiting.length === 0 ? `Awaiting the ${executive}: none.` : `Awaiting the ${executive}`}
        testId="docket-awaiting"
      >
        {d.awaiting.map((b) => (
          <Row key={b.n} data-bill={b.n}>
            <Num>{b.n}</Num>
            <Opener type="button" onClick={openBill(b.n)} onMouseEnter={() => onPreview(cmd.bill(b.n, body))} onMouseLeave={() => onPreview(null)}>
              {awaitingLine(b, executive)}
            </Opener>
          </Row>
        ))}
      </Section>
      ) : null}
      {d.recently.length > 0 ? (
        <Section head="Recently" testId="docket-recently">
          <Line>{d.recently.map(recentLine).join(" ")}</Line>
        </Section>
      ) : null}
      {elections?.scope === "election" ? <SeatsSection elections={elections.elections} /> : null}
    </Page>
  );
}

/**
 * The seats' line on the docket: each seat as `election` lists it, under
 * the plural of the seats' title (`Speakers:`, D167) — or, for a body's
 * only seat, its one line named by the seat (D201).
 */
function SeatsSection({ elections }: { elections: readonly ElectionView[] }): React.ReactElement | null {
  const first = elections[0];
  if (first === undefined) return null;
  if (elections.length === 1) return <Section head={electionHead(first, true)} testId="docket-speakers" />;
  return (
    <Section head={`${seatsTitle(first.seat)}:`} testId="docket-speakers">
      {elections.map((e) => (
        <Line key={e.house}>{speakerLine(e)}</Line>
      ))}
    </Section>
  );
}

/* ───────────────────────── a house ───────────────────────── */

function HousePage({
  houseKey,
  onSend,
  onPreview,
}: {
  houseKey: string;
  onSend: Send;
  onPreview: Preview;
}): React.ReactElement {
  const body = useGovernBody();
  const within = useWithin();
  const snap = useFloor({ scope: "chamber", house: houseKey, ...within });
  const mine = useFloorMine();
  const open = useStore((s) => s.setGovernView);
  const c: ChamberView | undefined = snap?.scope === "chamber" ? snap.chambers[0] : undefined;
  if (!c) return <Page data-testid="govern-house" />;
  // ⭐ The Speaker's buttons show to this house's seated Speaker alone (owner,
  // 2026-12-11) — the law's own reading of the viewer's seats; it still
  // refuses anyone else (P5).
  const speaker = mine?.seats.includes(c.key) === true;
  return (
    <Page data-testid="govern-house" data-house={c.house}>
      <PageTitle>{c.house}</PageTitle>
      <Section head={chamberHead(c)} testId="house-head">
        <Line>{membersLine(c)}</Line>
        {c.room !== null ? (
          <Row>
            <Line>Room:</Line>
            <Opener type="button" onClick={() => open({ page: { kind: "subject", path: c.room!.path } })}>
              {c.room.path} ({c.room.readers})
            </Opener>
          </Row>
        ) : null}
      </Section>
      <Section head={c.waiting.length === 0 ? "Waiting certification: none." : "Waiting certification"} testId="house-waiting">
        {c.waiting.map((w) => (
          <div key={w.n} data-bill={w.n}>
            <Row>
              <Opener type="button" onClick={() => open({ bill: w.n })}>
                {waitingItem(w)}
              </Opener>
              {speaker ? <Act word="certify" command={cmd.certify(w.n, body)} onSend={onSend} onPreview={onPreview} /> : null}
            </Row>
            {speaker ? (
              <ArgAct word="hold" argName="reason" command={(r) => cmd.hold(w.n, r, body)} onSend={onSend} onPreview={onPreview} />
            ) : null}
          </div>
        ))}
      </Section>
      {c.held.length > 0 ? (
        <Section head="Held" testId="house-held">
          {c.held.map((h) => (
            <Row key={h.n} data-bill={h.n}>
              <Opener type="button" onClick={() => open({ bill: h.n })}>
                {heldItem(h)}
              </Opener>
              {speaker ? (
                <>
                  <Act word="release" command={cmd.release(h.n, body)} onSend={onSend} onPreview={onPreview} />
                  <Act word="certify" command={cmd.certify(h.n, body)} onSend={onSend} onPreview={onPreview} />
                </>
              ) : null}
            </Row>
          ))}
        </Section>
      ) : null}
    </Page>
  );
}

/* ───────────────────────── the elections ───────────────────────── */

function ElectionsPage({ onSend, onPreview }: { onSend: Send; onPreview: Preview }): React.ReactElement {
  const within = useWithin();
  const snap = useFloor({ scope: "election", ...within });
  const mine = useFloorMine();
  if (snap?.scope !== "election") return <Page data-testid="govern-elections" />;
  // ⭐ A body of one house has one seat (D201): its election in full, named
  // by the seat, under no head — as `election` prints it.
  const sole = snap.elections.length === 1;
  const first = snap.elections[0];
  return (
    <Page data-testid="govern-elections">
      {!sole && first !== undefined ? <PageTitle>{seatsTitle(first.seat)}:</PageTitle> : null}
      {snap.elections.map((e) => (
        <ElectionSection
          key={e.house}
          e={e}
          sole={sole}
          ballot={mine?.ballots.find((b) => b.key === e.key)?.names ?? null}
          onSend={onSend}
          onPreview={onPreview}
        />
      ))}
    </Page>
  );
}

function ElectionSection({
  e,
  sole,
  ballot,
  onSend,
  onPreview,
}: {
  e: ElectionView;
  /** The body's only seat: its acts take no house word (D138), its head names the seat (D201). */
  sole: boolean;
  /** The viewer's own ballot in this vote, read back to them alone (owner, 2026-12-11); null for none. */
  ballot: readonly string[] | null;
  onSend: Send;
  onPreview: Preview;
}): React.ReactElement {
  const body = useGovernBody();
  const key = sole ? null : e.key;
  const statements = e.kind === "held" ? [] : e.candidates;
  return (
    <Section head={electionHead(e, sole)} testId={`election-${e.house}`}>
      {statements.map((c) => (
        <Line key={c.name} data-candidate={c.name}>
          {c.name}: &ldquo;{c.statement}&rdquo;
        </Line>
      ))}
      {e.kind === "nominations" ? (
        <>
          {e.reopened !== null ? <Line $muted>{reopenedLine(e.reopened)}</Line> : null}
          {e.closing !== null ? <Line>{closingLine(e.closing)}</Line> : null}
          <ArgAct word="stand" argName="statement" command={(s) => cmd.stand(key, s, body)} onSend={onSend} onPreview={onPreview} />
          <Row>
            <Act word="withdraw" command={cmd.withdraw(key, body)} onSend={onSend} onPreview={onPreview} />
            <Act word="close" command={cmd.close(key, body)} onSend={onSend} onPreview={onPreview} />
            <Act word="keep" command={cmd.keep(key, body)} onSend={onSend} onPreview={onPreview} />
            <Act word="drop" command={cmd.dropClosing(key, body)} onSend={onSend} onPreview={onPreview} />
          </Row>
        </>
      ) : null}
      {e.kind === "voting" ? (
        <>
          {ballot !== null ? <Line data-testid={`your-ballot-${e.house}`}>{yourBallotLine(ballot)}</Line> : null}
          <Ballot house={e.house} houseKey={key} body={body} names={e.candidates.map((c) => c.name)} onSend={onSend} onPreview={onPreview} />
        </>
      ) : null}
      {e.kind === "seated" ? (
        <>
          {e.rounds.map((r, i) => (
            <Line key={i}>{roundLine(r, i + 1)}</Line>
          ))}
          {e.rankings.length > 0 ? <Line>{rankingsLine(e.rankings)}</Line> : null}
          {e.attested !== null ? (
            <Line>
              Attested by {e.attested.by}, {floorTime(e.attested.at)}.
            </Line>
          ) : (
            <Row>
              <Act word="attest" command={cmd.attest(key, body)} onSend={onSend} onPreview={onPreview} />
            </Row>
          )}
        </>
      ) : null}
    </Section>
  );
}

const Pick = styled.button<{ $on: boolean }>`
  font: inherit;
  font-size: ${tokens.font.small};
  padding: 0 ${tokens.space.sm};
  min-height: 1.6rem;
  border: 1px solid ${(p) => (p.$on ? tokens.color.accent : tokens.color.borderMuted)};
  border-radius: ${tokens.radius.sm};
  background: ${(p) => (p.$on ? tokens.color.surfaceAlt : "transparent")};
  color: ${tokens.color.fg};
  cursor: pointer;
`;

const Composed = styled.code`
  font-family: ${tokens.font.mono};
  font-size: ${tokens.font.small};
  color: ${tokens.color.fgMuted};
`;

/**
 * A ranked ballot: the candidates, picked in order of preference (a pick
 * again takes it off), and `vote` sends `election vote <house> <names…>`
 * — the command shown as it is built, since the order is the ballot.
 */
function Ballot({
  house,
  houseKey,
  body,
  names,
  onSend,
  onPreview,
}: {
  /** The house's short name (the ballot's test id) and its key (what the command types). */
  house: string;
  /** Null in a body of one house, whose acts take no house word (D138). */
  houseKey: string | null;
  /** The body voted in — its path, absent for the default body. */
  body: string | undefined;
  names: readonly string[];
  onSend: Send;
  onPreview: Preview;
}): React.ReactElement {
  const [ranked, setRanked] = React.useState<string[]>([]);
  const command = cmd.vote(houseKey, ranked, body);
  return (
    <div data-testid={`ballot-${house}`}>
      <Row>
        {names.map((n) => {
          const at = ranked.indexOf(n);
          return (
            <Pick
              key={n}
              type="button"
              $on={at >= 0}
              aria-pressed={at >= 0}
              data-candidate={n}
              onClick={() => setRanked((r) => (r.includes(n) ? r.filter((x) => x !== n) : [...r, n]))}
            >
              {at >= 0 ? `${at + 1}. ${n}` : n}
            </Pick>
          );
        })}
      </Row>
      <Row>
        <Composed>{command}</Composed>
        <Act word="vote" command={command} onSend={onSend} onPreview={onPreview} disabled={ranked.length === 0} />
      </Row>
    </div>
  );
}

/* ───────────────────────── a law or a room ───────────────────────── */

/**
 * A subject on the stage — its board through the forum view, opened on
 * the first board it has lit; its chat is the terminal's (the rail points
 * the terminal at it, the chat mode's own act).
 */
function SubjectPage({
  path,
  subjects,
  onSend,
  onPreview,
}: {
  path: string;
  subjects: readonly ForumSubjectRecord[];
  onSend: Send;
  onPreview: Preview;
}): React.ReactElement {
  const subject = subjects.find((s) => s.path === path) ?? null;
  const board = subject?.surfaces.find(isForumSurface) ?? null;
  React.useEffect(() => {
    if (board !== null) openForumBoard(path, organizerOf(board));
  }, [path, board]);
  if (subject === null) {
    return (
      <Page data-testid="govern-subject" data-subject={path}>
        <Line>{path}</Line>
      </Page>
    );
  }
  const surface = board ?? defaultSurface(subject);
  return (
    <Page data-testid="govern-subject" data-subject={path}>
      {surface !== null ? (
        <SubjectHeader
          subject={subject}
          activeSurface={surface}
          onSelectSurface={(s) => {
            if (isForumSurface(s)) openForumBoard(path, organizerOf(s));
            else onSend(cmd.chat(path));
          }}
          onSendCommand={onSend}
          onCommandPreview={onPreview}
        />
      ) : (
        <Line>{subject.title}</Line>
      )}
      {board !== null ? (
        <ForumView onSendCommand={onSend} onCommandPreview={onPreview} organizer={board === "ordered-forum" ? "ordered" : "open"} />
      ) : null}
    </Page>
  );
}
