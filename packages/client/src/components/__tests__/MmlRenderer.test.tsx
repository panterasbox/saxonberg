import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, screen, fireEvent } from "@testing-library/react";
import { MmlRenderer, COLOR_ALIASES } from "../MmlRenderer";
import { DYE_COLOR_TAGS } from "@saxonberg/types";
import { tokens } from "../ui";
import { useStore } from "../../store";
import { formatWhen } from "../../lib/stream/showTime";

function renderRenderer(text: string) {
  const onCommandClick = vi.fn();
  const onCommandPreview = vi.fn();
  const result = render(
    <MmlRenderer
      text={text}
      onCommandClick={onCommandClick}
      onCommandPreview={onCommandPreview}
    />
  );
  return { ...result, onCommandClick, onCommandPreview };
}

describe("MmlRenderer", () => {
  it("renders plain text without modification", () => {
    renderRenderer("hello world");
    expect(screen.getByText("hello world")).toBeDefined();
  });

  it("renders an <exit> tag as a clickable span with the label as text", () => {
    renderRenderer(
      'Exits: <exit dir="north">north</exit>, <exit dir="south">south</exit>.'
    );
    expect(screen.getByText("north")).toBeDefined();
    expect(screen.getByText("south")).toBeDefined();
  });

  it("fires onCommandClick with 'go <dir>' when clicked", () => {
    const { onCommandClick } = renderRenderer(
      'Exits: <exit dir="north">north</exit>.'
    );
    fireEvent.click(screen.getByText("north"));
    expect(onCommandClick).toHaveBeenCalledWith("go north");
  });

  it("falls back to label text inside 'go <label>' when <exit> has no dir attribute", () => {
    const { onCommandClick } = renderRenderer("<exit>up</exit>");
    fireEvent.click(screen.getByText("up"));
    expect(onCommandClick).toHaveBeenCalledWith("go up");
  });

  it("renders truly unknown tags as their label text without a clickable affordance (forward-compat)", () => {
    // `<quantity>` is a tag the renderer doesn't recognise (not an
    // exit, not an identity tag, not a non-actionable narrative tag).
    // Forward-compatibility: it renders as plain label text, no span.
    const { container } = renderRenderer(
      'You see <quantity n="3">three apples</quantity> here.'
    );
    expect(container.textContent).toBe("You see three apples here.");
    expect(container.querySelector("span")).toBeNull();
  });

  it("handles multiple tags interleaved with text", () => {
    const { onCommandClick } = renderRenderer(
      'Go <exit dir="north">north</exit> or <exit dir="east">east</exit>.'
    );
    fireEvent.click(screen.getByText("east"));
    expect(onCommandClick).toHaveBeenCalledWith("go east");
    expect(onCommandClick).toHaveBeenCalledTimes(1);
  });

  it("renders text containing only a tag", () => {
    const { onCommandClick } = renderRenderer('<exit dir="north">north</exit>');
    fireEvent.click(screen.getByText("north"));
    expect(onCommandClick).toHaveBeenCalledWith("go north");
  });

  it("renders text containing no tags", () => {
    const { container } = renderRenderer("Your surroundings are indistinct.");
    expect(container.textContent).toBe("Your surroundings are indistinct.");
  });

  it("fires onCommandPreview with the command on mouseenter", () => {
    const { onCommandPreview } = renderRenderer(
      '<exit dir="north">north</exit>'
    );
    fireEvent.mouseEnter(screen.getByText("north"));
    expect(onCommandPreview).toHaveBeenCalledWith("go north");
  });

  it("fires onCommandPreview with null on mouseleave", () => {
    const { onCommandPreview } = renderRenderer(
      '<exit dir="north">north</exit>'
    );
    fireEvent.mouseEnter(screen.getByText("north"));
    fireEvent.mouseLeave(screen.getByText("north"));
    expect(onCommandPreview).toHaveBeenNthCalledWith(1, "go north");
    expect(onCommandPreview).toHaveBeenNthCalledWith(2, null);
  });

  it("does not fire onCommandPreview for tags that are truly unknown", () => {
    const { onCommandPreview, container } = renderRenderer(
      'You hold <quantity n="3">three apples</quantity>.'
    );
    // No span rendered for unrecognised tag — nothing to hover.
    expect(container.querySelector("span")).toBeNull();
    expect(onCommandPreview).not.toHaveBeenCalled();
  });

  describe("entity decoding", () => {
    it("decodes &amp; in plain text", () => {
      const { container } = renderRenderer("hello &amp; welcome");
      expect(container.textContent).toBe("hello & welcome");
    });

    it("decodes &lt; &gt; &quot; &apos; in plain text", () => {
      const { container } = renderRenderer(
        "5 &lt; 7 &gt; 3, said &quot;Bob&apos;s neighbour&quot;"
      );
      expect(container.textContent).toBe(
        "5 < 7 > 3, said \"Bob's neighbour\""
      );
    });

    it("decodes entities inside tag labels", () => {
      const { container } = renderRenderer(
        '<exit dir="north">north &amp; up</exit>'
      );
      expect(container.textContent).toBe("north & up");
    });

    it("decodes entities inside attribute values", () => {
      const { onCommandClick, container } = renderRenderer(
        '<exit dir="north &amp; up">label</exit>'
      );
      fireEvent.click(container.querySelector("span")!);
      expect(onCommandClick).toHaveBeenCalledWith("go north & up");
    });

    it("preserves escaped entity-like sequences (&amp; replaced last)", () => {
      // Server wants to render the literal text `&lt;` to the user.
      // It escapes the `&` so we don't re-decode the inner entity.
      // After our pass the user should see `&lt;`, not `<`.
      const { container } = renderRenderer("see &amp;lt; for less-than");
      expect(container.textContent).toBe("see &lt; for less-than");
    });
  });

  describe("identity tags (Wave 9 — registry-backed look targets)", () => {
    beforeEach(() => {
      // Clear the registry between tests so seeded state doesn't leak.
      useStore.setState({ stuffRegistry: new Map() });
    });

    it("renders an <thing> with a stuff-id resolving to a registry hit as a clickable span; click sends look <primaryKeyword>", () => {
      useStore.getState().upsertStuffMetadata([
        { stuffId: "X", displayName: "a brass thermometer", primaryKeyword: "thermometer" },
      ]);
      const { onCommandClick } = renderRenderer(
        '<thing stuff-id="X">a brass thermometer</thing>'
      );
      fireEvent.click(screen.getByText("a brass thermometer"));
      expect(onCommandClick).toHaveBeenCalledWith("look thermometer");
    });

    it("renders an <thing> with a stuff-id but no registry hit as a clickable span; click sends look <label>", () => {
      const { onCommandClick } = renderRenderer(
        '<thing stuff-id="Y">an orphan</thing>'
      );
      fireEvent.click(screen.getByText("an orphan"));
      expect(onCommandClick).toHaveBeenCalledWith("look an orphan");
    });

    it("falls back to label when the registry hit is present but carries no primaryKeyword", () => {
      useStore.getState().upsertStuffMetadata([
        { stuffId: "Z", displayName: "something nameless" },
      ]);
      const { onCommandClick } = renderRenderer(
        '<thing stuff-id="Z">something nameless</thing>'
      );
      fireEvent.click(screen.getByText("something nameless"));
      expect(onCommandClick).toHaveBeenCalledWith("look something nameless");
    });

    it("falls back to label when the identity tag carries no stuff-id at all", () => {
      const { onCommandClick } = renderRenderer(
        "<thing>a plain apple</thing>"
      );
      fireEvent.click(screen.getByText("a plain apple"));
      expect(onCommandClick).toHaveBeenCalledWith("look a plain apple");
    });

    it("renders <player> tags the same way (registry hit → primaryKeyword)", () => {
      useStore.getState().upsertStuffMetadata([
        { stuffId: "A", displayName: "Alice", primaryKeyword: "alice" },
      ]);
      const { onCommandClick } = renderRenderer(
        '<player stuff-id="A">Alice</player>'
      );
      fireEvent.click(screen.getByText("Alice"));
      expect(onCommandClick).toHaveBeenCalledWith("look alice");
    });

    it("renders <location> tags the same way (registry hit → primaryKeyword)", () => {
      useStore.getState().upsertStuffMetadata([
        { stuffId: "L", displayName: "the great hall", primaryKeyword: "hall" },
      ]);
      const { onCommandClick } = renderRenderer(
        '<location stuff-id="L">the great hall</location>'
      );
      fireEvent.click(screen.getByText("the great hall"));
      expect(onCommandClick).toHaveBeenCalledWith("look hall");
    });

    it("renders <npc> tags the same way (registry miss → label fallback)", () => {
      const { onCommandClick } = renderRenderer(
        '<npc stuff-id="missing">a stray rock</npc>'
      );
      fireEvent.click(screen.getByText("a stray rock"));
      expect(onCommandClick).toHaveBeenCalledWith("look a stray rock");
    });

    it("<direction> renders as plain text (non-actionable)", () => {
      const { container, onCommandPreview } = renderRenderer(
        "<direction>up</direction>"
      );
      expect(container.textContent).toBe("up");
      expect(container.querySelector("span")).toBeNull();
      expect(onCommandPreview).not.toHaveBeenCalled();
    });

    it("<speech> renders as plain text in its quotes, non-actionable", () => {
      // Frame-level italic was making per-word `*italic*` invisible
      // inside speech (italic-inflation, same anti-pattern as
      // bold-inflation). Speech now renders with no frame-level
      // styling; the body's quote characters + "X says," framing
      // already mark it as speech, leaving `*italic*` free to
      // emphasize per-word.
      const { container, onCommandPreview } = renderRenderer(
        "<speech>hello there</speech>"
      );
      expect(container.textContent).toBe("hello there");
      const span = container.querySelector("span");
      expect(span).not.toBeNull();
      expect(window.getComputedStyle(span!).fontStyle).not.toBe("italic");
      expect(onCommandPreview).not.toHaveBeenCalled();
    });

    it("fires onCommandPreview with the resolved command on mouseenter for an identity tag", () => {
      useStore.getState().upsertStuffMetadata([
        { stuffId: "X", displayName: "a brass thermometer", primaryKeyword: "thermometer" },
      ]);
      const { onCommandPreview } = renderRenderer(
        '<thing stuff-id="X">a brass thermometer</thing>'
      );
      fireEvent.mouseEnter(screen.getByText("a brass thermometer"));
      expect(onCommandPreview).toHaveBeenCalledWith("look thermometer");
    });

    it("fires onCommandPreview with null on mouseleave for an identity tag", () => {
      const { onCommandPreview } = renderRenderer(
        '<thing stuff-id="Y">orphan</thing>'
      );
      const span = screen.getByText("orphan");
      fireEvent.mouseEnter(span);
      fireEvent.mouseLeave(span);
      expect(onCommandPreview).toHaveBeenNthCalledWith(1, "look orphan");
      expect(onCommandPreview).toHaveBeenNthCalledWith(2, null);
    });

    it("tints a <player color='amber'> span with the palette color (boosted occupant) while keeping it clickable", () => {
      const { container, onCommandClick } = renderRenderer(
        '<player color="amber">Alice</player>'
      );
      const span = screen.getByText("Alice");
      // amber → tokens.palette.amber → var(--sx-tint-amber).
      // ⚠ jsdom does NOT substitute var(): getComputedStyle returns the
      // unresolved reference string, not a resolved rgb() triple. That
      // is a jsdom limitation, not a bug here — a real browser resolves
      // it, and e2e/tests/theme.spec.ts asserts the resolved value.
      expect(window.getComputedStyle(span).color).toBe(
        "var(--sx-tint-amber)",
      );
      // Click behavior preserved — falls back to `look <label>` with no
      // registry hit.
      fireEvent.click(span);
      expect(onCommandClick).toHaveBeenCalledWith("look Alice");
      expect(container.querySelector("span")).not.toBeNull();
    });

    it("renders a <highlight color='rose'> span tinted by the palette (forward-compat)", () => {
      const { onCommandPreview } = renderRenderer(
        '<highlight color="rose">danger</highlight>'
      );
      const span = screen.getByText("danger");
      // rose → tokens.palette.rose → var(--sx-tint-rose). See the
      // jsdom note on the amber case above.
      expect(window.getComputedStyle(span).color).toBe(
        "var(--sx-tint-rose)",
      );
      // Not clickable — a styling wrapper only.
      expect(onCommandPreview).not.toHaveBeenCalled();
    });

    it("reads the registry as a snapshot — upserts after render do not auto-rerender, but reads at click time use the latest snapshot when the parent re-renders", () => {
      // First render: no registry hit, label fallback.
      const { onCommandClick, rerender } = renderRenderer(
        '<thing stuff-id="X">a brass thermometer</thing>'
      );
      fireEvent.click(screen.getByText("a brass thermometer"));
      expect(onCommandClick).toHaveBeenLastCalledWith(
        "look a brass thermometer"
      );

      // Registry upsert happens externally — renderer doesn't auto-update.
      useStore.getState().upsertStuffMetadata([
        { stuffId: "X", displayName: "a brass thermometer", primaryKeyword: "thermometer" },
      ]);

      // Parent re-renders (passes same text) → renderer re-reads snapshot.
      rerender(
        <MmlRenderer
          text={'<thing stuff-id="X">a brass thermometer</thing>'}
          onCommandClick={onCommandClick}
          onCommandPreview={vi.fn()}
        />
      );
      fireEvent.click(screen.getByText("a brass thermometer"));
      expect(onCommandClick).toHaveBeenLastCalledWith("look thermometer");
    });
  });
});

