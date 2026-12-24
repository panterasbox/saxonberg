/**
 * Thread — one thread in Post mode (forums W7): the post, then its nested
 * comment tree. Each entry carries reply · quote · react, and — your own —
 * edit · retract · history; *(edited)* opens the history (requirements
 * § The screen). The board's holder also has pin · lock · move on the post,
 * and — with a moderator whose seat may — **remove** on any entry, which
 * asks why first (owner, after W7: `forum remove <id> <reason>`).
 *
 * ⭐ Every control is a real command from the sheet: `forum reply`
 * (`--quote`), `forum edit`, `forum retract`, `forum history`, `forum
 * pin/unpin`, `forum lock/unlock`, `forum move`, `react <emote> --post`.
 * A body rides the command's `fields`, as the CLI's compose prompt does.
 *
 * ⭐ The thread's scope is open while it is shown, and that is what marks
 * it read (D11) — the feed's *new* count clears by itself.
 */

import React from "react";
import styled from "styled-components";
import type { ForumEntryRecord, ForumSubjectRecord } from "@saxonberg/types";
import { tokens } from "../ui";
import { MmlRenderer } from "../MmlRenderer";
import { InlineComposer, sendOutcomeOf, type ComposedSend, type SendOutcome } from "../editor/InlineComposer";
import { keptLineFor } from "../editor/kept";
import { websocketClient } from "../../services/websocket";
import { useStore } from "../../store";
import { EmotePicker } from "../social/EmotePicker";
import { ensureEmoteCatalogue } from "../../store/emoteCatalogue";
import { sortRecords } from "./sort";
import { Action, Author, Card, Column, FlairChip, Head, Meta, VoteControls, sealedTitle } from "./Feed";
import { Icon } from "../ui/icons/Icon";
import { PersonDisc } from "../social/PersonName";
import { Tip } from "../tooltip/Tip";
import { controlDoc } from "../doc/docs";
import { ageOf, boardName, quoteWord, shortOf, type PostSort } from "./postView";

type Send = (command: string) => void;
type Preview = (command: string | null) => void;

/**
 * ⭐ The thread as a Reddit reader expects it (forums W12): the post is a
 * card — vote rail, who and when, a title, the body as an article, its
 * reactions and a real action bar; the comments follow under a rule, each
 * one opened by its author's disc and name, the replies hung off a guide
 * line so you can follow who answered whom.
 */
const RootMain = styled.div`
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: ${tokens.space.sm};
  padding: ${tokens.space.lg} ${tokens.space.xl} ${tokens.space.sm};
`;

const PostTitle = styled.h2`
  margin: 0;
  font-size: 22px;
  line-height: 1.25;
  font-weight: 650;
  color: ${tokens.color.fg};
`;

const CommentsHead = styled.div`
  margin: ${tokens.space.xl} 0 ${tokens.space.md};
  padding-bottom: ${tokens.space.sm};
  border-bottom: 1px solid ${tokens.color.border};
  font-size: ${tokens.font.title};
  font-weight: 600;
  color: ${tokens.color.fgDim};
`;

/** One comment: its disc in the gutter, everything else beside it. */
const Comment = styled.div`
  display: grid;
  grid-template-columns: 32px 1fr;
  column-gap: ${tokens.space.md};
  & + & {
    margin-top: ${tokens.space.lg};
  }
`;

const Gutter = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
`;

/** The thread line under a comment's disc, down past its replies. */
const GuideLine = styled.div`
  flex: 1;
  width: 2px;
  margin-top: ${tokens.space.xs};
  background: ${tokens.color.border};
  border-radius: 1px;
`;

const CommentMain = styled.div`
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: ${tokens.space.xs};
`;

const CommentHead = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  column-gap: ${tokens.space.sm};
  min-height: 32px;
  align-content: center;
  font-size: ${tokens.font.small};
  color: ${tokens.color.fgDim};
`;

const CommentName = styled.span`
  font-size: ${tokens.font.title};
  font-weight: 650;
  color: ${tokens.color.fg};
`;

