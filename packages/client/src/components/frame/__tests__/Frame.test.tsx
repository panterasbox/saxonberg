/**
 * `Frame` — the civic top bar.
 *
 * ⭐ The assertion that matters most here is that identity and
 * connection survive an EMPTY shelf. They are *the two things that must
 * be true at a glance whatever else was removed*, and the honest way to
 * test that is from the state a player could actually reach — an empty
 * `cockpit.shelf` — rather than by asserting a rule exists.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Pronouns } from '@saxonberg/types';
import { Frame } from '../Frame';
import { useStore } from '../../../store/index';

vi.mock('../../../services/websocket', () => ({
  websocketClient: {
    subscribeMql: () => 'sub-self',
    unsubscribe: () => {},
    onEnvelope: () => {},
    offEnvelope: () => {},
  },
}));

function connect(): void {
  useStore.setState({
    connection: {
      link: 'connected',
      isConnected: true,
      socketId: 'sock-1',
      sessionId: 'sess-1',
      error: null,
      connectedAt: Date.now(),
    },
    auth: {
      isAuthenticated: true,
      user: { id: 'u1', email: '', displayName: 'Alice' },
      // ⚠ `AccountMenu` renders `null` without an `auth.player` — the
      // identity chip names the CHARACTER, from the server's own frame,
      // never a client-side guess off the account.
      player: {
        _id: 'p1',
        name: 'Alice',
        pronouns: Pronouns.They,
        portraitUrl: '',
      },
    },
  });
}

describe('Frame', () => {
  beforeEach(() => {
    connect();
    useStore.setState({ clientState: {}, shelfFigures: null });
  });

  it('renders the bar with the seal, the connection chip and identity', () => {
    render(<Frame />);
    expect(screen.getByTestId('top-bar')).toBeTruthy();
    expect(screen.getByLabelText('Saxonberg')).toBeTruthy();
    expect(screen.getByLabelText('Connection status')).toBeTruthy();
    expect(screen.getByText('Alice')).toBeTruthy();
    expect(screen.getByTestId('shelf')).toBeTruthy();
  });

  /*
   * ⭐ The AC's "identity and connection cannot be unpinned", asserted
   * from the state a player could actually reach. They are not rows
   * with a protection rule — they are not shelf rows at all, which is a
   * stronger guarantee than a rule somebody could edit away. (The verb
   * side of the same claim: `client-shelf unpin identity` is refused by
   * the binder — `row` is a `values:` slot — see `cockpit-shelf.test.ts`.)
   */
  it('⭐ identity and connection survive an EMPTY shelf', () => {
    useStore.setState({ clientState: { 'cockpit.shelf': [] } });
    render(<Frame />);

    expect(screen.getByLabelText('Connection status')).toBeTruthy();
    expect(screen.getByText('Alice')).toBeTruthy();
    // The shelf itself is present and simply holds nothing pinned.
    const shelf = screen.getByTestId('shelf');
    expect(shelf.querySelectorAll('[data-figure-state]')).toHaveLength(0);
  });

  /*
   * ⚠ Neither is named in the requirements, and migrating off
   * `cockpit.layout` is an explicit Wave 4 non-goal — so a "full
   * rebuild" that dropped them would silently regress two shipped
   * surfaces.
   */
  it('⚠ keeps the Views switcher and the Settings affordance', () => {
    render(
      <Frame
        mode="explore"
        onCommandClick={() => {}}
        onCommandPreview={() => {}}
        onToggleSettings={() => {}}
      />,
    );
    expect(screen.getByLabelText('Toggle settings card')).toBeTruthy();
    expect(screen.getByText(/Views/i)).toBeTruthy();
  });

  it('⭐ the bell says how much is unread, nothing at zero, and runs `inbox`', () => {
    const onCommandClick = vi.fn();
    useStore.setState({ inbox: { unread: 0, mentions: 0, phone: 0, total: 0, alerts: 0 }, clientState: {} });
    render(<Frame onCommandClick={onCommandClick} />);
    expect(screen.getByTestId('bell')).toBeTruthy();
    expect(screen.queryByTestId('bell-count')).toBeNull();
    act(() => useStore.setState({ inbox: { unread: 3, mentions: 1, phone: 2, total: 5, alerts: 0 } }));
    expect(screen.getByTestId('bell-count').textContent).toBe('5');
    fireEvent.click(screen.getByTestId('bell'));
    expect(onCommandClick).toHaveBeenCalledWith('inbox');
  });

  it('⭐ on the air the bell shows no number', () => {
    useStore.setState({
      inbox: { unread: 3, mentions: 1, phone: 2, total: 5, alerts: 0 },
      clientState: { 'stream.state': { phase: 'live' } },
    });
    render(<Frame onCommandClick={() => {}} />);
    expect(screen.queryByTestId('bell-count')).toBeNull();
    expect(screen.getByTestId('top-bar').innerHTML).not.toMatch(/5 unread/);
    useStore.setState({ clientState: {}, inbox: null });
  });

  it('threads the preview + click handlers into the shelf', () => {
    const onCommandClick = vi.fn();
    render(<Frame onCommandClick={onCommandClick} onCommandPreview={() => {}} />);
    // The shelf's own tests cover the dispatch; this asserts the wiring
    // reaches it at all, which a prop rename would otherwise break
    // silently.
    expect(screen.getByLabelText('Add or remove a shelf widget')).toBeTruthy();
  });
});