describe("⭐ the quote hint is a tappable suggestion (controller-liquidity D3)", () => {
  it("a mudcmd link carrying a quoted name runs the quoted line on tap", () => {
    const line = 'buy "dog loaf"';
    const { onCommandClick, onCommandPreview } = renderRenderer(
      `Too many words — quote a name with a space in it: <link href="mudcmd:${encodeURIComponent(line)}">buy &quot;dog loaf&quot;</link>`
    );
    const hint = screen.getByText(line);
    fireEvent.mouseEnter(hint);
    expect(onCommandPreview).toHaveBeenCalledWith(line);
    fireEvent.click(hint);
    expect(onCommandClick).toHaveBeenCalledWith(line);
  });
});

describe("⚠⚠ the dye colour vocabulary resolves — no silent grey", () => {
  /*
   * `paletteFor` falls through to `neutral` for a token it does not
   * know, and says nothing. So a colour word the server can emit but
   * the client has never heard of renders GREY, and the only symptom
   * is that a whole textile economy looks drab — which reads as a
   * design choice, not a bug. `DYE_COLOR_TAGS` is shared so both ends
   * can be checked against it; this is the client end.
   */
  it("every dye word maps to a real theme tint", () => {
    for (const tag of DYE_COLOR_TAGS) {
      const resolved = COLOR_ALIASES[tag] ?? tag;
      expect(
        tokens.palette[resolved],
        `'${tag}' → '${resolved}' is not a palette token; it would render neutral`,
      ).toBeDefined();
    }
  });

  it("⭐ many-to-one is fine, but the map must not be EMPTY of hue", () => {
    /*
     * The collapse onto eight tints is deliberate — the prose already
     * said "a deep green" and the tint is emphasis. What would be
     * wrong is every word landing on `neutral`, which is what an
     * un-extended map produced and what this really guards.
     */
    const hues = new Set(
      DYE_COLOR_TAGS.map((t) => COLOR_ALIASES[t] ?? t).filter(
        (t) => t !== "neutral",
      ),
    );
    expect(hues.size).toBeGreaterThanOrEqual(5);
  });
});

