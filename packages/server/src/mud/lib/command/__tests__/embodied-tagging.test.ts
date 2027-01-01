/**
 * Which verbs need a body — pinned, so the split cannot drift.
 *
 * `requiresEmbodied` is where **function over form** stops being a
 * doctrine and becomes mechanical. The set of verbs carrying it IS the
 * embodied half of what a participant can do; everything else is the
 * platform half and keeps working no matter what has happened to the
 * body. A dead player still talks, walks the commons, reads the forums
 * and shows up in `who`.
 *
 * That makes the tagging a design decision rather than a detail, so it
 * lives here rather than in anyone's head. A new verb in a material
 * category fails this test until someone decides, deliberately, which
 * half it belongs to.
 *
 * The test is "does this ACT ON MATTER" — not "which folder is it in".
 * Reading verbs in material categories (`wallet`, `menu`,
 * `spells`) are informational and stay untagged: a shade checking its
 * empty pockets is not touching anything.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { documentFile, shippedDocuments } from '../../../../../scripts/pack-roots';

const TAG = '/lib/command/validators/requiresEmbodied';

/** Categories whose verbs act on matter. */
const MATERIAL_CATEGORIES = [
  'inventory',
  'crafting',
  'bulk',
  'device',
  'boundary',
  'combat',
  'medical',
  'retail',
  'banking',
  'posture',
  'magic',
];

/**
 * Categories that ride the participant, not the body. A shade keeps every
 * one of these — that is the whole of function-over-form.
 */
const PLATFORM_CATEGORIES = [
  'movement',
  'social',
  'perception',
  'system',
  'shell',
  'author',
  'charactergen',
  'governance',
  'civics',
  'stream',
  'work',
  'tpa',
  'employment',
];

/**
 * Informational verbs that happen to live in a material category. Each is
 * a READ, so each stays untagged. Adding to this list is a deliberate
 * ruling, which is the point of naming them.
 */
/*
 * ⚠ Whole-FILE reads. A view here must carry no `requiresEmbodied`
 * anywhere in it.
 *
 * ⭐ `bank.yaml` left this set on 2026-10-01 and is the first MIXED
 * view: bare `bank`, `balance`, `statement` and `book` are reads a
 * shade keeps, while `deposit`, `withdraw` and `transfer` are tagged
 * per-SUBCOMMAND — cash across a counter needs hands. The granularity
 * this set models is the file; a mixed view simply graduates out of it
 * and is covered by the "every material verb requires a body" check
 * instead, which only asks that the tag appear somewhere.
 *
 * ⭐ `house.yaml` is the second (controllers-are-io W7): its reads stay
 * untagged, and `house draw` — the flat `draw` until then, which was
 * tagged — carries the tag on its own stanza.
 *
 * ⚠⚠ If a third mixed view shows up, this set is the wrong shape and
 * the check wants subcommand awareness rather than another exemption.
 */
const READ_ONLY_IN_MATERIAL = new Set([
  'platform/cmd/banking/wallet.yaml',
  'platform/cmd/banking/reserve.yaml',
  'platform/cmd/retail/menu.yaml',
  'system/arcana/cmd/magic/spells.yaml',
]);

/**
 * ⚠ Sixteen views nobody has ruled on (#479): fifteen in a material category
 * with no tag, and one tagged in a platform category. Named exactly, so that a
 * new one fails here and one that is ruled on has to come off.
 */
const UNRULED = {
  untagged: [
    'banking/treasury', 'crafting/knead', 'device/adjust', 'device/apps', 'device/books', 'device/clock/alarm',
    'device/clock/stopwatch', 'device/clock/timer', 'device/notifications', 'device/wind', 'inventory/cordage/tug',
    'inventory/offer', 'inventory/sample', 'posture/sleep', 'posture/wake',
  ].map((v) => `platform/cmd/${v}.yaml`),
  tagged: ['platform/cmd/movement/belay.yaml'],
};

/** A root's views in a category and its sub-areas (the engine verbs', unless another is named), by the name the dispatcher keys them on. */
function viewsIn(category: string, root = '/platform'): Array<{ rel: string; yaml: string }> {
  const views = shippedDocuments('command-view').filter((d) => d.path.startsWith(`${root}/cmd/${category}/`));
  return views.map((d) => ({ rel: `${d.path.slice(1)}.yaml`, yaml: readFileSync(d.file, 'utf8') }));
}

describe('requiresEmbodied tagging', () => {
  it('every material verb requires a body', () => {
    const missing: string[] = [];
    for (const category of MATERIAL_CATEGORIES) {
      for (const { rel, yaml } of viewsIn(category)) {
        if (READ_ONLY_IN_MATERIAL.has(rel)) continue;
        if (!yaml.includes(TAG)) missing.push(rel);
      }
    }
    expect(
      missing.sort(),
      'these act on matter but a shade could still do them — tag them, ' +
        'or add them to READ_ONLY_IN_MATERIAL if they are really reads',
    ).toEqual(UNRULED.untagged);
  });

  it('no platform verb requires a body', () => {
    const wrong: string[] = [];
    for (const category of PLATFORM_CATEGORIES) {
      for (const { rel, yaml } of viewsIn(category)) {
        if (yaml.includes(TAG)) wrong.push(rel);
      }
    }
    expect(
      wrong,
      'these ride the participant and must survive losing a body — ' +
        'tagging them severs a dead player from the platform',
    ).toEqual(UNRULED.tagged);
  });

  it('the read-only exceptions really are untagged', () => {
    for (const rel of READ_ONLY_IN_MATERIAL) {
      // A view's key is its document's address, whichever pack ships it.
      const yaml = readFileSync(documentFile(`/${rel.replace(/\.yaml$/, '')}`), 'utf8');
      expect(yaml.includes(TAG), `${rel} should be untagged`).toBe(false);
    }
  });

  it('tpa stays untagged — the credential gate already handles a shade', () => {
    // A shade holds no travel credential, so the shipped gate refuses it
    // without a special case. Same argument as locked doors: the ordinary
    // machinery already says no, and adding a second refusal would just be
    // a worse error message.
    const views = viewsIn('tpa', '/system/tpa');
    expect(views.length).toBeGreaterThan(0);
    for (const { yaml } of views) {
      expect(yaml.includes(TAG)).toBe(false);
    }
  });
});
