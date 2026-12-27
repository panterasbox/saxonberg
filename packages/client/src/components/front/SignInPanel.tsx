/**
 * SignInPanel — the front page's sign-in panel (`SignIn.dc.html`; front-page
 * D12–D16, W7).
 *
 * Three steps, in place:
 *
 * - **start** — *Sign in*, under it the people inside (*N people inside right
 *   now*, from one person) or, at zero, the next broadcast; the came-from line
 *   (G8); the shipped provider buttons (a provider without keys greyed); *Look
 *   around as a guest* and its line; the alpha line, and the reset sentence
 *   when the server states a policy (G8).
 * - **age** — {@link AgeQuestion}, asked once (D85). A provider's button signs
 *   in FIRST: an account that has answered goes straight in, on any device;
 *   a new person comes back `age` with nothing kept, answers here, and the
 *   sign-in runs again and makes the account. A guest has no account to
 *   remember for them, so the guest's button asks first, once per browser. An
 *   account made before the question (`/auth/status` `ageAsked: false`) comes
 *   here straight away, and its answer goes to `POST /auth/age`.
 * - **under** — the one-line refusal, and no way back to the question. This
 *   browser remembers it; nothing is sent for a visitor (an older account is
 *   closed). The providers' buttons stay under it, for a computer people share
 *   (D86): an account still signs in; a new person meets the refusal again.
 *
 * ⭐ A provider opens in a popup (D16), so a playing broadcast keeps playing;
 * the page re-reads `/auth/status` when it is done (`onAuthChanged`).
 */

import React from "react";
import styled from "styled-components";
import type { FrontResponse } from "@saxonberg/types";
import { SERVER_URL, WS_URL } from "../../config";
import {
  arrival,
  arrivalWatching,
  lastProvider,
  providerOrder,
  rememberProvider,
  withDoor,
  withGuestWatch,
  type Provider,
} from "../../services/arrival";
import { rememberAge, rememberedAge } from "../../services/age";
import { startSignIn } from "../../services/popup";
import { websocketClient } from "../../services/websocket";
import { useStore } from "../../store";
import { formatShowTime } from "../../lib/stream/showTime";
import { Tip } from "../tooltip/Tip";
import { hoverDoc } from "../doc/docs";
import { AgeQuestion, AgeRefusal } from "./AgeQuestion";
import { FRONT, SERIF } from "./Bands";

const Box = styled.div`
  width: 100%;
  box-sizing: border-box;
  padding: 24px;
  background: ${FRONT.panel};
  border: 1px solid ${FRONT.panelBorder};
  border-radius: 4px;
  color: ${FRONT.fg};
  font-size: 15px;
  line-height: 1.5;
`;

const Start = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const Heading = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-bottom: 6px;

  h2 {
    margin: 0;
    font-family: ${SERIF};
    font-weight: 600;
    font-size: 24px;
    line-height: 1.2;
  }
`;

const Next = styled.p`
  margin: 0;
  font-size: 15px;
  color: ${FRONT.body};
`;

const Inside = styled.p`
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: ${FRONT.live};
`;

const Note = styled.p`
  margin: 0;
  color: ${FRONT.soft};
  font-size: 14px;
`;

/** A provider button: seal red with its mark; greyed when the server has no keys for it. */
const ProviderButton = styled.button`
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 48px;
  box-sizing: border-box;
  padding: 0 16px;
  background: ${FRONT.seal};
  color: ${FRONT.ink};
  border: 1px solid ${FRONT.ink};
  border-radius: 3px;
  font: inherit;
  font-weight: 600;
  font-size: 16px;
  text-align: left;
  cursor: pointer;

  &:disabled {
    background: ${FRONT.greyed};
    color: ${FRONT.greyedFg};
    border-color: ${FRONT.greyedBorder};
    cursor: not-allowed;
  }
  svg {
    flex: none;
    fill: currentColor;
  }
