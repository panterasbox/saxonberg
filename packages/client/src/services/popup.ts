/**
 * popup — sign-in in a popup, so a playing broadcast keeps playing (front-page
 * D16).
 *
 * The opener: {@link startSignIn} opens the provider's start route with
 * `popup=1` (and `over13=1` once the age question is answered, D85) in a
 * window named `sx-signin`, and hears back when it is done — a message, or the
 * popup closing — then the page re-reads `/auth/status` and moves on without a
 * navigation, so the one mounted player keeps playing. A blocked popup
 * (`window.open` answers null) falls back to today's redirect.
 *
 * The popup: the server's callback lands it back on the client with
 * `?auth=<success|age|failure>[&via=…]&popup=1` (`AuthRoutes.finishSignIn`).
 * {@link answerOpener} — run before the app mounts — posts
 * `{ type: "sx-auth", result, via }` to its opener (same origin only) and
 * closes, so the popup never boots a second client.
 *
 * ⚠ A provider's page may cut the popup off from its opener (its
 * cross-origin opener policy): then `window.opener` is null in the popup and
 * the popup reads as closed in the page while it is still open. So the answer
 * goes on a same-origin `BroadcastChannel` too, and the page keeps listening
 * after a popup that seems to have closed.
 */

/** What the popup tells its opener. */
export interface SignInResult {
  type: "sx-auth";
  /** `success`, `age` (a new person: the question is still to be answered, and nothing was kept), or `failure`. */
  result: "success" | "age" | "failure";
  /** The provider that worked, on a success. */
  via: string | null;
}

/** The same-origin channel the answer also rides, for a popup cut off from its opener. */
const CHANNEL = "sx-auth";

const RESULTS: ReadonlyArray<SignInResult["result"]> = ["success", "age", "failure"];

/** The popup's answer a load carries, or null when this load is not a popup's return. Pure. */
export function readPopupReturn(search: string): SignInResult | null {
  const q = new URLSearchParams(search);
  if (q.get("popup") !== "1") return null;
  const result = q.get("auth") as SignInResult["result"] | null;
  if (result === null || !RESULTS.includes(result)) return null;
  return { type: "sx-auth", result, via: q.get("via") };
}

/**
 * In the popup: tell the opener how the sign-in ended and close. Returns true
 * when this window is such a popup (the caller then mounts nothing). A return
 * with no opener (the person opened the link in a tab of its own) is not a
 * popup: the flag is dropped and the page carries on as a redirect return.
 */
export function answerOpener(): boolean {
  const answer = readPopupReturn(window.location.search);
  if (answer === null) return false;
  const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(CHANNEL);
  channel?.postMessage(answer);
  channel?.close();
  const opener = window.opener as Window | null;
  if (opener === null || opener.closed) {
    // Cut off from its opener, or a tab of its own: close if it may (the page
    // heard the channel), else carry on here as a redirect return.
    window.close();
    if (window.closed) return true;
    const q = new URLSearchParams(window.location.search);
    q.delete("popup");
    window.history.replaceState({}, "", `${window.location.pathname}?${q}`);
    return false;
  }
  opener.postMessage(answer, window.location.origin);
  window.close();
  return true;
}

/** Stops the last sign-in's listening, when another starts. */
let stopListening: (() => void) | null = null;

/** A start route with the flags that hold: the person answered 13 or older; it opens in a popup. Pure. */
export function signInUrl(href: string, popup: boolean, over13: boolean): string {
  const flags = [...(over13 ? ["over13=1"] : []), ...(popup ? ["popup=1"] : [])];
  if (flags.length === 0) return href;
  return `${href}${href.includes("?") ? "&" : "?"}${flags.join("&")}`;
}

/**
 * In the page: open `href` (a provider's start route) in the sign-in popup and
 * call `onDone` with the popup's answer. `null` says the popup seems closed
 * with no answer yet: the page re-reads who is signed in, and an answer that
 * comes after it is still heard (until the next sign-in starts). A blocked popup is a redirect instead (`onDone` never runs:
 * the page leaves). `over13` says the age question is already answered; without
 * it a sign-in that has no account yet comes back `age`, nothing kept.
 */
export function startSignIn(href: string, over13: boolean, onDone: (answer: SignInResult | null) => void): void {
  const popup = window.open(signInUrl(href, true, over13), "sx-signin", "width=520,height=720");
  if (popup === null) {
    window.location.assign(signInUrl(href, false, over13));
    return;
  }
  stopListening?.();
  let done = false;
  const hear = (data: unknown): void => {
    const said = data as Partial<SignInResult> | null;
    if (done || said?.type !== "sx-auth" || !RESULTS.includes(said.result as SignInResult["result"])) return;
    done = true;
    stop();
    onDone({ type: "sx-auth", result: said.result as SignInResult["result"], via: said.via ?? null });
  };
  const onMessage = (event: MessageEvent): void => {
    if (event.origin === window.location.origin) hear(event.data);
  };
  const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(CHANNEL);
  if (channel) channel.onmessage = (event) => hear(event.data);
  window.addEventListener("message", onMessage);
  const watch = window.setInterval(() => {
    if (!popup.closed) return;
    window.clearInterval(watch);
    onDone(null);
  }, 500);
  const stop = (): void => {
    window.removeEventListener("message", onMessage);
    window.clearInterval(watch);
    channel?.close();
    if (stopListening === stop) stopListening = null;
  };
  stopListening = stop;
}
