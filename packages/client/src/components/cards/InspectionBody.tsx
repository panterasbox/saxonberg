/**
 * InspectionBody — the inspection card, rendered from what `look` SAID
 * (client-surface D1/D2, AC 6).
 *
 * ⭐⭐ **The card says exactly what the terminal said, by source.** The
 * server sends `look`'s lines as segments — the prose, then one state
 * line per interface that spoke, then `look`'s own sections (lists,
 * notices) — and this renders them IN ORDER, each with a gutter stripe
 * naming the interface that said it: solid for a mixin, dotted for a
 * class's own augmenter or a `look` section. Nothing here derives a line
 * of its own, so the card and the scrollback cannot disagree.
 *
 * Around the segments: the header's stripes (Perceptible, and Containable
 * or Addressable), the image plate by its declared shape (never cropped),
 * the quiet row (the interfaces that said nothing, one click away) and
 * the subject's own affordances. Every link addresses its thing by id —
 * `look #<id>` — so a chip names exactly one thing (D7, AC 9).
 */

import React from "react";
import styled from "styled-components";
import type {
  IllustrationShape,
  LookSegment,
  RungChip,
  SegmentItem,
  SegmentSource,
  StuffDetailRecord,
  StuffKind,
} from "@saxonberg/types";
import { useStore } from "../../store/index";
import type { CardState } from "../../store/cardFeedSlice";
import { tokens } from "../ui";
import { websocketClient } from "../../services/websocket";
import { Illustration, defaultIllustrationShape } from "../doc/Illustration";
import { helpTip, mixinAbout, thingTip } from "../../services/tooltipSource";
import { commandDoc, controlDoc, thingDoc, type ThingRecord } from "../doc/docs";
import { Tip } from "../tooltip/Tip";
import { FactRows, SpoilerBlock } from "../doc/blocks";
import { MmlRenderer } from "../MmlRenderer";
import { colorForTopic } from "../GutterStripe";
import { actionCommand, lookCommand, useLinkMode } from "./clickTarget";

/* ─── layout ─── */

const Row = styled.div`
  display: flex;
  align-items: stretch;
  gap: ${tokens.space.sm};
  margin: ${tokens.space.xs} 0;
`;

const GutterCell = styled.div`
  flex: none;
  display: flex;
  gap: 1px;
`;

const Stripe = styled.button<{ $color: string; $solid: boolean }>`
  width: 3px;
  padding: 0;
  border: none;
  cursor: help;
  background: ${(p) =>
    p.$solid
      ? p.$color
      : `repeating-linear-gradient(to bottom, ${p.$color} 0 3px, transparent 3px 6px)`};
`;

const Content = styled.div<{ $shape: LookSegment["shape"] }>`
  flex: 1;
  min-width: 0;
  font-family: ${(p) => (p.$shape === "prose" ? tokens.font.serif : tokens.font.family)};
  font-size: ${tokens.font.body};
  color: ${(p) => (p.$shape === "notice" ? tokens.color.fgMuted : tokens.color.fg)};
  font-style: ${(p) => (p.$shape === "notice" ? "italic" : "normal")};
  /* Prose is read, not scanned: book leading, not the UI's. */
  line-height: ${(p) => (p.$shape === "prose" ? 1.45 : 1.3)};
  white-space: pre-wrap;
  overflow-wrap: anywhere;
`;

/** Prose's soft wraps become spaces; blank lines stay paragraphs. */
function reflow(shape: LookSegment["shape"], text: string): string {
  if (shape !== "prose") return text;
  return text.replace(/([^\n])[ \t]*\n[ \t]*(?=[^\n])/g, "$1 ");
}

const ListHeading = styled.div`
  font-size: ${tokens.font.micro};
  color: ${tokens.color.sectionLabel};
  margin-bottom: 2px;
`;

const ChipRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${tokens.space.xs};
`;

const ItemChip = styled.button`
  font: inherit;
  font-size: ${tokens.font.small};
  padding: 0.05rem ${tokens.space.sm};
  border: 1px solid ${tokens.color.borderMuted};
  border-radius: ${tokens.radius.sm};
  background: ${tokens.color.surfaceAlt};
  color: ${tokens.color.fgEmphasis};
  cursor: pointer;

  &:hover {
    border-color: ${tokens.color.fgEmphasis};
  }
`;

/** A group of identical things: a chip like its members, so it reads as clickable. */
const GroupChip = styled(ItemChip)`
  color: ${tokens.color.fg};
