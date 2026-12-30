/**
 * The reading page (religion W4) — the body of the `book` card: one page of a
 * text, whatever it is a copy of. Paper and phone are the same page; nothing
 * here knows which it is, and a copy that can be searched is one whose frame
 * brings a search.
 *
 * - **The sheet** is a page of paper on the client's own ground: what part it
 *   is at the head, the words, and at the foot the way back, the page it is and
 *   the way on. Its height is fixed, so the buttons stay under the hand from
 *   one page to the next, and a long page scrolls inside it.
 * - **What a page is decides how it is set.** Numbered lines hang by their
 *   numbers; prose is set in indented paragraphs, as a novel is; what somebody
 *   has only described, or has lost, is italic; handwriting is on ruled paper
 *   under the name of the hand; a torn page is its stub.
 * - ⭐ **Every button sends a command the frame brought** (the server composes
 *   them all). Only a search is finished here, with the words typed.
 *
 * By keyboard: the arrow keys turn the page from anywhere in it but the search
 * field, Escape leaves a contents list or a search, and focus goes to the sheet
 * when the control that had it is gone.
 */

import React from "react";
import styled, { css } from "styled-components";
import type { TextContentsRow, TextPageBody as PageBody, TextPageFrame } from "@saxonberg/types";
import { useStore } from "../../store/index";
import { Icon, tokens } from "../ui";
import { Tip } from "../tooltip/Tip";
import { controlDoc } from "../doc/docs";
import { quoted } from "../govern/floorWords";

/** How far a finger goes before it has turned the page. */
const SWIPE_PX = 60;

/** How long the cards take to move to their places. */
const SETTLED_MS = 250;

/** How long a card around it may still be growing after a page is asked for. */
const MOVING_MS = 4_000;

const focusRing = css`
  &:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: -2px;
  }
`;

const Reader = styled.div`
  /* Past this a line of print is too long to come back from. */
  max-width: 38rem;
  margin: 0 auto;
`;

/** The top of the page: what part it is, and what can be done with the book. */
const Head = styled.header`
  flex: none;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: ${tokens.space.sm};
  min-height: 2.5rem;
  padding: ${tokens.space.md} ${tokens.space.md} 0 ${tokens.space.xxl};
`;

const Part = styled.h4`
  flex: 1;
  margin: 0;
  font-family: ${tokens.font.engraved};
  font-weight: 500;
  font-size: 16px;
  line-height: 1.3;
  text-wrap: balance;
`;

/** A control on the page itself: ink on paper until a hand is on it. */
const Tool = styled.button`
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: ${tokens.space.sm};
  min-height: 2.25rem;
  min-width: 2.25rem;
  padding: 0 ${tokens.space.md};
  font: 500 ${tokens.font.title} ${tokens.font.family};
  color: inherit;
  background: transparent;
  border: 1px solid transparent;
  border-radius: ${tokens.radius.sm};
  cursor: pointer;

  &:hover:not([aria-disabled="true"]),
  &[aria-pressed="true"] {
    background: color-mix(in oklab, currentColor 14%, transparent);
  }
  &[aria-disabled="true"] {
    opacity: 0.4;
    cursor: default;
  }
  @media (pointer: coarse) {
    min-height: 44px;
    min-width: 44px;
  }
  ${focusRing}
`;

const Search = styled.form`
  flex: none;
  display: flex;
  gap: ${tokens.space.sm};
  padding: ${tokens.space.sm} ${tokens.space.md} 0 ${tokens.space.xxl};
`;

const SearchField = styled.input`
  flex: 1;
  min-width: 0;
  min-height: 2rem;
  box-sizing: border-box;
  padding: 0 ${tokens.space.md};
  /* 16px: a phone zooms the page into a field set any smaller. */
  font: 16px ${tokens.font.family};
  color: inherit;
  background: transparent;
  border: 1px solid color-mix(in oklab, currentColor 45%, transparent);
  border-radius: ${tokens.radius.sm};
  &::placeholder {
    color: inherit;
    opacity: 0.65;
  }
  @media (pointer: coarse) {
    min-height: 44px;
  }
  ${focusRing}
`;

/** The page: fixed in height, so turning it never moves the buttons. */
const Leaf = styled.article`
  display: flex;
  flex-direction: column;
  height: var(--book-page, clamp(22rem, calc(100dvh - 14rem), 46rem));
  overflow: hidden;
  background: ${tokens.color.paper};
  color: ${tokens.color.paperInk};
  border-radius: ${tokens.radius.sm};
  font-family: ${tokens.font.serif};
`;