describe("⭐ a wiki article's picture renders (species walk station 15)", () => {
  it("<image key> is an <img> from the media bucket", () => {
    const { container } = render(
      <MmlRenderer text={'<h1>Troll</h1><image key="species/trollius.png"/>'} onCommandClick={() => {}} onCommandPreview={() => {}} />,
    );
    const img = container.querySelector("img");
    expect(img).not.toBeNull();
    expect(img!.getAttribute("src")).toMatch(/species\/trollius\.png$/);
  });

  it("a key that leaves the bucket is not fetched", () => {
    const { container } = render(
      <MmlRenderer text={'<image key="https://evil.example/x.png"/>'} onCommandClick={() => {}} onCommandPreview={() => {}} />,
    );
    expect(container.querySelector("img")).toBeNull();
  });
});

describe("MmlRenderer — references only open (forums D6)", () => {
  it("a wiki ref sends the fixed open verb for its target", () => {
    const { onCommandClick } = renderRenderer('see <ref kind="wiki" to="main:votes-act">Votes Act</ref>');
    fireEvent.click(screen.getByText("Votes Act"));
    expect(onCommandClick).toHaveBeenCalledWith("wiki read main:votes-act");
  });

  it("a law and a board open their subject's board; help opens help", () => {
    const { onCommandClick } = renderRenderer(
      '<ref kind="law" to="/compact/legislature/floor/votes-act">Votes Act</ref> ' +
        '<ref kind="board" to="/forum/tavern-talk">Tavern</ref> <ref kind="help" to="command.chat">chat</ref>',
    );
    fireEvent.click(screen.getByText("Votes Act"));
    fireEvent.click(screen.getByText("Tavern"));
    fireEvent.click(screen.getByText("chat"));
    expect(onCommandClick.mock.calls.map((c) => c[0])).toEqual([
      "forum read /compact/legislature/floor/votes-act",
      "forum read /forum/tavern-talk",
      "help command.chat",
    ]);
  });

  it("a bill opens `bill <n>`; a thread and a post open `forum read <id>` (owner, after W2)", () => {
    const id = "0123456789abcdef01234567";
    const { onCommandClick } = renderRenderer(
      `<ref kind="bill" to="12">Votes Act amendment</ref> <ref kind="thread" to="${id}">Sundays?</ref> ` +
        `<ref kind="post" to="${id}">Yes — Dave</ref>`,
    );
    fireEvent.click(screen.getByText("Votes Act amendment"));
    fireEvent.click(screen.getByText("Sundays?"));
    fireEvent.click(screen.getByText("Yes — Dave"));
    expect(onCommandClick.mock.calls.map((c) => c[0])).toEqual(["bill 12", `forum read ${id}`, `forum read ${id}`]);
  });

  it("a target that is not one word, or an unknown kind, is inert — nothing a click could smuggle", () => {
    const { onCommandClick } = renderRenderer(
      '<ref kind="wiki" to="x; give all to bo">evil</ref> <ref kind="mudcmd" to="look">odd</ref>',
    );
    fireEvent.click(screen.getByText("evil"));
    fireEvent.click(screen.getByText("odd"));
    expect(onCommandClick).not.toHaveBeenCalled();
  });

  it("⭐ a target that starts with `-`, or is a subcommand of a verb that reads its bare word, is inert (the /finalize audit)", () => {
    const { onCommandClick } = renderRenderer(
      '<ref kind="wiki" to="--delete">a</ref> <ref kind="board" to="-x">b</ref> ' +
        '<ref kind="help" to="search">c</ref> <ref kind="bill" to="Sign">d</ref> <ref kind="wiki" to="history">e</ref>',
    );
    for (const word of ["a", "b", "c", "d"]) fireEvent.click(screen.getByText(word));
    expect(onCommandClick).not.toHaveBeenCalled();
    // A wiki page named like a subcommand opens as a page: the open verb names its read.
    fireEvent.click(screen.getByText("e"));
    expect(onCommandClick).toHaveBeenCalledWith("wiki read history");
  });

  it("a web ref is an anchor to a new tab, shown with its domain, and sends no command", () => {
    const { onCommandClick } = renderRenderer('source <ref kind="web" to="https://www.example.com/a">https://www.example.com/a</ref>');
    const a = screen.getByText("https://www.example.com/a").closest("a")!;
    expect(a.getAttribute("href")).toBe("https://www.example.com/a");
    expect(a.getAttribute("target")).toBe("_blank");
    expect(a.getAttribute("rel")).toContain("noopener");
    expect(screen.getByText("(example.com)")).toBeDefined();
    fireEvent.click(a);
    expect(onCommandClick).not.toHaveBeenCalled();
  });

  it("a web ref with any other scheme is inert", () => {
    renderRenderer('<ref kind="web" to="javascript:alert(1)">click</ref>');
    expect(screen.getByText("click").closest("a")).toBeNull();
  });
});

