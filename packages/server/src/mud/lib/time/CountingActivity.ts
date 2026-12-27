/**
 * CountingActivity — counting a span off in your head. It takes the attention
 * and nothing else: hands, feet and voice are free. Starting another count
 * replaces it, and being interrupted loses it.
 */

import type { AbortReason } from '@saxonberg/types';
import type { Stuff } from '../stuff/Stuff';
import type { Engaged, EngagementSlot } from '../activity/Engaged';
import type { DurativeActivity } from '../../api/scheduler';
import { GrammarApi } from '../../api/grammar';
import { MessageApi } from '../../api/message';
import { Mml } from '../../api/mml';

export const COUNTING_ACTIVITY_TYPE = 'counting' as const;

export class CountingActivity implements DurativeActivity {
  engagementId = '';
  readonly type = COUNTING_ACTIVITY_TYPE;
  startedAt = 0;
  readonly slots: ReadonlySet<EngagementSlot> = new Set<EngagementSlot>(['attention']);
  readonly interruptibleBy: ReadonlySet<AbortReason> = new Set<AbortReason>();
  readonly cancelable = true;
  readonly replaceableBy: readonly string[] = [COUNTING_ACTIVITY_TYPE];

  /**
   * @param spanS what they mean to count, real seconds
   * @param duration how long their count of it really takes, game ms
   */
  constructor(
    readonly actor: Stuff & Engaged,
    private readonly spanS: number,
    readonly duration: number,
  ) {}

  onStart(): void {
    this.startedAt = Date.now();
  }

  onComplete(): void {
    const span = this.spanS < 60 ? `${GrammarApi.inWords(Math.round(this.spanS))} seconds` : GrammarApi.spanInWords(this.spanS);
    // *a minute*, *an hour*: one of them, and nothing over.
    const have = GrammarApi.withoutArticle(span).includes(' ') ? 'have' : 'has';
    MessageApi.scene(this.actor).topic('session.notice').toSelf(Mml.compose`About ${span} ${have} gone by, you reckon.`).send();
  }

  onAbort(_reason: AbortReason): void {}

  getHost(): Stuff {
    return this.actor;
  }
}
