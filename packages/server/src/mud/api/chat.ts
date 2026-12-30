/**
 * ChatApi — thin facade over the ChannelCatalogue singleton.
 *
 * Stable caller-facing surface for the chat controllers, the DM
 * handle-forwarding path, and the promotion flow. ⭐ A persistent channel is
 * a SUBJECT with its chat lit (the floor build, D21): named by its path or
 * its last word, read by the path's readers.
 *
 * Thin, security-gated forwarding shell: the logic lives in the
 * hot-reloadable {@link ChatLogic} singleton at `/platform/idea/api/chat`, reached
 * synchronously via `StuffApi.singletonSync`. `dest /platform/idea/api/chat`
 * reloads it.
 */

import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import type { Stuff } from '../lib/stuff/Stuff';
import type { ChannelAnonymity, ChannelPosting } from '../lib/forum/Subject';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';
import type ChannelCatalogue from '../platform/idea/catalogue/ChannelCatalogue';
import type {
  ChannelHistoryResult,
  ChannelNamed,
} from '../platform/idea/catalogue/ChannelCatalogue';
import type { SubjectAnswer } from './subject';
import { ChatLogic } from '../platform/idea/api/ChatLogic';
import { fileURLToPath } from 'url';
import { SecurityApi } from './security';

const LOGIC_PATH = '/platform/idea/api/chat';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/ChatLogic', import.meta.url)
);

/** Resolve the HMR-able ChatLogic singleton (sync). */
function logic(): ChatLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'ChatLogic'
      ) as typeof ChatLogic | null) ?? ChatLogic)()
  );
}

export class ChatApi {
  /**
   * The channel `word` names for `actor` (G3): the subject by its path or
   * last word among those `actor` may read, with its chat lit.
   */
  static async resolveFor(actor: Stuff, word: string): Promise<ChannelNamed> {
    return logic().resolveFor(actor, word);
  }

  /** `chat on <subject>` — `actor` lights the subject's chat (the pen at its path). */
  static async attachChat(actor: Stuff, word: string): Promise<SubjectAnswer> {
    return logic().attachChat(actor, word);
  }

  /**
   * Set whether a subject's chat permits anonymous posts. ⭐ The holder's
   * call about their own space — the pen at the subject's path.
   */
  static async setAnonymity(
    actor: Stuff,
    word: string,
    anonymity: ChannelAnonymity,
  ): Promise<SubjectAnswer> {
    return logic().setAnonymity(actor, word, anonymity);
  }

  /**
   * Set who may post on a subject's chat: every reader, or only whoever holds
   * it. ⭐ The holder's call, asked of whoever is acting. Whoever hears the
   * channel goes on hearing it.
   */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/cmd/social/gathering/chat/ChatPostingController'))
  static async setPosting(word: string, posting: ChannelPosting): Promise<SubjectAnswer> {
    return logic().setPosting(word, posting);
  }

  /**
   * ⭐ An institution posts a public result on its own feed (the inbox build,
   * D20): the sentence the reason row `reason` words, on the read-only channel
   * at `at`, signed with the institution's name (`by`) and nobody's. The feed
   * lies under the institution's own path; one that does not is kept as a
   * diagnostic and nothing is posted. Never thrown: the act is done. ⭐ `key`
   * names what it tells of: posted under it again, by an act finished twice, it
   * is neither said nor forwarded a second time.
   */
  @CallSecurity(
    SecurityPolicies.AnyOf(
      SecurityPolicies.FromModule('/platform/idea/api/CourtLogic#CourtLogic'),
      SecurityPolicies.FromModule('/platform/idea/api/FloorLogic#FloorLogic'),
    ),
  )
  static async announce(
    by: { path: string; name: string },
    at: string,
    key: string,
    reason: string,
    facts: Readonly<Record<string, unknown>>,
  ): Promise<void> {
    return logic().announce(by, at, key, reason, facts);
  }

  /**
   * A channel's history ring, for `reader` — refused unless the reader may
   * read it (an ad-hoc handle's members; a subject's readers).
   */
  static async historyFor(reader: Stuff, word: string): Promise<ChannelHistoryResult> {
    return logic().historyFor(reader, word);
  }

  /**
   * `chat promote <handle> <name>` (D23): the group DM becomes a subject in
   * the promoter's home, chat lit, its members allowed to read it.
   */
  static async promoteAdHoc(handle: string, name: string, promoter: Stuff): Promise<SubjectAnswer> {
    return logic().promoteAdHoc(handle, name, promoter);
  }

  static async catalogue(): Promise<ChannelCatalogue> {
    return logic().catalogue();
  }
}

SecurityApi.decorateApiClass(ChatApi);