describe("⭐ a stamped mention names a PERSON (forums W3)", () => {
  const ME = "/platform/agent/Avatar/me";
  beforeEach(() => useStore.setState({ selfIdentityPath: ME }));

  it("lights as your own name when `who` is your identity path, and not otherwise", () => {
    render(
      <MmlRenderer
        text={`<mention who="${ME}">@Me</mention> and <mention who="/platform/agent/Avatar/other">@Other</mention>`}
        onCommandClick={() => undefined}
        onCommandPreview={() => undefined}
      />,
    );
    const mine = screen.getByText("@Me");
    const theirs = screen.getByText("@Other");
    expect(getComputedStyle(mine).fontWeight).toBe("600");
    expect(getComputedStyle(theirs).fontWeight).toBe("400");
  });

  // G5 (owner, after W3): a player's mention opens their public card — `score @<id>`.
  it("opens the person's card: `score @<id>`", () => {
    const onCommandClick = vi.fn();
    render(
      <MmlRenderer text={`<mention who="${ME}">@Me</mention>`} onCommandClick={onCommandClick} onCommandPreview={() => undefined} />,
    );
    fireEvent.click(screen.getByText("@Me"));
    expect(onCommandClick).toHaveBeenCalledWith("score @me");
  });

  it("a mention of anyone but a player runs no command", () => {
    const onCommandClick = vi.fn();
    render(
      <MmlRenderer text={`<mention who="/test/npc/dave">@Dave</mention>`} onCommandClick={onCommandClick} onCommandPreview={() => undefined} />,
    );
    fireEvent.click(screen.getByText("@Dave"));
    expect(onCommandClick).not.toHaveBeenCalled();
  });

  it("a pinned line's <msg> carries the pin mark (forums D19)", () => {
    render(<MmlRenderer text={`<msg pinned="true">hello</msg>`} onCommandClick={() => undefined} onCommandPreview={() => undefined} />);
    expect(screen.getByText(/📌/)).toBeTruthy();
  });
});

