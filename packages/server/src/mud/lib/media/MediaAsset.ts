/**
 * MediaAsset — provenance record for one generated illustration.
 *
 * NOT a Stuff, and NOT on the render path. The game shows a picture from
 * the bucket-relative `key` carried on `Visible.illustration`; this
 * Document is a parallel record *about* that asset, joined by the same
 * key. The runtime render never reads it — only the generation pipeline
 * (writes) and authoring / staleness tooling (reads) do.
 *
 * It earns its place the moment you need to *manage* the library rather
 * than just display one image: `sourceContentHash` makes drift detectable
 * (the model the image was rendered from changed), `styleVersion` lets a
 * style-bible bump sweep "regenerate everything older than vN", and
 * `prompt` + `model` + `size`/`quality` make a regenerate deterministic.
 *
 * ⭐ **An image says what it depicts and what made it** (species build,
 * D18; image-provenance-slate § 9): `depicts` is the one node of the tree
 * whose own `illustration` holds this key; `recipe` is the
 * {@link ImageRecipe} the image was generated from, stating only its own
 * parts; `recipeParent` is the key of the asset whose recipe it extends
 * (empty on a root — a species plate). The chain is resolved at read
 * (`ImageRecipe.resolve`), never flattened into the record.
 *
 * Every other field is a scalar. The recipe is stored as its plain data
 * form — no marshaller is wired; {@link getRecipe} builds the value.
 * `createdAt` (from Document) is the generation time.
 */

import { Document } from '../persistence/Document';
import { Collections } from '../persistence/Collections';
import type { FieldMeta } from '../mixin';
import { ImageRecipe, type ImageRecipeData } from './ImageRecipe';

export type MediaAssetStatus = 'draft' | 'approved';

export class MediaAsset extends Document {
  static collectionName = Collections.MediaAssets;
  static fieldMeta: FieldMeta = {
    key: { persistent: true },
    sourcePath: { persistent: true },
    sourceContentHash: { persistent: true },
    prompt: { persistent: true },
    model: { persistent: true },
    size: { persistent: true },
    quality: { persistent: true },
    styleVersion: { persistent: true },
    width: { persistent: true },
    height: { persistent: true },
    status: { persistent: true },
    depicts: { persistent: true },
    recipe: { persistent: true },
    recipeParent: { persistent: true },
  };

  /** Bucket-relative S3 key — the join to `Visible.illustration`. */
  key: string = '';

  /** Template path of the content this was rendered from. */
  sourcePath: string = '';

  /** Hash of the model facts (the prompt) — flips stale when the model moves. */
  sourceContentHash: string = '';

  /** The full model-derived prompt that produced this image. */
  prompt: string = '';

  /** Generation model id (e.g. `gpt-image-1`). */
  model: string = '';

  /** Requested size, e.g. `1024x1536`. */
  size: string = '';

  /** Requested quality, e.g. `medium`. */
  quality: string = '';

  /** House-style version this was generated under (e.g. `potter-v1`). */
  styleVersion: string = '';

  width: number = 0;
  height: number = 0;

  /** Authoring gate; `draft` until reviewed/approved. */
  status: MediaAssetStatus = 'draft';

  /** The path of the node whose own `illustration` holds {@link key}. */
  depicts: string = '';

  /** The recipe's stored data — what {@link setRecipe} validated; `null` before one is recorded. */
  recipe: ImageRecipeData | null = null;

  /** The key of the asset whose recipe this one extends; empty on a root. */
  recipeParent: string = '';

  /** What made this image, or `null` when no recipe was recorded. */
  getRecipe(): ImageRecipe | null {
    return this.recipe === null ? null : new ImageRecipe(this.recipe, `MediaAsset '${this.key}'`);
  }

  /** Record what made this image. ⚠ A malformed recipe throws here, never at a later read. */
  setRecipe(value: ImageRecipe | ImageRecipeData | null): void {
    if (value === null) {
      this.recipe = null;
      return;
    }
    const recipe = value instanceof ImageRecipe ? value : new ImageRecipe(value, `MediaAsset '${this.key}'`);
    this.recipe = recipe.toData();
  }
}