const Replies = styled.div`
  margin-top: ${tokens.space.md};
`;

/** A post's reactions: chips you can read and hit. */
const Reactions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${tokens.space.sm};
`;

/** The action bar: groups of labeled buttons, a rule between groups. */
const Controls = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px;
  margin-left: -${tokens.space.sm};
`;

const GroupRule = styled.span`
  width: 1px;
  height: 18px;
  margin: 0 ${tokens.space.xs};
  background: ${tokens.color.border};
`;

const Control = styled.button`
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 30px;
  padding: 0 ${tokens.space.sm};
  background: none;
  border: none;
  border-radius: ${tokens.radius.sm};
  font: inherit;
  font-size: ${tokens.font.small};
  font-weight: 600;
  color: ${tokens.color.fgDim};
  cursor: pointer;
  &:hover {
    background: ${tokens.color.actionBgHover};
    color: ${tokens.color.fg};
  }
  &[data-open="true"] {
    background: ${tokens.color.actionBgHover};
    color: ${tokens.color.fg};
  }
  &:focus-visible {
    outline: 2px solid ${tokens.color.accent};
  }
`;

/** A link-like control inside a byline (`edited`). */
const InlineControl = styled.button`
  appearance: none;
  background: none;
  border: none;
  padding: 0;
  font: inherit;
  color: inherit;
  text-decoration: underline dotted;
  cursor: pointer;
  &:hover {
    color: ${tokens.color.fg};
  }
`;

const BoardWord = styled.span`
  font-weight: 700;
  color: ${tokens.color.fg};
`;

const Composer = styled.div`
  margin-top: ${tokens.space.xs};
`;

const ReasonForm = styled.form`
  display: flex;
  gap: ${tokens.space.sm};
  font-size: ${tokens.font.small};
`;

const ReasonInput = styled.input`
  flex: 1;
  min-width: 0;
  font: inherit;
`;

/** `forum remove`'s reason, asked before it is sent: the reason is required. */
function RemoveForm({ id, onSend, onDone }: { id: string; onSend: Send; onDone: () => void }): React.ReactElement {
  const [reason, setReason] = React.useState("");
  const why = reason.trim();
  return (
    <ReasonForm
      data-testid="remove-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (why === "") return;
        onSend(`forum remove ${id} ${why}`);
        onDone();
      }}
    >
      <ReasonInput
        aria-label="reason"
        placeholder="Reason"
        value={reason}
        autoFocus
        onChange={(e) => setReason(e.target.value)}
      />
      <Action type="submit" disabled={why === ""}>
        Remove
      </Action>
    </ReasonForm>
  );
}

