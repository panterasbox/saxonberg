/**
 * IllustrationBody — the `illustration` card (images plan D14; the
 * requirements' screen): an image's label, its drafts and its history —
 * the same label `illustrate <thing>` printed, as its payload.
 *
 *   lineage   the plates it was drawn from ▸ the subject · live ▸ later portraits
 *   the live image, beside its label (attribution · medium · commissioner · statement)
 *   Drafts    every draft; choosing one sets it beside the live — before / after
 *   In context  the chosen picture as its card, as a tooltip in a place, in the picker
 *   Recipe ▸  History ▸  Exhibited at ▸
 *   Commission — the form, for the Prime Minister's seat
 *
 * ⭐ **Every button SENDS A COMMAND** (`illustrate commission …`,
 * `illustrate approve …`, `illustrate <path>`) — the card is no second way
 * to commission, and who may is asked at the act. The form shows only when
 * the payload carries the seat's hint (`label.commission`); a reader without
 * it sees the label alone.
 */

import React from "react";
import styled from "styled-components";
import type { IllustrationDraft, IllustrationLabel, IllustrationLink, IllustrationShape } from "@saxonberg/types";
import { Illustration, defaultIllustrationShape } from "../doc/Illustration";
import { quoted } from "../govern/floorWords";
import { tokens } from "../ui";

const Root = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${tokens.space.md};
  font-size: ${tokens.font.small};
  container-type: inline-size;
`;

const Strip = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${tokens.space.xs};
  color: ${tokens.color.fgMuted};
  font-size: ${tokens.font.micro};
`;

const StripLink = styled.button<{ $here?: boolean }>`
  font: inherit;
  padding: 1px ${tokens.space.sm};
  border: 1px solid ${(p) => (p.$here ? tokens.color.accent : tokens.color.borderMuted)};
  border-radius: ${tokens.radius.sm};
  background: ${(p) => (p.$here ? tokens.color.accentWash : "transparent")};
  color: ${tokens.color.fg};
  cursor: ${(p) => (p.$here ? "default" : "pointer")};
`;

const Sep = styled.span`
  color: ${tokens.color.fgMuted};
`;

/** The picture beside its label; under a narrow card, above it. */
const Head = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: ${tokens.space.md};
  @container (min-width: 26rem) {
    grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
    align-items: start;
  }
`;

const Pair = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: ${tokens.space.sm};
`;

const PairLabel = styled.div`
  font-family: ${tokens.font.engraved};
  font-size: ${tokens.font.label};
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${tokens.color.sectionLabel};
  margin-bottom: 2px;
`;

/** The wall text: the attribution heads it, the rest in a quieter voice. */
const Wall = styled.div`
  display: flex;
  flex-direction: column;
  gap: 3px;
  line-height: 1.4;
`;

const Attribution = styled.div`
  font-family: ${tokens.font.serif};
  font-size: ${tokens.font.title};
  color: ${tokens.color.fg};
`;

const Quiet = styled.div`
  color: ${tokens.color.fgDim};
`;

const Statement = styled.blockquote`
  margin: ${tokens.space.xs} 0 0;
  padding-left: ${tokens.space.sm};
  border-left: 2px solid ${tokens.color.paperLine};
  font-family: ${tokens.font.serif};
  font-style: italic;
  color: ${tokens.color.fg};
`;

const SectionLabel = styled.div`
  font-family: ${tokens.font.engraved};
  font-size: ${tokens.font.label};
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${tokens.color.sectionLabel};
  margin-bottom: ${tokens.space.xs};
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(5.5rem, 1fr));
  gap: ${tokens.space.sm};
`;

const DraftTile = styled.button<{ $chosen: boolean }>`
  font: inherit;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 3px;
  text-align: left;
  border: 1px solid ${(p) => (p.$chosen ? tokens.color.accent : tokens.color.borderMuted)};
  border-radius: ${tokens.radius.sm};
  background: ${(p) => (p.$chosen ? tokens.color.accentWash : "transparent")};
  color: ${tokens.color.fg};
  cursor: pointer;
`;

const DraftNumber = styled.span`
  font-family: ${tokens.font.mono};
  font-size: ${tokens.font.micro};
`;

const DraftWords = styled.span`
  font-size: ${tokens.font.micro};
  color: ${tokens.color.fgMuted};
`;

/** A draft with no picture yet (drawing) or none at all (failed): its words, on the paper. */
const NoPicture = styled.div`
  aspect-ratio: 1 / 1;
  display: grid;
  place-items: center;
  padding: ${tokens.space.xs};
  background: ${tokens.color.surfaceMuted};
  border: 1px dashed ${tokens.color.borderMuted};
  border-radius: ${tokens.radius.sm};
  color: ${tokens.color.fgMuted};
  font-size: ${tokens.font.micro};
  text-align: center;
`;

const Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${tokens.space.xs};
`;

const Chip = styled.button<{ $on?: boolean }>`
  font: inherit;
  font-size: ${tokens.font.micro};
  padding: 1px ${tokens.space.sm};
  border: 1px solid ${(p) => (p.$on ? tokens.color.accent : tokens.color.borderMuted)};
  border-radius: ${tokens.radius.sm};
  background: ${(p) => (p.$on ? tokens.color.accentWash : "transparent")};
  color: ${tokens.color.fg};
  cursor: pointer;
`;

/** The context a picture is previewed in: a mock of the place it hangs. */
const Context = styled.div`
  margin-top: ${tokens.space.sm};
  padding: ${tokens.space.sm};
  border: 1px solid ${tokens.color.border};
  border-radius: ${tokens.radius.sm};
  background: ${tokens.color.surfaceAlt};
`;

const CardMock = styled.div<{ $shape: IllustrationShape }>`
  width: ${(p) => (p.$shape === "wide" ? "100%" : "40%")};
`;

const TipMock = styled.div`
  display: flex;
  gap: ${tokens.space.md};
  align-items: flex-start;
  max-width: 18rem;
  img {
    max-width: 96px;
    max-height: 96px;
  }
`;

const PickerMock = styled.div`
  width: 9rem;
  aspect-ratio: 4 / 5;
  background: ${tokens.color.paper};
  border: 1px solid ${tokens.color.paperLine};
  border-radius: ${tokens.radius.sm};
  overflow: hidden;
  img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
`;

const Fold = styled.details`
  summary {
    cursor: pointer;
    color: ${tokens.color.fgDim};
  }
  p,
  pre {
    margin: ${tokens.space.xs} 0 0;
  }
  pre {
    white-space: pre-wrap;
    font-family: ${tokens.font.mono};
    font-size: ${tokens.font.micro};
    color: ${tokens.color.fgDim};
  }
`;

const Form = styled.form`
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  gap: ${tokens.space.sm};
  padding-top: ${tokens.space.sm};
  border-top: 1px solid ${tokens.color.borderMuted};
  label {
    display: flex;
    flex-direction: column;
    gap: 2px;
    font-size: ${tokens.font.micro};
    color: ${tokens.color.fgMuted};
  }
  input[type="number"] {
    width: 3.5rem;
  }
  select,
  input {
    font: inherit;
    font-size: ${tokens.font.small};
    color: ${tokens.color.fg};
    background: ${tokens.color.surfaceMuted};
    border: 1px solid ${tokens.color.border};
    border-radius: ${tokens.radius.sm};
    padding: 2px ${tokens.space.xs};
  }
`;

const FormHeading = styled(SectionLabel)`
  flex-basis: 100%;
  margin: 0;
`;

const Why = styled.label`
  flex: 1 1 12rem;
`;

const Act = styled.button`
  font: inherit;
  padding: 2px ${tokens.space.md};
  border: 1px solid ${tokens.color.accent};
  border-radius: ${tokens.radius.sm};
  background: transparent;
  color: ${tokens.color.fg};
  cursor: pointer;
  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
