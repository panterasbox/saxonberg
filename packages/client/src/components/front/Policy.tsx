/**
 * Policy — *Terms of use* and *Privacy*, readable signed out (front-page D27,
 * W7).
 *
 * ⭐ A view of the front page, not a route library (the `Conduct`
 * precedent): `?policy=terms` / `?policy=privacy` renders this in place of
 * the page, and *Back* returns to it. It reads the anonymous
 * `GET /api/front/policy/<terms|privacy>` — `docs/policies/` as MML — and
 * renders it in the page's type. Real or absent: while loading or on a
 * failure there is the way back and nothing else.
 */

import React from "react";
import type { FrontPolicy } from "@saxonberg/types";
import { SERVER_URL } from "../../config";
import { MmlRenderer } from "../MmlRenderer";
import { BackLink, FRONT } from "./Bands";

const noop = (): void => undefined;

/** The policy a load names (`?policy=terms|privacy`), or null. Pure. */
export function policyOf(search: string): FrontPolicy["name"] | null {
  const name = new URLSearchParams(search).get("policy");
  return name === "terms" || name === "privacy" ? name : null;
}

export function Policy({ name }: { name: FrontPolicy["name"] }): JSX.Element {
  const [page, setPage] = React.useState<FrontPolicy | null>(null);

  React.useEffect(() => {
    const abort = new AbortController();
    void (async () => {
      try {
        // ⚠ NOT 'include' — the route reads no session.
        const res = await fetch(`${SERVER_URL}/api/front/policy/${name}`, { credentials: "omit", signal: abort.signal });
        if (!res.ok) {
          console.warn(`[Policy] /api/front/policy/${name} answered ${res.status}`);
          return;
        }
        const body = (await res.json()) as FrontPolicy;
        if (!abort.signal.aborted) setPage(body);
      } catch (err) {
        if (!abort.signal.aborted) console.warn(`[Policy] the ${name} page could not be read:`, err);
      }
    })();
    return () => abort.abort();
  }, [name]);

  return (
    <section data-testid={`policy-${name}`} style={{ color: FRONT.body, fontSize: 17, lineHeight: 1.55 }}>
      <BackLink href="/" data-testid="policy-back">
        Back
      </BackLink>
      {page ? (
        <div data-testid="policy-body">
          <MmlRenderer text={page.body} onCommandClick={noop} onCommandPreview={noop} />
        </div>
      ) : null}
    </section>
  );
}