const Chip = styled.button<{ $mine: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 30px;
  padding: 0 ${tokens.space.md};
  font: inherit;
  font-size: ${tokens.font.body};
  font-weight: 600;
  border: 1px solid ${(p) => (p.$mine ? tokens.color.accent : tokens.color.border)};
  border-radius: 999px;
  background: ${(p) => (p.$mine ? tokens.color.accentWash : tokens.color.surfaceAlt)};
  color: ${(p) => (p.$mine ? tokens.color.fg : tokens.color.fgDim)};
  cursor: pointer;
  & > [data-glyph] {
    font-size: 16px;
    line-height: 1;
  }
  &:hover {
    border-color: ${tokens.color.borderEmphasis};
    color: ${tokens.color.fg};
  }
  &:focus-visible {
    outline: 2px solid ${tokens.color.accent};
  }
`;

const Locked = styled.div`
  font-size: ${tokens.font.small};
  color: ${tokens.color.fgDim};
  padding: ${tokens.space.xs} ${tokens.space.sm};
  border-left: 3px solid ${tokens.color.warning};
  background: ${tokens.color.surfaceAlt};
`;

/** What each control's icon is (the one icon map). */
const ENTRY_CONTROL_ICONS: Readonly<Record<string, string>> = {
  reply: "post.reply",
  quote: "post.quote",
  react: "post.react",
  edit: "post.edit",
  retract: "post.retract",
  history: "post.history",
  pin: "post.pin",
  unpin: "post.unpin",
  lock: "post.lock",
  unlock: "post.unlock",
  move: "post.move",
  remove: "post.remove",
};

/**
 * What each entry control does, in plain words (owner, after seeing it:
 * *"it's not clear what any of this stuff does unless you look at the
 * cli"*) — the tooltip's name and line; the command rides beside them.
 * *(Provisional words until the screen design session.)*
 */
const ENTRY_CONTROL_WORDS: Readonly<Record<string, readonly [string, string]>> = {
  reply: ["Reply", "Write a reply under this."],
  quote: ["Quote", "Reply, quoting this."],
  react: ["React", "Add a reaction to this."],
  edit: ["Edit", "Change what you wrote."],
  retract: ["Retract", "Take back what you wrote; it then reads retracted by its author."],
  history: ["History", "Every version of this, oldest first."],
  "(edited)": ["Edited", "Every version of this, oldest first."],
  pin: ["Pin", "Keep this thread at the top of the board."],
  unpin: ["Unpin", "Let this thread sort with the rest."],
  lock: ["Lock", "Stop new replies and edits."],
  unlock: ["Unlock", "Allow replies again."],
  move: ["Move", "Move this thread to another board you hold."],
  remove: ["Remove", "Remove this, with a reason everyone sees."],
};

/** Which composer is open under an entry, if any. */
type Open = { kind: "reply" | "quote" | "edit" | "react" | "move" | "remove" } | null;

interface Ctx {
  sort: PostSort;
  children: Map<string, ForumEntryRecord[]>;
  holder: boolean;
  /** The board's holder, or a moderator whose seat may (the `moderates` flag): `forum remove`. */
  mayRemove: boolean;
  mineId: string | null;
  /** The boards a thread may move to: the ones the reader holds, but this one. */
  moveTo: readonly ForumSubjectRecord[];
  onSend: Send;
  onPreview: Preview;
  /** The board's short name for the post's byline. */
  boardWord: string | null;
  /** How many replies the thread holds, every level. */
  commentCount: number;
}

/** Send a composed body with `command`, and learn ITS outcome (D20). */
async function sendComposed(command: string, composed: ComposedSend): Promise<SendOutcome> {
  const picks = composed.picks.length > 0 ? { picks: Object.fromEntries(composed.picks.map((p) => [p.word, p.who])) } : {};
  return sendOutcomeOf(await websocketClient.sendCommandForOutcome(command, { fields: { body: composed.markdown, ...picks } }));
}

/** The emote verbs a post's chips say the reader reacted with (a chip names a glyph; the catalogue names its verb). */
function mineVerbs(entry: ForumEntryRecord, catalogue: ReadonlyMap<string, { verb: string; emoji?: string | null }>): string[] {
  const mine = new Set((entry.reactions ?? []).filter((c) => c.mine).map((c) => c.glyph));
  return [...catalogue.values()].filter((e) => mine.has(e.emoji ?? e.verb) || mine.has(e.verb)).map((e) => e.verb);
}

function EntryView({ entry, ctx, root }: { entry: ForumEntryRecord; ctx: Ctx; root: boolean }): React.ReactElement {
  const [open, setOpen] = React.useState<Open>(null);
  const catalogue = useStore((s) => s.emoteCatalogue);
  const sealed = sealedTitle(entry);
  const mine = ctx.mineId !== null && entry.author === ctx.mineId;
  const editable = entry.source !== undefined && sealed === null;
  const kids = sortRecords(ctx.children.get(entry.id) ?? [], ctx.sort);
  const toggle = (kind: NonNullable<Open>["kind"]): void => {
    // The picker's emotes are fetched on the first reaction opened (store/emoteCatalogue).
    if (kind === "react") void ensureEmoteCatalogue();
    setOpen((o) => (o?.kind === kind ? null : { kind }));
  };
  const control = (label: string, run: () => void, cmd?: string): React.ReactElement => {
    const what = ENTRY_CONTROL_WORDS[label];
    const icon = ENTRY_CONTROL_ICONS[label];
    const button = (
      <Control
        type="button"
        data-control={label}
        data-open={open !== null && open.kind === label ? "true" : undefined}
        onClick={run}
        onMouseEnter={() => ctx.onPreview(cmd ?? null)}
        onMouseLeave={() => ctx.onPreview(null)}
      >
        {icon !== undefined ? <Icon name={icon} label={what?.[0] ?? label} size={16} decorative /> : null}
        {what?.[0] ?? label}
      </Control>
    );
    return what !== undefined ? <Tip tip={controlDoc(what[0], cmd, what[1])}>{button}</Tip> : button;
  };
  const sendNow = (cmd: string) => () => ctx.onSend(cmd);
  const id = entry.id;
  const reactCommand = (verb: string, remove: boolean): string =>
    `react ${remove ? "--remove " : ""}--post ${id} ${verb}`;
  const verbOfGlyph = (glyph: string): string | null =>
    [...catalogue.values()].find((e) => (e.emoji ?? e.verb) === glyph || e.verb === glyph)?.verb ?? null;

  const composerFor = (o: NonNullable<Open>): React.ReactElement | null => {
    if (o.kind === "reply" || o.kind === "quote") {
      const cmd = o.kind === "quote" ? `forum reply ${id} --quote ${id}` : `forum reply ${id}`;
      return (
        <InlineComposer
          place={`compose:${cmd}`}
          submitLabel="Post"
          allowEditor
          keptLine={keptLineFor(cmd)}
          send={async (c) => {
            const out = await sendComposed(cmd, c);
            if (out !== null && !out.refused) setOpen(null);
            return out;
          }}
        />
      );
    }
    if (o.kind === "edit") {
      const cmd = `forum edit ${id}`;
      return (
        <InlineComposer
          place={`compose:${cmd}`}
          initial={entry.source ?? ""}
          submitLabel="Post"
          allowEditor
          keptLine={keptLineFor(cmd)}
          send={async (c) => {
            const out = await sendComposed(cmd, c);
            if (out !== null && !out.refused) setOpen(null);
            return out;
          }}
        />
      );
    }
    if (o.kind === "remove") {
      return <RemoveForm id={id} onSend={ctx.onSend} onDone={() => setOpen(null)} />;
    }
    if (o.kind === "react") {
      return (
        <EmotePicker
          post={{ id, short: shortOf(entry) }}
          frameId={0}
          mine={mineVerbs(entry, catalogue)}
          onCommandClick={(cmd) => {
            ctx.onSend(cmd);
            setOpen(null);
          }}
          onCommandPreview={ctx.onPreview}
        />
      );
    }
    return (
      <Controls data-testid="move-to">
        {ctx.moveTo.map((b) => {
          const cmd = `forum move ${id} ${quoteWord(b.path)}`;
          return (
            <React.Fragment key={b.path}>
              {control(b.path, () => {
                ctx.onSend(cmd);
                setOpen(null);
              }, cmd)}
            </React.Fragment>
          );
        })}
      </Controls>
    );
  };

  const edited =
    entry.editedAt != null && sealed === null ? (
      <Tip tip={controlDoc(ENTRY_CONTROL_WORDS["(edited)"]![0], `forum history ${id}`, ENTRY_CONTROL_WORDS["(edited)"]![1])}>
        <InlineControl
          type="button"
          data-control="(edited)"
          onClick={sendNow(`forum history ${id}`)}
          onMouseEnter={() => ctx.onPreview(`forum history ${id}`)}
          onMouseLeave={() => ctx.onPreview(null)}
        >
          (edited)
        </InlineControl>
      </Tip>
    ) : null;

  const reactions =
    (entry.reactions ?? []).length > 0 ? (
      <Reactions data-testid="reactions">
        {(entry.reactions ?? []).map((c) => {
          const verb = verbOfGlyph(c.glyph);
          const cmd = verb === null ? null : reactCommand(verb, c.mine);
          const tip = controlDoc(
            `${c.glyph} ${c.count}`,
            cmd ?? undefined,
            c.mine ? "Your reaction. Click to take it back." : "Click to react the same way.",
          );
          return (
            <Tip key={c.glyph} tip={tip}>
              <Chip
                type="button"
                $mine={c.mine}
                data-chip={c.glyph}
                aria-label={`${c.glyph} ${c.count}`}
                aria-pressed={c.mine}
                disabled={cmd === null}
                onClick={() => (cmd !== null ? ctx.onSend(cmd) : undefined)}
                onMouseEnter={() => ctx.onPreview(cmd)}
                onMouseLeave={() => ctx.onPreview(null)}
              >
                <span data-glyph="">{c.glyph}</span>
                {c.count}
              </Chip>
            </Tip>
          );
        })}
      </Reactions>
    ) : null;

  const ownGroup = [
    editable ? control("edit", () => toggle("edit"), `forum edit ${id}`) : null,
    mine ? control("history", sendNow(`forum history ${id}`), `forum history ${id}`) : null,
    mine ? control("retract", sendNow(`forum retract ${id}`), `forum retract ${id}`) : null,
  ].filter((c): c is React.ReactElement => c !== null);
  const modGroup = [
    ...(root && ctx.holder
      ? [
          entry.pinned === true
            ? control("unpin", sendNow(`forum unpin ${id}`), `forum unpin ${id}`)
            : control("pin", sendNow(`forum pin ${id}`), `forum pin ${id}`),
          entry.locked === true
            ? control("unlock", sendNow(`forum unlock ${id}`), `forum unlock ${id}`)
            : control("lock", sendNow(`forum lock ${id}`), `forum lock ${id}`),
          ctx.moveTo.length > 0 ? control("move", () => toggle("move")) : null,
        ]
      : []),
    ctx.mayRemove ? control("remove", () => toggle("remove"), `forum remove ${id}`) : null,
  ].filter((c): c is React.ReactElement => c !== null);
  const group = (items: React.ReactElement[], key: string): React.ReactNode =>
    items.length > 0 ? (
      <React.Fragment key={key}>
        <GroupRule aria-hidden="true" />
        {items.map((c, i) => (
          <React.Fragment key={i}>{c}</React.Fragment>
        ))}
      </React.Fragment>
    ) : null;
  const actions =
    sealed === null ? (
      <Controls role="toolbar" aria-label="post actions">
        {root ? null : <VoteControls entry={entry} onSend={ctx.onSend} onPreview={ctx.onPreview} row />}
        {control("reply", () => toggle("reply"), `forum reply ${id}`)}
        {control("quote", () => toggle("quote"), `forum reply ${id} --quote ${id}`)}
        {control("react", () => toggle("react"), `react … --post ${id}`)}
        {group(ownGroup, "own")}
        {group(modGroup, "mod")}
      </Controls>
    ) : root ? null : (
      <Controls>
        <VoteControls entry={entry} onSend={ctx.onSend} onPreview={ctx.onPreview} row />
      </Controls>
    );

  const body = <MmlRenderer text={entry.body} onCommandClick={ctx.onSend} onCommandPreview={ctx.onPreview} article />;

  if (root) {
    return (
      <div data-entry={id}>
        <Card>
          <VoteControls entry={entry} onSend={ctx.onSend} onPreview={ctx.onPreview} />
          <RootMain>
            <Meta>
              {ctx.boardWord !== null ? (
                <>
                  <BoardWord>{ctx.boardWord}</BoardWord>
                  <span aria-hidden="true">{" · "}</span>
                </>
              ) : null}
              <span>
                by <Author r={entry} onSend={ctx.onSend} onPreview={ctx.onPreview} />
              </span>
              <span aria-hidden="true">{" · "}</span>
              <span>{ageOf(entry.createdAt)}</span>
              {edited !== null ? " " : null}
              {edited}
            </Meta>
            <PostTitle>
              {entry.pinned === true ? "📌 " : null}
              {sealed ?? entry.title}
              {entry.flair !== undefined ? <FlairChip>{entry.flair}</FlairChip> : null}
            </PostTitle>
            {entry.locked === true ? <Locked>Locked — no new replies.</Locked> : null}
            {body}
            {reactions}
            {actions}
            {open !== null ? <Composer>{composerFor(open)}</Composer> : null}
          </RootMain>
        </Card>
        <CommentsHead data-testid="comments-head">
          {ctx.commentCount} {ctx.commentCount === 1 ? "comment" : "comments"}
        </CommentsHead>
        {kids.map((k) => (
          <EntryView key={k.id} entry={k} ctx={ctx} root={false} />
        ))}
      </div>
    );
  }

  const name = entry.authorName || "someone";
  return (
    <Comment data-entry={id}>
      <Gutter>
        <PersonDisc name={name} size={32} />
        {kids.length > 0 ? <GuideLine aria-hidden="true" /> : null}
      </Gutter>
      <CommentMain>
        <CommentHead>
          <CommentName>
            <Author r={entry} onSend={ctx.onSend} onPreview={ctx.onPreview} />
          </CommentName>
          <span>{ageOf(entry.createdAt)}</span>
          {edited}
        </CommentHead>
        {body}
        {reactions}
        {actions}
        {open !== null ? <Composer>{composerFor(open)}</Composer> : null}
        {kids.length > 0 ? (
          <Replies>
            {kids.map((k) => (
              <EntryView key={k.id} entry={k} ctx={ctx} root={false} />
            ))}
          </Replies>
        ) : null}
      </CommentMain>
    </Comment>
  );
}

export interface ThreadProps {
  records: readonly ForumEntryRecord[];
  rootId: string;
  sort: PostSort;
  /** The thread's board — the heading, and what Back to the board opens. */
  board: ForumSubjectRecord | null;
  /** The boards the reader holds (where `move` may send it). */
  held: readonly ForumSubjectRecord[];
  onOpenBoard: (path: string) => void;
  onSend: Send;
  onPreview: Preview;
}

export function Thread({ records, rootId, sort, board, held, onOpenBoard, onSend, onPreview }: ThreadProps): React.ReactElement {
  const self = useStore((s) => s.selfIdentityPath);
  const moderates = useStore((s) => s.clientState["moderates"] === true);
  const root = records.find((r) => r.id === rootId) ?? null;
  const children = React.useMemo(() => {
    const map = new Map<string, ForumEntryRecord[]>();
    for (const r of records) {
      if (r.parent === null) continue;
      const list = map.get(r.parent) ?? [];
      list.push(r);
      map.set(r.parent, list);
    }
    return map;
  }, [records]);
  // A chip names a glyph and the catalogue names its verb: fetch it when a
  // reaction is on screen, or every chip stays disabled until React is opened.
  const reacted = records.some((r) => (r.reactions ?? []).length > 0);
  React.useEffect(() => {
    if (reacted) void ensureEmoteCatalogue();
  }, [reacted]);
  const subject = root?.subject ?? board?.path ?? "";
  const ctx: Ctx = {
    sort,
    children,
    holder: board?.held === true,
    mayRemove: board?.held === true || moderates,
    mineId: self === null ? null : self.slice(self.lastIndexOf("/") + 1),
    moveTo: held.filter((b) => b.path !== subject && b.surfaces.includes("open-forum")),
    onSend,
    onPreview,
    boardWord: subject !== "" ? boardName(subject) : null,
    commentCount: records.filter((r) => r.parent !== null).length,
  };
  return (
    <Column as="section" data-testid="post-thread" data-thread={rootId}>
      <Head>
        <Action type="button" data-testid="thread-board" onClick={() => onOpenBoard(subject)}>
          ← {subject}
        </Action>
      </Head>
      {root !== null ? <EntryView entry={root} ctx={ctx} root /> : null}
    </Column>
  );
}