`;

const GuestButton = styled.button`
  width: 100%;
  min-height: 48px;
  box-sizing: border-box;
  padding: 0 16px;
  background: transparent;
  color: ${FRONT.fg};
  border: 1px solid ${FRONT.control};
  border-radius: 3px;
  font: inherit;
  font-weight: 600;
  font-size: 16px;
  text-align: left;
  cursor: pointer;
`;

const Rule = styled.div`
  border-top: 1px solid ${FRONT.panelRule};
  margin-top: 4px;
  padding-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 14px;
  color: ${FRONT.soft};

  p {
    margin: 0;
  }
`;

/** The providers' marks, as the design draws them. */
function ProviderMark({ provider }: { provider: Provider }): JSX.Element {
  const d =
    provider === "google"
      ? "M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z"
      : provider === "twitch"
        ? "M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z"
        : "M1.333 0h8v5.333H12V2.667h2.667V0h8v8H20v2.667h-2.667v2.666H20V16h2.667v8h-8v-2.667H12v-2.666H9.333V24h-8Z";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

const LABEL: Record<Provider, string> = {
  google: "Continue with Google",
  twitch: "Continue with Twitch",
  kick: "Continue with Kick",
};

/** What the page says about where the visitor came from (stream arrival D7; kept, G8). */
function cameFromLine(): string | null {
  const a = arrival();
  if (a.door === "twitch") return "You came from Twitch.";
  if (a.door === "kick") return "You came from Kick.";
  if (a.door === "youtube") return "You came from YouTube — sign in with the Google account you watch on.";
  if (a.door === "stream") return "You came from the stream.";
  return null;
}

/**
 * The line under *Sign in* (D21): the people inside from one person, or at
 * zero the next broadcast — never a zero. Absent slice: nothing. Exported for
 * the tests.
 */
export function insideLine(front: FrontResponse | null, timeZone?: string): { live: boolean; text: string } | null {
  const inside = front?.inside;
  if (inside === undefined) return null;
  if (inside >= 1) return { live: true, text: `${inside} ${inside === 1 ? "person" : "people"} inside right now` };
  const next = front?.show?.nextShowAt;
  return next === undefined ? null : { live: false, text: `Next broadcast ${formatShowTime(next, timeZone)}` };
}

/** What the visitor pressed, waiting on the age question. */
type Pending = { kind: "provider"; provider: Provider } | { kind: "guest" } | { kind: "account" };

const PENDING_KEY = "saxonberg.signIn";

/** The provider a redirect sign-in left for (the `?auth=age` return's), or null. */
function pendingProvider(): Provider | null {
  try {
    const v = window.sessionStorage.getItem(PENDING_KEY);
    return v === "google" || v === "twitch" || v === "kick" ? v : null;
  } catch {
    return null;
  }
}

type Step = "start" | "age" | "under";

export function SignInPanel({
  front,
  onAuthChanged,
}: {
  front: FrontResponse | null;
  /** Re-read `/auth/status` (a sign-in finished, or an older account answered). */
  onAuthChanged: () => void;
}): JSX.Element {
  const ageAsk = useStore((s) => s.ageAsk);
  const configured = useStore((s) => s.configuredProviders);
  const facts = useStore((s) => s.serverFacts);

  const [step, setStep] = React.useState<Step>(() => {
    if (rememberedAge() === "under") return "under";
    // A redirect sign-in by a new person, back to answer the question (D85).
    if (new URLSearchParams(window.location.search).get("auth") === "age" && pendingProvider()) return "age";
    return "start";
  });
  const [pending, setPending] = React.useState<Pending | null>(() => {
    const provider = new URLSearchParams(window.location.search).get("auth") === "age" ? pendingProvider() : null;
    return provider ? { kind: "provider", provider } : null;
  });
  const [busy, setBusy] = React.useState(false);

  // ⭐ An account made before the question is asked before anything else (D14).
  React.useEffect(() => {
    if (!ageAsk) return;
    setPending({ kind: "account" });
    setStep("age");
  }, [ageAsk]);

  const serverEnabled = (key: Provider): boolean => configured === null || configured.includes(key);

  /** Sign in; `over13` when the question is already answered (here, or by this browser). */
  const signIn = (provider: Provider, over13: boolean): void => {
    const href = `${SERVER_URL}/auth/${provider}`;
    try {
      window.sessionStorage.setItem(PENDING_KEY, provider);
    } catch {
      // Storage blocked: an `?auth=age` return then shows the start step.
    }
    startSignIn(href, over13, (answer) => {
      if (answer?.result === "success") {
        rememberProvider(answer.via);
        onAuthChanged();
        return;
      }
      if (answer?.result === "age") {
        // A browser that was refused is not asked again, whoever is new on it.
        if (rememberedAge() === "under") {
          setStep("under");
          return;
        }
        setPending({ kind: "provider", provider });
        setStep("age");
        return;
      }
      // Closed with nothing said, or refused: read who is signed in — a
      // provider's page can cut the popup off after the sign-in worked.
      if (answer === null) onAuthChanged();
      setStep((s) => (s === "under" ? s : "start"));
    });
  };

  const enterAsGuest = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(`${SERVER_URL}/auth/guest`, { method: "POST", credentials: "include" });
      if (!res.ok) throw new Error("guest auth failed");
      // NO reload: connect in place; the welcome frame flips the phase. A
      // guest runs no command, so the arrival's two words ride the URL.
      const st = useStore.getState();
      websocketClient.connect(
        withGuestWatch(withDoor(WS_URL), arrivalWatching(st.front?.show ?? null, st.playerClosed)),
      );
    } catch {
      setBusy(false);
    }
  };

  const answerForAccount = async (over: boolean): Promise<void> => {
    try {
      const res = await fetch(`${SERVER_URL}/auth/age`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(over ? {} : { under: true }),
      });
      if (!res.ok) throw new Error(`/auth/age answered ${res.status}`);
      const body = (await res.json()) as { ageAsked?: boolean; closed?: boolean };
      useStore.getState().setAgeAsk(false);
      if (body.ageAsked === true) onAuthChanged();
    } catch (err) {
      // Not recorded: the account still stands unanswered, so it is asked
      // again — never shown as done.
      console.error("[SignInPanel] the age answer was not recorded:", err);
      setPending({ kind: "account" });
      setStep("age");
    }
  };

  /** The question answered 13 or older: on with what waited for it. */
  const proceed = (what: Pending): void => {
    if (what.kind === "provider") signIn(what.provider, true);
    else if (what.kind === "guest") void enterAsGuest();
    else void answerForAccount(true);
  };

  /** The guest's button: the question first, unless this browser already answered 13 or older. */
  const pressGuest = (): void => {
    if (rememberedAge() === "ok") {
      void enterAsGuest();
      return;
    }
    setPending({ kind: "guest" });
    setStep("age");
  };

  const answer = (over: boolean): void => {
    rememberAge(over ? "ok" : "under");
    if (!over) {
      setStep("under");
      if (pending?.kind === "account") void answerForAccount(false);
      return;
    }
    setStep("start");
    if (pending) proceed(pending);
    setPending(null);
  };

  if (step === "age") {
    return (
      <Box data-testid="sign-in-panel">
        <AgeQuestion onAnswer={answer} />
      </Box>
    );
  }

  const inside = insideLine(front);
  const cameFrom = cameFromLine();
  const order = providerOrder(arrival().carrier, lastProvider());
  const providers = order.map((p) =>
    serverEnabled(p) ? (
      <ProviderButton
        key={p}
        type="button"
        onClick={() => signIn(p, rememberedAge() === "ok")}
        data-testid={`provider-${p}`}
      >
        <ProviderMark provider={p} />
        <span>{LABEL[p]}</span>
      </ProviderButton>
    ) : (
      <Tip key={p} tip={hoverDoc("Not configured on this server")}>
        <ProviderButton type="button" disabled data-testid={`provider-${p}`}>
          <ProviderMark provider={p} />
          <span>{LABEL[p]}</span>
        </ProviderButton>
      </Tip>
    ),
  );
  if (step === "under") {
    // ⭐ A shared computer (D86): an account signs in here as anywhere; a new
    // person comes back `age` and stays on the refusal, never asked again.
    return (
      <Box data-testid="sign-in-panel">
        <Start>
          <AgeRefusal />
          {providers}
        </Start>
      </Box>
    );
  }
  return (
    <Box data-testid="sign-in-panel">
      <Start>
        <Heading>
          <h2 id="fp-signin">Sign in</h2>
          {inside ? (
            inside.live ? (
              <Inside data-testid="people-inside">{inside.text}</Inside>
            ) : (
              <Next data-testid="next-broadcast">{inside.text}</Next>
            )
          ) : null}
        </Heading>
        {cameFrom ? <Note data-testid="came-from">{cameFrom}</Note> : null}
        {providers}
        <GuestButton type="button" onClick={pressGuest} disabled={busy} data-testid="guest-button">
          {busy ? "Connecting…" : "Look around as a guest"}
        </GuestButton>
        <Note data-testid="guest-warning">A guest keeps nothing, and nobody can find them.</Note>
        <Rule>
          <p data-testid="alpha-line">Saxonberg is in alpha. Your characters and what they own may not carry over to beta.</p>
          {/* ⚠ Only when the server states a policy (G8) — never a fallback. */}
          {facts.resetPolicy ? (
            <p data-testid="reset-notice">
              {facts.resetPolicy}. Published news survives; everything else — characters, standing, what you built —
              starts over. It means you can try anything.
            </p>
          ) : null}
        </Rule>
        {import.meta.env.DEV ? <DevLogin /> : null}
      </Start>
    </Box>
  );
}

/* ── Dev-only no-OAuth login (stripped from production by `import.meta.env.DEV`) ── */

const DevBox = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 8px;
  padding: 12px;
  border: 1px dashed ${FRONT.control};
  border-radius: 3px;
  font-size: 13px;
  color: ${FRONT.dim};

  input {
    background: ${FRONT.deep};
    border: 1px solid ${FRONT.control};
    border-radius: 3px;
    color: ${FRONT.fg};
    font: inherit;
    padding: 8px;
  }
  div {
    display: flex;
    gap: 8px;
  }
  button {
    flex: 1;
    min-height: 40px;
    background: transparent;
    color: ${FRONT.fg};
    border: 1px solid ${FRONT.control};
    border-radius: 3px;
    font: inherit;
    cursor: pointer;
  }
`;

