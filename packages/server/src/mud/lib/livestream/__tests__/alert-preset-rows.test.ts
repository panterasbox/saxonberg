/**
 * The nine shipped `alert-preset` rows (broadcast D9) — each reads through
 * `AlertPreset`, and its words render to the requirements' words VERBATIM:
 * linked names the character, unlinked names the platform name and ends with
 * the door, a raid's two forms are the same words, and `tip`, `arrival` and
 * `verdict` have no unlinked form. A rehearsal is named *Rehearsal*.
 */

import '../../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { parse } from 'yaml';
import { STREAM_ALERT_KINDS } from '@saxonberg/types';
import { AlertPreset } from '../AlertPreset';
import { ProseApi } from '../../../api/prose';
import { Mml } from '../../../api/mml';

const DIR = fileURLToPath(new URL('../../../../../../content/platform/content/alert-presets/', import.meta.url));
const DOOR = (platform: string) => ` Link your ${platform} at panterasbox.com and the realm will know your name.`;

const preset = (kind: string): AlertPreset =>
  AlertPreset.fromData(kind, parse(readFileSync(join(DIR, `${kind}.yaml`), 'utf8')) as Record<string, unknown>);

const say = (kind: string, linked: boolean, vars: Record<string, unknown>): string =>
  Mml.stripTags(ProseApi.format(preset(kind).form(linked)!.words, vars).toString()).replace(/\s+/g, ' ').trim();

describe('the shipped alert presets', () => {
  it('ships exactly one row per alert kind, each valid', () => {
    const rows = readdirSync(DIR).filter((f) => f.endsWith('.yaml')).map((f) => f.replace(/\.yaml$/, '')).sort();
    expect(rows).toEqual([...STREAM_ALERT_KINDS].sort());
    for (const kind of rows) expect(preset(kind).getKind()).toBe(kind);
  });

  it('⭐ sub / member: entered among the subscribers; a resub remains on the rolls; unlinked carries the door', () => {
    for (const kind of ['sub', 'member']) {
      expect(say(kind, true, { name: 'BlueHeron' })).toBe("The Capital House records that BlueHeron is entered among the show's subscribers.");
      expect(say(kind, true, { name: 'BlueHeron', months: 6 })).toBe('The Capital House records that BlueHeron remains on the rolls, month 6.');
    }
    expect(say('sub', false, { name: 'blueheron_tv', platform: 'Twitch' })).toBe(
      `blueheron_tv is entered among the show's subscribers.${DOOR('Twitch')}`,
    );
    expect(say('member', false, { name: 'blueheron_tv', platform: 'YouTube' })).toBe(
      `blueheron_tv is entered among the show's subscribers.${DOOR('YouTube')}`,
    );
  });

  it('gift names the burst\'s count', () => {
    expect(say('gift', true, { name: 'BlueHeron', count: 5 })).toBe('The Capital House records that BlueHeron has entered 5 names on the rolls.');
    expect(say('gift', false, { name: 'blueheron_tv', platform: 'Kick', count: 5 })).toBe(
      `blueheron_tv has entered 5 names on the rolls.${DOOR('Kick')}`,
    );
  });

  it('bits / superchat: one size, no amount; tip in the realm\'s own coin, always linked', () => {
    for (const kind of ['bits', 'superchat']) {
      expect(say(kind, true, { name: 'BlueHeron' })).toBe('The Treasury acknowledges a contribution from BlueHeron.');
      expect(say(kind, false, { name: 'blueheron_tv', platform: 'Twitch' })).toBe(
        `The Treasury acknowledges a contribution from blueheron_tv.${DOOR('Twitch')}`,
      );
    }
    expect(say('tip', true, { name: 'Iffy' })).toBe("The Treasury acknowledges a contribution from Iffy, in the realm's own coin.");
  });

  it('raid: the channel and its strength, the same words in both forms, no door', () => {
    const words = 'The Capital House receives a delegation from somechannel, 42 strong.';
    expect(say('raid', true, { name: 'somechannel', count: 42 })).toBe(words);
    expect(say('raid', false, { name: 'somechannel', count: 42 })).toBe(words);
  });

  it('arrival welcomes the character; verdict is the court\'s line; neither (nor tip) has an unlinked form', () => {
    expect(say('arrival', true, { name: 'Iffy' })).toBe('The Capital House welcomes Iffy, arrived from the stream.');
    expect(say('verdict', true, { line: 'COURT · case 7 · Bea · mute in help varied to 7 days' })).toBe(
      'COURT · case 7 · Bea · mute in help varied to 7 days',
    );
    for (const kind of ['tip', 'arrival', 'verdict']) expect(preset(kind).hasUnlinked()).toBe(false);
  });

  it('the three brands by the act\'s job', () => {
    const brands = Object.fromEntries(STREAM_ALERT_KINDS.map((k) => [k, preset(k).getBrand()]));
    expect(brands).toEqual({
      sub: 'panteras-box', gift: 'panteras-box', member: 'panteras-box', bits: 'panteras-box', superchat: 'panteras-box',
      arrival: 'saxonberg', verdict: 'saxonberg', tip: 'saxonberg',
      raid: 'bobalu',
    });
  });

  it('a rehearsal is named Rehearsal; an always-linked kind rehearses its linked form even when asked for the basic one', () => {
    const basic = preset('sub').rehearsal(true);
    expect(basic).toMatchObject({ kind: 'sub', linked: false, rehearsal: true });
    expect(say('sub', false, basic.vars)).toBe(`Rehearsal is entered among the show's subscribers.${DOOR('Twitch')}`);
    expect(preset('superchat').rehearsal(true).vars.platform).toBe('YouTube');
    expect(preset('tip').rehearsal(true).linked).toBe(true);
    expect(say('verdict', true, preset('verdict').rehearsal(false).vars)).toBe('Rehearsal');
  });
});
