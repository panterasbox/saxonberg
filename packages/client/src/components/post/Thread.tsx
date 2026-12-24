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
import { Action, Author, FlairChip, Head, Meta, VoteControls, Where, sealedTitle } from "./Feed";
import { Tip } from "../tooltip/Tip";
import { controlDoc } from "../doc/docs";
import { ageOf, quoteWord, shortOf, type PostSort } from "./postView";

type Send = (command: string) => void;
type Preview = (command: string | null) => void;

const Body = styled.div`
  padding: ${tokens.space.sm} ${tokens.space.md};
`;

const Entry = styled.div`
  display: flex;
  gap: ${tokens.space.sm};
  padding: ${tokens.space.xs} 0;
`;

const Main = styled.div`
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const PostTitle = styled.h2`
  margin: 0;
  font-size: ${tokens.font.title};
  color: ${tokens.color.fgEmphasis};
`;

const Nest = styled.div`
  margin-left: 1.25rem;
  padding-left: ${tokens.space.sm};
  border-left: 1px solid ${tokens.color.borderMuted};
`;

const Controls = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${tokens.space.sm};
  font-size: ${tokens.font.small};
`;

const Control = styled.button`
  appearance: none;
  background: none;
  border: none;
  padding: 0;
  font: inherit;
  color: ${tokens.color.fgMuted};
  cursor: pointer;
  &:hover {
    color: ${tokens.color.fgEmphasis};
    text-decoration: underline;
  }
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
  font: inherit;
  font-size: ${tokens.font.small};
  padding: 0 ${tokens.space.xs};
  border: 1px solid ${(p) => (p.$mine ? tokens.color.accent : tokens.color.borderMuted)};
  border-radius: ${tokens.radius.sm};
  background: transparent;
  color: ${tokens.color.fg};
  cursor: pointer;
`;

const Locked = styled.div`
  font-size: ${tokens.font.small};
  color: ${tokens.color.fgMuted};
`;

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
    const button = (
      <Control
        type="button"
        data-control={label}
        onClick={run}
        onMouseEnter={() => ctx.onPreview(cmd ?? null)}
        onMouseLeave={() => ctx.onPreview(null)}
      >
        {label}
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

  return (
    <div data-entry={id}>
      <Entry>
        <VoteControls entry={entry} onSend={ctx.onSend} onPreview={ctx.onPreview} />
        <Main>
          {root ? (
            <PostTitle>
              {entry.pinned === true ? "📌 " : null}
              {sealed ?? entry.title}
              {entry.flair !== undefined ? <FlairChip>{entry.flair}</FlairChip> : null}
            </PostTitle>
          ) : null}
          <Meta>
            by <Author r={entry} onSend={ctx.onSend} onPreview={ctx.onPreview} /> · {ageOf(entry.createdAt)} · #{shortOf(entry)}
            {entry.editedAt != null && sealed === null ? (
              <>
                {" · "}
                {control("(edited)", sendNow(`forum history ${id}`), `forum history ${id}`)}
              </>
            ) : null}
          </Meta>
          {root && entry.locked === true ? <Locked>Locked — no new replies.</Locked> : null}
          <MmlRenderer text={entry.body} onCommandClick={ctx.onSend} onCommandPreview={ctx.onPreview} />
          {(entry.reactions ?? []).length > 0 ? (
            <Controls>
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
                    key={c.glyph}
                    type="button"
                    $mine={c.mine}
                    data-chip={c.glyph}
                    disabled={cmd === null}
                    onClick={() => (cmd !== null ? ctx.onSend(cmd) : undefined)}
                    onMouseEnter={() => ctx.onPreview(cmd)}
                    onMouseLeave={() => ctx.onPreview(null)}
                  >
                    {c.glyph} {c.count}
                  </Chip>
                  </Tip>
                );
              })}
            </Controls>
          ) : null}
          {sealed === null ? (
            <Controls>
              {control("reply", () => toggle("reply"), `forum reply ${id}`)}
              {control("quote", () => toggle("quote"), `forum reply ${id} --quote ${id}`)}
              {control("react", () => toggle("react"), `react … --post ${id}`)}
              {editable ? control("edit", () => toggle("edit"), `forum edit ${id}`) : null}
              {mine ? control("retract", sendNow(`forum retract ${id}`), `forum retract ${id}`) : null}
              {mine ? control("history", sendNow(`forum history ${id}`), `forum history ${id}`) : null}
              {root && ctx.holder ? (
                <>
                  {entry.pinned === true
                    ? control("unpin", sendNow(`forum unpin ${id}`), `forum unpin ${id}`)
                    : control("pin", sendNow(`forum pin ${id}`), `forum pin ${id}`)}
                  {entry.locked === true
                    ? control("unlock", sendNow(`forum unlock ${id}`), `forum unlock ${id}`)
                    : control("lock", sendNow(`forum lock ${id}`), `forum lock ${id}`)}
                  {ctx.moveTo.length > 0 ? control("move", () => toggle("move")) : null}
                </>
              ) : null}
              {ctx.mayRemove ? control("remove", () => toggle("remove"), `forum remove ${id}`) : null}
            </Controls>
          ) : null}
          {open !== null ? composerFor(open) : null}
        </Main>
      </Entry>
      {kids.length > 0 ? (
        <Nest>
          {kids.map((k) => (
            <EntryView key={k.id} entry={k} ctx={ctx} root={false} />
          ))}
        </Nest>
      ) : null}
    </div>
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
  };
  return (
    <section data-testid="post-thread" data-thread={rootId}>
      <Head>
        <Where>
          <Action type="button" data-testid="thread-board" onClick={() => onOpenBoard(subject)}>
            {subject}
          </Action>
        </Where>
      </Head>
      <Body>{root !== null ? <EntryView entry={root} ctx={ctx} root /> : null}</Body>
    </section>
  );
}
