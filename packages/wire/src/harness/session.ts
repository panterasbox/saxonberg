/**
 * The wire session — one player, one socket, the same handshake the
 * client walks.
 *
 * `test-login` for a session cookie, the WebSocket the client opens,
 * the roster that arrives unbidden, `play <playerId>`, and then the
 * command strings a person types. No browser, no test doubles, no
 * `StuffApi` reach-arounds — if a wire test can do it, a player can.
 *
 * ⭐⭐ **Everything waits on a frame, never on a clock.** The five drive
 * scripts this replaces slept a fixed 1400ms after each command, which
 * is both slower than the world and less reliable than it: a slow act
 * read as silence and a fast one wasted a second. Every dispatch emits
 * exactly one `dispatch-response` envelope — including an async
 * command's detached body, which emits the same single envelope late
 * from its `finally` — so "send, then await the next dispatch-response"
 * is an exact completion signal. There are no `setTimeout`s in the
 * happy path below.
 *
 * The three channels a wire test may assert on, and what each owns
 * (plan D1):
 *
 *   1. `cmd()` → the ENVELOPE. Did the act succeed, and if not, which
 *      note kind and which reason. Never assert a refusal by its prose.
 *   2. `query()` → `mql-query`, the one-shot structured read. State:
 *      what is here, what it is called, what its gauges say. Runs AS
 *      THE PLAYER (viewer-scoped), so perception, concealment and
 *      belief stay honest — a wire test cannot see what its actor
 *      could not.
 *   3. `prose()` → the rendered lines, MML stripped. The residue: facts
 *      no `subscribableFields` descriptor reaches. Every call is
 *      COUNTED and the run reports the census per file.
 *
 * ⚠ A wire file may not add a descriptor to make itself assertable. A
 * state a flow needs and the projection cannot reach is a card-surface
 * finding, recorded like a `dirtiesWorld` reason — the descriptor
 * serves the card first and the test second.
 */

import WebSocket from 'ws';
import type {
  MqlQueryResultEnvelope,
  MqlQueryErrorEnvelope,
  SubscriptionResultEnvelope,
  SubscriptionErrorEnvelope,
  AffordanceResultEnvelope,
  WikiExcerptResultEnvelope,
  LocalityFactsResultEnvelope,
  PersonTipResultEnvelope,
  ActivityUpdateEnvelope,
  Note,
  StuffRefRecord,
  StuffDetailRecord,
  StuffDetailFocusRecord,
  ArrivalDoor,
} from '@saxonberg/types';
import { GameConnection, plain, type AnyFrame, type CommandResult } from '@saxonberg/mcp/connection';
import { countProseRead } from './registry';
import { assertPacksPresent, awaitLeft } from './world';

/** Where the world is. Attach mode's default is the dev server. */
export const SERVER_URL = (): string =>
  process.env.WIRE_SERVER_URL ?? 'http://localhost:2010';

const WS_URL = (): string => SERVER_URL().replace(/^http/, 'ws');

/** How long any single frame may take to arrive before we call it lost. */
const FRAME_MS = Number(process.env.WIRE_FRAME_TIMEOUT ?? 30_000);

/**
 * ⭐ …and how long just after the clock has jumped (#379). A jump returns when
 * the store is quiet, and every body in the world still has the skipped hours
 * to live through: each does it whole, in one go, the first time anything reads
 * it. Measured (sweep-2 W12): after six game hours the loop was busy 234 s of
 * the next 240, in blocks of up to 73 s, so an answer nothing was wrong with
 * came after the 30 s. No player meets this: their hours pass one at a time.
 */
const AFTER_JUMP_FRAME_MS = 180_000;
const AFTER_JUMP_MS = 300_000;
let jumpedAt = Number.NEGATIVE_INFINITY;

/** The clock has jumped: answers may be slow in coming for a while. */
export function noteClockJump(): void {
  jumpedAt = Date.now();
}

function frameTimeoutMs(): number {
  return Date.now() - jumpedAt < AFTER_JUMP_MS ? Math.max(FRAME_MS, AFTER_JUMP_FRAME_MS) : FRAME_MS;
}
/**
 * How long a prose read waits for the socket to fall quiet, and the cap on
 * that wait. A world under load (a boot-heavy heap, a GC pause between a
 * command's envelope and its scene) can land a command's prose seconds
 * after its envelope; a run that expects that raises these.
 */
const SETTLE_QUIET_MS = Number(process.env.WIRE_SETTLE_QUIET ?? 200);
const SETTLE_CAP_MS = Number(process.env.WIRE_SETTLE_CAP ?? 4_000);

/** Whichever answer a `subscribe()` got first. */
export type SubscribeOutcome =
  | SubscriptionResultEnvelope
  | SubscriptionErrorEnvelope;

export type QueryRecord =
  | StuffRefRecord
  | StuffDetailRecord
  | StuffDetailFocusRecord;

// The client half (the socket, the envelope, the prose, the prompt list)
// is `GameConnection`, in the MCP program (the MCP build) — a test
// depends on the program, never the reverse.
export { plain, type CommandResult };

