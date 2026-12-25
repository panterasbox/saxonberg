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
 */

/** What the popup tells its opener. */
export interface SignInResult {
  type: "sx-auth";
  /** `success`, `age` (a new person: the question is still to be answered, and nothing was kept), or `failure`. */
  result: "success" | "age" | "failure";
  /** The provider that worked, on a success. */
  via: string | null;
}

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
  const opener = window.opener as Window | null;
  if (opener === null || opener.closed) {
    const q = new URLSearchParams(window.location.search);
    q.delete("popup");
    window.history.replaceState({}, "", `${window.location.pathname}?${q}`);
    return false;
  }
  opener.postMessage(answer, window.location.origin);
  window.close();
  return true;
}

/** A start route with the flags that hold: the person answered 13 or older; it opens in a popup. Pure. */
export function signInUrl(href: string, popup: boolean, over13: boolean): string {
  const flags = [...(over13 ? ["over13=1"] : []), ...(popup ? ["popup=1"] : [])];
  if (flags.length === 0) return href;
  return `${href}${href.includes("?") ? "&" : "?"}${flags.join("&")}`;
}

/**
 * In the page: open `href` (a provider's start route) in the sign-in popup and
 * call `onDone` once — with the popup's answer, or `null` when it closed
 * without one. A blocked popup is a redirect instead (`onDone` never runs:
 * the page leaves). `over13` says the age question is already answered; without
 * it a sign-in that has no account yet comes back `age`, nothing kept.
 */
export function startSignIn(href: string, over13: boolean, onDone: (answer: SignInResult | null) => void): void {
  const popup = window.open(signInUrl(href, true, over13), "sx-signin", "width=520,height=720");
  if (popup === null) {
    window.location.assign(signInUrl(href, false, over13));
    return;
  }
  let done = false;
  const finish = (answer: SignInResult | null): void => {
    if (done) return;
    done = true;
    window.removeEventListener("message", onMessage);
    window.clearInterval(watch);
    onDone(answer);
  };
  const onMessage = (event: MessageEvent): void => {
    if (event.origin !== window.location.origin) return;
    const data = event.data as Partial<SignInResult> | null;
    if (data?.type !== "sx-auth" || !RESULTS.includes(data.result as SignInResult["result"])) return;
    finish({ type: "sx-auth", result: data.result as SignInResult["result"], via: data.via ?? null });
  };
  window.addEventListener("message", onMessage);
  const watch = window.setInterval(() => {
    if (popup.closed) finish(null);
  }, 500);
}