`;

/**
 * ⭐ The species chip (species D18, G14): in place of a picture, the rung
 * the viewer reads this creature at. It opens that rung's page; a rung with
 * no page anywhere above it is the same chip, inert — it names what you are
 * looking at and opens nothing.
 */
const InertChip = styled.span`
  font-size: ${tokens.font.small};
  padding: 0.05rem ${tokens.space.sm};
  border: 1px dashed ${tokens.color.borderMuted};
  border-radius: ${tokens.radius.sm};
  color: ${tokens.color.fgMuted};
`;

function SpeciesChip({
  rung,
  onSendCommand,
  onCommandPreview,
}: {
  rung: RungChip;
  onSendCommand: (text: string) => void;
  onCommandPreview?: (command: string | null) => void;
}): React.ReactElement {
  if (!rung.page) {
    return (
      <ChipRow>
        <InertChip data-testid="species-chip" data-node={rung.node}>
          {rung.folkName}
        </InertChip>
      </ChipRow>
    );
  }
  const cmd = `wiki ${rung.page}`;
  return (
    <ChipRow>
      <ItemChip
        type="button"
        data-testid="species-chip"
        data-node={rung.node}
        aria-label={cmd}
        onClick={() => onSendCommand(cmd)}
        onMouseEnter={() => onCommandPreview?.(cmd)}
        onMouseLeave={() => onCommandPreview?.(null)}
      >
        {rung.folkName}
      </ItemChip>
    </ChipRow>
  );
}

const Toggle = styled.button`
  font: inherit;
  font-size: ${tokens.font.micro};
  background: transparent;
  border: none;
  padding: 0;
  color: ${tokens.color.fgMuted};
  cursor: pointer;
`;

const Quiet = styled.div`
  margin-top: ${tokens.space.sm};
  font-size: ${tokens.font.micro};
  color: ${tokens.color.fgMuted};
`;

const QuietChip = styled.span`
  display: inline-block;
  margin: 2px ${tokens.space.xs} 0 0;
  padding: 0 0.3rem;
  border: 1px dashed ${tokens.color.borderMuted};
  border-radius: ${tokens.radius.sm};
`;

const Popover = styled.div`
  margin: ${tokens.space.xs} 0;
  padding: ${tokens.space.sm};
  border: 1px solid ${tokens.color.border};
  border-radius: ${tokens.radius.sm};
  background: ${tokens.color.surfaceAlt};
  font-size: ${tokens.font.small};
`;

/**
 * ⭐ The card's own width decides the layout, not the window's: a card
 * query container, so the same card reads the same in the feed, the
 * workspace and the stage.
 */
const Root = styled.div`
  container-type: inline-size;
`;

/**
 * ⭐ The plate keeps the picture's declared shape and never crops it
 * (illustration slate) — the shared figure, with its line beneath (images
 * D13), laid out here as the picture always was.
 */
const Plate = styled(Illustration)<{ $beside: boolean }>`
  display: block;
  ${(p) =>
    p.$beside
      ? `float: right; width: 40%; margin: 0 0 ${tokens.space.sm} ${tokens.space.sm};`
      : `width: 100%; margin-bottom: ${tokens.space.sm};`}
  /* ⭐ A WIDE card puts any picture beside its text — a wide picture
     spanning a wide card is half the card's height spent on one image,
     and the prose beside it reads at a comfortable measure. */
  @container (min-width: 26rem) {
    float: right;
    width: 40%;
    margin: 0 0 ${tokens.space.sm} ${tokens.space.sm};
  }
`;

const ActionLabel = styled.div`
  margin-top: ${tokens.space.sm};
  font-size: ${tokens.font.micro};
  color: ${tokens.color.sectionLabel};