const Words = styled.div<{ $ruled?: boolean; $centered?: boolean }>`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: ${tokens.space.xl} ${tokens.space.xxl};
  font-size: 17px;
  line-height: 1.6;
  hyphens: auto;
  overflow-wrap: break-word;
  /* What runs past the edge fades, so a cut line reads as *more*, not as a fault. */
  mask-image: linear-gradient(transparent, black ${tokens.space.xl}, black calc(100% - ${tokens.space.xl}), transparent);
  ${(p) => (p.$centered ? "display: flex; flex-direction: column; justify-content: safe center; align-items: center;" : "")}
  ${(p) =>
    p.$ruled
      ? `line-height: 1.75rem;
         background: repeating-linear-gradient(transparent 0 calc(1.75rem - 1px), ${tokens.color.paperLine} calc(1.75rem - 1px) 1.75rem) local;
         background-position-y: ${tokens.space.xl};`
      : ""}
  ${focusRing}

  p {
    margin: 0;
  }
`;

/** Prose in paragraphs, as a novel sets them. */
const Paragraph = styled.p`
  & + & {
    text-indent: 1.5em;
  }
`;

/** A numbered line: its number hangs in the margin, its words keep one edge. */
const Verse = styled.p<{ $marked: boolean }>`
  position: relative;
  padding-left: 2em;
  & + & {
    margin-top: 0.4em !important;
  }
  ${(p) =>
    p.$marked
      ? `background: color-mix(in oklab, ${tokens.color.fgEmphasis} 22%, transparent);
         box-shadow: 0 0 0 4px color-mix(in oklab, ${tokens.color.fgEmphasis} 22%, transparent);`
      : ""}
`;

/** A line of verse; what runs over is set in, so it is not taken for the next one. */
const Sung = styled.span`
  display: block;
  padding-left: 1.5em;
  text-indent: -1.5em;
`;

const Number = styled.span`
  position: absolute;
  left: 0;
  width: 1.5em;
  text-align: right;
  font-size: 0.75em;
  line-height: calc(1.6em / 0.75);
  font-variant-numeric: tabular-nums;
  opacity: 0.75;
`;

/** What somebody says of a part whose words are not here. */
const Told = styled.p`
  font-style: italic;
  font-size: 18px;
  text-wrap: pretty;
`;

/** What a numbered part is called, over its first words. */
const Called = styled.p`
  font-style: italic;
  text-wrap: pretty;
  margin-bottom: ${tokens.space.lg} !important;
`;

const Hand = styled.section`
  font-size: 18px;
`;

const Whose = styled.h4`
  margin: 0;
  font: 500 ${tokens.font.body} / 1.75rem ${tokens.font.family};
  opacity: 0.75;
`;

const Notice = styled.p`
  margin: 0;
  font-size: 17px;
  line-height: 1.6;
  text-align: center;
  text-wrap: balance;
`;

/** A torn page: the strip left at the spine, and where the page was. */
const Torn = styled.div`
  flex: 1;
  min-height: 0;
  display: flex;
  background: ${tokens.color.surfaceSunken};
  color: ${tokens.color.fg};
  ${focusRing}
`;

const TORN_EDGE =
  "polygon(0 0, 72% 0, 60% 6%, 78% 11%, 66% 19%, 88% 25%, 70% 33%, 82% 40%, 58% 47%, 76% 55%, 64% 61%, 92% 69%, 74% 76%, 84% 84%, 62% 91%, 70% 100%, 0 100%)";

const Gone = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  /* The stub's width again, so the line is in the middle of the page. */
  & > p {
    margin-right: 2.6rem;
  }
  &::after {
    content: "";
    height: 3rem;
  }
`;

const Stub = styled.div`
  flex: none;
  align-self: stretch;
  width: 2.6rem;
  background: ${tokens.color.paper};
  clip-path: ${TORN_EDGE};
`;

const Foot = styled.footer`
  flex: none;
  padding: ${tokens.space.sm} ${tokens.space.md};
  border-top: 1px solid ${tokens.color.paperLine};
  text-align: center;
  font-family: ${tokens.font.family};
  font-size: ${tokens.font.body};
`;

const Turns = styled.div`
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;

  & > :last-child {
    justify-self: end;
  }
  & > :first-child {
    justify-self: start;
  }
