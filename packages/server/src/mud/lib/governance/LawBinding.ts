/**
 * The law binding — code bound to the clause of law it enforces (standing
 * plan D24–D26; labor-standing slate § 9c *The binding*). A decorator that
 * binds code to law: the `lib/governance/` module category the owner signed
 * off (not a security concern, so not `lib/security/`).
 *
 * ```ts
 *   @law(LawClause.MoneyConserved)
 *   public async settle(...) { ... }
 * ```
 *
 * ⭐ **Inert.** No outcome may depend on a description: the decorator
 * stamps the method as a binding (`SecurityApi._markLawMethod`) and returns
 * its descriptor unchanged. The call-security gate, which already
 * intercepts every proxied call, notes a marked method's binding for the
 * running act's play record (once per act) — what a player's 10 minutes
 * ran. Who is credited for a binding, and whether it is VERIFIED, is never
 * read here: `pnpm gen:laws` runs each clause's test (`*.law.test.ts`) and
 * records which bindings it exercised, and `pnpm gen:authorship` blames
 * each binding's member into the projection the game reads. `coverage` and
 * `credits` are read from this source by those scripts, never at run time.
 *
 * ⚠ `lint:laws` holds this file to importing nothing but `SecurityApi`,
 * every `LawClause` id to a provision of shipped law, and every binding to
 * the digests its clause test last passed at — an edited binding fails
 * until `pnpm gen:laws` runs its test again.
 */

import { SecurityApi } from '../../api/security';

/**
 * ⭐ The clauses the probe binds — typed ids, so a clause test and a
 * binding name the same provision, and a renamed one breaks both at
 * compile time. A citation is `<law's leaf>/<provision id>`, as the law
 * catalogue reads it.
 */
export const LawClause = {
  /** The Money Act 2.1 — money is conserved (a sale moves it, never makes it). */
  MoneyConserved: 'money-act/2.1',
  /** Newton's law of cooling 1.1 — a body's temperature moves toward its surroundings'. */
  NewtonCooling: 'newton-cooling/1.1',
  /** The Votes Act 4.1 — the double majority: yea outweighs nay by standing AND outnumbers it by head. */
  DoubleMajority: 'votes-act/4.1',
  /** The Votes Act 4.4 — by standing: yea outweighs nay by the house's standing. */
  ByStanding: 'votes-act/4.4',
  /** The Standing Act B.1 — moderation pay is pledged until the hold or its case is final. */
  PledgedUntilFinal: 'standing-act/B.1',
} as const;

/** One clause id. */
export type LawClauseId = (typeof LawClause)[keyof typeof LawClause];

/** What a binding declares beside its clause (read from source by the scripts, never at run time). */
export interface LawBindingOptions {
  /** How much of the clause this code implements when several pieces satisfy it (default: equal). */
  coverage?: number;
  /** Whose authorship the clause's share credits: the module's (`code`, the default) or the rows it consumed (`data`). */
  credits?: 'code' | 'data';
}

/**
 * ⭐ Bind a method to the clause of law it enforces. Instance or static;
 * the binding is `<clause>#<member>` — the member's name, never the
 * class's, which the build may rename (`lint:laws` holds one clause's
 * bindings to distinct member names).
 */
export function law(clause: LawClauseId, _options?: LawBindingOptions) {
  return function (target: object, member: string, descriptor: PropertyDescriptor): PropertyDescriptor {
    const cls = typeof target === 'function' ? target : (target as { constructor: object }).constructor;
    SecurityApi._markLawMethod(cls, member, `${clause}#${member}`);
    return descriptor;
  };
}
