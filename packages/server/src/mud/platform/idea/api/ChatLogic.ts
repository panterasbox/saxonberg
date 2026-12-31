// ChatLogic — the hot-reloadable logic singleton behind ChatApi.
// (Doc comment lives on the class declaration below so @internal lands
// on the reflection TypeDoc emits, not on the module.)

import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { StuffApi } from '../../../api/stuff';
import { DiagnosticApi } from '../../../api/diagnostics';
import { ExecutionContextApi } from '../../../api/execution-context';
import { Stuff } from '../../../lib/stuff/Stuff';
import type Subject from '../../../lib/forum/Subject';
import type { ChannelAnonymity, ChannelPosting } from '../../../lib/forum/Subject';
import type { SubjectAnswer } from '../../../api/subject';
import type { AdHocChannel } from '../../../lib/social/AdHocChannel';
import type ChannelCatalogue from '../catalogue/ChannelCatalogue';
import type {
  Announcer,
  ChannelHistoryResult,
  ChannelNamed,
  ChannelSubscription,
  ChatLineAnswer,
  ChatLineRef,
  ChatPinsResult,
} from '../catalogue/ChannelCatalogue';
import { TemplatePaths } from '../../../lib/paths';
import type { MentionPick } from '../../../lib/wiki/render';

const CATALOGUE_PATH = TemplatePaths.channelCatalogue;

const ChatApiCallers = SecurityPolicies.FromModule('/api/chat#ChatApi');
/** The F2 actor face (SubjectSubscriber hosts) forwards here as the actor. */
const ChatActorCallers = SecurityPolicies.AnyOf(
  ChatApiCallers,
  SecurityPolicies.AllOf(
    SecurityPolicies.FromMixin('SubjectSubscriberMixin'),
    SecurityPolicies.SelfSubject(0),
  ),
);

/**
 * ⭐ A person's own act on a chat line (forums D17–D19): only the actor face,
 * and only as the person themselves — there is no Api door to edit, retract
 * or pin as somebody else.
 */
const ChatSelfCallers = SecurityPolicies.AllOf(
  SecurityPolicies.FromMixin('SubjectSubscriberMixin'),
  SecurityPolicies.SelfSubject(0),
);

/**
 * ChatLogic — the hot-reloadable logic singleton behind {@link ChatApi}.
 *
 * Lives at `/platform/idea/api/chat` (a stateless `Stuff` singleton, no backing
 * `Template`); `ChatApi`'s public statics forward here via
 * `StuffApi.singletonSync`. Any module that grabs this singleton and
 * calls a method other than through the Api gets `SecurityError`.
 *
 * Stateless by construction (no `onCreate` override). Every public
 * method resolves the `ChannelCatalogue` through the module-private
 * `requireCatalogue` free function (off-class, ungated, un-callable from
 * outside) which holds the memoized catalogue ref — so there are no
 * intra-singleton self-calls and the plain `FromModule` gate suffices
 * per method.
 *
 * The gate is applied **per public method**, not at the class level —
 * see {@link MaterialLogic} for why.
 *
 * @internal
 */
@Unshadowable
export class ChatLogic extends ApiLogic {
  /** See {@link ChatApi.resolveFor}. */
  @CallSecurity(ChatApiCallers)
  public async resolveFor(actor: Stuff, word: string): Promise<ChannelNamed> {
    return (await requireCatalogue()).resolveFor(actor, word);
  }

  /** See {@link ChatApi.resolveHandleForActor}. */
  @CallSecurity(ChatActorCallers)
  public async resolveHandleForActor(
    actor: Stuff,
    handle: string
  ): Promise<AdHocChannel | null> {
    return (await requireCatalogue()).resolveHandleForActor(actor, handle);
  }

  /** See {@link ChatApi.openAdHoc}. */
  @CallSecurity(ChatActorCallers)
  public async openAdHoc(
    creator: Stuff,
    members: Iterable<Stuff>
  ): Promise<AdHocChannel> {
    return (await requireCatalogue()).openAdHoc(creator, members);
  }

  /** See {@link ChatApi.postToChannel}. */
  @CallSecurity(ChatActorCallers)
  public async postToChannel(
    speaker: Stuff,
    channel: Subject,
    body: string,
    opts?: { anonymous?: boolean; picks?: readonly MentionPick[] }
  ): Promise<void> {
    return (await requireCatalogue()).postToChannel(speaker, channel, body, opts);
  }

  /** See {@link ChatApi.attachChat}. */
  @CallSecurity(ChatApiCallers)
  public async attachChat(actor: Stuff, word: string): Promise<SubjectAnswer> {
    return (await requireCatalogue()).attachChat(actor, word);
  }

  /** See {@link ChatApi.setAnonymity}. */
  @CallSecurity(ChatApiCallers)
  public async setAnonymity(
    actor: Stuff,
    word: string,
    anonymity: ChannelAnonymity
  ): Promise<SubjectAnswer> {
    return (await requireCatalogue()).setAnonymity(actor, word, anonymity);
  }

  /** See {@link ChatApi.setPosting}. */
  @CallSecurity(ChatApiCallers)
  public async setPosting(word: string, posting: ChannelPosting): Promise<SubjectAnswer> {
    const actor: unknown = ExecutionContextApi.getActor();
    if (!(actor instanceof Stuff)) throw new Error('ChatApi.setPosting: nobody is acting');
    return (await requireCatalogue()).setPosting(actor, word, posting);
  }

