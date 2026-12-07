/**
 * ObsLink — Rodney's OBS report (broadcast D3), against an injected
 * obs-websocket: identify, poll both statuses every 5 s, report at the
 * first answer, on a change of recording or streaming, and every 10 s
 * otherwise; reconnect after a drop; stop closes everything.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ObsLink, type ObsReport, type ObsSocket } from '../obs';

class FakeObs implements ObsSocket {
  sent: Array<{ op: number; d: Record<string, unknown> }> = [];
  closed = false;
  onopen: ((ev: unknown) => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onclose: ((ev: { code?: number }) => void) | null = null;
  onerror: ((ev: unknown) => void) | null = null;
  send(data: string): void {
    this.sent.push(JSON.parse(data));
  }
  close(): void {
    this.closed = true;
  }
  serve(op: number, d: Record<string, unknown>): void {
    this.onmessage?.({ data: JSON.stringify({ op, d }) });
  }
  requests(): string[] {
    return this.sent.filter((m) => m.op === 6).map((m) => String(m.d.requestType));
  }
  /** Answer every request still unanswered with the given state. */
  answer(state: { record: [boolean, number]; stream: [boolean, number] }): void {
    for (const m of this.sent.filter((x) => x.op === 6 && !x.d.answered)) {
      m.d.answered = true;
      const [active, ms] = m.d.requestType === 'GetRecordStatus' ? state.record : state.stream;
      this.serve(7, {
        requestType: m.d.requestType,
        requestId: m.d.requestId,
        requestStatus: { result: true },
        responseData: { outputActive: active, outputDuration: ms },
      });
    }
  }
}

const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

describe('ObsLink', () => {
  let sockets: FakeObs[];
  let reports: ObsReport[];
  let link: ObsLink;
  let now: number;

  beforeEach(() => {
    vi.useFakeTimers();
    sockets = [];
    reports = [];
    now = 1_000_000;
    link = new ObsLink({
      url: 'ws://localhost:4455',
      report: (r) => reports.push(r),
      open: () => {
        const s = new FakeObs();
        sockets.push(s);
        return s;
      },
      now: () => now,
    });
    link.start();
  });

  afterEach(() => {
    link.stop();
    vi.useRealTimers();
  });

  const identify = async (s: FakeObs) => {
    s.serve(0, { rpcVersion: 1 });
    await flush();
    s.serve(2, { negotiatedRpcVersion: 1 });
  };

  it('identifies, asks both statuses, and reports at the first answer', async () => {
    const s = sockets[0]!;
    await identify(s);
    expect(s.sent[0]).toEqual({ op: 1, d: { rpcVersion: 1 } });
    expect(s.requests()).toEqual(['GetRecordStatus', 'GetStreamStatus']);
    s.answer({ record: [true, 205_000], stream: [true, 270_000] });
    expect(reports).toEqual([{ recording: true, recordMs: 205_000, streaming: true, streamMs: 270_000 }]);
  });

  it('polls every 5 s and re-sends an unchanged report only on the 10 s heartbeat', async () => {
    const s = sockets[0]!;
    await identify(s);
    s.answer({ record: [true, 1000], stream: [true, 2000] });
    now += 5000;
    vi.advanceTimersByTime(5000);
    expect(s.requests()).toHaveLength(4);
    s.answer({ record: [true, 6000], stream: [true, 7000] });
    expect(reports).toHaveLength(1);
    now += 5000;
    vi.advanceTimersByTime(5000);
    s.answer({ record: [true, 11_000], stream: [true, 12_000] });
    expect(reports).toHaveLength(2);
    expect(reports[1]!.recordMs).toBe(11_000);
  });

  it('reports at once when recording stops, with no recording time', async () => {
    const s = sockets[0]!;
    await identify(s);
    s.answer({ record: [true, 1000], stream: [true, 2000] });
    now += 5000;
    vi.advanceTimersByTime(5000);
    s.answer({ record: [false, 0], stream: [true, 7000] });
    expect(reports).toHaveLength(2);
    expect(reports[1]).toEqual({ recording: false, recordMs: null, streaming: true, streamMs: 7000 });
  });

  it('reconnects after a drop and stops polling the dead socket', async () => {
    const s = sockets[0]!;
    await identify(s);
    s.onclose?.({ code: 1006 });
    vi.advanceTimersByTime(5000);
    expect(sockets).toHaveLength(2);
    expect(s.requests()).toHaveLength(2);
  });

  it('stop closes the socket and never reconnects', async () => {
    const s = sockets[0]!;
    await identify(s);
    link.stop();
    expect(s.closed).toBe(true);
    vi.advanceTimersByTime(60_000);
    expect(sockets).toHaveLength(1);
  });
});
