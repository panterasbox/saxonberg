/**
 * The version on every surface; a reboot says it is a reboot (live-ops W4).
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, act, fireEvent } from '@testing-library/react';
import type { BuildState } from '@saxonberg/types';
import { StatusBar } from '../StatusBar';
import { DroppedRow } from '../DroppedRow';
import { ReconnectBanner } from '../ReconnectBanner';
import { ConnectionIndicator } from '../ConnectionIndicator';
import { MobileFrame } from '../MobileFrame';
import { useStore } from '../../../store/index';

vi.mock('../../../services/websocket', () => ({
  websocketClient: {
    reconnectNow: () => {},
    subscribeMql: () => 'sub-self',
    unsubscribe: () => {},
    onEnvelope: () => {},
    offEnvelope: () => {},
    sendCommand: () => {},
  },
}));

const MIN = 60_000;
const BUILD = { sha: '4c758d6aa11', at: '2026-12-19T18:02:00-08:00', version: '2026.51 · alpha', name: '' };

function setBuild(over: Partial<BuildState> = {}): void {
  useStore.setState({ buildState: { build: BUILD, reboot: null, rebooting: null, ...over } });
}

function setLink(link: 'connected' | 'reconnecting' | 'dropped'): void {
  useStore.setState({
    connection: { link, isConnected: link === 'connected', socketId: null, sessionId: null, error: null },
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  useStore.setState({ frames: [], lastFrameAt: undefined, clientState: {}, shelfFigures: null, buildState: null, cards: {} });
  useStore.getState().setAuth({ isAuthenticated: true, user: null, player: null });
  setLink('connected');
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the status bar, right end', () => {
  it('shows the version, and nothing before the server names one', () => {
    const { unmount } = render(<StatusBar />);
    expect(screen.queryByTestId('status-version')).toBeNull();
    unmount();
    setBuild();
    render(<StatusBar />);
    expect(screen.getByTestId('status-version').textContent).toBe('2026.51 · alpha');
  });

  it('⭐ during a countdown the same spot counts down, and moves', () => {
    setBuild({ reboot: { at: Date.now() + 5 * MIN, reason: 'the floor opens' } });
    render(<StatusBar />);
    expect(screen.getByTestId('status-version').textContent).toBe('Reboot in 5 min');
    act(() => {
      vi.advanceTimersByTime(2 * MIN);
    });
    expect(screen.getByTestId('status-version').textContent).toBe('Reboot in 3 min');
  });

  it('its tooltip goes through the one tooltip — never a native title', () => {
    setBuild();
    render(<StatusBar />);
    expect(screen.getByTestId('status-version').getAttribute('title')).toBeNull();
  });
});

describe('while the world reboots', () => {
  const since = () => Date.now();

  it('⭐ the banner says it is a reboot, with the estimate — never "Reconnecting"', () => {
    setBuild({ rebooting: { since: since(), estimateMs: 4 * MIN } });
    setLink('reconnecting');
    render(<ReconnectBanner />);
    expect(screen.getByTestId('reboot-line').textContent).toBe('Rebooting — back in about 4 minutes');
  });

  it('⭐ past twice the estimate: taking longer than usual, and still no button', () => {
    setBuild({ rebooting: { since: since(), estimateMs: 1 * MIN } });
    setLink('reconnecting');
    render(<ReconnectBanner />);
    act(() => {
      vi.advanceTimersByTime(2 * MIN + 1000);
    });
    expect(screen.getByTestId('reboot-line').textContent).toBe(
      'Saxonberg is taking longer than usual to come back.',
    );
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('the dropped row and the indicator name the reboot', () => {
    setBuild({ rebooting: { since: since(), estimateMs: 4 * MIN } });
    setLink('reconnecting');
    render(
      <>
        <DroppedRow />
        <ConnectionIndicator />
      </>,
    );
    expect(screen.getByTestId('dropped-state').textContent).toBe('Rebooting');
    expect(screen.getByTestId('dropped-reboot').textContent).toBe('Rebooting — back in about 4 minutes');
    expect(document.body.textContent).not.toMatch(/Reconnecting/);
  });

  it('⚠ a drop the server did not announce keeps its own words', () => {
    setBuild();
    setLink('reconnecting');
    render(
      <>
        <DroppedRow />
        <ReconnectBanner />
      </>,
    );
    expect(screen.getByTestId('dropped-state').textContent).toBe('Reconnecting');
    expect(screen.queryByTestId('reboot-line')).toBeNull();
  });
});

describe('the phone', () => {
  it('⭐ the countdown is a banner across the top', () => {
    setBuild({ reboot: { at: Date.now() + 10 * MIN, reason: '' } });
    render(<MobileFrame />);
    expect(screen.getByTestId('reboot-banner').textContent).toBe('Reboot in 10 min');
  });

  it('no banner with no countdown', () => {
    setBuild();
    render(<MobileFrame />);
    expect(screen.queryByTestId('reboot-banner')).toBeNull();
  });

  it('⭐ the pull-down carries the version line', () => {
    setBuild();
    render(<MobileFrame />);
    fireEvent.click(screen.getByTestId('shelf-grab'));
    expect(screen.getByTestId('pulldown-version').textContent).toBe('Saxonberg 2026.51 · alpha');
  });
});
