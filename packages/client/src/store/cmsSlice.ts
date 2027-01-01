/**
 * cmsSlice — the CMS editor's store slice (state + actions), composed
 * into the main {@link useStore} alongside the other slices.
 *
 * The CMS surface is REST-only (no WebSocket), so unlike `forumActions` /
 * `reactionActions` this slice owns its own async IO directly via
 * `cmsClient`: actions fetch + mutate store state in one place. The slice
 * shape: a CSRF token, the lazily-cached explorer
 * tree (`expanded` + `children`), the currently-open leaf (`open` +
 * `draft` + `dirty`), and the save lifecycle (`saving` + `error`).
 *
 * Node key is `${backend}:${path}` throughout — the canonical identifier
 * for a node across the two backends (there is no merged namespace).
 */

import type {
  CardPayload,
  CmsBackend,
  CmsDocumentKind,
  CmsNodeKind,
  CmsNodeRef,
  CmsSearchResult,
  CmsTreeEntry,
} from "@saxonberg/types";
import { CMS_ABSENT_VERSION } from "@saxonberg/types";
import { cmsClient, CmsClientError } from "../components/cms/cmsClient";

/** The one line a new text starts with, for its author to write over. */
const FIRST_LINE = "Write the first line here.";

/** How a new document of each kind starts; a kind not named here starts as an empty record. */
const FIRST_BODY: Readonly<Record<string, (name: string) => { draft: string; language: string }>> = {
  msh: () => ({ draft: "", language: "plaintext" }),
  text: (name) => ({ draft: JSON.stringify({ title: name, lines: [FIRST_LINE] }, null, 2), language: "json" }),
};

