/**
 * The wiki's render pipeline, stood in for a suite with no template store
 * (the forums build, D4). Posts and chat lines stamp through
 * `WikiApi.stamp` and posts render through `WikiApi.renderStamped`, so a
 * forum or chat suite reaches the registry and its renderer; in a running
 * world `WikiApi.needs` clones them, but a unit suite has no rows to clone,
 * so the needs loader stands both in — the address index's precedent.
 */

import WikiRegistry from '../../../platform/idea/registry/WikiRegistry';
import WikiRenderer from '../../../platform/idea/WikiRenderer';
import { StuffApi } from '../../../api/stuff';
import { TemplatePaths } from '../../paths';
import { makeStuffAtPath } from '../../security/__tests__/test-setup';

/** Stand the wiki registry and its renderer at their paths, unless live. */
export function standWikiPipeline(): void {
  if (!StuffApi.findByTemplatePath(TemplatePaths.wikiRegistry)) {
    makeStuffAtPath(() => new WikiRegistry(), TemplatePaths.wikiRegistry);
  }
  if (!StuffApi.findByTemplatePath(TemplatePaths.wikiRenderer)) {
    makeStuffAtPath(() => new WikiRenderer(), TemplatePaths.wikiRenderer);
  }
}
