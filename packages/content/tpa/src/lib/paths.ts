/**
 * Template paths for the Teleport Authority's own content. Per-pack paths
 * file — the single home for this pack's paths, so a backing class never
 * exports its own path and consumers (seeds, the `clone` command, tests)
 * reference them from one place.
 */
export const TpaPaths = {
  /** The cloneable TPA travel card (a credential you can hand to someone). */
  travelCard: '/system/tpa/thing/travel-card',
  /** A ticket for one ride, printed at a ticket window (first-hour W4). */
  travelTicket: '/system/tpa/thing/travel-ticket',
  /** The Teleport Authority — the network's operator, and the keeper of its agencies. */
  authority: '/system/tpa/idea/teleport-authority',
  /** Where the agencies are filed: one `tpa-agency` document per agent, at this prefix + the agent's identity path. */
  agencies: '/system/tpa/agencies',
} as const;