  /** See {@link ChatApi.announce}. */
  @CallSecurity(ChatApiCallers)
  public async announce(by: Announcer, at: string, key: string, reason: string, facts: Readonly<Record<string, unknown>>): Promise<void> {
    // The act it tells of is done (and may be told at boot, before anybody is let in): nothing here is thrown back at it.
    try {
      await (await requireCatalogue()).announce(by, at, key, reason, facts);
    } catch (err) {
      const message = `the feed ${at} could not be posted to: ${err instanceof Error ? err.message : String(err)}`;
      await DiagnosticApi.record({ path: by.path, message, stack: err instanceof Error ? (err.stack ?? null) : null }).catch(
        (lost: unknown) => console.warn(`ChatLogic.announce: ${message}; the diagnostic was not kept`, lost),
      );
    }
  }

  /** See {@link ChatApi.historyFor}. */
  @CallSecurity(ChatApiCallers)
  public async historyFor(reader: Stuff, word: string): Promise<ChannelHistoryResult> {
    return (await requireCatalogue()).historyFor(reader, word);
  }

  /** See {@link ChatApi.visibleChannels}. */
  @CallSecurity(ChatActorCallers)
  public async visibleChannels(
    actor: Stuff
  ): Promise<{ persistent: Subject[]; adHoc: AdHocChannel[] }> {
    return (await requireCatalogue()).visibleChannels(actor);
  }

  /** See {@link ChatApi.getSubscription}. */
  @CallSecurity(ChatActorCallers)
  public async getSubscription(
    avatar: Parameters<ChannelCatalogue['getSubscription']>[0],
    channel: Subject
  ): Promise<ChannelSubscription> {
    return (await requireCatalogue()).getSubscription(avatar, channel);
  }

  /** See {@link ChatApi.setSubscription}. */
  @CallSecurity(ChatActorCallers)
  public async setSubscription(
    avatar: Parameters<ChannelCatalogue['setSubscription']>[0],
    channel: Subject,
    next: Partial<ChannelSubscription>
  ): Promise<ChannelSubscription> {
    return (await requireCatalogue()).setSubscription(avatar, channel, next);
  }

  /**
   * The person coming online joins again every channel they joined —
   * the both-way introductions ({@link ChannelCatalogue.introduceOnLogin}).
   * Reached only through the actor face ({@link SubjectSubscriber.introduceOnChannels}).
   */
  @CallSecurity(ChatActorCallers)
  public async introduceOnLogin(
    avatar: Parameters<ChannelCatalogue['introduceOnLogin']>[0]
  ): Promise<void> {
    return (await requireCatalogue()).introduceOnLogin(avatar);
  }

  /** `chat edit <#> <message>` — the line's author, as themselves (D18). */
  @CallSecurity(ChatSelfCallers)
  public async editLine(editor: Stuff, ref: ChatLineRef, text: string): Promise<ChatLineAnswer> {
    return (await requireCatalogue()).editLine(editor, ref, text);
  }

  /** `chat delete <#>` — the line's author retracts it (D18). */
  @CallSecurity(ChatSelfCallers)
  public async retractOwnLine(author: Stuff, ref: ChatLineRef): Promise<ChatLineAnswer> {
    return (await requireCatalogue()).retractOwnLine(author, ref);
  }

  /** `chat pin <#>` / `chat unpin <#>` — the channel's holder or a seat reaching it (D19). */
  @CallSecurity(ChatSelfCallers)
  public async pinLine(actor: Stuff, ref: ChatLineRef, on: boolean): Promise<ChatLineAnswer> {
    return (await requireCatalogue()).pinLine(actor, ref, on);
  }

  /** `chat pins <channel>` — its pinned lines, for a reader (D19). */
  @CallSecurity(ChatSelfCallers)
  public async pinsFor(reader: Stuff, word: string): Promise<ChatPinsResult> {
    return (await requireCatalogue()).pinsFor(reader, word);
  }

  /** See {@link ChatApi.promoteAdHoc}. */
  @CallSecurity(ChatApiCallers)
  public async promoteAdHoc(
    handle: string,
    name: string,
    promoter: Stuff
  ): Promise<SubjectAnswer> {
    return (await requireCatalogue()).promoteAdHoc(handle, name, promoter);
  }

  /** See {@link ChatApi.catalogue}. */
  @CallSecurity(ChatApiCallers)
  public async catalogue(): Promise<ChannelCatalogue> {
    return requireCatalogue();
  }
}

// ---------------------------------------------------------------------------
// Helpers (module-private, off-class, not part of the public surface).
// ---------------------------------------------------------------------------

/**
 * Memoized catalogue ref. The logic singleton itself is HMR-reloaded as
 * a whole (`dest /platform/idea/api/chat`); this cache lives at module scope and
 * resets with the module on reload.
 */
let catalogueRef: ChannelCatalogue | null = null;

async function requireCatalogue(): Promise<ChannelCatalogue> {
  if (catalogueRef) return catalogueRef;
  catalogueRef = await StuffApi.singleton<ChannelCatalogue>(CATALOGUE_PATH);
  return catalogueRef;
}
