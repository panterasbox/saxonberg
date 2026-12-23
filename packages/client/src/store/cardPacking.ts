/**
 * Packing the card gallery — the photo-grid layout.
 *
 * ⭐ Cards keep their natural height. In order, each goes into whichever
 * column is shortest so far, so a short card leaves no hole beside a tall
 * one and the area fills from the top. Column count follows the width:
 * as many as fit at the minimum card width, stretched to share the rest.
 *
 * Pure: the component measures, this places.
 */

export interface PackedSlot {
  x: number;
  y: number;
  width: number;
}

export interface Packing {
  slots: Map<string, PackedSlot>;
  /** The tallest column — the area's content height. */
  height: number;
  columns: number;
}

/** How many columns fit `width` at `minWidth` each, `gap` between. */
export function columnsFor(width: number, minWidth: number, gap: number): number {
  if (width <= 0) return 1;
  return Math.max(1, Math.floor((width + gap) / (minWidth + gap)));
}

/**
 * Place `ids` in order, each into the shortest column. A card not yet
 * measured counts as `estimate` tall, so the first frame is close and
 * the next one exact.
 *
 * ⭐ A card may SPAN columns (`spans`, absent = one; the CMS takes two):
 * it goes into the run of adjacent columns whose tallest is shortest, and
 * sits below all of them. It never spans more columns than there are.
 */
export function packCards(
  ids: readonly string[],
  heights: ReadonlyMap<string, number>,
  width: number,
  minWidth: number,
  gap: number,
  estimate = 160,
  spans: ReadonlyMap<string, number> = new Map(),
): Packing {
  const spanOf = (id: string): number => Math.max(1, Math.floor(spans.get(id) ?? 1));
  // ⭐ Never more columns than cards ask for: one card on a two-column
  // gallery spans it, rather than leaving half the screen empty (owner's
  // walk, 2026-11-02).
  const asked = ids.reduce((n, id) => n + spanOf(id), 0);
  const columns = Math.max(1, Math.min(columnsFor(width, minWidth, gap), asked));
  const colWidth = (width - gap * (columns - 1)) / columns;
  const tops = new Array<number>(columns).fill(0);
  const slots = new Map<string, PackedSlot>();
  for (const id of ids) {
    const span = Math.min(spanOf(id), columns);
    // The run of `span` adjacent columns whose tallest is shortest.
    let col = 0;
    let top = Infinity;
    for (let c = 0; c + span <= columns; c++) {
      const runTop = Math.max(...tops.slice(c, c + span));
      if (runTop < top) {
        top = runTop;
        col = c;
      }
    }
    slots.set(id, { x: col * (colWidth + gap), y: top, width: span * colWidth + (span - 1) * gap });
    for (let c = col; c < col + span; c++) tops[c] = top + (heights.get(id) ?? estimate) + gap;
  }
  const height = Math.max(0, ...tops.map((t) => t - gap));
  return { slots, height, columns };
}

/** `order` with `moving` taken out and put just before `before` (or last). */
export function moveBefore(order: readonly string[], moving: string, before: string | null): string[] {
  const rest = order.filter((id) => id !== moving);
  const at = before === null ? -1 : rest.indexOf(before);
  if (at < 0) return [...rest, moving];
  return [...rest.slice(0, at), moving, ...rest.slice(at)];
}