`;

interface Props {
  label: IllustrationLabel;
  onSendCommand: (command: string) => void;
  onCommandPreview?: (command: string | null) => void;
}

/** A command link's hover: what it sends, in the status bar (the standing rule). */
function hover(
  command: string,
  onCommandPreview?: (command: string | null) => void,
): { onMouseEnter: () => void; onMouseLeave: () => void } {
  return {
    onMouseEnter: () => onCommandPreview?.(command),
    onMouseLeave: () => onCommandPreview?.(null),
  };
}

export function IllustrationBody({ label, onSendCommand, onCommandPreview }: Props): React.ReactElement {
  const [chosen, setChosen] = React.useState<number | null>(null);
  const draft = label.drafts.find((d) => d.draft === chosen) ?? null;
  const liveKey = label.key ?? label.shownAs?.key ?? null;
  const shape: IllustrationShape = label.shape ?? defaultIllustrationShape(label.kind ?? "thing");
  const open = (path: string): void => onSendCommand(`illustrate ${path}`);

  return (
    <Root data-testid="illustration-body">
      <Lineage label={label} onOpen={open} onCommandPreview={onCommandPreview} />

      <Head>
        {draft && draft.status === "ready" && !draft.hung ? (
          <Pair data-testid="illustration-before-after">
            <div>
              <PairLabel>{liveKey ? "live" : "none yet"}</PairLabel>
              {liveKey ? <Illustration imageKey={liveKey} shape={shape} /> : <NoPicture>no image of its own</NoPicture>}
            </div>
            <div>
              <PairLabel>draft {draft.draft}</PairLabel>
              <Illustration imageKey={draft.key} shape={shape} />
            </div>
          </Pair>
        ) : liveKey ? (
          <Illustration testId="illustration-live" imageKey={liveKey} shape={shape} />
        ) : (
          <NoPicture>no image, and nothing it comes from has one</NoPicture>
        )}
        <WallText label={label} />
      </Head>

      {label.drafts.length > 0 ? (
        <section>
          <SectionLabel>Drafts</SectionLabel>
          <Grid data-testid="illustration-drafts">
            {label.drafts.map((d) => (
              <DraftCell key={d.draft} d={d} chosen={d.draft === chosen} onChoose={() => setChosen(d.draft === chosen ? null : d.draft)} />
            ))}
          </Grid>
        </section>
      ) : null}

      <InContext label={label} pictureKey={draft?.status === "ready" ? draft.key : liveKey} shape={shape} />

      {label.recipe ? (
        <Fold>
          <summary>Recipe</summary>
          <p>{label.recipe.chain.join(" ▸ ")}</p>
          <pre data-testid="illustration-recipe">{label.recipe.text}</pre>
        </Fold>
      ) : null}
      {label.history ? (
        <Fold>
          <summary>History</summary>
          <p data-testid="illustration-history">{label.history}</p>
        </Fold>
      ) : null}
      {label.exhibitedAt.length > 0 ? (
        <Fold>
          <summary>Exhibited at</summary>
          <p data-testid="illustration-exhibited">{label.exhibitedAt.join("; ")}.</p>
        </Fold>
      ) : null}

      {label.commission ? (
        <CommissionForm
          label={label}
          approvable={draft && draft.status === "ready" && !draft.hung ? draft.draft : null}
          onSendCommand={onSendCommand}
          onCommandPreview={onCommandPreview}
        />
      ) : null}
    </Root>
  );
}

/** The lineage strip: the plates it comes from ▸ the subject ▸ the images since drawn from it. */
function Lineage({
  label,
  onOpen,
  onCommandPreview,
}: {
  label: IllustrationLabel;
  onOpen: (path: string) => void;
  onCommandPreview?: (command: string | null) => void;
}): React.ReactElement | null {
  if (label.lineage.length === 0 && label.later.length === 0) return null;
  const link = (l: IllustrationLink, words: string): React.ReactElement => (
    <StripLink
      key={l.key}
      type="button"
      data-testid="lineage-link"
      aria-label={`illustrate ${l.depicts}`}
      onClick={() => onOpen(l.depicts)}
      {...hover(`illustrate ${l.depicts}`, onCommandPreview)}
    >
      {words}
    </StripLink>
  );
  return (
    <Strip data-testid="illustration-lineage">
      {label.lineage.map((l) => (
        <React.Fragment key={l.key}>
          {link(l, `the ${l.title} plate`)}
          <Sep>▸</Sep>
        </React.Fragment>
      ))}
      <StripLink type="button" $here aria-current="true">
        {label.title}
        {label.key ? " · live" : ""}
      </StripLink>
      {label.later.map((l) => (
        <React.Fragment key={l.key}>
          <Sep>▸</Sep>
          {link(l, l.title)}
        </React.Fragment>
      ))}
    </Strip>
  );
}

/** The label's own words, beside the picture. */
function WallText({ label }: { label: IllustrationLabel }): React.ReactElement {
  if (!label.key) {
    return (
      <Wall data-testid="illustration-wall">
        <Attribution>{label.title}</Attribution>
        {/* The label's own first line — the server words it (*Pilot — no image
            of his own yet*, *The porter has no image of its own*); the card
            never words it twice. */}
        <Quiet>{label.lines[0] ?? ""}</Quiet>
      </Wall>
    );
  }
  return (
    <Wall data-testid="illustration-wall">
      <Attribution>{label.attribution}</Attribution>
      <Quiet>
        {[label.medium, label.commissionedBy].filter((x): x is string => Boolean(x)).join(" · ")}
      </Quiet>
      {label.madeOutside ? <Quiet data-testid="illustration-made-outside">{label.madeOutside}</Quiet> : null}
      {label.statement ? <Statement>“{label.statement}”</Statement> : null}
    </Wall>
  );
}

/** One draft in the grid: its picture (or what became of it), its number, its line. */
function DraftCell({
  d,
  chosen,
  onChoose,
}: {
  d: IllustrationDraft;
  chosen: boolean;
  onChoose: () => void;
}): React.ReactElement {
  return (
    <DraftTile type="button" data-testid={`illustration-draft-${d.draft}`} $chosen={chosen} aria-pressed={chosen} onClick={onChoose}>
      {d.status === "ready" ? <Illustration imageKey={d.key} shape="square" line={false} /> : <NoPicture>{d.line}</NoPicture>}
      <DraftNumber>
        {d.draft}
        {d.hung ? " ✓" : ""}
      </DraftNumber>
      {d.status === "ready" ? <DraftWords>{d.line}</DraftWords> : null}
    </DraftTile>
  );
}

type Where = IllustrationLabel["exhibited"][number];

/**
 * ⭐ In context (images plan W3): the chosen picture — a draft, else the
 * live image — as it would hang: as its card (the inspection plate at the
 * subject's shape), as a tooltip in each place it stands, and in the
 * char-gen picker for a people.
 */
function InContext({
  label,
  pictureKey,
  shape,
}: {
  label: IllustrationLabel;
  pictureKey: string | null;
  shape: IllustrationShape;
}): React.ReactElement | null {
  const [showing, setShowing] = React.useState<Where | null>(null);
  if (!pictureKey) return null;
  const places = label.exhibited.filter((e) => e.where === "card" || e.where === "place" || e.where === "picker");
  if (places.length === 0) return null;
  const words = (e: Where): string =>
    e.where === "card" ? `as ${e.name}` : e.where === "picker" ? `in ${e.name}` : `in ${e.name}`;
  return (
    <section>
      <SectionLabel>In context</SectionLabel>
      <Chips data-testid="illustration-in-context">
        {places.map((e) => (
          <Chip
            key={`${e.where}:${e.name}`}
            type="button"
            $on={showing === e}
            aria-pressed={showing === e}
            onClick={() => setShowing(showing === e ? null : e)}
          >
            {words(e)}
          </Chip>
        ))}
      </Chips>
      {showing ? (
        <Context data-testid={`illustration-context-${showing.where}`}>
          {showing.where === "card" ? (
            <CardMock $shape={shape}>
              <Illustration imageKey={pictureKey} shape={shape} />
            </CardMock>
          ) : showing.where === "picker" ? (
            <PickerMock>
              <Illustration imageKey={pictureKey} line={false} />
            </PickerMock>
          ) : (
            <TipMock>
              <Illustration imageKey={pictureKey} />
              <Quiet>{label.title}</Quiet>
            </TipMock>
          )}
        </Context>
      ) : null}
    </section>
  );
}

/**
 * The commission form — the seat's hint (D14). Its buttons SEND the
 * commands a person would type; nothing here is a second way to commission.
 */
function CommissionForm({
  label,
  approvable,
  onSendCommand,
  onCommandPreview,
}: {
  label: IllustrationLabel;
  approvable: number | null;
  onSendCommand: (command: string) => void;
  onCommandPreview?: (command: string | null) => void;
}): React.ReactElement {
  const hint = label.commission!;
  const [pen, setPen] = React.useState(hint.pen ?? "");
  const [count, setCount] = React.useState(1);
  const [why, setWhy] = React.useState("");
  const commission = [
    `illustrate commission ${label.subject}`,
    ...(pen && pen !== hint.pen ? [`--pen ${pen}`] : []),
    ...(count !== 1 ? [`--count ${count}`] : []),
    ...(why.trim() ? [`--statement ${quoted(why.trim())}`] : []),
  ].join(" ");
  const approve = approvable !== null ? `illustrate approve ${label.subject} ${approvable}` : null;
  return (
    <Form
      data-testid="illustration-commission"
      onSubmit={(e) => {
        e.preventDefault();
        onSendCommand(commission);
      }}
    >
      <FormHeading>Commission — the Prime Minister's seat</FormHeading>
      <label>
        pen
        <select data-testid="commission-pen" value={pen} onChange={(e) => setPen(e.target.value)}>
          {hint.pens.map((p) => (
            <option key={p.key} value={p.key}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        count
        <input
          data-testid="commission-count"
          type="number"
          min={1}
          max={4}
          value={count}
          onChange={(e) => setCount(Math.max(1, Math.min(4, Number(e.target.value) || 1)))}
        />
      </label>
      <Why>
        why
        <input data-testid="commission-why" type="text" value={why} onChange={(e) => setWhy(e.target.value)} />
      </Why>
      <Act type="submit" data-testid="commission-send" {...hover(commission, onCommandPreview)}>
        Commission
      </Act>
      {approve ? (
        <Act type="button" data-testid="approve-send" onClick={() => onSendCommand(approve)} {...hover(approve, onCommandPreview)}>
          Approve {approvable}
        </Act>
      ) : null}
    </Form>
  );
}
