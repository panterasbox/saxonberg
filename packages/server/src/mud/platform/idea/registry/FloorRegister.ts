/**
 * FloorRegister — the legislature's books (floor S4): the register that
 * files the `bill` documents and the `election` documents of the
 * Compact's legislature.
 *
 * ⭐ **A member files; the legislature keeps the book** (the register's
 * reason, document-store.md): a bill is filed by whoever wrote it, but its
 * record lives on the legislature's branch, where its author cannot edit
 * it. So the bill is written through the register transport
 * (`DocumentApi.saveToRegister`), never the plain save — the ordinary gate
 * would refuse the author (the branch is the executive's) and admit the
 * branch's titleholder, who must not hold this pen either.
 *
 * One class, one row per book, in its family folder: `/compact/legislature/floor-register/bill`
 * declares `registerPrefix: /compact/legislature/bills`, `registerOwner:
 * /compact/legislature`, `registerKind: bill`. A register keeps its OWN book
 * (the kernel checks the row sits under the owner it declares).
 *
 * Only the legislature's logic files (`FloorLogic`); every read goes to the
 * document store, where a bill is public.
 */

import { Idea } from '../../../lib/stuff/Idea';
import { RegistrarMixin, type Registrar } from '../../../lib/document/Registrar';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { DocumentApi } from '../../../api/document';
import type { Stuff, EvictionContext } from '../../../lib/stuff/Stuff';
import type { VetoResult } from '../../../lib/errors';

/** Only the legislature's logic files in its books. */
const FromFloor = SecurityPolicies.FromModule('/platform/idea/api/FloorLogic#FloorLogic');

export default class FloorRegister extends RegistrarMixin(Idea) {
  /**
   * ⚠ A register is not a cache: nothing is kept on the instance (every
   * read goes to the store). The veto keeps a singleton with a gated write
   * surface from being collected out from under an in-flight filing — the
   * herdbook's reason.
   */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'the legislature\'s register is the book itself' };
  }

  /**
   * File (or file again) the record numbered `n` in this book: written at
   * `<prefix>/<n>` — or `<prefix>/<folder>/<n>` for a book kept by house
   * (the elections: `/compact/legislature/elections/capital/1`) — through
   * the register transport. Its kind is the book's one kind; a write that
   * alters an earlier entry of a growing list is refused by the store (the
   * kind's `ledger`). The path written.
   */
  @CallSecurity(FromFloor)
  public async file(n: number, data: Record<string, unknown>, folder?: string): Promise<string> {
    if (!Number.isInteger(n) || n < 1) throw new Error(`FloorRegister.file: ${String(n)} is not a record number`);
    if (folder !== undefined && !/^[a-z]+$/.test(folder)) throw new Error(`FloorRegister.file: '${folder}' is not a folder of the book`);
    const path = folder !== undefined ? `${this.getRegisterPrefix()}/${folder}/${n}` : `${this.getRegisterPrefix()}/${n}`;
    await DocumentApi.saveToRegister(this as unknown as Stuff & Registrar, path, data);
    return path;
  }
}