function DevLogin(): JSX.Element {
  const [handle, setHandle] = React.useState("dev");
  const [busy, setBusy] = React.useState(false);
  const login = async (withCharacter: boolean): Promise<void> => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch(`${SERVER_URL}/auth/test-login`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ handle: handle.trim() || "dev", withCharacter }),
      });
      if (!res.ok) throw new Error("dev login failed");
      // ⭐ Tell our own store the session exists: this path never reloads.
      const data = (await res.json().catch(() => null)) as { isAuthenticated?: boolean; user?: { id?: string } | null } | null;
      const id = data?.user?.id;
      useStore.getState().setAuth({
        isAuthenticated: data?.isAuthenticated !== false,
        user: id ? { id, email: "", displayName: handle.trim() || "dev" } : null,
        player: null,
        isWizard: false,
      });
      if (withCharacter) useStore.getState().setAutoEnterPending(true);
      websocketClient.connect(withDoor(WS_URL));
    } catch {
      setBusy(false);
    }
  };
  return (
    <DevBox>
      <span>dev login — no OAuth (local only)</span>
      <input
        value={handle}
        onChange={(e) => setHandle(e.target.value)}
        placeholder="handle (each one is its own user)"
        aria-label="dev login handle"
      />
      <div>
        <button type="button" disabled={busy} onClick={() => void login(false)}>
          {busy ? "Connecting…" : "New character →"}
        </button>
        <button type="button" disabled={busy} onClick={() => void login(true)}>
          {busy ? "Connecting…" : "Skip to world"}
        </button>
      </div>
    </DevBox>
  );
}
