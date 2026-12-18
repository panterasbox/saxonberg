/**
 * FieldMarkedMixin — *this node of the living tree can be told by something*
 * (species build, plan N5; the twelfth capability).
 *
 * ⭐ Composed by the species base AND `Clade`: every node of the tree — a
 * species, a family, a kingdom — carries what a sense can read of it (its
 * **marks**, `FieldMark`) and, for a rung, the **folk name** a person calls
 * something placed there and no deeper: *an animal*, *a mammal*, *something
 * like a cat*, *some kind of lizard*. A species reads its own common name; a
 * folk name on a species is not read.
 *
 * Marks are the node's OWN — `extends:` does not merge them and the rung
 * read never inherits them down: it walks species → clade → parent and asks
 * each node about itself. A node with no marks is told by its look (vision,
 * at `detail`); a rung with no folk name is one nobody names, and the read
 * passes over it.
 */

import type { FieldMeta, MixinConstructor } from '../mixin';
import type { Stuff } from '../stuff/Stuff';
import type { NounPhrase } from '../description/NounPhrase';
import { GrammarApi } from '../../api/grammar';
import { FieldMark, type FieldMarkSpec } from './FieldMark';

/**
 * ⭐ One node of the tree as the rung read sees it (species W5): its path,
 * rank, what it is called, its marks and the path of the node above it.
 * Built once and kept until one of those fields is set again — the read runs
 * for every viewer × target a scene names, and asking each part separately
 * was a call through the object gate apiece (the look bench).
 */
export interface TreeNode {
  readonly path: string;
  /** `'species'` for a species; a rung's rank (`kingdom`, `family`, …). */
  readonly rank: string;
  /** A species' common name, a rung's folk name; `null` — nobody names it. */
  readonly phrase: NounPhrase | null;
  readonly folkName: string;
  readonly marks: readonly FieldMark[];
  /** The node above — a species' rung, a rung's parent; `null` at a kingdom. */
  readonly parentPath: string | null;
}

export interface FieldMarked {
  /** This node as the rung read sees it — the tree as a protocol, never a class. */
  treeNode(): TreeNode;
  /** The words for something placed at this rung, article and all; `''` — nobody names it. */
  getFolkName(): string;
  setFolkName(value: string | null): void;
  /** What of this node a sense can read. */
  getMarks(): readonly FieldMark[];
  setMarks(value: readonly (FieldMark | FieldMarkSpec)[] | null): void;
}

export function FieldMarkedMixin<TBase extends MixinConstructor>(Base: TBase) {
  return class FieldMarkedMixin extends Base implements FieldMarked {
    static _mixinName = 'FieldMarkedMixin';

    static fieldMeta: FieldMeta = {
      folkName: { persistent: true, authorable: true },
      marks: { persistent: true, authorable: true },
    };

    /** @see FieldMarked.getFolkName */
    protected folkName: string = '';

    /** @see FieldMarked.getMarks */
    protected marks: readonly FieldMark[] = [];

    /** The built {@link TreeNode}, until a field it reads is set. */
    private _treeNode: TreeNode | null = null;

    public treeNode(): TreeNode {
      return (this._treeNode ??= Object.freeze({
        path: (this as unknown as Stuff).getTemplatePath() ?? '',
        rank: this.treeRank(),
        phrase: this.treePhrase(),
        folkName: this.folkName,
        marks: this.marks,
        parentPath: this.treeParentPath(),
      }));
    }

    /** Drop the built node — every setter of a field it reads calls this. */
    protected forgetTreeNode(): void {
      this._treeNode = null;
    }

    /** @hook Where this node hangs: a species its rung, a rung its parent. */
    protected treeParentPath(): string | null { return null; }
    /** @hook The host's rank. */
    protected treeRank(): string { return 'kingdom'; }
    /** @hook What it is called — a rung's folk name by default. */
    protected treePhrase(): NounPhrase | null {
      return this.folkName ? GrammarApi.properPhrase(this.folkName) : null;
    }

    public getFolkName(): string { return this.folkName; }
    public setFolkName(value: string | null): void {
      if (value !== null && value !== undefined && typeof value !== 'string') {
        throw new Error(`setFolkName: a folk name is words, got ${JSON.stringify(value)}`);
      }
      this.folkName = (value ?? '').trim();
      this.forgetTreeNode();
    }

    public getMarks(): readonly FieldMark[] { return this.marks; }
    /**
     * A list of marks. ⚠ Throws on a malformed mark (`FieldMark`'s rules) or
     * a key stated twice on one node (P3).
     */
    public setMarks(value: readonly (FieldMark | FieldMarkSpec)[] | null): void {
      this.forgetTreeNode();
      if (value === null || value === undefined) {
        this.marks = [];
        return;
      }
      if (!Array.isArray(value)) {
        throw new Error(`setMarks: expected a list of marks, got ${JSON.stringify(value)}`);
      }
      const seen = new Set<string>();
      const out: FieldMark[] = [];
      for (const raw of value as readonly (FieldMark | FieldMarkSpec)[]) {
        const mark = raw instanceof FieldMark ? raw : new FieldMark(raw, 'setMarks');
        if (seen.has(mark.key)) throw new Error(`setMarks: mark '${mark.key}' is stated twice`);
        seen.add(mark.key);
        out.push(mark);
      }
      this.marks = Object.freeze(out);
    }
  };
}