interface Pending<T> {
  resolve: (value: T) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

/** How many captured envelopes / frames a session keeps (a ring). */
const CAPTURE_RING = 500;

/** A non-message envelope as it came off the socket. */
export type CapturedEnvelope = { type: string } & Record<string, unknown>;

/** A message frame as it came off the socket — not just its body. */
export interface CapturedFrame {
  topic: string;
  body: string;
  meta: Record<string, unknown> | undefined;
  payload: unknown;
  tags: string[] | undefined;
}

/** POST the test-auth seam and return the session cookie header. */
/**
 * What a test login may ask for (wizard-axis D13 — the harness tells the
 * truth; authority is a SEAT, as it is for a content author):
 *
 * - `wizard` — the wizard AXIS only: authoring TypeScript (`eval`, a `.ts`
 *   write). ⛔ It confers no title and sits on no committee.
 * - `committees` — `['<extent>[:owner]', …]`: seat the character on the
 *   committee over each extent (`:owner` for the owner role). What a
 *   session that stages inside a locality needs — `eval --parcel`, `goto`,
 *   `clone` there, `appoint` at its businesses.
 * - `offices` — `['prime-minister' | 'minister-of-finance' | …]`: seat the
 *   character in each office. One holder per office: the seat MOVES from
 *   whoever held it (the founder, by default).
 * - `parcels` — exact parcel extents the character is made TITLE HOLDER
 *   of (a transfer; one it already holds is kept).
 */
export interface SessionOptions {
  startLocation?: string;
  wizard?: boolean;
  committees?: string[];
  offices?: string[];
  parcels?: string[];
  /** A broadcaster: a program named for the handle, created and run by the character (stream arrival A2). */
  streamer?: boolean;
  /**
   * Synthetic linked outside accounts on the test user (stream arrival
   * A-12): carrier channels, and a GitLab link by its verified email
   * (standing plan drive step 14, the OAuth staged).
   */
  linked?: { twitch?: string; kick?: string; youtube?: string; gitlab?: string };
  /**
   * How many characters the account has (front-page-sources W7): up to this
   * many are provisioned, the second named `<handle> Second`.
   */
  characters?: number;
  /**
   * Which of them (by index, the roster's order) this login's other options
   * apply to and the session plays. Default 0.
   */
  character?: number;
  /**
   * ⭐ The network address this session connects from (moderation-go-live
   * D7): sent as `X-Forwarded-For` on the sign-in AND the socket, as the
   * real proxy would — so a network ban acts on an address of the drive's
   * choosing, never on the machine's own (which every test account shares).
   * Test world only.
   */
  forwardedFor?: string;
  /**
   * ⭐ How old the account is, in seconds (moderation-go-live W6): automod
   * limits an account in its first hour (a smaller burst, no links), so a
   * drive that needs an established account says so. Absent: as old as it
   * is — a test account made now is a first-hour account. Test world only.
   */
  accountAgeS?: number;
  /**
   * ⭐ Offices to empty at sign-in, before `offices:` are seated (archive
   * D36): how a drive hands back a seat no verb vacates — the Prime
   * Minister's returns to its holder by rule. Test world only.
   */
  vacate?: string[];
  /**
   * ⭐ A session cookie the account already holds:
   * the socket opens with it and no sign-in is made — how a drive proves a
   * login survives a reboot. Every other sign-in option is then moot.
   */
  cookie?: string;
}

/** The forged proxy header a session sends, if any. */
function forwarded(opts: SessionOptions): Record<string, string> {
  return opts.forwardedFor ? { 'x-forwarded-for': opts.forwardedFor } : {};
}

async function login(
  handle: string,
  opts: SessionOptions & { withCharacter?: boolean } = {}
): Promise<string> {
  const server = SERVER_URL();
  // ⚠ After a long clock advance the world can be busy past undici's
  // five-minute header timeout bringing the place current; the request is
  // still served, so asking again is answered (ceramics drive B, run 32 —
  // the login after a season's advance). Twice, then the error stands.
  const send = (): Promise<Response> => fetch(`${server}/auth/test-login`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...forwarded(opts),
      ...(process.env.TEST_AUTH_TOKEN
        ? { 'x-test-auth': process.env.TEST_AUTH_TOKEN }
        : {}),
    },
    body: JSON.stringify({
      handle,
      withCharacter: opts.withCharacter ?? true,
      ...(opts.startLocation ? { startLocation: opts.startLocation } : {}),
      ...(opts.wizard ? { wizard: true } : {}),
      ...(opts.parcels?.length ? { parcels: opts.parcels } : {}),
      ...(opts.committees?.length ? { committees: opts.committees } : {}),
      ...(opts.offices?.length ? { offices: opts.offices } : {}),
      ...(opts.streamer ? { streamer: true } : {}),
      ...(opts.linked ? { linked: opts.linked } : {}),
      ...(opts.characters !== undefined ? { characters: opts.characters } : {}),
      ...(opts.character !== undefined ? { character: opts.character } : {}),
      ...(opts.accountAgeS !== undefined ? { accountAgeS: opts.accountAgeS } : {}),
      ...(opts.vacate?.length ? { vacate: opts.vacate } : {}),
    }),
  });
  let res: Response | null = null;
  for (let attempt = 0; res === null; attempt++) {
    try {
      res = await send();
    } catch (err) {
      const code = (err as { cause?: { code?: string } }).cause?.code;
      // ⚠ `UND_ERR_SOCKET` ("other side closed"): undici reused a keep-alive
      // socket the server had just closed (its keepAliveTimeout ran out while
      // the drive did something else for longer — moderation-go-live's step 18
      // follows a 15 s operator script). The request never reached the
      // server, so sending it again is safe. ⚠ `ECONNRESET` is the same race
      // seen from the read side (alpha-places step 14: a re-login every room,
      // each after a look long enough for the socket to idle out). A test
      // login re-homes the same handle, so a second send is harmless.
      if (
        attempt >= 2 ||
        (code !== 'UND_ERR_HEADERS_TIMEOUT' && code !== 'UND_ERR_SOCKET' && code !== 'ECONNRESET')
      ) {
        throw err;
      }
    }
  }
  if (!res.ok) {
    const why = await res
      .json()
      .then((b) => (b as { error?: string }).error ?? '')
      .catch(() => '');
    throw new Error(
      `wire: /auth/test-login answered ${res.status} at ${server}` +
        (why ? `: ${why}` : '. Is the server running with AUTH_MODE=test?')
    );
  }
  const cookie = (res.headers.getSetCookie?.() ?? [])
    .map((c) => c.split(';')[0])
    .join('; ');
  if (!cookie) throw new Error('wire: test-login set no session cookie');
  return cookie;
}

export class Session extends GameConnection {
  /** What the world said while this session entered (before the first probe). */
  private arrivalProse = '';
  /** Every message frame's words from `play` to the first answered probe ({@link entered}). */
  private enteredBodies: string[] = [];
  /**
   * Every non-message envelope since the last `cmd()` (a ring of
   * {@link CAPTURE_RING}) — `card-opened`, `card-touched`,
   * client-state change… The assertion surface for what the client is
   * told beyond prose (client-surface W0).
   */
  private readonly envelopes: CapturedEnvelope[] = [];
  /** Every message frame since the last `cmd()`, with topic/meta/payload. */
  private readonly rawFrames: CapturedFrame[] = [];
  /**
   * `shell.diagnostic` bodies since the last `cmd()` — the command echo AND
   * what the `errors` verb answers on. Kept apart from prose (a drive that
   * grepped its own echo would read green), for a drive that reads `errors`.
   */
  private readonly diagnosticFrames: string[] = [];
  private readonly logFrames: string[] = [];
  private readonly envelopeWaiters: (() => void)[] = [];

  private readonly pendingSubscriptions = new Map<
    string,
    { resolve: (o: SubscribeOutcome) => void; timer: NodeJS.Timeout }
  >();

