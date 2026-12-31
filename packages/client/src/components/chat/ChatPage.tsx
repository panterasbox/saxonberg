/**
 * ChatPage — Chat mode's middle (forums W8, D24): the open channel's or
 * conversation's stream, its pins strip, and the composer at the bottom
 * (Enter sends, Shift+Enter a new line, `@` and `[[` lists, [☺] puts an
 * emote in as `;word`).
 *
 * ⭐⭐ The composer sends the sheet's own command — `chat <path>` or `dm
 * <who>` — with the message (and, in a channel, the picked mentions) on the
 * `fields` side-channel; the command line keeps working as it always did,
 * and the line still shows in the terminal's Chat filter (the terminal
 * stays the game). A refused line keeps its text with *"Your line is kept
 * in the composer."* and the reason under the box (D20).
 */

import React from "react";
import styled from "styled-components";
import type { ForumSubjectRecord } from "@saxonberg/types";
import { useStore } from "../../store";
import { tokens } from "../ui";
import { websocketClient } from "../../services/websocket";
import { InlineComposer, sendOutcomeOf, type ComposedSend, type SendOutcome } from "../editor/InlineComposer";
import { keptLineFor } from "../editor/kept";
import { Stream } from "./Stream";
import { ReadOnly } from "./ChannelList";
import { Browse } from "../social/Browse";
import { channelName, chatLineOf, lastReadChannel, placeFrames, sendCommandFor, type ChatPlace } from "./chatView";

type Send = (command: string) => void;
type Preview = (command: string | null) => void;

const Page = styled.div`
  display: flex;
  flex-direction: column;
  min-height: 100%;
`;

const Head = styled.div`
  flex: none;
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: ${tokens.space.md};
  min-height: 48px;
  padding: 0 ${tokens.space.xl};
  border-bottom: 1px solid ${tokens.color.border};
  background: ${tokens.color.surfaceMuted};
  color: ${tokens.color.fg};
  font-size: 16px;
  font-weight: 650;
`;

const Lines = styled.div`
  flex: 1;
  min-height: 0;
`;

const PinsStrip = styled.button`
  appearance: none;
  align-self: flex-start;
  font: inherit;
  font-size: ${tokens.font.small};
  color: ${tokens.color.fgMuted};
  background: transparent;
  border: none;
  cursor: pointer;
  padding: ${tokens.space.xs} ${tokens.space.xl};
  min-height: 28px;
  &:hover {
    color: ${tokens.color.accent};
  }
`;

const Composer = styled.div`
  flex: none;
  position: sticky;
  bottom: 0;
  display: flex;
  padding: ${tokens.space.sm} ${tokens.space.xl} ${tokens.space.lg};
  background: ${tokens.color.terminal};
`;

/** Send a composed line with `command` and learn ITS outcome (D20). A channel carries its picks. */
async function sendLine(command: string, composed: ComposedSend, withPicks: boolean): Promise<SendOutcome> {
  const picks =
    withPicks && composed.picks.length > 0
      ? { picks: Object.fromEntries(composed.picks.map((p) => [p.word, p.who])) }
      : {};
  return sendOutcomeOf(
    await websocketClient.sendCommandForOutcome(command, { fields: { message: composed.markdown, ...picks } }),
  );
}

/** The draft place a conversation's composer keeps its text under. */
function draftPlace(place: ChatPlace): string {
  return place.kind === "channel" ? `chat:${place.path}` : `dm:${place.key}`;
}

