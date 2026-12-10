/**
 * CombustionMixin — what burning gives off loads with the material that
 * gives it off (soak lane cold-read census, 2026-12-06).
 */

import "../../../../test-bootstrap";
import { describe, it, expect } from 'vitest';
import { CombustionMixin } from '../Combustion';
import { Idea } from '../../stuff/Idea';

class Burns extends CombustionMixin(Idea) {}

describe('CombustionMixin.combustionProducts', () => {
  it('is a constituent citation, so the applier loads each product with its material', () => {
    // ⚠ Without the ref, a product's first vent met a cold row: BiomeLogic
    // skipped condensation and the gasometer or condenser refused it once.
    const meta = (Burns as unknown as { fieldMeta: Record<string, { ref?: string }> }).fieldMeta;
    expect(meta.combustionProducts?.ref).toBe('identity:constituent');
  });
});
