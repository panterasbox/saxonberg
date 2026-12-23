/**
 * `say --in <language>` (culture-language W4, D4): the controller binds the
 * handle to a `language` row and passes the speaker's answer on.
 *
 * - a word no language answers to is refused `no-such-language` with the
 *   roster — *"There's no language called "klingon". Languages: the trade
 *   tongue (trade), the hold tongue (hold)."*, word for word from the
 *   SHIPPED row;
 * - a language the speaker does not know: *"You don't speak the hold
 *   tongue."*;
 * - `--in trade` is plain `say`.
 */

import '../../../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { parse as parseYaml } from 'yaml';
import SayController from '../SayController';
import LanguageCatalogue from '../../../../catalogue/LanguageCatalogue';
import { CommandApi, type CommandContext } from '../../../../../../api/command';
import { CultureApi } from '../../../../../../api/culture';
import { StuffApi } from '../../../../../../api/stuff';
import { ContainmentApi } from '../../../../../../api/containment';
import { TestHarnessApi } from '../../../../../../api/test-harness';
import { Mml } from '../../../../../../api/mml';
import { makeStuff } from '../../../../../../lib/security/__tests__/test-setup';
import { ContainableMixin } from '../../../../../../lib/spatial/Containable';
import { SensorMixin } from '../../../../../../lib/message/Sensor';
import { VocalMixin } from '../../../../../../lib/message/Vocal';
import { NamedMixin } from '../../../../../../lib/description/Named';
import { LinguistMixin } from '../../../../../../lib/culture/Linguist';
import Place from '../../../../../../lib/stuff/Place';
import { Idea } from '../../../../../../lib/stuff/Idea';
import type { Language } from '../../../../../../lib/culture/Language';
import type { MessageFrame } from '@saxonberg/types';

const CONTENT = join(dirname(fileURLToPath(import.meta.url)), '../../../../../../../../../content');
const HOLD = '/culture/ninefold-hold/languages/hold-tongue';
const TRADE = '/platform/languages/trade';
const REASONS = '/platform/reasons/language';

const yaml = (rel: string) => parseYaml(readFileSync(join(CONTENT, rel), 'utf8')) as Record<string, unknown>;

class Speaker extends VocalMixin(LinguistMixin(SensorMixin(ContainableMixin(NamedMixin(Idea))))) {
  public received: MessageFrame[] = [];
  protected override handleMessage(frame: unknown): void {
    this.received.push(frame as MessageFrame);
  }
}

let bev: Speaker;
let refuse: ReturnType<typeof vi.fn>;
let languages: Language[];

beforeEach(() => {
  StuffApi.clearAll();
  const catalogue = CultureApi.languages();
  const hold = catalogue.remember(HOLD, catalogue.parse(yaml('cultures/content/ninefold-hold/languages/hold-tongue.yaml'), HOLD));
  const trade = catalogue.remember(TRADE, catalogue.parse(yaml('platform/content/languages/trade.yaml'), TRADE));
  languages = [hold, trade];
  // The store's `language` documents, in the store's (path) order.
  vi.spyOn(LanguageCatalogue.prototype, 'all').mockImplementation(async () => [...languages]);
  for (const leaf of ['language-not-spoken', 'no-such-language']) {
    const path = `${REASONS}/${leaf}`;
    CommandApi.reasons().forget([path]);
    CommandApi.reasons().remember(path, CommandApi.reasons().parse(yaml(`platform/content/reasons/language/${leaf}.yaml`), path));
  }
  const room = makeStuff(() => new Place());
  bev = makeStuff(() => new Speaker());
  bev.setName('Bev');
  ContainmentApi.move(bev, room);
  refuse = vi.fn();
});

afterEach(() => vi.restoreAllMocks());

async function say(message: string, language?: string): Promise<void> {
  const ctrl = makeStuff(() => new SayController());
  const context = { commandGiver: bev, note: vi.fn(), refuse } as unknown as CommandContext;
  await TestHarnessApi.actAs(bev as never, () => ctrl.execute({ message, language } as never, context));
}

/** The refusal's line, worded by its shipped row. */
async function refusedLine(): Promise<string> {
  const r = refuse.mock.calls.at(-1)?.[0] as { reason: string; facts: Record<string, unknown> };
  const worded = await CommandApi.wordReason(`${REASONS}/${r.reason}`, r.facts);
  return Mml.stripTags(worded!.line.toString());
}

describe('say --in', () => {
  it('a language nobody has a row for is refused with the roster', async () => {
    await say('Hello', 'klingon');
    expect(await refusedLine()).toBe(
      'There\'s no language called "klingon". Languages: the trade tongue (trade), the hold tongue (hold).',
    );
    expect(bev.received).toHaveLength(0);
  });

  it('a language you do not speak is refused', async () => {
    await say('Where is the ale?', 'hold');
    expect(await refusedLine()).toBe("You don't speak the hold tongue.");
    expect(bev.received).toHaveLength(0);
  });

  it('--in trade is plain say', async () => {
    await say('Hello', 'trade');
    expect(refuse).not.toHaveBeenCalled();
    expect(bev.received[0]!.body).toBe('You say, <speech>"Hello"</speech>');
    expect(bev.received[0]!.meta.language).toBeUndefined();
  });
});