`;

const Turn = styled(Tool)`
  min-width: 5rem;
  font-size: 15px;
`;

const Folio = styled.span`
  font-variant-numeric: tabular-nums;
`;

const Age = styled.div`
  font-size: ${tokens.font.small};
  opacity: 0.75;
`;

// ── contents, and a search ─────────────────────────────────────────

const Rows = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
`;

const Row = styled.button<{ $dim: boolean; $here: boolean }>`
  display: flex;
  align-items: center;
  gap: ${tokens.space.sm};
  width: 100%;
  min-height: 2.25rem;
  padding: ${tokens.space.xs} ${tokens.space.sm};
  text-align: left;
  font: inherit;
  color: inherit;
  background: ${(p) => (p.$here ? tokens.color.paperLine : "transparent")};
  border: none;
  border-radius: ${tokens.radius.sm};
  cursor: pointer;
  ${(p) => (p.$dim ? "font-style: italic; opacity: 0.7;" : "")}

  font-weight: ${(p) => (p.$here ? 600 : "inherit")};

  &:hover {
    background: color-mix(in oklab, ${tokens.color.paperLine} ${(p) => (p.$here ? "100%" : "50%")}, transparent);
  }
  @media (pointer: coarse) {
    min-height: 44px;
  }
  ${focusRing}
`;

/** The dots between a part and its page. */
const Leader = styled.span`
  flex: 1;
  min-width: 1rem;
  margin-top: 0.6em;
  border-bottom: 1px dotted currentColor;
  opacity: 0.5;
`;

const Where = styled.span`
  flex: none;
  font-variant-numeric: tabular-nums;
`;

/** The chapters of one book, by number: a hundred of them on one page. */
const Numbers = styled.li`
  display: flex;
  flex-wrap: wrap;
  gap: ${tokens.space.xs};
  padding: 0 ${tokens.space.sm} ${tokens.space.md} ${tokens.space.xl};
`;

const NumberButton = styled(Row)`
  width: auto;
  min-width: 2.25rem;
  justify-content: center;
  border: 1px solid ${tokens.color.paperLine};
  @media (pointer: coarse) {
    min-width: 44px;
  }
`;

const Hit = styled(Row)`
  display: block;
  padding: ${tokens.space.sm};
`;

const Cite = styled.span`
  display: block;
  font: 500 ${tokens.font.body} / 1.4 ${tokens.font.family};
`;

export interface TextPageBodyProps {
  page: TextPageFrame;
  onSendCommand: (text: string) => void;
  /** How a page is turned, where that is not how everything else is sent: a phone asks before a tap sends, and not for this. */
  onTurnPage?: (text: string) => void;
  onCommandPreview?: (command: string | null) => void;
}

