/**
 * ⭐ The CMS for every player (cms W2), at the component level: the search
 * box and its grouped results, a `cms <path>` target revealed and selected,
 * the reader's empty line, the `tree:path · read only` header, **Open as
 * card**, the content row's save notices, and the account menu's **CMS**
 * for a guest.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { CmsReadResult, CmsSearchResult, CmsStatResult, CmsTreeListing } from "@saxonberg/types";
import { useStore } from "../../../store/index";
import { CmsExplorer } from "../CmsExplorer";
import { CmsEditor } from "../CmsEditor";
import { AccountMenu } from "../../frame/AccountMenu";
import { websocketClient } from "../../../services/websocket";

vi.mock("../MonacoLazy", () => ({
  MonacoLazy: (props: { value: string }) => <div data-testid="monaco-stub">{props.value}</div>,
}));

const searchMock = vi.fn<(q: string) => Promise<CmsSearchResult>>();
const listTreeMock = vi.fn<(b: string, p: string) => Promise<CmsTreeListing>>();
const readMock = vi.fn<(b: string, p: string) => Promise<CmsReadResult>>();
const writeMock = vi.fn();
const statMock = vi.fn<(b: string, p: string) => Promise<CmsStatResult>>();
vi.mock("../cmsClient", async (orig) => {
  const actual = await orig<typeof import("../cmsClient")>();
  return {
    ...actual,
    cmsClient: {
      ...actual.cmsClient,
      search: (q: string) => searchMock(q),
      listTree: (b: string, p: string) => listTreeMock(b, p),
      read: (b: string, p: string) => readMock(b, p),
      stat: (b: string, p: string) => statMock(b, p),
      write: (...a: unknown[]) => writeMock(...a),
    },
  };
});

const initialCms = useStore.getState().cms;

function readOf(over: Partial<CmsReadResult>): CmsReadResult {
  return { backend: "source", path: "/lib/fire/Hob.ts", kind: "leaf", body: "x", language: "typescript", version: "v1", writable: true, ...over };
}

beforeEach(() => {
  useStore.setState({ cms: { ...initialCms, csrf: "csrf" } });
  searchMock.mockReset();
  listTreeMock.mockReset();
  readMock.mockReset();
  writeMock.mockReset();
  statMock.mockReset();
});
afterEach(() => vi.restoreAllMocks());

describe("⭐ a new text", () => {
  const HOME = "/home/p-ana";
  /** The document tree as a person with an empty home finds it; what is saved joins it. */
  function tree(saved: string[]): void {
    listTreeMock.mockImplementation(async (backend, path) => {
      const under = path === "/" ? "/" : `${path}/`;
      const paths = [HOME, "/studio/notes", ...saved].filter((p) => p.startsWith(under));
      const names = [...new Set(paths.map((p) => p.slice(under.length).split("/")[0]!))];
      return {
        backend: backend as "document", path, writable: path.startsWith(HOME),
        entries: names.map((name) => ({ backend: backend as "document", path: `${under}${name}`, name, kind: saved.includes(`${under}${name}`) ? "leaf" : "folder" })),
      };
    });
  }
  const open = async (path: string): Promise<void> => {
    fireEvent.click(await screen.findByTestId(`cms-node-document:${path}`));
    await act(async () => undefined);
  };

  it("in a folder they may save in, and no other: a name opens its head, and saving it files it with the texts", async () => {
    const saved: string[] = [];
    tree(saved);
    statMock.mockResolvedValue({ backend: "document", path: "", exists: false, version: "new" });
    writeMock.mockImplementation(async (_b: string, path: string) => {
      saved.push(path);
      return { backend: "document", path, version: "v2", reloaded: false };
    });
    render(<><CmsExplorer /><CmsEditor /></>);
    await open("/");
    for (const path of ["/home", "/studio"]) {
      await open(path);
      expect(screen.queryByText("New text")).toBeNull();
    }
    await open(HOME);
    fireEvent.click(screen.getByText("New text"));
    const field = screen.getByLabelText("What is it called?");
    fireEvent.change(field, { target: { value: "Hester’s Café, in Winter" } });
    fireEvent.submit(field);
    const path = `${HOME}/texts/hesters-cafe-in-winter`;
    await waitFor(() => expect(screen.getByTestId("cms-editor-path").textContent).toBe(`documents:${path}`));
    expect(JSON.parse(screen.getByTestId("monaco-stub").textContent!)).toEqual({ title: "Hester’s Café, in Winter", lines: ["Write the first line here."] });
    // Nobody has it until it is saved.
    expect(writeMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Save"));
    await waitFor(() => expect(screen.getByTestId(`cms-node-document:${path}`)).toBeTruthy());
    expect(screen.getByText("saved")).toBeTruthy();
    expect(writeMock.mock.calls[0]!.slice(0, 2)).toEqual(["document", path]);
    expect(writeMock.mock.calls[0]![3]).toBe("new");
    // In the texts folder itself it is filed there, and inside a text there is none to start.
    expect(screen.getByTestId(`cms-new-text-${HOME}/texts`)).toBeTruthy();
  });

  it("a name already taken is refused, and the field stays", async () => {
    tree([]);
    statMock.mockResolvedValue({ backend: "document", path: "", exists: true, kind: "leaf", version: "v1" });
    render(<><CmsExplorer /><CmsEditor /></>);
    for (const path of ["/", "/home", HOME]) await open(path);
    fireEvent.click(screen.getByText("New text"));
    fireEvent.change(screen.getByLabelText("What is it called?"), { target: { value: "Notes" } });
    fireEvent.submit(screen.getByLabelText("What is it called?"));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain(`There is already something at ${HOME}/texts/notes.`));
    expect(screen.getByLabelText("What is it called?")).toBeTruthy();
    fireEvent.keyDown(screen.getByLabelText("What is it called?"), { key: "Escape" });
    expect(screen.getByText("New text")).toBeTruthy();
  });
});

