/**
 * What an app's row may say it tells people (the inbox build, D7): its keys,
 * its own words, the four moments that send one with no code, and each way a
 * row is refused. ⭐ Every shipped app row that declares any reads as one.
 */

import '../../../../test-bootstrap';
import { readFileSync } from 'fs';
import { join } from 'path';
import { parse as parseYaml } from 'yaml';
import { describe, expect, it } from 'vitest';
import { AppNotifications } from '../AppNotifications';

const PLOT = '/trade/farming/idea/app/plot';
const read = (one: unknown, path = PLOT): AppNotifications => new AppNotifications(path, { done: one });
const own = '/trade/farming/reasons/plot-ready';

describe('an app’s declared notifications', () => {
  it('names what it may send, its words and what clicking it runs', () => {
    const n = read({ reason: own, runs: 'plot' });
    expect(n.named('done')).toEqual({ key: 'done', reason: own, runs: 'plot', when: null });
    expect(n.named('other')).toBeNull();
    expect(n.any()).toBe(true);
    expect(new AppNotifications(PLOT, undefined).any()).toBe(false);
  });

  it('⭐ each of the four moments sends its own, and no other', () => {
    const at = (when: unknown): AppNotifications => read({ reason: own, when });
    expect(at('restored').sentAt({ at: 'restored' })).toEqual(['done']);
    expect(at('reached').sentAt({ at: 'restored' })).toEqual([]);
    expect(at({ acted: 'plot' }).sentAt({ at: 'acted', verb: 'plot' })).toEqual(['done']);
    expect(at({ acted: 'plot' }).sentAt({ at: 'acted', verb: 'look' })).toEqual([]);
    expect(at({ client: 'theme' }).sentAt({ at: 'client', key: 'theme' })).toEqual(['done']);
    expect(at({ client: 'theme' }).sentAt({ at: 'acted', verb: 'theme' })).toEqual([]);
    expect(read({ reason: own }).sentAt({ at: 'restored' })).toEqual([]);
  });

  it.each([
    ['a moment of its own invention', { reason: own, when: 'midnight' }, /not a moment/],
    ['two moments at once', { reason: own, when: { acted: 'a', client: 'b' } }, /not a moment/],
    ['no words', { runs: 'plot' }, /names no reason/],
    ['an unknown key', { reason: own, loud: true }, /unknown key 'loud'/],
    ['an empty command', { reason: own, runs: ' ' }, /command line/],
  ])('refuses %s', (_what, one, why) => {
    expect(() => read(one)).toThrow(why);
  });

  it('⭐ its words are its own: never the platform’s, nor another pack’s', () => {
    expect(() => read({ reason: 'court-notice-decided' })).toThrow(/not under the app's own root/);
    expect(() => read({ reason: '/trade/farmingx/reasons/a' })).toThrow(/own root/);
    expect(() => read({ reason: own }, '/home/bo/elsewhere')).toThrow(/own root/);
    // The platform's own apps name the platform's reasons.
    expect(read({ reason: 'message-said' }, '/platform/idea/app/messages').any()).toBe(true);
  });

  it.each([
    ['../content/platform/content/platform/idea/app/messages.yaml', '/platform/idea/app/messages', ['message']],
    ['../content/platform/content/platform/idea/app/calendar.yaml', '/platform/idea/app/calendar', ['missed']],
  ])('the shipped row %s declares what its class sends', (file, path, keys) => {
    const row = parseYaml(readFileSync(join(process.cwd(), file), 'utf8')) as { data: { notifications: Record<string, unknown> } };
    const n = new AppNotifications(path, row.data.notifications);
    for (const key of keys) expect(n.named(key)).not.toBeNull();
  });

  it('⭐ what a click runs is one line: a second would be sent behind the one that is shown', () => {
    const row = (runs: string) => () => new AppNotifications('/test/pack/idea/app/a', { k: { reason: '/test/pack/reasons/r', runs } });
    expect(row('score')).not.toThrow();
    expect(row('score\npay bo 100')).toThrow(/command line/);
  });
});