export function TextPageBody({ page, onSendCommand, onTurnPage = onSendCommand, onCommandPreview }: TextPageBodyProps): React.ReactElement {
  const { body, commands } = page;
  const root = React.useRef<HTMLDivElement>(null);
  const words = React.useRef<HTMLDivElement>(null);
  const field = React.useRef<HTMLInputElement>(null);
  /** Whether the reader was in the page when it last changed under them. */
  const within = React.useRef(false);
  const swipe = React.useRef<{ x: number; y: number } | null>(null);
  const [searching, setSearching] = React.useState(false);
  const [typed, setTyped] = React.useState("");
  const showSearch = commands.find !== null && (searching || body.kind === "places");

  // What a pointer or the keyboard is on is previewed, as every control's is.
  const previewed = (command: string | null): React.HTMLAttributes<HTMLElement> => ({
    onMouseEnter: () => onCommandPreview?.(command),
    onMouseLeave: () => onCommandPreview?.(null),
  });

  /*
   * A new page starts at its top, or at the line that was asked for, and the
   * reader's focus stays in the book when the button it was on has gone.
   */
  React.useLayoutEffect(() => {
    const el = words.current;
    if (el === null) return;
    const at = el.querySelector<HTMLElement>("[data-here]");
    el.scrollTop = at === null ? 0 : Math.max(0, at.offsetTop - el.offsetTop - el.clientHeight / 3);
    if (within.current && !(root.current?.contains(document.activeElement) ?? false)) {
      el.focus({ preventScroll: true });
    }
    // A row that is gone takes what it was showing with it: no pointer leaves it.
    const { tipStack, closeAllTips } = useStore.getState();
    if (tipStack.some((t) => !t.anchor.isConnected)) closeAllTips();
  }, [page]);
  React.useEffect(() => () => onCommandPreview?.(null), [body.kind, onCommandPreview]);

  // A page somebody asked for is in front of them, whole, not below the fold —
  // once the cards around it have moved to make its room.
  // ⚠ They go on moving for a while (a picture loads in the one above it), so it is brought back as they do,
  // until the reader scrolls for themselves.
  React.useEffect(() => {
    const own = root.current?.closest("article[data-card-kind]") ?? null;
    const around = own?.closest("[data-testid='card-grid']") ?? null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const show = (): void => {
      clearTimeout(timer);
      timer = setTimeout(() => own?.scrollIntoView?.({ block: "nearest" }), SETTLED_MS);
    };
    show();
    const moved = around === null || typeof ResizeObserver === "undefined" ? null : new ResizeObserver(show);
    if (around !== null) moved?.observe(around);
    const stop = (): void => {
      moved?.disconnect();
      clearTimeout(timer);
    };
    const enough = setTimeout(() => moved?.disconnect(), MOVING_MS);
    window.addEventListener("wheel", stop, { once: true, passive: true });
    return () => {
      stop();
      clearTimeout(enough);
      window.removeEventListener("wheel", stop);
    };
  }, [page]);

  const go = (command: string | null): void => {
    if (command !== null) onSendCommand(command);
  };

  /** To the page after, or before: nothing is changed by it but where the book lies open. */
  const turnTo = (command: string | null): void => {
    if (command !== null) onTurnPage(command);
  };

  const onKeyDown = (e: React.KeyboardEvent): void => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key === "Escape" && (showSearch || commands.page !== null)) {
      e.preventDefault();
      setSearching(false);
      words.current?.focus({ preventScroll: true });
      go(commands.page);
      return;
    }
    if (e.target === field.current) return;
    const turn = e.key === "ArrowRight" ? commands.next : e.key === "ArrowLeft" ? commands.back : null;
    if (turn === null) return;
    e.preventDefault();
    turnTo(turn);
  };

  const toggleSearch = (): void => {
    if (!showSearch) {
      setSearching(true);
      requestAnimationFrame(() => field.current?.focus());
      return;
    }
    setSearching(false);
    if (body.kind === "places") go(commands.page);
  };

  const where = page.page === null ? "" : `page ${page.page.toLocaleString("en-US")} of ${page.pages.toLocaleString("en-US")}`;
  const heading = body.kind === "contents" ? "Contents" : page.heading.join(" · ");
  const listing = body.kind === "contents";
  const contents = listing ? commands.page : commands.contents;
  const head = (
    <>
      {heading !== "" || commands.contents !== null || commands.find !== null ? (
        <Head>
          {heading !== "" ? <Part data-testid="book-heading">{heading.replace(/ · /g, "\u00a0· ")}</Part> : null}
          {commands.contents !== null ? (
            <Tip tip={controlDoc(listing ? "Back to the page" : "What is in it", contents ?? undefined)}>
              <Tool type="button" data-testid="book-contents" aria-pressed={listing} onClick={() => go(contents)} {...previewed(contents)}>
                <Icon name="book.contents" label="contents" size={16} decorative />
                Contents
              </Tool>
            </Tip>
          ) : null}
          {commands.find !== null ? (
            <Tip tip={controlDoc("Find words in it")}>
              <Tool type="button" data-testid="book-search" aria-label="Find words in it" aria-pressed={showSearch} onClick={toggleSearch}>
                <Icon name="book.find" label="find" size={17} decorative />
              </Tool>
            </Tip>
          ) : null}
        </Head>
      ) : null}
      {showSearch ? (
        <Search
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            if (typed.trim() !== "") onSendCommand(`${commands.find}${quoted(typed.trim())}`);
          }}
        >
          <SearchField
            ref={field}
            type="search"
            enterKeyHint="search"
            data-testid="book-search-words"
            aria-label="Find words in it"
            placeholder="Find words in it"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
          <Tool type="submit">Find</Tool>
        </Search>
      ) : null}
    </>
  );

  return (
    <Reader
      ref={root}
      data-testid="reading-page"
      data-page-kind={body.kind}
      onKeyDown={onKeyDown}
      onFocus={() => {
        within.current = true;
      }}
      onBlur={(e) => {
        // Leaving for somewhere else, not because the control went away.
        if (e.relatedTarget !== null) within.current = root.current?.contains(e.relatedTarget) ?? false;
      }}
    >
      <Leaf
        aria-label={[page.title, heading, where].filter((w) => w !== "").join(", ")}
        // A finger across the page turns it; the shell's own swipes are for the rest of the screen.
        onTouchStart={(e) => {
          e.stopPropagation();
          const t = e.touches[0];
          swipe.current = t === undefined ? null : { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          e.stopPropagation();
          const [from, t] = [swipe.current, e.changedTouches[0]];
          swipe.current = null;
          if (from === null || t === undefined) return;
          const [dx, dy] = [t.clientX - from.x, t.clientY - from.y];
          if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < 2 * Math.abs(dy)) return;
          turnTo(dx < 0 ? commands.next : commands.back);
        }}
      >
        {body.kind === "torn" ? null : head}
        <Shown body={body} called={page.called} head={head} words={words} onOpen={onSendCommand} previewed={previewed} />
        <Foot>
          {commands.page !== null ? (
            <Tip tip={controlDoc("Back to the page", commands.page)}>
              <Turn type="button" data-testid="book-page" onClick={() => go(commands.page)} {...previewed(commands.page)}>
                ‹ back to the page
              </Turn>
            </Tip>
          ) : (
            <Turns>
              <Tip tip={commands.back === null ? controlDoc("That is the first page.") : controlDoc("Turn back a page", commands.back)}>
                <Turn type="button" data-testid="book-back" aria-disabled={commands.back === null} onClick={() => turnTo(commands.back)} {...previewed(commands.back)}>
                  ‹ back
                </Turn>
              </Tip>
              <Folio data-testid="book-folio" aria-live="polite">
                {where}
              </Folio>
              <Tip tip={commands.next === null ? controlDoc("That is the last page.") : controlDoc("Turn the page", commands.next)}>
                <Turn type="button" data-testid="book-next" aria-disabled={commands.next === null} onClick={() => turnTo(commands.next)} {...previewed(commands.next)}>
                  next ›
                </Turn>
              </Tip>
            </Turns>
          )}
          {page.footer !== "" ? <Age data-testid="book-age">{page.footer}</Age> : null}
        </Foot>
      </Leaf>
    </Reader>
  );
}

