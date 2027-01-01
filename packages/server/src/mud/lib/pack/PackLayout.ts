/**
 * ⭐ Where a pack's file sits says which tree it is in and what its address
 * is — and this is the one place that rule is written. The installer, the lint
 * family's reader and the tools all ask it, in both directions.
 *
 * ```
 * content/thing/back-bar.yaml                  a row       <root>/thing/back-bar
 * content.yaml                                 a row       <root>
 * documents/desserts/tart.recipe.yaml          a recipe    <root>/desserts/tart
 * source/thing/BackBar.ts                      code        <root>/thing/BackBar
 * elsewhere/stuff/content/thing/cup.yaml       a row       /stuff/thing/cup
 * elsewhere/home/content.yaml                  a row       /home
 * elsewhere/forum/documents.subject.yaml       a subject   /forum
 * ```
 *
 * The folder is the address and no folder's name means anything more. A
 * document's kind is the last part of its name, before `.yaml`, and is not part
 * of its address. `elsewhere/<first segment>/` holds what a pack still puts on
 * ground that is not its own; code never is.
 *
 * ⛔ Nothing is guessed and nothing is skipped: a file that is none of these
 * throws, saying what is wrong with it. Pure path arithmetic — it reads no file.
 */

/** The four folders a pack's own files sit in. */
export const PackTrees = {
  content: 'content',
  documents: 'documents',
  source: 'source',
  elsewhere: 'elsewhere',
} as const;

/**
 * The words a document's name may say beside the declared kinds: the kind that
 * declares kinds, and the two the installer files by a rule of their own.
 */
export const InstallerKinds = ['kind', 'settings', 'wiki'] as const;

/** The tree a file is in: the three the game has (`elsewhere/` holds two of them). */
export type PackTree = 'content' | 'documents' | 'source';

/** What a file is and where the game finds it. */
export interface PackPlace {
  tree: PackTree;
  /** The absolute address, no extension and no kind. */
  address: string;
  /** A document's kind; absent on a row or code. */
  kind?: string;
  /** Whether it sits under `elsewhere/`. */
  offGround: boolean;
}

/** Folders beside the trees that the game never reads. */
const BESIDE: ReadonlySet<string> = new Set(['readme', '__tests__', 'wire', 'node_modules', 'dist', 'coverage']);

/** The YAML files that lie beside the trees and have no address. */
const LOOSE: ReadonlySet<string> = new Set(['pack.yaml', 'quantity-tags.yaml']);

const OF_TREE: ReadonlySet<string> = new Set<string>([PackTrees.content, PackTrees.documents, PackTrees.source]);

export class PackLayout {
  /** @param root the pack's own ground, from `pack.yaml` (`/trade/hospitality`). */
  constructor(private readonly root: string) {
    if (!/^\/[^\s]*[^/\s]$/.test(root)) throw new Error(`a pack's root is an absolute path, not '${root}'`);
  }

  /** The pack's own ground. */
  getRoot(): string {
    return this.root;
  }

  /**
   * What the file at `rel` (pack-relative, `/`-separated) is. Null for a file
   * beside the trees (`pack.yaml`, `README.md`, `readme/`); throws for one in no tree, or in
   * the wrong one. `kinds` is every declared document kind's name.
   */
  read(rel: string, kinds: ReadonlySet<string>): PackPlace | null {
    const parts = rel.split('/');
    const top = parts[0]!;
    if (parts.length === 1) {
      const itself = this.atGround(top, this.root, kinds, false);
      if (itself === null && /\.ya?ml$/.test(top) && !LOOSE.has(top)) {
        throw new Error(`${rel} is in no tree. A row goes in content/, a document in documents/.`);
      }
      return itself;
    }
    if (OF_TREE.has(top)) return this.place(rel, top as PackTree, this.root, parts.slice(1), kinds, false);
    if (top !== PackTrees.elsewhere) {
      if (top.startsWith('.') || BESIDE.has(top)) return null;
      throw new Error(`'${top}/' is not one of content/, documents/, source/ or elsewhere/.`);
    }
    const [, ground, tree, ...rest] = parts;
    const on = `/${ground}`;
    const itself = rest.length === 0 && tree !== undefined ? this.atGround(tree, on, kinds, true) : null;
    if (itself) return this.offGround(rel, itself);
    if (tree === PackTrees.source) {
      throw new Error(`${PackTrees.elsewhere}/${ground}/source/ — a pack's code is on its own ground.`);
    }
    if (rest.length === 0 || (tree !== PackTrees.content && tree !== PackTrees.documents)) {
      throw new Error(`${rel} is in no tree. Under elsewhere/<ground>/ comes content/ or documents/.`);
    }
    return this.offGround(rel, this.place(rel, tree as PackTree, on, rest, kinds, true));
  }