/** A name as the last part of a path: *Hester’s Café* → `hesters-cafe`. Empty when nothing of it will do. */
export function cmsLeafOf(name: string): string {
  return name
    .trim()
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** The currently-open leaf — the editor's subject. */
export interface CmsOpenLeaf {
  backend: CmsBackend;
  path: string;
  kind: CmsNodeKind;
  language: string;
  /** The persisted body as last read/saved — the dirty baseline. */
  body: string;
  /**
   * The version that body is (mcp D8) — sent with a save, and replaced by
   * the version the save reports. A save after somebody else's write is
   * refused `stale`, inline, and keeps this one: the author reads again.
   */
  version: string;
  /** May the reader write it (cms D4) — the **read only** chip when false. */
  writable: boolean;
  /** The command that opens it as its own card (cms D4b), when one does. */
  card?: string;
  /** A document's kind: picked when it is new, and never changed after. */
  documentKind?: CmsDocumentKind;
  /** Who holds title to a document's path, as the reader is told. */
  owner?: string;
  templateMeta?: {
    class: string;
    extends?: string;
    chain?: string[];
  };
}

/** The CMS slice's state + actions. */
export interface CmsSlice {
  cms: {
    /** CSRF token for writes; null until {@link CmsActions.cmsInit}. */
    csrf: string | null;
    /** Which folder nodes are expanded, keyed by `${backend}:${path}`. */
    expanded: Record<string, boolean>;
    /** Cached children per expanded folder, keyed by `${backend}:${path}`. */
    children: Record<string, CmsTreeEntry[]>;
    /** The listed document folders the reader may save in, by the same key. */
    writable: Record<string, boolean>;
    /** The open leaf, or null when nothing is open. */
    open: CmsOpenLeaf | null;
    /** The editor's live draft (diverges from `open.body` while editing). */
    draft: string;
    /** True when `draft !== open.body`. */
    dirty: boolean;
    /** True while a save is in flight. */
    saving: boolean;
    /** Last inline error (load or save), or null. */
    error: string | null;
    /** Last go-live note from a successful save (`saved`, `saved · reloaded`). */
    notice: string | null;
    /** The node the explorer has selected (a `cms <path>` target, a result clicked). */
    selected: CmsNodeRef | null;
    /** The search box's text. */
    query: string;
    /** The answer to the last search sent, or null when none is shown. */
    results: CmsSearchResult | null;
    /** The kinds of document a person may make, or null until they are asked for. */
    kinds: CmsDocumentKind[] | null;
  };

  /** Fetch the CSRF token (idempotent; call on entering the surface). */
  cmsInit: () => Promise<void>;
  /** Toggle a folder; lazy-loads + caches children on first expand. */
  cmsExpand: (backend: CmsBackend, path: string) => Promise<void>;
  /** Open a leaf: REST read → set `open` + reset `draft`/`dirty`. */
  cmsOpen: (backend: CmsBackend, path: string) => Promise<void>;
  /** Update the editor draft; recomputes `dirty` against `open.body`. */
  cmsEditDraft: (text: string) => void;
  /** Persist the draft via REST write; surfaces go-live note or error. */
  cmsSave: () => Promise<void>;
  /** Learn the kinds of document a person may make (the new-document form's picker). */
  cmsLoadKinds: () => Promise<void>;
  /**
   * Open a new document called `name`, of `kind`, in `folder` — that folder and
   * no other: a draft, which nobody has until it is saved. False when there is
   * something there already, or the folder would not answer.
   */
  cmsNewDocument: (folder: string, name: string, kind: CmsDocumentKind) => Promise<boolean>;
  /** Clear the inline error banner. */
  cmsCloseError: () => void;
  /** Expand every folder on the way to a node and select it. False when one would not list. */
  cmsShow: (backend: CmsBackend, path: string) => Promise<boolean>;
  /** Show a node in the tree, and open it (a leaf) or expand it (a folder). */
  cmsReveal: (backend: CmsBackend, path: string) => Promise<void>;
  /** Set the search box; a non-empty query is searched, an empty one clears the results. */
  cmsSearch: (query: string) => Promise<void>;
  /** Apply where the `cms` card was opened (a `cmsTarget` payload). */
  cmsApplyTarget: (target: Extract<CardPayload, { kind: "cmsTarget" }>) => Promise<void>;
}

/** Compose the node key from a backend + path. */
export function cmsNodeKey(backend: CmsBackend, path: string): string {
  return `${backend}:${path}`;
}

function errMessage(e: unknown): string {
  if (e instanceof CmsClientError) return e.message;
  if (e instanceof Error) return e.message;
  return "unexpected error";
}

/**
 * Slice creator in the zustand `(set, get)` shape. Merged into the main
 * store's object literal so its state + actions sit on the same flat
 * `StoreState` the rest of the app reads.
 */
export const createCmsSlice = (
  set: (
    partial: Partial<CmsSlice> | ((state: CmsSlice) => Partial<CmsSlice>),
  ) => void,
  get: () => CmsSlice,
): CmsSlice => ({
  cms: {
    csrf: null,
    expanded: {},
    children: {},
    writable: {},
    open: null,
    draft: "",
    dirty: false,
    saving: false,
    error: null,
    notice: null,
    selected: null,
    query: "",
    results: null,
    kinds: null,
  },

  cmsInit: async () => {
    if (get().cms.csrf) return;
    try {
      const token = await cmsClient.getCsrf();
      set((s) => ({ cms: { ...s.cms, csrf: token } }));
    } catch (e) {
      set((s) => ({ cms: { ...s.cms, error: errMessage(e) } }));
    }
  },

  cmsExpand: async (backend, path) => {
    const key = cmsNodeKey(backend, path);
    const { expanded, children } = get().cms;
    // Collapse if already expanded — pure toggle, keep the cache warm.
    if (expanded[key]) {
      set((s) => ({
        cms: { ...s.cms, expanded: { ...s.cms.expanded, [key]: false } },
      }));
      return;
    }
    // Expand. Use the cache if present; otherwise fetch + cache.
    if (children[key]) {
      set((s) => ({
        cms: { ...s.cms, expanded: { ...s.cms.expanded, [key]: true } },
      }));
      return;
    }
    try {
      const listing = await cmsClient.listTree(backend, path);
      set((s) => ({
        cms: {
          ...s.cms,
          expanded: { ...s.cms.expanded, [key]: true },
          children: { ...s.cms.children, [key]: listing.entries },
          writable: { ...s.cms.writable, [key]: listing.writable === true },
        },
      }));
    } catch (e) {
      set((s) => ({ cms: { ...s.cms, error: errMessage(e) } }));
    }
  },

  cmsOpen: async (backend, path) => {
    try {
      const result = await cmsClient.read(backend, path);
      set((s) => ({
        cms: {
          ...s.cms,
          open: {
            backend: result.backend,
            path: result.path,
            kind: result.kind,
            language: result.language,
            body: result.body,
            version: result.version,
            writable: result.writable,
            ...(result.card !== undefined ? { card: result.card } : {}),
            ...(result.documentKind !== undefined ? { documentKind: result.documentKind } : {}),
            ...(result.owner !== undefined ? { owner: result.owner } : {}),
            ...(result.templateMeta
              ? { templateMeta: result.templateMeta }
              : {}),
          },
          draft: result.body,
          dirty: false,
          error: null,
          notice: null,
        },
      }));
    } catch (e) {
      set((s) => ({ cms: { ...s.cms, error: errMessage(e) } }));
    }
  },

  cmsEditDraft: (text) =>
    set((s) => {
      if (!s.cms.open) return {};
      const dirty = text !== s.cms.open.body;
      if (s.cms.draft === text && s.cms.dirty === dirty) return {};
      return { cms: { ...s.cms, draft: text, dirty } };
    }),

  cmsSave: async () => {
    const { open, draft, csrf, dirty } = get().cms;
    if (!open || !dirty) return;
    if (!csrf) {
      set((s) => ({
        cms: { ...s.cms, error: "no CSRF token; reload the surface" },
      }));
      return;
    }
    set((s) => ({
      cms: { ...s.cms, saving: true, error: null, notice: null },
    }));
    try {
      const result = await cmsClient.write(
        open.backend,
        open.path,
        draft,
        open.version,
        csrf,
        // ⭐ Only a new document says what it is; a stored one keeps its kind.
        open.version === CMS_ABSENT_VERSION ? open.documentKind?.name : undefined,
      );
      // ⭐ A content row says `saved`, or `saved · reloaded` when live
      // things took it — `reloaded` alone decides (cms requirements).
      const notice =
        open.backend === "content"
          ? result.reloaded
            ? "saved · reloaded"
            : "saved"
          : result.reloaded
            ? result.reloadDetail
              ? `saved · ${result.reloadDetail}`
              : "saved · reloaded"
            : result.reloadDetail
              ? `saved (not live: ${result.reloadDetail})`
              : "saved";
      set((s) => ({
        cms: {
          ...s.cms,
          saving: false,
          // Adopt the draft as the new persisted baseline, and the version
          // it now is → no longer dirty, and the next save names it.
          open: s.cms.open
            ? { ...s.cms.open, body: draft, version: result.version }
            : null,
          dirty: false,
          notice,
        },
      }));
      if (open.version === CMS_ABSENT_VERSION) {
        // It is in the tree now: list again every folder on the way to it.
        const { [cmsNodeKey(open.backend, "/")]: _root, ...rest } = get().cms.children;
        const kept = Object.fromEntries(
          Object.entries(rest).filter(([key]) => !`${open.backend}:${open.path}`.startsWith(`${key}/`)),
        );
        set((s) => ({ cms: { ...s.cms, children: kept } }));
        await get().cmsShow(open.backend, open.path);
      }
    } catch (e) {
      set((s) => ({ cms: { ...s.cms, saving: false, error: errMessage(e) } }));
    }
  },

  cmsLoadKinds: async () => {
    if (get().cms.kinds !== null) return;
    try {
      const kinds = await cmsClient.documentKinds();
      set((s) => ({ cms: { ...s.cms, kinds } }));
    } catch (e) {
      set((s) => ({ cms: { ...s.cms, error: errMessage(e) } }));
    }
  },

  cmsNewDocument: async (folder, name, kind) => {
    const path = `${folder.trim().replace(/\/+$/, "")}/${cmsLeafOf(name)}`;
    let owner: string | undefined;
    try {
      const there = await cmsClient.stat("document", path);
      if (there.exists) {
        set((s) => ({ cms: { ...s.cms, error: `There is already something at ${path}.` } }));
        return false;
      }
      owner = there.owner;
    } catch (e) {
      set((s) => ({ cms: { ...s.cms, error: errMessage(e) } }));
      return false;
    }
    const { draft, language } = FIRST_BODY[kind.name]?.(name.trim()) ?? { draft: "{}", language: "json" };
    set((s) => ({
      cms: {
        ...s.cms,
        open: {
          backend: "document",
          path,
          kind: "leaf",
          language,
          body: "",
          version: CMS_ABSENT_VERSION,
          writable: true,
          documentKind: kind,
          ...(owner !== undefined ? { owner } : {}),
        },
        selected: null,
        draft,
        dirty: true,
        error: null,
        notice: "not saved yet",
      },
    }));
    return true;
  },

  cmsCloseError: () =>
    set((s) =>
      s.cms.error === null ? {} : { cms: { ...s.cms, error: null } },
    ),

  cmsShow: async (backend, path) => {
    // Every folder on the way: the root, then each prefix above `path`.
    const segments = path.split("/").filter((seg) => seg !== "");
    const folders = ["/"];
    for (let i = 1; i < segments.length; i++) {
      folders.push(`/${segments.slice(0, i).join("/")}`);
    }
    for (const folder of folders) {
      if (!(await expandFolder(set, get, backend, folder))) return false;
    }
    set((s) => ({ cms: { ...s.cms, selected: { backend, path } } }));
    return true;
  },

  cmsReveal: async (backend, path) => {
    if (!(await get().cmsShow(backend, path))) return;
    if (path === "/") return;
    const parent = path.slice(0, path.lastIndexOf("/")) || "/";
    const entry = get().cms.children[cmsNodeKey(backend, parent)]?.find(
      (e) => e.path === path,
    );
    if (entry?.kind === "folder") {
      await expandFolder(set, get, backend, path);
      if (entry.version === undefined) return;
    }
    await get().cmsOpen(backend, path);
  },

  cmsSearch: async (query) => {
    set((s) => ({ cms: { ...s.cms, query } }));
    // ⭐ An empty query answers nothing and sends no request (cms D2).
    if (query.trim() === "") {
      set((s) => ({ cms: { ...s.cms, results: null } }));
      return;
    }
    try {
      const results = await cmsClient.search(query);
      // A slower answer to an older query never replaces a newer one.
      if (get().cms.query !== query) return;
      set((s) => ({ cms: { ...s.cms, results } }));
    } catch (e) {
      set((s) => ({ cms: { ...s.cms, error: errMessage(e) } }));
    }
  },

  cmsApplyTarget: async (target) => {
    if (target.open) {
      await get().cmsReveal(target.open.backend, target.open.path);
    } else if (target.search !== undefined) {
      await get().cmsSearch(target.search);
    }
  },
});

/**
 * Expand one folder WITHOUT toggling (a reveal never collapses what it
 * walks through): load and cache its children on first sight. False when
 * the listing was refused (the error is shown).
 */
async function expandFolder(
  set: (
    partial: Partial<CmsSlice> | ((state: CmsSlice) => Partial<CmsSlice>),
  ) => void,
  get: () => CmsSlice,
  backend: CmsBackend,
  path: string,
): Promise<boolean> {
  const key = cmsNodeKey(backend, path);
  if (get().cms.children[key]) {
    set((s) => ({
      cms: { ...s.cms, expanded: { ...s.cms.expanded, [key]: true } },
    }));
    return true;
  }
  try {
    const listing = await cmsClient.listTree(backend, path);
    set((s) => ({
      cms: {
        ...s.cms,
        expanded: { ...s.cms.expanded, [key]: true },
        children: { ...s.cms.children, [key]: listing.entries },
        writable: { ...s.cms.writable, [key]: listing.writable === true },
      },
    }));
    return true;
  } catch (e) {
    set((s) => ({ cms: { ...s.cms, error: errMessage(e) } }));
    return false;
  }
}