// ⭐ Owner (cms W4): an https link in a wiki page is LIVE — a real anchor
// opening a new tab, marked ↗. Every other non-mud scheme stays inert text.
describe("MmlRenderer — web links", () => {
  it("an https link is an anchor that opens a new tab, marked ↗", () => {
    const { container, onCommandClick } = renderRenderer(
      '<link href="https://docs.example/ContainerMixin">the reference</link>'
    );
    const a = container.querySelector("a")!;
    expect(a.getAttribute("href")).toBe("https://docs.example/ContainerMixin");
    expect(a.getAttribute("target")).toBe("_blank");
    expect(a.getAttribute("rel")).toBe("noopener noreferrer");
    expect(a.textContent).toBe("the reference ↗");
    expect(a.hasAttribute("title")).toBe(false);
    fireEvent.click(a);
    expect(onCommandClick).not.toHaveBeenCalled();
  });

  it("a label already ending in ↗ is not marked twice", () => {
    const { container } = renderRenderer(
      '<link href="https://docs.example/x">Full reference ↗</link>'
    );
    expect(container.querySelector("a")!.textContent).toBe("Full reference ↗");
  });

  it.each([
    ["http://docs.example/x"],
    ["javascript:alert(1)"],
    ["data:text/html,hi"],
    ["ftp://docs.example/x"],
  ])("%s stays inert text", (href) => {
    const { container, onCommandClick } = renderRenderer(
      `<link href="${href}">not live</link>`
    );
    expect(container.querySelector("a")).toBeNull();
    fireEvent.click(screen.getByText("not live"));
    expect(onCommandClick).not.toHaveBeenCalled();
  });
});

