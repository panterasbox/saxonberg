/**
 * ⭐ The CMS for every player (cms W2), at the component level: the search
 * box and its grouped results, a `cms <path>` target revealed and selected,
 * the reader's empty line, the `tree:path · read only` header, **Open as
 * card**, the content row's save notices, and the account menu's **CMS**
 * for a guest.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { CmsReadResult, CmsSearchResult, CmsTreeListing } from "@saxonberg/types";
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
vi.mock("../cmsClient", async (orig) => {
  const actual = await orig<typeof import("../cmsClient")>();
  return {
    ...actual,
    cmsClient: {
      ...actual.cmsClient,
      search: (q: string) => searchMock(q),
      listTree: (b: string, p: string) => listTreeMock(b, p),
      read: (b: string, p: string) => readMock(b, p),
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
});
afterEach(() => vi.restoreAllMocks());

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
