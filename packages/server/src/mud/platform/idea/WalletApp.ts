/**
 * WalletApp — the wallet, as an app on your line (the Exchange build). It
 * HOLDS nothing: every credential an institution issues you — the payment
 * link, TPA clearance, the keychain, your app licenses — is the character's
 * own state (`CredentialWalletMixin` on the body, carried to its other
 * bodies by the `Line` fork slice). The app is how you see and use them: it
 * affords the payment verbs (`pay`, `wallet`) to the person who runs it.
 * Row: `/platform/idea/app/wallet`. A floor app (`floor: true`) — it can't be
 * uninstalled.
 */

import App from "./App";
import { TemplatePaths } from "../../lib/paths";
import type { CommandContributions } from "../../api/command";
import { MixinApi } from "../../api/mixin";
import type { Stuff } from "../../lib/stuff/Stuff";
import type { CredentialWallet } from "../../lib/credential/CredentialWallet";

export default class WalletApp extends App {
  static readonly TEMPLATE_PATH = TemplatePaths.walletApp;

  /** The person whose credentials this wallet shows — its host. */
  getWallet(): (Stuff & CredentialWallet) | null {
    const host = this.getHost();
    return host !== null && MixinApi.isCredentialWallet(host) ? host : null;
  }

  /**
   * The wallet app affords the payment verbs to its host. Carried via the
   * `self` bucket (an app confers its `self` verbs to the host).
   */
  static commandContributions: CommandContributions = {
    // ⚠ `draw` and `fulfill` rode this list until controllers-are-io W7
    // and are `house draw` / `job fulfill` now — subcommands of the noun
    // whose book they write, afforded to every character by `Persona`.
    self: [
      "platform/cmd/banking/pay.yaml",
      "platform/cmd/banking/wallet.yaml",
      // ⚠ `watch` rode this list for one build and was removed. Two
      // reasons, and the second is the one that generalizes:
      //   1. it SHADOWED the livestream `watch` — and because this
      //      wallet is born-with, it did so for every character alive.
      //   2. a wallet is not why you can stand a post. `fulfill` earned
      //      its place here (the implant logs the delivery); `watch`
      //      had no such story, and reaching for the wallet because it
      //      is the thing everybody has is how a host goes wrong.
      // Standing a watch is now derived from PRESENCE and needs no verb.
    ],
    peers: [],
    environment: [],
  };
}