describe("⭐ a text with parts", () => {
  const JERUEL = "/religion/jeruelism/texts/jeruel";
  beforeEach(() => {
    listTreeMock.mockImplementation(async (backend, path) => ({
      backend: backend as "document", path,
      entries: path === JERUEL
        ? [{ backend: "document" as const, path: `${JERUEL}/kings`, name: "kings", kind: "folder" as const }]
        : [{ backend: "document" as const, path: `${path === "/" ? "" : path}/${JERUEL.split("/")[path === "/" ? 1 : path.split("/").length]}`, name: "next", kind: "folder" as const, ...(path === "/religion/jeruelism/texts" ? { version: "v7" } : {}) }],
    }));
    readMock.mockImplementation(async (_b, path) => readOf({ backend: "document", path, language: "json", body: "{}", version: "v7" }));
  });

  it("unfolds and opens its head; folding it again, or a folder that is only one, opens nothing", async () => {
    render(<CmsExplorer />);
    const row = (path: string) => screen.findByTestId(`cms-node-document:${path}`);
    for (const path of ["/", "/religion", "/religion/jeruelism", "/religion/jeruelism/texts"]) fireEvent.click(await row(path));
    await row(JERUEL);
    expect(readMock).not.toHaveBeenCalled();
    fireEvent.click(await row(JERUEL));
    expect(await row(`${JERUEL}/kings`)).toBeTruthy();
    expect(readMock.mock.calls).toEqual([["document", JERUEL]]);
    expect(useStore.getState().cms.open?.path).toBe(JERUEL);
    fireEvent.click(await row(JERUEL));
    expect(readMock).toHaveBeenCalledTimes(1);
  });

  it("`cms <path>` on it shows its parts and opens it", async () => {
    await act(() => useStore.getState().cmsReveal("document", JERUEL));
    expect(useStore.getState().cms.expanded[`document:${JERUEL}`]).toBe(true);
    expect(useStore.getState().cms.open?.path).toBe(JERUEL);
  });
});

describe("the search box", () => {
  it("carries the placeholder, groups results by tree and prints an empty tree as (none)", async () => {
    searchMock.mockResolvedValue({
      query: "lambret",
      content: ["/stuff/agent/species/lambret"],
      document: ["/wiki/main/lambret"],
      source: [],
    });
    render(<CmsExplorer />);
    const box = screen.getByPlaceholderText("Search names and paths…");
    fireEvent.change(box, { target: { value: "lambret" } });
    fireEvent.keyDown(box, { key: "Enter" });
    const results = await screen.findByTestId("cms-search-results");
    expect(searchMock).toHaveBeenCalledWith("lambret");
    expect(results.textContent).toBe(
      "content/stuff/agent/species/lambretdocuments/wiki/main/lambretsource(none)",
    );
  });

  it("says when nothing matches, and sends nothing for an empty query", async () => {
    searchMock.mockResolvedValue({ query: "lambert", content: [], document: [], source: [] });
    render(<CmsExplorer />);
    const box = screen.getByPlaceholderText("Search names and paths…");
    fireEvent.change(box, { target: { value: "lambert" } });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(await screen.findByText('Nothing named or pathed like "lambert".')).toBeTruthy();
    fireEvent.change(box, { target: { value: "" } });
    fireEvent.keyDown(box, { key: "Enter" });
    await waitFor(() => expect(screen.queryByTestId("cms-search-results")).toBeNull());
    expect(searchMock).toHaveBeenCalledTimes(1);
  });
});