export function ChatPage({
  subjects,
  onSend,
  onPreview,
}: {
  subjects: readonly ForumSubjectRecord[];
  onSend: Send;
  onPreview: Preview;
}): React.ReactElement {
  const place = useStore((s) => s.chatView.place);
  const setView = useStore((s) => s.setChatView);
  const frames = useStore((s) => s.frames);
  const selfStuff = useStore((s) => s.selfAvatarId);
  const roster = useStore((s) => s.roster);
  const moderates = useStore((s) => s.clientState["moderates"] === true);
  const [insert, setInsert] = React.useState<{ text: string; nonce: number } | undefined>();
  const browsing = useStore((s) => s.chatView.browsing === true);

  // ⭐ Chat opens on the last channel you read (requirements § Defaults).
  React.useEffect(() => {
    if (place !== null) return;
    const last = lastReadChannel(subjects);
    if (last !== null) setView({ place: { kind: "channel", path: last } });
  }, [place, subjects, setView]);

  const lines = React.useMemo(
    () => (place === null ? [] : placeFrames(frames, place, selfStuff)),
    [frames, place, selfStuff],
  );

  // Any pinned line in the channel's ring — the pins strip shows only then.
  const hasPins = React.useMemo(() => lines.some((f) => chatLineOf(f).pinned), [lines]);

  // ⭐ A channel opens on its recent lines (forums W12b): its history ring
  // as you may read it, merged under what this session already holds — and
  // asked again once the world is entered, so a reload is not an empty room.
  const channelPath = place?.kind === "channel" ? place.path : null;
  const inWorld = useStore((s) => s.connectionPhase === "in-world");
  const mergeHistory = useStore((s) => s.mergeChannelHistory);
  React.useEffect(() => {
    if (channelPath === null || !inWorld) return;
    let live = true;
    void websocketClient.chatHistory(channelPath).then((lines) => {
      if (live && lines !== null) mergeHistory(lines);
    });
    return () => {
      live = false;
    };
  }, [channelPath, inWorld, mergeHistory]);

  // A direct conversation on screen is read, this session.
  const dmKey = place?.kind === "dm" ? place.key : null;
  React.useEffect(() => {
    if (dmKey === null) return;
    const view = useStore.getState().chatView;
    setView({ dmReadAt: { ...view.dmReadAt, [dmKey]: Date.now() } });
  }, [dmKey, lines.length, setView]);

  // ⭐ Browse (W11): discovery in the stage; a name opens that channel.
  if (browsing) {
    return (
      <Browse
        kind="channel"
        subjects={subjects}
        onOpen={(path) => setView({ place: { kind: "channel", path }, browsing: false })}
        onSend={onSend}
        onPreview={onPreview}
      />
    );
  }

  // Provisional words (owner, after W8/W9).
  if (place === null) {
    return (
      <Page data-testid="chat-page">
        <Head data-testid="chat-pick">Pick a channel.</Head>
      </Page>
    );
  }

  const subject = place.kind === "channel" ? subjects.find((s) => s.path === place.path) ?? null : null;
  const command = sendCommandFor(place, Object.values(roster));
  const title = place.kind === "channel" ? `#${channelName(place.path)}` : `@${place.name}`;
  return (
    <Page data-testid="chat-page" data-place={place.kind === "channel" ? place.path : `dm:${place.key}`}>
      <Head>
        {title}
        {subject?.readOnly === true ? <ReadOnly data-testid="read-only">read-only</ReadOnly> : null}
      </Head>
      <Lines>
        <Stream
          lines={lines}
          mayPin={place.kind === "channel" && (subject?.held === true || moderates)}
          onReply={(name) => setInsert({ text: name ? `@${name} ` : "", nonce: Date.now() })}
          onSend={onSend}
          onPreview={onPreview}
        />
      </Lines>
      {/* No pinned line → the strip is hidden (owner, after W8/W9): pins live in the channel's ring, which the stream holds. */}
      {place.kind === "channel" && hasPins ? (
        <PinsStrip
          type="button"
          data-testid="pins-strip"
          onClick={() => onSend(`chat pins ${place.path}`)}
          onMouseEnter={() => onPreview(`chat pins ${place.path}`)}
          onMouseLeave={() => onPreview(null)}
        >
          (pinned ▸)
        </PinsStrip>
      ) : null}
      {/* ⭐ On a read-only channel only its holder has a box to write in. */}
      {subject?.readOnly === true && subject.held !== true ? null : <Composer>
        <InlineComposer
          key={draftPlace(place)}
          place={draftPlace(place)}
          placeholder={place.kind === "channel" ? `Message #${channelName(place.path)}` : `Message ${place.name}`}
          keptLine={keptLineFor(command)}
          emotes
          {...(insert !== undefined ? { insert } : {})}
          send={(c) => sendLine(command, c, place.kind === "channel")}
        />
      </Composer>}
    </Page>
  );
}
