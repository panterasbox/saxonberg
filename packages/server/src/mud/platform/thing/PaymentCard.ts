/**
 * PaymentCard — the carryable payment credential: a `Thing` you hold (and
 * can lose), 1:1 with one account. ⭐ It is made out to one person (food-and-drink
 * R28): it pays for whoever owns that account, or buys for the house that does, and
 * for nobody else. A finder is refused, so a lost one costs a new card and no money.
 *
 * ⭐ Listed in an NPC's `props:` it is made out to that NPC, once, as their belongings
 * are first stood up (`Patron.takeUpCards`). No code deals an NPC one of its own.
 *
 * A thin {@link CredentialWalletMixin} holder over a corporeal base: it carries
 * one `payment` credential record (seeded empty, linked + capped at issue by
 * `BankingApi.issueCard`) and affords the payment verbs via its `inventory`
 * bucket. The travel card is the sibling holder that affords nothing.
 */

import Good from "../../lib/stuff/Good";
import { CredentialWalletMixin } from "../../lib/credential/CredentialWallet";
import type { CredentialKind } from "../../lib/credential/Credential";
import type { CommandContributions } from "../../api/command";

export default class PaymentCard extends CredentialWalletMixin(Good) {
  /** Born holding one (empty) payment credential record. */
  static defaultCredentialKinds: readonly CredentialKind[] = ["payment"];

  /**
   * A carried payment card affords the settlement verbs to its holder (the
   * `inventory` bucket), so you can `pay` / manage your `wallet` anywhere you
   * hold the card, not only at a bank counter.
   */
  // A card in HAND affords the wallet verbs too — the NPC hand dealt a
  // house card at hire has no implant; `wallet use house` was an unknown
  // verb to it (the libations live drive) with the card in its pocket.
  static commandContributions: CommandContributions = {
    self: [],
    peers: [],
    inventory: ["platform/cmd/banking/pay.yaml", "platform/cmd/banking/wallet.yaml"],
    environment: ["platform/cmd/banking/pay.yaml", "platform/cmd/banking/wallet.yaml"],
  };
}
