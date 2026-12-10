/**
 * BroadcastLog — the log's arithmetic (broadcast D2, D5): windows on both
 * clocks clamp at zero, stream time follows OBS's own start once known,
 * a mark with no recording has no recording window, the signal gap.
 */

import { describe, it, expect } from 'vitest';
import { BroadcastLog, type SignalReading } from '../BroadcastLog';

const T0 = 1_700_000_000_000;
const WINDOW = { backMs: 60_000, forwardMs: 15_000 };
const CHAT: SignalReading = { source: 'chat', count: 30, ratio: 3, top: null };

function open(): BroadcastLog {
  return BroadcastLog.open({ title: 'The Bobalu Show', at: T0, rec: 205_000, window: WINDOW, chapter: 'Starting Soon' });
}

describe('BroadcastLog', () => {
  it('opens with chapter 0 and an empty tally', () => {
    const log = open();
    const [first] = log.getEntries();
    expect(first).toEqual({ kind: 'chapter', at: T0, rec: 205_000, label: 'Starting Soon', n: 0 });
    expect(log.getTally()).toEqual({ players: 0, follows: 0, subs: 0 });
    expect(log.isOpen()).toBe(true);
  });

  it('clamps a window at zero on both clocks', () => {
    const log = BroadcastLog.open({ title: 't', at: T0, rec: 10_000, window: WINDOW, chapter: 'Live' });
    const m = log.addMark('mark', T0 + 20_000, 30_000, null);
    expect(log.streamWindow(m)).toEqual({ from: 0, to: 35_000 });
    expect(log.recordingWindow(m)).toEqual({ from: 0, to: 45_000 });
    const late = log.addMark('cut', T0 + 120_000, 130_000, 'oops');
    expect(log.streamWindow(late)).toEqual({ from: 60_000, to: 135_000 });
    expect(log.recordingWindow(late)).toEqual({ from: 70_000, to: 145_000 });
  });

  it('reads stream time against the log open, then against OBS once it reports', () => {
    const log = open();
    const m = log.addMark('mark', T0 + 600_000, 805_000, null);
    expect(log.streamTime(m.at)).toBe(600_000);
    log.setStreamEpoch(T0 - 30_000);
    expect(log.streamTime(m.at)).toBe(630_000);
    expect(log.streamWindow(m)).toEqual({ from: 570_000, to: 645_000 });
    // An instant before the stream's start is zero, never negative.
    expect(log.streamTime(T0 - 60_000)).toBe(0);
  });

  it('keeps a mark with no recording time — it has no recording window', () => {
    const log = open();
    const m = log.addMark('mark', T0 + 1_215_000, null, '  ');
    expect(m.rec).toBeNull();
    expect(m.label).toBeNull();
    expect(log.recordingWindow(m)).toBeNull();
    expect(log.streamWindow(m)).toEqual({ from: 1_155_000, to: 1_230_000 });
  });

  it('numbers chapters and finds the one in force; a chapter has no window', () => {
    const log = open();
    const one = log.addChapter(T0 + 270_000, null, 'the week');
    const two = log.addChapter(T0 + 1_321_000, null, 'glass');
    expect([one.n, two.n]).toEqual([1, 2]);
    expect(log.chapterAt(T0 + 1_000_000)?.label).toBe('the week');
    expect(log.chapterAt(T0 + 1_400_000)?.label).toBe('glass');
    expect(log.streamWindow(two)).toBeNull();
  });

  it('skips a signal inside the gap of another signal or a human mark, never a mark', () => {
    const log = open();
    const gap = 120_000;
    expect(log.addSignal(T0 + 500_000, null, CHAT, gap)).not.toBeNull();
    expect(log.addSignal(T0 + 619_999, null, CHAT, gap)).toBeNull();
    expect(log.addSignal(T0 + 620_000, null, CHAT, gap)).not.toBeNull();
    log.addMark('mark', T0 + 1_000_000, null, null);
    expect(log.addSignal(T0 + 1_100_000, null, CHAT, gap)).toBeNull();
    expect(log.addSignal(T0 + 900_000, null, CHAT, gap)).toBeNull();
    // A human mark lands even beside a signal.
    expect(log.addMark('cut', T0 + 621_000, null, null).kind).toBe('cut');
    expect(log.getEntries().filter((e) => e.kind === 'signal')).toHaveLength(2);
  });

  it('round-trips its data, tally and close included', () => {
    const log = open();
    log.addMark('mark', T0 + 60_000, 265_000, 'the kiln cracks');
    log.addSignal(T0 + 400_000, 605_000, { source: 'reactions', count: 41, ratio: 4.1, top: { label: 'laugh', count: 41 } }, 120_000);
    log.count('players', 1);
    log.count('subs', 5);
    log.count('follows', 0);
    log.setStreamEpoch(T0 - 1_000);
    log.close(T0 + 900_000);
    log.close(T0 + 999_000);
    const back = BroadcastLog.fromData(log.toData() as unknown as Record<string, unknown>);
    expect(back.toData()).toEqual(log.toData());
    expect(back.getEndedAt()).toBe(T0 + 900_000);
    expect(back.isOpen()).toBe(false);
    expect(back.getTally()).toEqual({ players: 1, follows: 0, subs: 5 });
  });

  it('anchors only the chapters with no recording time that fell inside the recording (D39)', () => {
    const log = BroadcastLog.open({ title: 't', at: T0, rec: null, window: WINDOW, chapter: 'Starting Soon' });
    log.addMark('mark', T0 + 1_000, null, null);
    log.addChapter(T0 + 2_000, null, 'the week');
    log.addChapter(T0 + 3_000, 9_000, 'glass');
    // The recording started after the opening chapter, before the second.
    expect(log.anchorChapters(T0 + 500)).toBe(1);
    expect(log.getEntries().map((e) => e.rec)).toEqual([null, null, 1_500, 9_000]);
    expect(log.anchorChapters(T0 - 1_000)).toBe(1);
    expect(log.getEntries()[0]?.rec).toBe(1_000);
  });

  it('throws naming the field on malformed data', () => {
    expect(() => BroadcastLog.fromData({ title: 't', startedAt: -1 })).toThrow(/startedAt/);
    expect(() => BroadcastLog.fromData({ title: 't', startedAt: 1, window: { backMs: 1 } })).toThrow(/window/);
    expect(() =>
      BroadcastLog.fromData({ title: 't', startedAt: 1, window: WINDOW, entries: [{ kind: 'nope', at: 1 }] }),
    ).toThrow(/entry 0/);
  });
});