describe("a cms <path> target", () => {
  it("expands every folder on the way and selects the node", async () => {
    listTreeMock.mockImplementation(async (backend, path) => ({
      backend: backend as "content",
      path,
      entries:
        path === "/"
          ? [{ backend: "content", path: "/trade", name: "trade", kind: "folder" }]
          : path === "/trade"
            ? [{ backend: "content", path: "/trade/glass", name: "glass", kind: "folder" }]
            : [],
    }));
    render(<CmsExplorer />);
    await act(async () => {
      await useStore.getState().cmsApplyTarget({ kind: "cmsTarget", open: { backend: "content", path: "/trade/glass" } });
    });
    const node = screen.getByTestId("cms-node-content:/trade/glass");
    expect(node.getAttribute("aria-current")).toBe("true");
    expect(listTreeMock.mock.calls.map((c) => c[1])).toEqual(["/", "/trade", "/trade/glass"]);
    expect(readMock).not.toHaveBeenCalled();
  });

  it("several trees: opens on a search for the path", async () => {
    searchMock.mockResolvedValue({ query: "/wiki", content: [], document: ["/wiki/main"], source: [] });
    await act(async () => {
      await useStore.getState().cmsApplyTarget({ kind: "cmsTarget", search: "/wiki" });
    });
    expect(useStore.getState().cms.query).toBe("/wiki");
    expect(useStore.getState().cms.results?.document).toEqual(["/wiki/main"]);
  });
});

describe("the reader", () => {
  it("says what to do when nothing is open", () => {
    render(<CmsEditor />);
    expect(screen.getByText("Select a leaf in the explorer to read it.")).toBeTruthy();
  });

  it("heads a leaf the reader may not write tree:path · read only, and offers no card it has none", async () => {
    readMock.mockResolvedValue(readOf({ writable: false }));
    await act(async () => useStore.getState().cmsOpen("source", "/lib/fire/Hob.ts"));
    render(<CmsEditor />);
    expect(screen.getByTestId("cms-editor-where").textContent).toBe("source:/lib/fire/Hob.ts · read only");
    expect(screen.queryByText("Open as card")).toBeNull();
  });

  it("a writable leaf has no chip; Open as card sends the read's command", async () => {
    const send = vi.spyOn(websocketClient, "sendCommand").mockImplementation(() => undefined);
    readMock.mockResolvedValue(readOf({ backend: "document", path: "/wiki/main/lambret", writable: true, card: "wiki lambret" }));
    await act(async () => useStore.getState().cmsOpen("document", "/wiki/main/lambret"));
    render(<CmsEditor />);
    expect(screen.getByTestId("cms-editor-where").textContent).toBe("documents:/wiki/main/lambret");
    fireEvent.click(screen.getByText("Open as card"));
    expect(send).toHaveBeenCalledWith("wiki lambret");
  });

  it("a content row saves as `saved`, or `saved · reloaded` when live things took it", async () => {
    readMock.mockResolvedValue(readOf({ backend: "content", path: "/stuff/x", language: "json", body: "{}" }));
    await act(async () => useStore.getState().cmsOpen("content", "/stuff/x"));
    writeMock.mockResolvedValue({ backend: "content", path: "/stuff/x", version: "v2", reloaded: false, reloadDetail: "re-hydrated 0 live instance(s)" });
    useStore.getState().cmsEditDraft('{"a":1}');
    await act(async () => useStore.getState().cmsSave());
    expect(useStore.getState().cms.notice).toBe("saved");
    writeMock.mockResolvedValue({ backend: "content", path: "/stuff/x", version: "v3", reloaded: true, reloadDetail: "re-hydrated 3 live instance(s)" });
    useStore.getState().cmsEditDraft('{"a":2}');
    await act(async () => useStore.getState().cmsSave());
    expect(useStore.getState().cms.notice).toBe("saved · reloaded");
  });
});

describe("the account menu", () => {
  it("shows CMS to a guest, and it sends the build arrangement", () => {
    const send = vi.spyOn(websocketClient, "sendCommand").mockImplementation(() => undefined);
    useStore.setState((s) => ({
      auth: { ...s.auth, isWizard: false, player: { ...(s.auth.player ?? {}), isGuest: true, name: "Guest" } as never },
    }));
    render(<AccountMenu />);
    fireEvent.click(screen.getByRole("button"));
    fireEvent.click(screen.getByText("CMS"));
    expect(send).toHaveBeenCalledWith("cockpit mode build");
  });
});