interface ShownProps {
  body: PageBody;
  called: string | null;
  /** The top of the page — set here when it is torn, where there is no paper to head. */
  head: React.ReactNode;
  words: React.RefObject<HTMLDivElement>;
  onOpen: (command: string) => void;
  previewed: (command: string | null) => React.HTMLAttributes<HTMLElement>;
}

/** What is on the page, set as what it is. */
function Shown({ body, called, head, words, onOpen, previewed }: ShownProps): React.ReactElement {
  // Scrolled by the keyboard too, so it takes focus.
  const at = { ref: words, tabIndex: 0, "data-testid": "book-words" };
  const title = called === null ? null : <Called data-testid="book-called">{called}</Called>;
  switch (body.kind) {
    case "lines":
      return (
        <Words {...at}>
          {title}
          {body.lines.map(({ id, text, runs }) =>
            body.numbered ? (
              <Verse key={id} $marked={body.marked === id} {...(body.marked === id ? { "data-here": "" } : {})}>
                <Number>{id}</Number> {setLine(text, runs)}
              </Verse>
            ) : (
              <Paragraph key={id}>{setLine(text, runs)}</Paragraph>
            ),
          )}
        </Words>
      );
    case "described":
    case "missing":
      return (
        <Words {...at} $centered>
          {title}
          <Told>{body.kind === "described" ? body.text : body.note}</Told>
        </Words>
      );
    case "hands":
      return (
        <Words {...at} $ruled>
          {body.hands.map(({ whose, passages }, i) => (
            <Hand key={i}>
              <Whose>{whose}</Whose>
              {passages.map((text, j) => (
                <p key={j}>{text}</p>
              ))}
            </Hand>
          ))}
        </Words>
      );
    case "torn":
      return (
        <Torn {...at}>
          <Stub aria-hidden="true" />
          <Gone>
            <div>{head}</div>
            <Notice>{body.line}</Notice>
          </Gone>
        </Torn>
      );
    case "blank":
    case "closed":
      return (
        <Words {...at} $centered>
          <Notice>{body.line}</Notice>
        </Words>
      );
    case "contents":
      return (
        <Words {...at}>
          <Rows>
            {inGroups(body.entries).map((group, i) =>
              "numbers" in group ? (
                <Numbers key={i}>
                  {group.numbers.map((e, j) => (
                    <Tip key={j} tip={controlDoc(said(e), e.open)}>
                      <NumberButton
                        type="button"
                        $dim={e.state !== "written"}
                        $here={e.here}
                        aria-label={said(e)}
                        {...(e.here ? { "data-here": "", "aria-current": "page" as const } : {})}
                        onClick={() => onOpen(e.open)}
                        {...previewed(e.open)}
                      >
                        {e.state === "missing" ? `${e.number} missing` : e.number}
                      </NumberButton>
                    </Tip>
                  ))}
                </Numbers>
              ) : (
                <li key={i}>
                  <Row
                    type="button"
                    $dim={group.row.state !== "written"}
                    $here={group.row.here}
                    style={{ paddingLeft: `calc(${tokens.space.sm} + ${group.row.depth - 1} * 1.25rem)` }}
                    {...(group.row.here ? { "data-here": "", "aria-current": "page" as const } : {})}
                    onClick={() => onOpen(group.row.open)}
                    {...previewed(group.row.open)}
                  >
                    <span>{[group.row.name, group.row.title].filter((w) => w !== null).join(" · ")}</span>
                    <Leader aria-hidden="true" />
                    <Where>{group.row.page === null ? "missing" : group.row.page.toLocaleString("en-US")}</Where>
                  </Row>
                </li>
              ),
            )}
          </Rows>
        </Words>
      );
    case "places":
      return (
        <Words {...at}>
          <p>{body.line}</p>
          <Rows>
            {body.places.map(({ cite, excerpt, open }, i) => (
              // By its place in the list: two hits on one page open the same way.
              <li key={i}>
                <Hit type="button" $dim={false} $here={false} onClick={() => onOpen(open)} {...previewed(open)}>
                  <Cite>{cite}</Cite>
                  {excerpt}
                </Hit>
              </li>
            ))}
          </Rows>
          {body.more !== "" ? <p>{body.more}</p> : null}
        </Words>
      );
  }
}

