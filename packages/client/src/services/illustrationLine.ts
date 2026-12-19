/**
 * illustrationLine — the line an image carries wherever it is shown
 * (images plan D13): *school of Art Deco · gpt-image-2.6, 2026*.
 *
 * Fetched BY KEY from `GET /api/illustration/line?key=`, never projected:
 * a key is one immutable image (D4), so its line never changes and is
 * cached for the session. A key with no record (a player's own mark, a
 * broken key) answers no line — and that answer is cached too, so a
 * roster of portraits costs one request each, once.
 *
 * The answer may also name the node the image `depicts`; a site that does
 * not know it (a wiki image, carried by key alone) takes it from here.
 */

import * as React from "react";
import { SERVER_URL } from "../config";

/** What the server says of a key: its line, and the node it is of when it says. */
export interface IllustrationLineAnswer {
  line: string;
  depicts?: string;
}

const lines = new Map<string, Promise<IllustrationLineAnswer | null>>();

/** The line of the image at `key`, or null for a key with no record. Cached for the session. */
export function illustrationLine(key: string): Promise<IllustrationLineAnswer | null> {
  let value = lines.get(key);
  if (!value) {
    value = fetch(`${SERVER_URL}/api/illustration/line?key=${encodeURIComponent(key)}`, {
      credentials: "include",
    })
      .then(async (r) => {
        if (!r.ok) return null;
        const body = (await r.json()) as Partial<IllustrationLineAnswer>;
        if (typeof body.line !== "string" || body.line === "") return null;
        return { line: body.line, ...(typeof body.depicts === "string" ? { depicts: body.depicts } : {}) };
      })
      .catch(() => null);
    lines.set(key, value);
  }
  return value;
}

/** The line of the image at `key` as a hook: null until it arrives, and for a key with no record. */
export function useIllustrationLine(key: string | null | undefined): IllustrationLineAnswer | null {
  const [answer, setAnswer] = React.useState<IllustrationLineAnswer | null>(null);
  React.useEffect(() => {
    setAnswer(null);
    if (!key) return;
    let live = true;
    void illustrationLine(key).then((a) => {
      if (live) setAnswer(a);
    });
    return () => {
      live = false;
    };
  }, [key]);
  return answer;
}

/** Test seam: forget every cached line. */
export function resetIllustrationLines(): void {
  lines.clear();
}
