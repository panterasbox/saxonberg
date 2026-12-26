/**
 * Say that players are in a place, as the fire, the weather and the residency
 * ticks are told it (`ConnectionApi.occupiedPlaces`). How that answer is KEPT, over
 * real bodies and sockets, is `api/__tests__/player.online.test.ts`'.
 */

import { vi } from 'vitest';
import { ConnectionApi } from '../../../api/connection';
import type { Stuff } from '../../stuff/Stuff';
import type { Container } from '../../spatial/Container';

const watched = new Set<Stuff & Container>();

/** Somebody is on the line in `place` from now until {@link unwatchPlaces}. */
export function watchPlace(place: Stuff & Container): void {
  watched.add(place);
  vi.spyOn(ConnectionApi, 'occupiedPlaces').mockImplementation(() => [...watched].filter((p) => !p.isDestroyed()));
}

export function unwatchPlaces(): void {
  watched.clear();
}