/**
 * What is on a line of the text: prose as it runs, or verse, broken where its
 * author broke it; and in italic what its author set apart (`runs`).
 */
function setLine(text: string, runs?: ReadonlyArray<{ text: string; em: boolean }>): React.ReactNode {
  const broken: Array<Array<{ text: string; em: boolean }>> = [[]];
  for (const run of runs ?? [{ text, em: false }]) {
    run.text.split("\n").forEach((words, i) => {
      if (i > 0) broken.push([]);
      broken.at(-1)!.push({ text: words, em: run.em });
    });
  }
  const lines = broken.map((line) =>
    line.map((run, i) => (run.em ? <em key={i}>{run.text}</em> : <React.Fragment key={i}>{run.text}</React.Fragment>)),
  );
  return lines.length === 1 ? lines[0] : lines.map((line, i) => <Sung key={i}>{line}</Sung>);
}

/** Where a part is, in words. */
function whereabouts(entry: TextContentsRow): string {
  return entry.page === null ? "missing" : `page ${entry.page.toLocaleString("en-US")}`;
}

/** What a bare number is, for whoever asks: its part, what it is called, and where. */
function said(entry: TextContentsRow): string {
  return [entry.label, entry.title?.replace(/\.$/, "") ?? null, whereabouts(entry)].filter((w) => w !== null).join(", ");
}

/**
 * The rows of a contents list, with the bare numbers of one book run together:
 * *chapter 1* to *chapter 22* of The Kings are a line of numbers under it. ⭐ One
 * that has a name among many that have none (a psalm with a superscription) keeps
 * its place in the line; a book whose chapters are all named, and a text with
 * chapters alone, keep a row to each.
 */
function inGroups(entries: readonly TextContentsRow[]): Array<{ row: TextContentsRow } | { numbers: TextContentsRow[] }> {
  const out: Array<{ row: TextContentsRow } | { numbers: TextContentsRow[] }> = [];
  const numbered = (e: TextContentsRow | undefined): e is TextContentsRow => e !== undefined && e.number !== null && e.depth >= 2;
  for (let i = 0; i < entries.length; ) {
    const run: TextContentsRow[] = [];
    while (numbered(entries[i + run.length])) run.push(entries[i + run.length]!);
    if (run.length === 0) out.push({ row: entries[i]! });
    else if (run.every((e) => e.title !== null)) out.push(...run.map((row) => ({ row })));
    else out.push({ numbers: run });
    i += Math.max(1, run.length);
  }
  return out;
}