`;

/* ─── interface summaries (the gutter) ─── */

/**
 * An interface's one-line summary, from the help catalogue (#89) — through
 * the tooltip's help source, so the gutter and a help term's tooltip share
 * one fetch and one cache (tooltips W5).
 */
function useSummary(source: SegmentSource | null): { summary: string | null; page: string | null } {
  const key = source?.kind === "mixin" ? `mixin.${source.name}` : null;
  const [about, setAbout] = React.useState<{ summary: string | null; page: string | null }>({
    summary: null,
    page: null,
  });
  React.useEffect(() => {
    if (!key) return;
    let live = true;
    void mixinAbout(key).then((a) => {
      if (live) setAbout(a);
    });
    return () => {
      live = false;
    };
  }, [key]);
  return about;
}

/* ─── pieces ─── */


function sourceLabel(src: SegmentSource): string {
  return src.kind === "look" ? `look · ${src.name}` : src.name;
}

function Gutter({
  sources,
  open,
  onOpen,
}: {
  sources: SegmentSource[];
  open: SegmentSource | null;
  onOpen: (src: SegmentSource | null) => void;
}): React.ReactElement {
  return (
    <GutterCell>
      {sources.map((src) => (
        <Tip
          key={`${src.kind}:${src.name}`}
          // ⭐ A mixin's stripe is that interface's HELP TERM: its summary,
          // and "see also" terms that nest (tooltips W8 — the only place a
          // help term is anchored in the world today).
          tip={
            src.kind === "mixin"
              ? helpTip(`mixin.${src.name}`)
              : controlDoc(`said by ${sourceLabel(src)}`, undefined, "click — what it is and what it confers")
          }
        >
          <Stripe
            type="button"
            data-testid="segment-stripe"
            data-stripe-kind={src.kind === "mixin" ? "solid" : "dotted"}
            data-source={sourceLabel(src)}
            aria-label={`said by ${sourceLabel(src)}`}
            $color={colorForTopic(src.name)}
            $solid={src.kind === "mixin"}
            onClick={() => onOpen(open === src ? null : src)}
          />
        </Tip>
      ))}
    </GutterCell>
  );
}

function ItemChips({
  items,
  onSendCommand,
  onCommandPreview,
}: {
  items: SegmentItem[];
  onSendCommand: (text: string) => void;
  onCommandPreview?: (command: string | null) => void;
}): React.ReactElement {
  const [openGroup, setOpenGroup] = React.useState<string | null>(null);
  const mode = useLinkMode();
  // ⭐ A chip sends what a player would type (#91): `look <word>`, and an
  // ambiguous word asks which. ⚠ The members of an expanded group are
  // the one exception — they share a word, and expanding the group is
  // how you pick ONE — so a member names itself by id.
  const chip = (item: SegmentItem, member = false): React.ReactElement => {
    const cmd = lookCommand(item.stuffId, member ? undefined : item.keyword, mode);
    return (
      <Tip key={item.stuffId} tip={thingTip(item.stuffId, cmd)}>
      <ItemChip
        type="button"
        data-stuff-id={item.stuffId}
        data-testid="segment-chip"
        aria-label={cmd}
        onClick={() => onSendCommand(cmd)}
        onMouseEnter={() => onCommandPreview?.(cmd)}
        onMouseLeave={() => onCommandPreview?.(null)}
      >
        {item.label}
      </ItemChip>
      </Tip>
    );
  };
  return (
    <ChipRow>
      {items.map((item) =>
        item.count > 1 && item.members ? (
          <React.Fragment key={item.stuffId}>
            {/* ⭐ A group expands in place (#71/#76). */}
            <GroupChip
              type="button"
              data-testid="segment-group"
              aria-expanded={openGroup === item.stuffId}
              onClick={() => setOpenGroup(openGroup === item.stuffId ? null : item.stuffId)}
            >
              {item.label} {openGroup === item.stuffId ? "▾" : "▸"}
            </GroupChip>
            {openGroup === item.stuffId ? item.members.map((m) => chip(m, true)) : null}
          </React.Fragment>
        ) : item.status || item.seat ? (
          /*
           * ⭐ A person reads as one phrase: "Jory, behind the bar" (their
           * status) · "Tolla, seated on a bar stool" (their posture) — and
           * the seat is its own chip, so both stay clickable.
           */
          <Person key={item.stuffId} data-testid="segment-person">
            {chip(item)}
            {item.status ? <span>, {item.status}</span> : null}
            {item.seat ? (
              <>
                <span>, {item.seat.posture} </span>
                {chip(item.seat.on)}
              </>
            ) : null}
          </Person>
        ) : (
          chip(item)
        ),
      )}
    </ChipRow>
  );
}

const Person = styled.span`
  display: inline-flex;
  gap: 0;
  white-space: pre;
  flex-wrap: wrap;
  align-items: baseline;
  color: ${tokens.color.fgMuted};
  font-size: ${tokens.font.small};