  /**
   * Whether `rel` may be data a class reads beside itself
   * (`SourceTreeApi.readYamlResource`): it has no address. Not so a file whose
   * name says it is a document, nor one that turns out to be a row ({@link isRow}).
   */
  static mayBeCodesOwnData(rel: string, kinds: ReadonlySet<string>): boolean {
    if (!rel.startsWith(`${PackTrees.source}/`)) return false;
    const name = /^(?:.*\/)?(.+)\.(?:ya?ml|json)$/.exec(rel)?.[1];
    return name !== undefined && !kinds.has(name.slice(name.lastIndexOf('.') + 1));
  }

  /** Whether a parsed file is a row: it names a class, or the row it extends. */
  static isRow(doc: unknown): boolean {
    const row = doc as { class?: unknown; extends?: unknown } | null | undefined;
    return row?.class !== undefined || row?.extends !== undefined;
  }

  /** The pack-relative file that holds an address: the other direction of {@link read}. */
  fileOf(tree: PackTree, address: string, kind?: string): string {
    const end = tree === 'content' ? '.yaml' : tree === 'documents' ? `.${kind}.yaml` : '.ts';
    if (tree === 'documents' && kind === undefined) throw new Error(`a document's file says its kind: ${address}`);
    if (address === this.root && tree !== 'source') return `${tree}${end}`;
    if (address.startsWith(`${this.root}/`)) return `${tree}${address.slice(this.root.length)}${end}`;
    const [, ground, ...rest] = address.split('/');
    if (!ground) throw new Error(`'${address}' is not an absolute address`);
    if (tree === 'source') throw new Error(`${address}: a pack's code is on its own ground, ${this.root}.`);
    if (rest.length === 0) return `${PackTrees.elsewhere}/${ground}/${tree}${end}`;
    return `${PackTrees.elsewhere}/${ground}/${tree}/${rest.join('/')}${end}`;
  }

  /** What lies at the ground itself is filed beside its tree: `content.yaml`, `documents.<kind>.yaml`. */
  private atGround(name: string, ground: string, kinds: ReadonlySet<string>, offGround: boolean): PackPlace | null {
    if (name === `${PackTrees.content}.yaml`) return { tree: 'content', address: ground, offGround };
    const says = /^documents\.(.+)\.yaml$/.exec(name)?.[1];
    if (says === undefined) return null;
    if (!kinds.has(says)) throw new Error(`${name} says it is a '${says}', and no pack declares that kind.`);
    return { tree: 'documents', address: ground, kind: says, offGround };
  }

  private place(
    rel: string,
    tree: PackTree,
    ground: string,
    under: string[],
    kinds: ReadonlySet<string>,
    offGround: boolean,
  ): PackPlace {
    const name = under[under.length - 1]!;
    const at = (leaf: string): string => [ground, ...under.slice(0, -1), leaf].join('/');
    if (tree === 'source') {
      const code = /^(.+?)(?:\.d)?\.tsx?$/.exec(name);
      if (code) return { tree, address: at(code[1]!), offGround };
      const says = /\.([^.]+)\.yaml$/.exec(name)?.[1];
      if (says !== undefined && kinds.has(says)) throw new Error(`${rel} is a ${says} document. Documents go in documents/.`);
      throw new Error(`${rel} is not code. Rows go in content/.`);
    }
    if (!name.endsWith('.yaml')) {
      throw new Error(
        tree === 'content'
          ? `${rel} is not a row. Only .yaml files go in content/.`
          : `${rel} is not a document. Name it <name>.<kind>.yaml.`,
      );
    }
    const stem = name.slice(0, -'.yaml'.length);
    const dot = stem.lastIndexOf('.');
    const says = dot > 0 ? stem.slice(dot + 1) : null;
    if (tree === 'content') {
      if (says !== null && kinds.has(says)) {
        throw new Error(`${rel} is a ${says} document. Documents go in documents/.`);
      }
      return { tree, address: at(stem), offGround };
    }
    if (says === null) {
      throw new Error(`${rel} does not say its kind. Name it ${stem}.<kind>.yaml.`);
    }
    if (!kinds.has(says)) throw new Error(`${rel} says it is a '${says}', and no pack declares that kind.`);
    return { tree, address: at(stem.slice(0, dot)), kind: says, offGround };
  }

  /** `elsewhere/` holds what is NOT on the pack's own ground, and nothing that is. */
  private offGround(rel: string, place: PackPlace): PackPlace {
    if (place.address !== this.root && !place.address.startsWith(`${this.root}/`)) return place;
    const home = this.fileOf(place.tree, place.address, place.kind);
    throw new Error(`${rel} is on this pack's own ground. It goes in ${home}.`);
  }
}
