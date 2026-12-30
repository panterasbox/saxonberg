/**
 * ConnectionApi - Public API for connection queries
 *
 * This is the public interface for mudlib code to query connection state.
 * It delegates to ConnectionManager (privileged) but only exposes safe operations.
 *
 * Mudlib code should use this API, not access ConnectionManager directly.
 * With future call security, access to ConnectionManager will be restricted.
 *
 * Thin, security-gated forwarding shell: the logic lives in the
 * hot-reloadable {@link ConnectionLogic} singleton at
 * `/platform/idea/api/connection`, reached synchronously via
 * `StuffApi.singletonSync`. `dest /platform/idea/api/connection` reloads it.
 */

import type { EnvelopeTemplate, MessageFrame } from '@saxonberg/types';
import type Interactive from '../platform/idea/Interactive';
import type { Stuff } from '../lib/stuff/Stuff';
import type { HasInteractive } from '../lib/connection/HasInteractive';
import type { Mml } from './mml';
import type { Container } from '../lib/spatial/Container';
import type { LinkProvider } from '../lib/identity/LinkProvider';
import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { ConnectionLogic } from '../platform/idea/api/ConnectionLogic';
import { fileURLToPath } from 'url';
import { SecurityApi } from './security';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';

const LOGIC_PATH = '/platform/idea/api/connection';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/ConnectionLogic', import.meta.url)
);

/** Resolve the HMR-able ConnectionLogic singleton (sync). */
function logic(): ConnectionLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'ConnectionLogic'
      ) as typeof ConnectionLogic | null) ?? ConnectionLogic)()
  );
}

/**
 * Static API for connection queries (public interface for mudlib).
 */
export class ConnectionApi {
  /**
   * Get an Interactive by socket ID.
   * Safe read-only operation for mudlib.
   *
   * @param socketId - Socket ID to look up
   * @returns Interactive or undefined if not found
   */
  public static getInteractive(socketId: string): Interactive | undefined {
    return logic().getInteractive(socketId);
  }

  /**
   * Run one inbound message from `socketId` in its lane, on a fresh
   * root frame carrying the socket's circle scope.
   *
   * **Two lanes, per socket.** Ordinary messages process in arrival
   * order per socket, so a connection's commands cannot overtake each
   * other — never per account (#352: a parked command on a dead socket
   * held the account's lane forever). A lane forgets itself
   * when its last message settles, so a closed socket leaves nothing. A prompt reply
   * (`prompt-response` / `prompt-cancel`) rides a second lane: it is
   * addressed by `promptId` rather than by position — an interrupt,
   * which is what a prompt is — and a command awaiting a prompt cannot
   * settle until the reply lands, so sharing one lane deadlocks the
   * socket. The second lane keeps replies ordered against each other
   * without ever waiting on a command.
   *
   * `run` is invoked when the lane reaches it, and is expected to
   * plant its own root frame — `ExecutionContextApi`'s frame mutators
   * are gated to boundary files, and a lane is not a boundary. This
   * decides WHEN a message runs; the transport decides what frame it
   * runs in.
   *
   * Never throws to the caller and never returns a promise: the
   * transport's job is to hand the message over, not to await a turn.
   *
   * Ungated like its `ConnectionApi` siblings — the caller is the
   * WebSocket transport, which sits outside the mudlib and so cannot
   * be named by a `FromModule` policy.
   */
  public static sequenceInbound(
    socketId: string,
    messageType: string,
    run: () => Promise<void>,
  ): void {
    logic().sequenceInbound(socketId, messageType, run);
  }

  /**
   * Get all active Interactive connections.
   * Safe read-only operation for mudlib.
   *
   * @returns Array of all Interactive objects
   */
  public static getAllInteractives(): Interactive[] {
    return logic().getAllInteractives();
  }

  /**
   * Get count of active connections.
   * Safe read-only operation for mudlib.
   *
   * @returns Number of active connections
   */
  public static getConnectionCount(): number {
    return logic().getConnectionCount();
  }

  /**
   * Check if a socket ID has an active connection.
   * Safe read-only operation for mudlib.
   *
   * @param socketId - Socket ID to check
   * @returns True if connection exists
   */
  public static hasConnection(socketId: string): boolean {
    return logic().hasConnection(socketId);
  }

  /**
   * Get all socket IDs.
   * Safe read-only operation for mudlib.
   *
   * @returns Array of socket IDs
   */
  public static getSocketIds(): string[] {
    return logic().getSocketIds();
  }

  // Note: createInteractive and removeInteractive are NOT exposed here.
  // Those are privileged operations that only Application/Backend should perform.



  /**
   * ⭐ The outside site keyed `key` — a `provider` document (account links,
   * standing plan D32): its name, what a link of it is for, and a generic
   * OAuth site's configuration. Null for a key no row names.
   */
  public static provider(key: string): Promise<LinkProvider | null> {
    return logic().provider(key);
  }

  /** Every outside site a person may link an account from. */
  public static providers(): Promise<LinkProvider[]> {
    return logic().providers();
  }

  /**
   * ⭐ The places a player is in now — for the ticks that touch only what
   * somebody is there to see. Tracked as bodies move and connect
   * (`ConnectionLogic.OCCUPIED`). `circles`: the places inside circles too;
   * `away`: also a place holding only a body whose player is in a circle. A
   * slice of the world, so for the ticks that need it alone.
   */
  @CallSecurity(
    SecurityPolicies.AnyOf(
      SecurityPolicies.FromModule('/platform/idea/api/ResidencyLogic#ResidencyLogic'),
      SecurityPolicies.FromModule('/platform/idea/api/FireLogic#FireLogic'),
      SecurityPolicies.FromModule('/platform/idea/api/WeatherLogic#WeatherLogic'),
      SecurityPolicies.FromModule('/platform/idea/api/StreamLogic#StreamLogic'),
    ),
  )
  public static occupiedPlaces(opts: { circles?: boolean; away?: boolean } = {}): Array<Stuff & Container> {
    return logic().occupiedPlaces(opts);
  }

  /** The played bodies on the line in the place `placeId` — who-is-online's own read of one room. */
  @CallSecurity(SecurityPolicies.FromModule('/platform/idea/api/PlayerLogic#PlayerLogic'))
  public static bodiesIn(placeId: string): Stuff[] {
    return logic().bodiesIn(placeId);
  }

  /**
   * ⭐ End every live session of one account (moderation-go-live D8, N14):
   * each of its connections is told `notice` and its socket is closed a
   * moment later — or, with no notice (an account closing: the asker was
   * answered), closed now. The bodies then take the ordinary sign-out retirement —
   * a body that is fighting, dying or carried stays until that resolves,
   * as for any dropped socket. Returns how many sessions were ended.
   */
  public static endSessions(userId: string, notice: Mml | null): Promise<number> {
    return logic().endSessions(userId, notice);
  }

  /**
   * ⭐ Close every connection signed in on one access token (the MCP build,
   * D7) — at revocation, so a revoked token *stops working at once* (a live
   * socket would still read what its body perceives), and when its
   * character may not come in. No notice: the person who revoked it was
   * told, and the program reads the close. Each close is a deliberate
   * leave. Returns how many were closed.
   */
  @CallSecurity(
    SecurityPolicies.AnyOf(
      SecurityPolicies.FromModule('/platform/idea/api/AccessTokenLogic#AccessTokenLogic'),
      SecurityPolicies.FromModule('/platform/idea/Login'),
    ),
  )
  public static endTokenSessions(tokenId: string): number {
    return logic().endTokenSessions(tokenId);
  }
}

SecurityApi.decorateApiClass(ConnectionApi);
