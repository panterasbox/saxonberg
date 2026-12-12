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
  const snap = useFloor(MINE);
  return snap?.scope === "mine" ? snap.mine : null;
}

const MINE: FloorSubscriptionParams = { scope: "mine" };
