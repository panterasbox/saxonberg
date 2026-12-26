/**
 * TasteModality — the gustatory (contact) singleton: what is in a mouthful.
 *
 * The contact-sense twin of `SmellModality.emissionOf`. A blend works out from
 * what actually went in, a loaf no differently from a martini: each taste's amount is its parts' amounts by mass
 * fraction, so a pinch of salt in a pot reads barely, brine overpoweringly, and
 * a little quinine reads clearly through a lot of sugar with no rule written
 * for it.
 */

import { Modality } from '../../../lib/perception/Modality';
import { Smell, type SmellSourceRef } from '../../../lib/perception/Smell';
import type { Flavor, TasteNote } from '../../../lib/perception/Flavor';
import { TASTE_THRESHOLDS } from '../../../lib/material/Material';
import type Material from '../../../lib/material/Material';
import { DissolvedAromatics } from '../../../lib/metabolism/DissolvedAromatics';
import { Freshness } from '../../../lib/material/Freshness';
import { BlendLabel } from '../../../lib/metabolism/BlendLabel';
import type { BulkPayload } from '../../../lib/bulk/Bulkable';
import { MixinApi } from '../../../api/mixin';
import { StuffApi } from '../../../api/stuff';
import type { Stuff } from '../../../lib/stuff/Stuff';
import { PerceptionApi } from '../../../api/perception';
import { MaterialApi } from '../../../api/material';

/**
 * Salt in a kilogram of food cured as far as a cure goes (`solute` 1), g. A
 * salted ham (0.55) holds about 33, sea water's salt, which is what one tastes of.
 */
const CURE_SALT_G_PER_KG = 60;

export class TasteModality extends Modality {
  /** What a mouthful of `thing` holds; empty for what is not in reach of a tongue. */
  public flavorOf(thing: Stuff): Flavor {
    let payload: BulkPayload | null = null;
    let material: Material | null = null;
    const aromas: SmellSourceRef[] = [];
    const add = (aroma: string, ou: number): void => {
      if (ou > 0) aromas.push({ stuffId: thing.stuffId, aroma, ou, hops: 0 });
    };

    // ⭐ One record, whichever carries it: a pool stores it, a solid answers it.
    if (
      MixinApi.isBulkable(thing) &&
      thing.hasInteriorBulk() &&
      !thing.isBulkEmpty('interior')
    ) {
      // The rot first: reading it brings the vessel's own heat up to now, and
      // what that heat did to the parts is in the record read after it.
      const rot = new Freshness(thing.getBulk('interior')).rotNote();
      if (rot) add(rot.aroma, rot.ou);
      payload = thing.getBulkPayload('interior');
      material = thing.getBulkMaterial('interior');
    } else if (MixinApi.isTangible(thing)) {
      material = thing.getMaterial();
      if (MixinApi.isFresh(thing)) {
        payload = thing.ingestPayload();
        const rot = thing.rotNote();
        if (rot) add(rot.aroma, rot.ou);
      }
    }
    for (const part of payload?.makeup ?? []) {
      if (!MaterialApi.materials().peek(part.materialPath)) {
        PerceptionApi.aromas().loadRow(part.materialPath);
      }
    }

    const amounts = new Map<string, number>();
    for (const { fraction, tastes, smells } of new BlendLabel(payload, material).notes()) {
      for (const tag of tastes) {
        amounts.set(tag.type, (amounts.get(tag.type) ?? 0) + tag.amount * fraction);
      }
      for (const tag of smells) add(tag.aroma, tag.strength * fraction);
    }
    // ⭐ A cure is tasted: what it took up is salt.
    const solute = payload?.water?.solute ?? 0;
    if (solute > 0) {
      amounts.set('salty', (amounts.get('salty') ?? 0) + solute * CURE_SALT_G_PER_KG);
    }
    // ⭐ What a payload states about itself outranks the row: a well gone
    // salty is read off the water it holds. 1 ppt is 1 g/kg.
    if (typeof payload?.salinityPpt === 'number') {
      amounts.set('salty', payload.salinityPpt);
    }
    for (const tag of payload?.dissolvedAromatics ?? []) {
      const threshold = DissolvedAromatics.thresholdFor(tag.type);
      if (threshold !== null && threshold > 0) add(tag.type, tag.amount / threshold);
    }

    const tastes: TasteNote[] = [...amounts.entries()]
      .map(([type, amount]) => ({ type, ou: amount / (TASTE_THRESHOLDS[type] ?? 1) }))
      .sort((a, b) => b.ou - a.ou);
    return { tastes, aromas: Smell.of(aromas) };
  }
}
