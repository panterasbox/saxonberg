/**
 * WebSocketService at the reboot's zero (live-ops D16, audit finding 8):
 * from zero until the process exits nothing new connects — the upgrade is
 * closed before the session is even read, as the booting listener closes
 * it. Before zero the upgrade goes on to the session as ever.
 */

import "../../../test-bootstrap";
import { EventEmitter } from 'node:events';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { WebSocketService } from '../WebSocketService';
import { AppApi } from '../../../mud/api/app';

describe('WebSocketService at the reboot zero', () => {
  afterEach(() => vi.restoreAllMocks());

  const upgrade = () => {
    const svc = new WebSocketService({} as never);
    const http = new EventEmitter();
    const sessionMiddleware = vi.fn();
    const wss = svc.initialize(http as never, sessionMiddleware);
    const socket = { write: vi.fn(), destroy: vi.fn() };
    http.emit('upgrade', { url: '/ws', headers: {} }, socket, Buffer.alloc(0));
    wss.close();
    return { sessionMiddleware, socket };
  };

  it('closes the upgrade at zero without reading the session', () => {
    vi.spyOn(AppApi, 'scheduledReboot').mockReturnValue({
      zero: { since: Date.now(), estimateMs: null, estimate: '' },
    } as never);
    const { sessionMiddleware, socket } = upgrade();
    expect(socket.destroy).toHaveBeenCalled();
    expect(sessionMiddleware).not.toHaveBeenCalled();
  });

  it('reads the session as ever before zero', () => {
    vi.spyOn(AppApi, 'scheduledReboot').mockReturnValue(null);
    const { sessionMiddleware, socket } = upgrade();
    expect(sessionMiddleware).toHaveBeenCalledTimes(1);
    expect(socket.destroy).not.toHaveBeenCalled();
  });
});