describe("<when> — a real instant re-worded in the reader's zone (front-page D4)", () => {
  const at = Date.UTC(2027, 0, 13, 2, 0); // Tue 2027-01-12 18:00 PST

  it("renders a <time> with the instant, in the reader's own zone and the tag's form", () => {
    const { container } = renderRenderer(`until <when at="${at}" form="civic">Tue Jan 12, 6:00 PM</when>.`);
    const time = container.querySelector("time");
    expect(time).not.toBeNull();
    expect(time!.getAttribute("datetime")).toBe(new Date(at).toISOString());
    expect(time!.textContent).toBe(formatWhen(at, "civic"));
  });

  it("an entry renders the calendar's form", () => {
    const { container } = renderRenderer(`<when at="${at}" form="entry">Tue 2027-01-12 18:00 America/Los_Angeles</when>`);
    expect(container.querySelector("time")!.textContent).toBe(formatWhen(at, "entry"));
  });

  it("a bad instant keeps the server's words", () => {
    const { container } = renderRenderer(`<when at="soon" form="civic">Tue Jan 12, 6:00 PM</when>`);
    expect(container.querySelector("time")).toBeNull();
    expect(container.textContent).toBe("Tue Jan 12, 6:00 PM");
  });
});

describe("a spoiler its author named (religion W7)", () => {
  const PAGE =
    '<spoiler level="1" label="how it can end">You keep it.</spoiler><spoiler level="1" label="where it is told">Judges 7</spoiler><spoiler level="1">a bar</spoiler>';

  it("shut, it is its label and nothing else; a click opens that one alone", () => {
    act(() => useStore.setState({ clientState: {} }));
    const { container } = renderRenderer(PAGE);
    expect(container.textContent).not.toContain("You keep it.");
    fireEvent.click(screen.getByRole("button", { name: /Spoiler: how it can end/ }));
    expect(container.textContent).toContain("You keep it.");
    expect(container.textContent).not.toContain("Judges 7");
    expect(screen.getByRole("button", { name: /Spoiler: where it is told/ })).toBeDefined();
    // One with no name is the covered bar it was.
    expect(container.querySelector('span[data-open="false"]')?.textContent).toBe("a bar");
  });

  it("open from the start for a reader who asked for them", () => {
    act(() => useStore.setState({ clientState: { "spoiler.appetite": 1 } as never }));
    const { container } = renderRenderer(PAGE);
    expect(container.textContent).toContain("You keep it.Judges 7");
    expect(screen.queryByRole("button")).toBeNull();
    act(() => useStore.setState({ clientState: {} }));
  });

  it("⛔ a link under the cover cannot be seen or clicked", () => {
    act(() => useStore.setState({ clientState: {} }));
    const { container } = renderRenderer('<spoiler level="1">it tells <link href="mudcmd:wiki main:the-promise">The Promise</link></spoiler>');
    const cover = container.querySelector('[data-open="false"]')!;
    const link = cover.querySelector("*")!;
    expect(link.textContent).toBe("The Promise");
    expect(getComputedStyle(link).color).toMatch(/transparent|rgba\(0, 0, 0, 0\)/);
    expect(getComputedStyle(link).pointerEvents).toBe("none");
    fireEvent.click(cover);
    expect(getComputedStyle(container.querySelector('[data-open="true"] *')!).pointerEvents).not.toBe("none");
  });

  it("in an article a fold of paragraphs is a block, and opens as paragraphs", () => {
    act(() => useStore.setState({ clientState: {} }));
    const { container } = render(
      <MmlRenderer article onCommandClick={vi.fn()} onCommandPreview={vi.fn()} text={'Before.\n\n<spoiler level="1">\n\nOne.\n\nTwo.\n\n</spoiler>\n\nAfter, <spoiler level="1">a word</spoiler>.'} />,
    );
    const [block, inline] = Array.from(container.querySelectorAll("[data-spoiler-level]"));
    expect(block!.tagName).toBe("DIV");
    expect(Array.from(block!.querySelectorAll("p"), (p) => p.textContent)).toEqual(["One.", "Two."]);
    expect(inline!.tagName).toBe("SPAN");
    expect(inline!.closest("p")!.textContent).toBe("After, a word.");
  });
});