  private readonly pendingQueries = new Map<
    string,
    Pending<MqlQueryResultEnvelope>
  >();
  private readonly pendingAffordances = new Map<
    string,
    Pending<AffordanceResultEnvelope>
  >();
  private readonly pendingExcerpts = new Map<string, Pending<WikiExcerptResultEnvelope>>();
  private readonly pendingLocalityFacts = new Map<string, Pending<LocalityFactsResultEnvelope>>();
  private readonly pendingPersonTips = new Map<string, Pending<PersonTipResultEnvelope>>();
  private readonly activity: ActivityUpdateEnvelope[] = [];
  private readonly activityWaiters: (() => void)[] = [];
  /** Frames seen before anyone asked — the roster arrives unbidden. */
  private readonly identity: AnyFrame[] = [];
  private identityWaiters: (() => void)[] = [];

  private queryCounter = 0;
  /** Composer sends waiting on the dispatch-response that echoes their ref. */
  private readonly pendingRefs = new Map<string, (env: Record<string, unknown>) => void>();

  /**
   * ⭐ Every session that entered the world and is not closed (#296): the
   * bodies a soak jump keeps alive and checks are still alive after it
   * (`advanceWorldClock`). A drive names nobody — whoever it has open, lives.
   */
  private static readonly inWorld = new Set<Session>();

  /** The open sessions that entered the world, oldest first (#296). */
  static inWorldSessions(): Session[] {
    return [...Session.inWorld].filter((s) => s.isOpen());
  }

  override close(): void {
    Session.inWorld.delete(this);
    super.close();
  }

  /**
   * ⭐ Sign out, and resolve when the body is OUT of the world (#190).
   * `close()` only sends the frame: a clock jump or a sign-in straight after
   * it can reach the server first, and the body then leaves after the jump.
   * Throws when something keeps the body here. A guest leaves the same way.
   */
  async signOut(): Promise<void> {
    const identity = (this.established?.payload as { avatarIdentityPath?: string } | undefined)?.avatarIdentityPath;
    this.close();
    if (identity !== undefined) await awaitLeft(identity, this.handle);
  }

  /** The session cookie, for a wire file that drives a REST surface as this player. */
  public cookie = '';

  /**
   * The character this session plays (set at `play`) — its home is
   * `/home/<playerId>`, where `subject make <name>` lands (floor D18).
   */
  public playerId = '';

