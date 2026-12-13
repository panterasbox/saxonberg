/**
 * useFloor — one floor scope kept current for as long as the component
 * that asked is mounted (floor S16, `SUBSCRIPTION_SOURCES.floor`).
 *
 * The source pushes each scope's answer whole under the scope's word, so a
 * change replaces the copy; a reconnect re-subscribes and the fresh
 * snapshot (rev 0) replaces it again. A refused or ended scope (a bill
 * that is gone) reads as `null`.
 */

import React from "react";
import type {
  FloorBody,
  FloorMine,
  FloorSnapshot,
  FloorSubscriptionParams,
  SubscriptionChange,
  SubscriptionDeltaEnvelope,
  SubscriptionErrorEnvelope,
  SubscriptionResultEnvelope,
} from "@saxonberg/types";
import { SUBSCRIPTION_SOURCES } from "@saxonberg/types";
import { websocketClient } from "../../services/websocket";
import { useStore } from "../../store/index";

export function useFloor(params: FloorSubscriptionParams | null): FloorSnapshot | null {
  const [snapshot, setSnapshot] = React.useState<FloorSnapshot | null>(null);
  const key = params === null ? null : JSON.stringify(params);
  React.useEffect(() => {
    setSnapshot(null);
    if (key === null) return;
    const id = websocketClient.subscribe(SUBSCRIPTION_SOURCES.floor, JSON.parse(key) as FloorSubscriptionParams);
    const onResult = (env: unknown): void => {
      const e = env as SubscriptionResultEnvelope<FloorSnapshot>;
      if (e.subscriptionId === id) setSnapshot(e.snapshot);
    };
    const onDelta = (env: unknown): void => {
      const e = env as SubscriptionDeltaEnvelope<FloorSnapshot>;
      if (e.subscriptionId !== id) return;
      for (const change of e.changes as SubscriptionChange<FloorSnapshot>[]) {
        if (change.op === "replace" && change.fields) setSnapshot(change.fields);
      }
    };
    const onError = (env: unknown): void => {
      const e = env as SubscriptionErrorEnvelope;
      if (e.subscriptionId === id) setSnapshot(null);
    };
    websocketClient.onEnvelope("subscription-result", onResult);
    websocketClient.onEnvelope("subscription-delta", onDelta);
    websocketClient.onEnvelope("subscription-error", onError);
    return () => {
      websocketClient.offEnvelope("subscription-result", onResult);
      websocketClient.offEnvelope("subscription-delta", onDelta);
      websocketClient.offEnvelope("subscription-error", onError);
      websocketClient.unsubscribe(id);
    };
  }, [key]);
  return snapshot;
}

/**
 * ⭐ The viewer's own part of the floor (owner, 2026-12-11) — their
 * positions, their ballots read back, their seats — pushed to this session
 * alone. `null` until it answers: a screen that has not heard shows no mark
 * and no seat's buttons.
 */
export function useFloorMine(): FloorMine | null {
  const within = useWithin();
  const snap = useFloor({ scope: "mine", ...within });
  return snap?.scope === "mine" ? snap.mine : null;
}

/**
 * ⭐ The body the screen shows (bodies D157): its path, or `undefined` for
 * the default body — the Compact's legislature, which every scope and
 * command reads when no `--in` names another.
 */
export function useGovernBody(): string | undefined {
  return useStore((s) => s.governView.body);
}

/** The `in` a scope carries for the body the screen shows — nothing for the default body, so its scopes are as they were. */
export function useWithin(): { in?: string } {
  const body = useGovernBody();
  return body === undefined ? {} : { in: body };
}

/**
 * ⭐ The bodies the viewer is on the roll of (bodies D157, G-B7) — the
 * default body first, then each other by name — pushed to this session
 * alone. `null` until it answers.
 */
export function useFloorBodies(): FloorBody[] | null {
  const snap = useFloor(BODIES);
  return snap?.scope === "bodies" ? snap.bodies : null;
}

const BODIES: FloorSubscriptionParams = { scope: "bodies" };