`;

function SourcePopover({
  source,
  stuffId,
  keyword,
  onSendCommand,
}: {
  source: SegmentSource;
  stuffId?: string;
  keyword?: string;
  onSendCommand: (text: string) => void;
}): React.ReactElement {
  const { summary, page } = useSummary(source);
  const mode = useLinkMode();
  // ⭐ The interface's page in the reading card (cms D13, D16): the ref
  // rode the summary's own fetch.
  const about = source.kind === "mixin" && page !== null ? `wiki ${page}` : null;
  return (
    <Popover data-testid="source-popover">
      <strong>{sourceLabel(source)}</strong>
      {summary ? <div>{summary}</div> : null}
      <ChipRow style={{ marginTop: tokens.space.xs }}>
        {about ? (
          <ItemChip type="button" data-testid="source-about" onClick={() => onSendCommand(about)}>
            About {source.name}
          </ItemChip>
        ) : null}
        {stuffId ? (
          <ItemChip type="button" onClick={() => onSendCommand(lookCommand(stuffId, keyword, mode))}>
            look again
          </ItemChip>
        ) : null}
      </ChipRow>
    </Popover>
  );
}

/* ─── the body ─── */

export interface InspectionBodyProps {
  card: CardState;
  onSendCommand: (text: string) => void;
  onCommandPreview?: (command: string | null) => void;
  /** The card is cut to fit: the image collapses first. */
  cut?: boolean;
  /** Intercept prose clicks (the detail drill). */
  onProseClick?: (text: string) => void;
}

/**
 * ⭐⭐ A LIVE place card's "Here" is live (navigation-server review). The
 * look's segments are its prose, frozen at the look; a live card's record
 * carries `present` — the same people rule, re-projected when somebody
 * arrives, leaves, sits or is named — so "Here" is rebuilt from it, where
 * the look's line sat (or before "You also see" when nobody was here then).
 * A static card keeps the look's line: it says when it was taken.
 */
export function liveHere(segments: LookSegment[], present: SegmentItem[] | undefined): LookSegment[] {
  if (present === undefined) return segments;
  const at = segments.findIndex((seg) => seg.heading === "Here");
  const was = at >= 0 ? segments[at]! : undefined;
  const rest = segments.filter((seg) => seg.heading !== "Here");
  if (present.length === 0) return rest;
  const here: LookSegment = {
    shape: "list",
    heading: "Here",
    sources: was?.sources ?? [],
    text: "",
    items: present,
  };
  const before = at >= 0 ? at : rest.findIndex((seg) => seg.heading === "You also see");
  const pos = before >= 0 ? before : rest.length;
  return [...rest.slice(0, pos), here, ...rest.slice(pos)];
}

export function InspectionBody({
  card,
  onSendCommand,
  onCommandPreview,
  cut = false,
  onProseClick,
}: InspectionBodyProps): React.ReactElement {
  const record = card.records[0] as StuffDetailRecord | undefined;
  const stuffId = record?.stuffId;
  const kind: StuffKind = card.subjectKind ?? "thing";
  // ⭐ Where the explore navigator is docked it owns the ways out; the room
  // card does not repeat them (owner, 2026-11-08: exits in one place).
  const navigatorDocked = useStore((st) => Object.values(st.cards).some((c) => c.cardId === "map" && !c.closed));
  const segments = liveHere(
    (card.segments ?? []).filter((seg) => !(navigatorDocked && seg.heading === "Obvious exits")),
    card.live === true ? record?.present : undefined,
  );
  const [openSource, setOpenSource] = React.useState<SegmentSource | null>(null);
  const [quietOpen, setQuietOpen] = React.useState(false);
  const [imageOpen, setImageOpen] = React.useState(false);

  const answer = useStore((s) => (stuffId ? s.affordances[stuffId] : undefined));
  React.useEffect(() => {
    if (stuffId && !answer) websocketClient.resolveAffordances(stuffId);
  }, [stuffId, answer]);

  const spoke = new Set(
    segments.flatMap((s) => s.sources).filter((s) => s.kind === "mixin").map((s) => s.name),
  );
  const composition = (answer?.composition ?? []).map((m) => m.name.replace(/Mixin$/, ""));
  // ⭐ Quiet = composed, and said nothing on this card. Perceptible and
  // Containable are no exception: a stripe with no line beside it said
  // nothing either.
  const quiet = composition.filter((m) => !spoke.has(m));
  const mode = useLinkMode();

  const shape: IllustrationShape = record?.illustrationShape ?? defaultIllustrationShape(kind);
  const size = card.size ?? "unit";
  // ⭐ Only the thing's OWN picture ever arrives (species D18); a creature
  // without one shows no picture and the chip of the rung you read it at.
  const illustration = record?.illustration?.key;
  const rung = illustration ? undefined : record?.rung;
  // ⭐ At unit width a tall or square picture sits BESIDE the prose; a
  // wide one spans the card. Cut to fit, the image collapses first.
  const beside = size === "unit" && shape !== "wide";
  const showImage = Boolean(illustration) && (!cut || imageOpen);

  const thing = record
    ? thingDoc(record as ThingRecord, card.takenAt !== undefined ? { at: card.takenAt } : {})
    : null;

  const afforded = (answer?.verbs ?? []).filter(
    (v) => v.source === "subject" && v.state !== "disabled",
  );

  return (
    <Root data-testid="inspection-body">
      {illustration && cut && !imageOpen ? (
        <Toggle type="button" data-testid="image-collapsed" onClick={() => setImageOpen(true)}>
          picture ▸
        </Toggle>
      ) : null}
      {showImage ? (
        <Plate
          testId="illustration-plate"
          imageKey={illustration!}
          {...(record?.illustration?.depicts ? { depicts: record.illustration.depicts } : {})}
          shape={shape}
          alt={record?.shortDescription ?? record?.displayName ?? ""}
          $beside={beside}
          onSendCommand={onSendCommand}
          {...(onCommandPreview ? { onCommandPreview } : {})}
        />
      ) : null}
      {rung ? (
        <SpeciesChip rung={rung} onSendCommand={onSendCommand} onCommandPreview={onCommandPreview} />
      ) : null}
      {segments.map((seg, i) => (
        <React.Fragment key={i}>
          <Row data-testid="segment" data-shape={seg.shape}>
            <Gutter sources={seg.sources} open={openSource} onOpen={setOpenSource} />
            <Content $shape={seg.shape}>
              {seg.shape === "list" && seg.items && seg.items.length > 0 ? (
                <>
                  {seg.heading ? <ListHeading>{seg.heading}</ListHeading> : null}
                  <ItemChips
                    items={seg.items}
                    onSendCommand={onSendCommand}
                    onCommandPreview={onCommandPreview}
                  />
                </>
              ) : (
                <MmlRenderer
                  // The terminal's `── ` section divider is the TERMINAL's
                  // layout; in a card the row and its gutter already part it.
                  //
                  // ⚠ Prose arrives HARD-WRAPPED for an 80-column terminal.
                  // Kept under pre-wrap, those wraps broke every sentence
                  // mid-clause in a card column (the same defect the
                  // wiki body hit — see `PreformattedMml`). A single
                  // newline inside a paragraph is a soft wrap and becomes a
                  // space; a blank line is still a paragraph break.
                  text={reflow(seg.shape, seg.text.replace(/^\s*──\s*/, ""))}
                  onCommandClick={seg.shape === "prose" && onProseClick ? onProseClick : onSendCommand}
                  onCommandPreview={onCommandPreview ?? (() => undefined)}
                />
              )}
            </Content>
          </Row>
          {openSource && seg.sources.includes(openSource) ? (
            <SourcePopover
              source={openSource}
              stuffId={stuffId}
              keyword={record?.primaryKeyword}
              onSendCommand={onSendCommand}
            />
          ) : null}
        </React.Fragment>
      ))}
      {/* ⭐ The same facts and spoiler block a tooltip about this thing
          shows — one builder, one set of blocks (tooltips D2): the card and
          the tooltip cannot disagree about what it is. */}
      {thing?.facts?.length ? <FactRows facts={thing.facts} /> : null}
      {thing?.spoilers?.map((sp) => <SpoilerBlock key={sp.label} spoiler={sp} />)}
      {afforded.length > 0 && stuffId ? (
        <>
          <ActionLabel>Actions</ActionLabel>
          <ChipRow data-testid="card-action-row">
            {afforded.map((v) => {
              // ⭐ The server's own command (#91) — see `clickTarget.ts`.
              const send = actionCommand(v, stuffId, mode);
              return (
                <Tip key={v.verb} tip={commandDoc(send)}>
                  <ItemChip
                    type="button"
                    aria-label={send}
                    onClick={() => onSendCommand(send)}
                    onMouseEnter={() => onCommandPreview?.(send)}
                    onMouseLeave={() => onCommandPreview?.(null)}
                  >
                    {v.verb}
                  </ItemChip>
                </Tip>
              );
            })}
          </ChipRow>
        </>
      ) : null}
      {/* What composed this thing and said nothing on it — last, since it
          is the least of what the card has to say. */}
      {quiet.length > 0 ? (
        <Quiet data-testid="quiet-row">
          <Toggle
            type="button"
            data-testid="quiet-toggle"
            aria-expanded={quietOpen}
            onClick={() => setQuietOpen((v) => !v)}
          >
            {quiet.length} quiet interface{quiet.length === 1 ? "" : "s"} {quietOpen ? "▾" : "▸"}
          </Toggle>
          {quietOpen ? (
            <div>
              {quiet.map((m) => (
                <QuietChip key={m}>
                  {m}
                </QuietChip>
              ))}
            </div>
          ) : null}
        </Quiet>
      ) : null}
    </Root>
  );
}