  /**
   * Open a session and walk the roster handshake into the world.
   *
   * ⚠ A fresh socket lands on the CHARACTER-SELECT layer, not in the
   * world: `look` there answers "I don't understand 'look'". The roster
   * arrives on a `session.identity` frame and the button the client
   * draws sends `play <playerId>`. This walks the same handshake.
   */
  static async open(
    handle: string,
    opts: SessionOptions = {}
  ): Promise<Session> {
    await assertPacksPresent();
    const cookie = opts.cookie ?? (await login(handle, opts));
    const s = new Session();
    s.handle = handle;
    s.cookie = cookie;
    s.ws = new WebSocket(WS_URL(), { headers: { cookie, ...forwarded(opts) } });
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`wire: socket never opened at ${WS_URL()}`)),
        frameTimeoutMs()
      );
      s.ws.once('open', () => {
        clearTimeout(timer);
        resolve();
      });
      s.ws.once('error', (err) => {
        clearTimeout(timer);
        reject(err instanceof Error ? err : new Error(String(err)));
      });
    });
    s.ws.on('message', (data) => s.receive(String(data)));

    // ⚠ A session that never got in is closed here: nobody holds it, so a
    // drive that goes on would have a player online whom it cannot sign out.
    try {
      await s.enterWorld(await s.awaitRoster(opts.character ?? 0));
    } catch (err) {
      s.close();
      throw err;
    }
    s.proseFrames.length = 0;
    Session.inWorld.add(s);
    return s;
  }

  /**
   * ⭐ STOP AT THE ROSTER — `open` minus `enterWorld`.
   *
   * A session parked on the character-select layer, still driven by
   * `Login` rather than by a body. `cmd` works; world verbs do not,
   * because `Login` composes none of the mixins that contribute them.
   *
   * ⚠ This is the only way to probe the PRE-WORLD verb set on a live
   * socket, and that set is an invariant the avatar-family build had
   * to preserve: `cockpit` rides the client mixin's
   * `commandContributions`, so a `Login` that stopped composing that
   * mixin would silently lose the verb — and lose char-gen with it,
   * since `CommandGiver` reads `cockpit.inputModes` for any bar
   * submission and `getClientState` throws on an undeclared key.
   *
   * Returns the session and the playerId the roster offered, so a
   * caller can hand off with `play <playerId>` when it wants to.
   */
  static async openAtRoster(
    handle: string,
    opts: SessionOptions = {}
  ): Promise<{ session: Session; playerId: string }> {
    await assertPacksPresent();
    const cookie = await login(handle, opts);
    const s = new Session();
    s.handle = handle;
    s.ws = new WebSocket(WS_URL(), { headers: { cookie, ...forwarded(opts) } });
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`wire: socket never opened at ${WS_URL()}`)),
        frameTimeoutMs()
      );
      s.ws.once('open', () => {
        clearTimeout(timer);
        resolve();
      });
      s.ws.once('error', (err) => {
        clearTimeout(timer);
        reject(err instanceof Error ? err : new Error(String(err)));
      });
    });
    s.ws.on('message', (data) => s.receive(String(data)));
    const playerId = await s.awaitRoster(opts.character ?? 0);
    s.cookie = cookie;
    return { session: s, playerId };
  }

  /**
   * ⭐ STOP AT THE DOOR — sign in and connect, and wait for nothing: no
   * roster is required. For a login the world holds at the door (an
   * account ban shows its notice and stands up no roster — moderation-go-live
   * D8); `cmd` reaches whatever the door affords (`court contest`). Read what it
   * said with `listen` / `allFrames`.
   */
  static async openAtDoor(handle: string, opts: SessionOptions = {}): Promise<Session> {
    await assertPacksPresent();
    const cookie = await login(handle, opts);
    const s = new Session();
    s.handle = handle;
    s.ws = new WebSocket(WS_URL(), { headers: { cookie, ...forwarded(opts) } });
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`wire: socket never opened at ${WS_URL()}`)),
        frameTimeoutMs()
      );
      s.ws.once('open', () => {
        clearTimeout(timer);
        resolve();
      });
      s.ws.once('error', (err) => {
        clearTimeout(timer);
        reject(err instanceof Error ? err : new Error(String(err)));
      });
    });
    s.ws.on('message', (data) => s.receive(String(data)));
    s.cookie = cookie;
    return s;
  }

  /**
   * The roster's character entries as the world sent them (a roster-parked
   * session from {@link openAtRoster}) — `playStanding`, `lastLocation`,
   * `binomial`… The db-performance drive reads the play band here.
   */
  rosterCharacters(): Array<Record<string, unknown>> {
    for (const frame of this.identity) {
      const chars = (frame.payload as { characters?: Array<Record<string, unknown>> })?.characters;
      if (chars?.length) return chars;
    }
    return [];
  }

  /**
   * ⭐ A GUEST, the way the front page makes one (stream arrival D4): `POST
   * /auth/guest`, then the socket — with the door and the guest's two
   * arrival words on its URL, since a guest runs no command. The guest mint
   * happens on connect; arrival is probed with `look`. With `cookie`, the
   * browser session of an earlier guest comes back instead of a new one.
   */
  static async guest(
    door: { from?: ArrivalDoor; watch?: string; carrier?: string; cookie?: string } = {}
  ): Promise<Session> {
    await assertPacksPresent();
    let cookie = door.cookie ?? '';
    if (cookie === '') {
      const res = await fetch(`${SERVER_URL()}/auth/guest`, { method: 'POST' });
      if (!res.ok) throw new Error(`wire: /auth/guest answered ${res.status}`);
      cookie = (res.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ');
      if (!cookie) throw new Error('wire: /auth/guest set no session cookie');
    }
    const s = new Session();
    s.handle = 'guest';
    s.cookie = cookie;
    const q = new URLSearchParams();
    if (door.from) q.set('from', door.from);
    if (door.watch) q.set('watch', door.watch);
    if (door.carrier) q.set('carrier', door.carrier);
    const url = q.toString() ? `${WS_URL()}/?${q}` : WS_URL();
    s.ws = new WebSocket(url, { headers: { cookie } });
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`wire: guest socket never opened at ${url}`)), frameTimeoutMs());
      s.ws.once('open', () => {
        clearTimeout(timer);
        resolve();
      });
      s.ws.once('error', (err) => {
        clearTimeout(timer);
        reject(err instanceof Error ? err : new Error(String(err)));
      });
    });
    s.ws.on('message', (data) => s.receive(String(data)));
    await s.settle();
    const deadline = Date.now() + frameTimeoutMs();
    for (;;) {
      const look = await s.cmd('look');
      if (look.status === 'ok') break;
      if (Date.now() > deadline) throw new Error(`wire: the guest never arrived — look answers ${look.status}`);
      await pause(250);
    }
    s.proseFrames.length = 0;
    return s;
  }

  /** Hand a roster-parked session off into the world (`suffix`: `--watch …`, stream arrival D4). */
  async play(playerId: string, suffix = ''): Promise<void> {
    await this.enterWorld(playerId, suffix);
    this.proseFrames.length = 0;
  }

  /**
   * ⭐ ARRIVE: log in with NO character and walk char-gen itself —
   * `embody species …`, `embody name …`, `embody pronouns …`,
   * `embody confirm` — the way a real newcomer
   * does (economic bootstrap: the Arrival Note is written at `embody
   * confirm`, so a drive of it cannot skip intake). `confirm` hands the
   * socket off to the new avatar and destructs the Login, so its
   * envelope has nowhere to land — the arrival is probed with `look`,
   * exactly as `play` is. The picks default to a human named after the
   * handle, `they`.
   */
  static async embody(
    handle: string,
    picks: { species?: string; name?: string; pronouns?: string; sex?: string } = {},
    door: { from?: ArrivalDoor; confirm?: string; linked?: SessionOptions['linked'] } = {}
  ): Promise<Session> {
    await assertPacksPresent();
    const cookie = await login(handle, { withCharacter: false, ...(door.linked ? { linked: door.linked } : {}) });
    const s = new Session();
    s.handle = handle;
    // The REST surfaces a drive reaches as this player (`/auth/twitch/link`)
    // read it — embody had left it '' (the broadcast drive's step 14).
    s.cookie = cookie;
    // `from` is the door the client came in by — the show's tagged link
    // (broadcast-ready D7) — carried on the socket URL as the client does.
    const url = door.from ? `${WS_URL()}/?from=${door.from}` : WS_URL();
    s.ws = new WebSocket(url, { headers: { cookie } });
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`wire: socket never opened at ${WS_URL()}`)),
        frameTimeoutMs()
      );
      s.ws.once('open', () => {
        clearTimeout(timer);
        resolve();
      });
      s.ws.once('error', (err) => {
        clearTimeout(timer);
        reject(err instanceof Error ? err : new Error(String(err)));
      });
    });
    s.ws.on('message', (data) => s.receive(String(data)));
    await s.settle();
    const given = (picks.name ?? handle).replace(/[^A-Za-z]/g, '').slice(0, 12) || 'Newcomer';
    const species = picks.species ?? 'human';
    for (const text of [
      `embody species ${species}`,
      `embody sex ${picks.sex ?? 'female'}`,
      `embody name ${given}`,
      `embody pronouns ${picks.pronouns ?? 'they'}`,
    ]) {
      const r = await s.cmd(text);
      if (r.status !== 'ok') {
        throw new Error(`wire: '${text}' answered ${r.status} for '${handle}' — ${JSON.stringify(r.notes)}`);
      }
    }
    // `door.confirm` — what follows `embody confirm` (`--watch <program>
    // --<carrier>`, stream arrival D4), exactly as the client sends it.
    s.ws.send(JSON.stringify({ type: 'command', payload: { text: `embody confirm${door.confirm ?? ''}` } }));
    await s.settle();
    const deadline = Date.now() + frameTimeoutMs();
    for (;;) {
      const look = await s.cmd('look');
      if (look.status === 'ok') break;
      if (Date.now() > deadline) {
        throw new Error(`wire: '${handle}' never arrived after embody confirm — look still answers ${look.status}.`);
      }
      await pause(250);
    }
    s.proseFrames.length = 0;
    Session.inWorld.add(s);
    return s;
  }

  /**
   * `play <playerId>` — ⚠⚠ **the one send in this harness that cannot be
   * awaited**, and the reason is worth stating because it looks like a
   * bug in everything else.
   *
   * `PlayController` awaits `Login.playCharacter`, which transfers the
   * Interactive to the Avatar and DESTRUCTS the Login — and only then
   * does the dispatch emit its response, on a giver that is gone and
   * whose reader has moved. So the envelope has nowhere to land.
   * Everywhere else "await the next dispatch-response" is exact; here
   * there is nothing to await.
   *
   * So the arrival is PROBED, and the probe has a real success
   * condition rather than a guessed duration: `look` is an unknown verb
   * at the character-select layer and `ok` in the world, so **a `look`
   * that succeeds IS the handoff**. The only clock is the settle below,
   * which waits for the socket to go quiet so the handoff's own frames
   * cannot be mistaken for the probe's answer.
   */
  private async enterWorld(playerId: string, suffix = ''): Promise<void> {
    this.playerId = playerId;
    // ⭐ An entry goes on speaking after the socket's first quiet (its notices
    // come last, behind several reads), and each probe below clears the prose
    // buffer — so the whole of it is kept on the side for `entered()`.
    const bodies: string[] = [];
    this.enteredBodies = bodies;
    const stop = this.observe((f) => {
      if (typeof f.type !== 'string' && f.topic !== 'shell.diagnostic' && typeof f.body === 'string') bodies.push(f.body);
    });
    try {
      await this.handOff(playerId, suffix);
    } finally {
      stop();
    }
  }

  /** {@link enterWorld}'s send and probe. */
  private async handOff(playerId: string, suffix: string): Promise<void> {
    this.ws.send(
      JSON.stringify({ type: 'command', payload: { text: `play ${playerId}${suffix}` } })
    );
    await this.settle();
    // ⚠ `cmd` clears the prose buffer, so what entering said (the welcome,
    // the arrival look, a restore's "would not fit anywhere on you") is kept
    // here before the first probe — `arrival()` reads it.
    this.arrivalProse = plain(this.proseFrames.join('\n'));
    const deadline = Date.now() + frameTimeoutMs();
    for (;;) {
      const look = await this.cmd('look');
      if (look.status === 'ok') return;
      // ⭐ A body that comes back ASLEEP is in the world: its `look` is the
      // body's, and refuses (sleep D4). The refusal is the handoff too.
      if (/You are asleep\./.test(plain(await look.said()))) return;
      if (Date.now() > deadline) {
        throw new Error(
          `wire: '${this.handle}' never reached the world after ` +
            `play ${playerId} — look still answers ${look.status}. ` +
            `(Is the avatar placeless, or the roster entry stale?)`
        );
      }
      await pause(250);
    }
  }

  /** Route one socket message into the channel that is waiting for it. */
  /**
   * ⭐ Every frame this session receives, raw, BEFORE any per-command
   * capture is cleared — the seam a standing observer (`NavClient`) is fed
   * through. Returns the unregister.
   */
  observe(fn: (frame: Record<string, unknown>, bytes: number) => void): () => void {
    this.observers.add(fn);
    return () => this.observers.delete(fn);
  }
  private readonly observers = new Set<(frame: Record<string, unknown>, bytes: number) => void>();

  /** The client-state snapshot that rode the last connection frame. */
  connectionClientState(): Record<string, unknown> | null {
    const payload = this.established?.payload as { clientState?: Record<string, unknown> } | undefined;
    return payload?.clientState ?? null;
  }

  /**
   * The running build that rode the last connection frame:
   * the version, any scheduled reboot, and the client bundle the box serves.
   */
  connectionBuild(): { client?: string; build: { sha: string } | null } | null {
    const payload = this.established?.payload as { build?: { client?: string; build: { sha: string } | null } } | undefined;
    return payload?.build ?? null;
  }

  /**
   * The record layer's backfill that rode the last connection frame — the
   * frames the server remembers delivering to this player, oldest first.
   */
  connectionBackfill(): Array<{ id: string; topic: string; body: string; commandId?: string }> {
    const payload = this.established?.payload as
      | { frameBackfill?: Array<{ id: string; topic: string; body: string; commandId?: string }> }
      | undefined;
    return payload?.frameBackfill ?? [];
  }

  /**
   * The channels this session keeps beyond the connection's own (the
   * envelope, the prompt list, the prose): observers, the one-shot reads,
   * subscriptions, activity, captured envelopes and frames, the roster and
   * the command echo. `true` = handled here.
   */
  protected override intercept(frame: AnyFrame): boolean {
    if (this.observers.size > 0) {
      const bytes = Buffer.byteLength(JSON.stringify(frame));
      for (const fn of this.observers) fn(frame as Record<string, unknown>, bytes);
    }
    const type = typeof frame.type === 'string' ? frame.type : null;
    // A composer's send (`cmdAsComposer`): its own envelope, by the ref it echoes.
    const ref = (frame as Record<string, unknown>).ref;
    if (type === 'dispatch-response' && typeof ref === 'string') {
      const waiter = this.pendingRefs.get(ref);
      if (waiter) {
        this.pendingRefs.delete(ref);
        waiter(frame as Record<string, unknown>);
        return true;
      }
    }
    if (type === 'dispatch-response' || type === 'prompt') return false;
    if (type === 'mql-query-result' || type === 'mql-query-error') {
      const id = typeof frame.queryId === 'string' ? frame.queryId : '';
      const p = this.pendingQueries.get(id);
      if (!p) return true;
      this.pendingQueries.delete(id);
      clearTimeout(p.timer);
      if (type === 'mql-query-error') {
        p.reject(
          new Error(
            `wire: mql-query rejected (${String(frame.reason)})` +
              (frame.detail ? `: ${String(frame.detail)}` : '')
          )
        );
      } else {
        p.resolve(frame as unknown as MqlQueryResultEnvelope);
      }
      return true;
    }
    if (
      type === 'subscription-error' ||
      type === 'subscription-result'
    ) {
      const id =
        typeof frame.subscriptionId === 'string' ? frame.subscriptionId : '';
      const p = this.pendingSubscriptions.get(id);
      if (!p) {
        // ⭐ Not one this session asked for: a server-opened subscription's
        // answer — a card's RESUME snapshot (crowded-rooms D5). Kept for
        // the assertions that read it; dropping it here hid the resume.
        this.pushRing(this.envelopes, frame as CapturedEnvelope);
        this.drain(this.envelopeWaiters);
        return true;
      }
      this.pendingSubscriptions.delete(id);
      clearTimeout(p.timer);
      p.resolve(frame as unknown as SubscribeOutcome);
      return true;
    }
    if (type === 'wiki-excerpt-result') {
      const id = String((frame as { requestId?: unknown }).requestId ?? '');
      const p = this.pendingExcerpts.get(id);
      if (!p) return true;
      this.pendingExcerpts.delete(id);
      clearTimeout(p.timer);
      p.resolve(frame as unknown as WikiExcerptResultEnvelope);
      return true;
    }
    if (type === 'person-tip-result') {
      const { requestId } = frame as unknown as PersonTipResultEnvelope;
      const p = this.pendingPersonTips.get(requestId);
      if (!p) return true;
      this.pendingPersonTips.delete(requestId);
      clearTimeout(p.timer);
      p.resolve(frame as unknown as PersonTipResultEnvelope);
      return true;
    }
    if (type === 'locality-facts-result') {
      const id = String((frame as { requestId?: unknown }).requestId ?? '');
      const p = this.pendingLocalityFacts.get(id);
      if (!p) return true;
      this.pendingLocalityFacts.delete(id);
      clearTimeout(p.timer);
      p.resolve(frame as unknown as LocalityFactsResultEnvelope);
      return true;
    }
    if (type === 'affordance-result' || type === 'affordance-error') {
      const id = typeof (frame as { requestId?: unknown }).requestId === 'string' ? (frame as unknown as { requestId: string }).requestId : '';
      const p = this.pendingAffordances.get(id);
      if (!p) return true;
      this.pendingAffordances.delete(id);
      clearTimeout(p.timer);
      if (type === 'affordance-error') {
        p.reject(new Error(`wire: affordance-resolve refused (${String(frame.reason)})`));
      } else {
        p.resolve(frame as unknown as AffordanceResultEnvelope);
      }
      return true;
    }
    if (type === 'activity-update') {
      this.activity.push(frame as unknown as ActivityUpdateEnvelope);
      this.drain(this.activityWaiters);
      return true;
    }
    if (type !== null) {
      // Some other envelope — kept for the assertions that read it.
      this.pushRing(this.envelopes, frame as CapturedEnvelope);
      this.drain(this.envelopeWaiters);
      return true;
    }

    // A message frame: the roster and the command echo are this session's
    // alone; every other frame is captured whole AND read as prose by the
    // connection.
    const topic = typeof frame.topic === 'string' ? frame.topic : '';
    if (topic === 'session.identity') {
      this.identity.push(frame);
      this.drain(this.identityWaiters);
      return true;
    }
    const f = frame as { meta?: unknown; tags?: unknown };
    const tags = Array.isArray(f.tags) ? (f.tags as string[]) : [];
    if (topic === 'shell.diagnostic') {
      // What a terminal would print of it: a line its reader keeps quiet is not.
      if (typeof frame.body === 'string' && !tags.includes('attention:quiet')) this.diagnosticFrames.push(frame.body);
      if (tags.includes('log:line')) this.pushRing(this.logFrames, frame.body as string);
      return true;
    }
    this.pushRing(this.rawFrames, {
      topic,
      body: typeof frame.body === 'string' ? frame.body : '',
      meta: (f.meta ?? undefined) as Record<string, unknown> | undefined,
      payload: frame.payload,
      tags: Array.isArray(f.tags) ? (f.tags as string[]) : undefined,
    });
    return false;
  }

  /** A command is about to be sent: drop the last one's captures. */
  protected override onCommandStart(): void {
    this.clearCaptures();
  }

  /** A prose read — counted, and the run reports the census per file. */
  protected override onProseRead(): void {
    countProseRead();
  }

  private pushRing<T>(ring: T[], item: T): void {
    ring.push(item);
    if (ring.length > CAPTURE_RING) ring.splice(0, ring.length - CAPTURE_RING);
  }

  /** Every captured envelope of `type` since the last `cmd()`, oldest first. */
  envelopesOf<T = CapturedEnvelope>(type: string): T[] {
    return this.envelopes.filter((e) => e.type === type) as unknown as T[];
  }

  /** The newest captured envelope of `type`, or undefined. */
  lastCard<T = CapturedEnvelope>(type: string): T | undefined {
    const all = this.envelopesOf<T>(type);
    return all[all.length - 1];
  }

  /**
   * Wait (settling the socket first) for an envelope of `type` matching
   * `pred`, captured since the last `cmd()`. Throws on timeout, naming
   * what did arrive.
   */
  async awaitEnvelope<T = CapturedEnvelope>(
    type: string,
    pred: (e: T) => boolean = () => true,
    timeoutMs = frameTimeoutMs(),
  ): Promise<T> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const hit = this.envelopesOf<T>(type).filter(pred);
      if (hit.length > 0) return hit[hit.length - 1]!;
      const left = deadline - Date.now();
      if (left <= 0) {
        throw new Error(
          `wire: no '${type}' envelope matched within ${timeoutMs}ms ` +
            `(session '${this.handle}'); captured: ` +
            this.envelopes.map((e) => e.type).join(', '),
        );
      }
      await new Promise<void>((resolve) => {
        const t = setTimeout(resolve, Math.min(left, 250));
        this.envelopeWaiters.push(() => {
          clearTimeout(t);
          resolve();
        });
      });
    }
  }

  /** Every captured message frame on `topic` since the last `cmd()`. */
  framesOf(topic: string): CapturedFrame[] {
    return this.rawFrames.filter((f) => f.topic === topic);
  }

  /** Every captured message frame since the last `cmd()`, any topic. */
  allFrames(): CapturedFrame[] {
    return this.rawFrames.slice();
  }

  /** Every captured envelope since the last `cmd()`, any type — a card, a subscription, an answer. */
  allEnvelopes(): CapturedEnvelope[] {
    return this.envelopes.slice();
  }

  /** Drop every captured envelope and frame. `cmd()` does this itself. */
  clearCaptures(): void {
    this.envelopes.length = 0;
    this.rawFrames.length = 0;
    this.diagnosticFrames.length = 0;
    this.logFrames.length = 0;
  }

  /** What the log was told since the last `cmd()`, printed or not, as plain text. */
  logLines(): string[] {
    return this.logFrames.map((body) => plain(body));
  }

  /**
   * The `shell.diagnostic` bodies since the last `cmd()`, as plain text —
   * the echo included, so match on what the answer says (the `errors`
   * verb's rows), never on what you typed.
   */
  diagnostics(): string {
    return plain(this.diagnosticFrames.join('\n'));
  }

  /** Wait for the roster frame and return the `index`th character's id. */
  private async awaitRoster(index = 0): Promise<string> {
    const deadline = Date.now() + frameTimeoutMs();
    for (;;) {
      for (const frame of this.identity) {
        const chars = (frame.payload as { characters?: { playerId?: string }[] })
          ?.characters;
        const id = chars?.[index]?.playerId;
        if (id) return id;
      }
      if (Date.now() > deadline) {
        throw new Error(
          `wire: no character on the roster for '${this.handle}' — ` +
            `test-login provisioned none, or char-gen intercepted.`
        );
      }
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 250);
        this.identityWaiters.push(() => {
          clearTimeout(timer);
          resolve();
        });
      });
    }
  }

  /** A command, waited for as long as a world just jumped may take ({@link frameTimeoutMs}). */
  override async cmd(text: string, opts: { timeoutMs?: number } = {}): Promise<CommandResult> {
    return super.cmd(text, { timeoutMs: opts.timeoutMs ?? frameTimeoutMs() });
  }

  /**
   * Run a command and read its PROSE. A counted call — the census in
   * the run report is how the residue stays visible (D1).
   */
  async prose(text: string): Promise<string> {
    const result = await this.cmd(text);
    return await result.said();
  }

  /**
   * The structured state read: one-shot MQL, projected over the same
   * `subscribableFields` descriptors the card surface renders, resolved
   * as this player.
   *
   * ⚠ `fields` names PROJECTED fields, not arbitrary properties — a
   * field no descriptor declares comes back absent, not as an error.
   * That absence is a card-surface finding, never a reason to add a
   * descriptor from a test.
   */
  async query(
    query: string,
    opts: {
      cardinality?: 'one' | 'many';
      fields?: string[] | 'ref' | 'detail';
      detailKey?: string;
    } = {}
  ): Promise<QueryRecord[]> {
    return (await this.queryEnvelope(query, opts)).result;
  }

  /**
   * The whole one-shot answer — the records AND what is said once beside
   * them (`dark`: the viewer's place is too dark to see by; tooltips D3).
   */
  async queryEnvelope(
    query: string,
    opts: {
      cardinality?: 'one' | 'many';
      fields?: string[] | 'ref' | 'detail';
      detailKey?: string;
    } = {}
  ): Promise<MqlQueryResultEnvelope> {
    const queryId = `wire-${++this.queryCounter}-${Date.now().toString(36)}`;
    const envelope = await new Promise<MqlQueryResultEnvelope>(
      (resolve, reject) => {
        const timer = setTimeout(() => {
          this.pendingQueries.delete(queryId);
          reject(
            new Error(
              `wire: no mql-query answer for '${query}' within ` +
                `${frameTimeoutMs()}ms`
            )
          );
        }, frameTimeoutMs());
        this.pendingQueries.set(queryId, { resolve, reject, timer });
        this.ws.send(
          JSON.stringify({
            type: 'mql-query',
            payload: {
              type: 'mql-query',
              queryId,
              query,
              cardinality: opts.cardinality ?? 'many',
              ...(opts.fields ? { fields: opts.fields } : {}),
              ...(opts.detailKey ? { detailKey: opts.detailKey } : {}),
            },
          })
        );
      }
    );
    return envelope;
  }

  /**
   * ⭐ A wiki page's opening section as a tooltip document, through the
   * wiki's own gate for this character (`wiki-excerpt`, tooltips D4).
   * `doc: null` is one answer for no page and nothing you may read.
   */
  async wikiExcerpt(ref: string): Promise<WikiExcerptResultEnvelope> {
    const requestId = `wire-${++this.queryCounter}-${Date.now().toString(36)}`;
    return new Promise<WikiExcerptResultEnvelope>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingExcerpts.delete(requestId);
        reject(new Error(`wire: no wiki-excerpt-result for '${ref}' within ${frameTimeoutMs()}ms`));
      }, frameTimeoutMs());
      this.pendingExcerpts.set(requestId, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ type: 'wiki-excerpt', payload: { type: 'wiki-excerpt', requestId, ref } }));
    });
  }

  /**
   * A Locality's civic facts, as a crumb's tooltip asks for them
   * (`locality-facts`, navigation card W8). `facts: null` is one answer for
   * no such place and a place this character's map does not hold.
   */
  async localityFacts(address: string): Promise<LocalityFactsResultEnvelope> {
    const requestId = `wire-${++this.queryCounter}-${Date.now().toString(36)}`;
    return new Promise<LocalityFactsResultEnvelope>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingLocalityFacts.delete(requestId);
        reject(new Error(`wire: no locality-facts-result for '${address}' within ${frameTimeoutMs()}ms`));
      }, frameTimeoutMs());
      this.pendingLocalityFacts.set(requestId, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ type: 'locality-facts', payload: { type: 'locality-facts', requestId, address } }));
    });
  }

  /**
   * Who somebody a line names is, as this character may be told
   * (`person-tip`): an identity path, or `#<stuffId>` for a body. `tip: null`
   * for nobody they may be told of.
   */
  async personTip(who: string): Promise<PersonTipResultEnvelope> {
    const requestId = `wire-${++this.queryCounter}-${Date.now().toString(36)}`;
    return new Promise<PersonTipResultEnvelope>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingPersonTips.delete(requestId);
        reject(new Error(`wire: no person-tip-result for '${who}' within ${frameTimeoutMs()}ms`));
      }, frameTimeoutMs());
      this.pendingPersonTips.set(requestId, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ type: 'person-tip', payload: { type: 'person-tip', requestId, who } }));
    });
  }

  /**
   * What this viewer can do with a thing, right now, and what the thing
   * is composed of: the one-shot frame an inspection card and a radial
   * send (`affordance-resolve`). The card's *answers:* chip and a greyed
   * offer's reason are read off this answer.
   */
  async affordances(stuffId: string): Promise<AffordanceResultEnvelope> {
    const requestId = `wire-${++this.queryCounter}-${Date.now().toString(36)}`;
    return new Promise<AffordanceResultEnvelope>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingAffordances.delete(requestId);
        reject(new Error(`wire: no affordance-result for '${stuffId}' within ${frameTimeoutMs()}ms`));
      }, frameTimeoutMs());
      this.pendingAffordances.set(requestId, { resolve, reject, timer });
      this.ws.send(
        JSON.stringify({
          type: 'affordance-resolve',
          payload: { type: 'affordance-resolve', requestId, stuffId },
        })
      );
    });
  }

  /**
   * ⭐ Open a subscription to `source` (a template path —
   * `SUBSCRIPTION_SOURCES`) with `params`, on the one subscription wire
   * (navigation-server D1), and return whichever answer the server gives
   * first — the snapshot, or the refusal.
   *
   * ⚠ It resolves rather than throwing on a refusal, because for some
   * subscriptions the refusal IS the expected outcome and a thrown error
   * would make the two indistinguishable from "the socket went quiet".
   * The caller asserts on `type`.
   *
   * The subscription is left registered when it succeeds; a wire file
   * that opens one is a `.dirty.` file by that alone.
   */
  async subscribe(source: string, params?: unknown): Promise<SubscribeOutcome> {
    const subscriptionId = `wire-sub-${++this.queryCounter}-${Date.now().toString(36)}`;
    return new Promise<SubscribeOutcome>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingSubscriptions.delete(subscriptionId);
        reject(
          new Error(
            `wire: no answer to subscribe '${source}' within ` +
              `${frameTimeoutMs()}ms`
          )
        );
      }, frameTimeoutMs());
      this.pendingSubscriptions.set(subscriptionId, { resolve, timer });
      this.ws.send(
        JSON.stringify({
          type: 'subscribe',
          payload: {
            type: 'subscribe',
            subscriptionId,
            source,
            ...(params !== undefined ? { params } : {}),
          },
        })
      );
    });
  }

  /** `query(..., cardinality: 'one')` — the record, or null. */
  async queryOne(
    query: string,
    fields?: string[] | 'ref' | 'detail'
  ): Promise<QueryRecord | null> {
    const rows = await this.query(query, { cardinality: 'one', ...(fields ? { fields } : {}) });
    return rows[0] ?? null;
  }

  /**
   * Await an engagement's own completion frame.
   *
   * An engagement outlives its dispatch — the command returns `ok` with
   * an `engagement-started` note carrying the id, and the outcome lands
   * later on the activity channel. This is how a wire test waits out a
   * durative act without knowing its duration.
   */
  async awaitActivity(
    engagementId: string,
    timeoutMs = frameTimeoutMs()
  ): Promise<Note[]> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      for (const env of this.activity) {
        if (env.engagementId !== engagementId) continue;
        const done = env.outcome.notes.find(
          (n) =>
            n.kind === 'engagement-completed' || n.kind === 'engagement-cancelled'
        );
        if (done) return env.outcome.notes;
      }
      if (Date.now() > deadline) {
        throw new Error(
          `wire: engagement ${engagementId} never completed within ${timeoutMs}ms`
        );
      }
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 250);
        this.activityWaiters.push(() => {
          clearTimeout(timer);
          resolve();
        });
      });
    }
  }

  /**
   * Wait for the socket to fall quiet and drop whatever is buffered.
   *
   * ⭐ For after a run of commands whose prose nobody read — a walk of
   * eight legs, say. Their scenes arrive on the slower prose channel
   * (see {@link Session.cmd}) and land in the buffer of whatever command
   * comes next, so the first `said()` after a walk can return "you leave
   * to the east" instead of its own answer. Outcomes are unaffected;
   * this is only needed before a PROSE read.
   */
  async drainProse(): Promise<void> {
    await this.settle(SETTLE_QUIET_MS, SETTLE_CAP_MS);
    this.captureLast?.();
    this.captureLast = null;
    this.proseFrames.length = 0;
  }

  /** The prose the world sent while this session entered, as plain text. */
  arrival(): string {
    return this.arrivalProse;
  }

  /**
   * ⭐ Everything the world said while this session entered — {@link arrival}
   * and what came after its first quiet, up to and with the probe `look`'s
   * answer. For a line an entry says LAST. What comes later still is
   * `listen(ms, { sinceDrain: true })`'s.
   */
  entered(): string {
    return plain(this.enteredBodies.join('\n'));
  }

  /**
   * ⭐ Prose the world sent UNASKED — a ship's watch reporting the water,
   * a sail sighted, an arrival — gathered for `ms` and returned as plain
   * text, then dropped.
   *
   * ⚠ `cmd` clears the prose buffer when it starts, so anything a
   * scheduled beat narrated between two commands is lost to the next
   * one. A test that asserts what an engagement SAID on its own clock
   * listens instead of sending a command to find out.
   *
   * ⭐ `sinceDrain` keeps what already arrived since the last
   * `drainProse` — a clock jump holds its reply until the world settles
   * (river D46), so what a voyage's watches told DURING the jump is in the
   * buffer before the listen starts, and clearing it lost every report.
   */
  async listen(ms: number, opts: { sinceDrain?: boolean } = {}): Promise<string> {
    this.captureLast?.();
    this.captureLast = null;
    if (!opts.sinceDrain) this.proseFrames.length = 0;
    await pause(ms);
    const heard = plain(this.proseFrames.join('\n'));
    this.proseFrames.length = 0;
    return heard;
  }

  /**
   * Write a client-state key the way the client does (`client-state-write`)
   * — e.g. `stream.foreground` on a focus change (broadcast-ready D6). No
   * reply: the server validates, stores and moves whatever reads the key.
   */
  writeClientState(key: string, value: unknown): void {
    this.ws.send(JSON.stringify({ type: 'client-state-write', payload: { key, value } }));
  }

  /**
   * ⭐ Say a card is not on screen, as the client does when it is trayed,
   * scrolled away or behind a full card (crowded-rooms D4) — the id is the
   * card's `instanceId`.
   */
  pauseSubscription(subscriptionId: string): void {
    this.ws.send(JSON.stringify({ type: 'subscription-pause', payload: { subscriptionId } }));
  }

  /** …and on screen again: the server answers one fresh `subscription-result`. */
  resumeSubscription(subscriptionId: string): void {
    this.ws.send(JSON.stringify({ type: 'subscription-resume', payload: { subscriptionId } }));
  }

  /**
   * ⭐ One of the composer's requests (forums W6) — `draft-read`,
   * `preview-render`, `compose-suggest` — answered by the envelope `answer`
   * carrying the same `requestId`.
   */
  async composerRequest<T = CapturedEnvelope>(
    type: 'draft-read' | 'preview-render' | 'compose-suggest',
    payload: Record<string, unknown>,
    answer: 'draft-result' | 'preview-result' | 'compose-suggest-result',
  ): Promise<T> {
    const requestId = `wire-${++this.queryCounter}-${Date.now().toString(36)}`;
    this.ws.send(JSON.stringify({ type, payload: { ...payload, requestId } }));
    return this.awaitEnvelope<T>(answer, (e) => (e as { requestId?: string }).requestId === requestId);
  }

  /** The composer's `draft-write` (forums D12) — no answer. */
  writeDraft(place: string, body: string | null, extra: { title?: string; flair?: string } = {}): void {
    this.ws.send(JSON.stringify({ type: 'draft-write', payload: { place, body, ...extra } }));
  }

  /**
   * ⭐ A command as a composer sends it (forums D20): with a `fields` body
   * side-channel and a `ref`, answered by the dispatch-response that echoes
   * the ref — never "the next one".
   */
  async cmdAsComposer(
    text: string,
    fields: Record<string, unknown>,
  ): Promise<{ status: string; notes: Array<Record<string, unknown>> }> {
    this.clearCaptures();
    const ref = `wire${++this.queryCounter}${Date.now().toString(36)}`;
    const env = new Promise<Record<string, unknown>>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingRefs.delete(ref);
        reject(new Error(`wire: no dispatch-response echoing ref ${ref} for '${text}'`));
      }, frameTimeoutMs());
      this.pendingRefs.set(ref, (e) => {
        clearTimeout(timer);
        resolve(e);
      });
    });
    this.ws.send(JSON.stringify({ type: 'command', payload: { text, fields, ref } }));
    return (await env).outcome as { status: string; notes: Array<Record<string, unknown>> };
  }
}

/** The harness's only sleep, used where a frame cannot be awaited. */
function pause(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** A handle nothing else in the run will collide with. */
export function uniqueHandle(prefix: string): string {
  return `wire-${prefix}-${Date.now().toString(36)}-${Math.floor(
    Math.random() * 1e4
  ).toString(36)}`;
}
