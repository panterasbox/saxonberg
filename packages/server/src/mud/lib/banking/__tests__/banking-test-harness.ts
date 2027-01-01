/**
 * Shared banking-test harness: a collection-aware in-memory Mongo fake
 * (the `LaborLogic.recompute.test` precedent) plus the warm-cache resets,
 * so the ledger / balance / supply tests round-trip through the real
 * `Document` save/find path without a live DB.
 */

import { vi } from "vitest";
import { spySaveMany } from '../../persistence/__tests__/pm-fake';
import { KERNEL_CONTENT_ROWS } from '../../../../test-bootstrap';
import { Collections } from '../../../../backend/PersistenceManager';
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import YAML from "yaml";
import { PersistenceManager } from "../../../../backend/PersistenceManager";
import SupplyAggregate from "../SupplyAggregate";
import { WorldClockApi } from "../../../api/worldclock";
import { StuffApi } from "../../../api/stuff";
import { AppApi } from "../../../api/app";
import { AppSettingKeys } from "../../config/AppSettings";
import { asModule } from "../../security/__tests__/test-setup";
import { BankingApi } from "../../../api/banking";
import { ParcelApi } from "../../../api/parcel";
import { TrackedApi } from "../../../api/tracked";
import { BankingLogic } from "../../../platform/idea/api/BankingLogic";

let stores: Map<string, Map<string, Record<string, unknown>>>;
let idCounter = 0;

/**
 * The REAL shipped default-custodian value from the platform pack's
 * `/platform/settings/economy/banking` document (the pack file is the single source of
 * the value — no code default anywhere).
 * The harness makes just this one key ambient so fixtures read true
 * config; a test that re-stubs `AppApi.setting` overrides the harness
 * and must carry the keys it needs.
 */
let seededCustodian: string | null = null;
function seededDefaultCustodian(): string {
  if (seededCustodian === null) {
    const doc = YAML.parse(
      readFileSync(
        fileURLToPath(
          new URL("../../../../../../content/platform/documents/settings/economy/banking.settings.yaml", import.meta.url),
        ),
        "utf8",
      ),
    ) as { settings: Array<{ key: string; value: string }> };
    seededCustodian =
      doc.settings.find(
        (e) => e.key === AppSettingKeys.bankingDefaultCustodianBank,
      )?.value ?? "";
  }
  return seededCustodian;
}

export function col(name: string): Map<string, Record<string, unknown>> {
  let m = stores.get(name);
  if (!m) {
    m = new Map();
    stores.set(name, m);
  }
  return m;
}

function matches(
  d: Record<string, unknown>,
  q: Record<string, unknown>
): boolean {
  // Mongo's array membership: `{ field: x }` matches a row whose `field` is an array holding x.
  // …and its dotted path: `a.b` reads `b` of the row's `a`.
  const at = (k: string): unknown =>
    k in d ? d[k] : k.split('.').reduce<unknown>((o, part) => (o as Record<string, unknown> | null | undefined)?.[part], d);
  return Object.entries(q).every(([k, v]) => {
    const held = at(k);
    if (v !== null && typeof v === 'object' && '$gte' in v) return (held as number) >= (v as { $gte: number }).$gte;
    return held === v || (Array.isArray(held) && !Array.isArray(v) && held.includes(v));
  });
}

/** Install the fake PM + reset the banking warm caches + a fixed clock. */
export function installBankingHarness(): void {
  stores = new Map();
  idCounter = 0;
  // ⭐ The kernel rows the ENGINE clones — exit kinds, the boundary
  // anchor — go into the content collection, because a harness that
  // stands up a shop stands up a room, and a room has doorways.
  for (const row of KERNEL_CONTENT_ROWS) {
    const id = `kernel-${row.path}`;
    col(Collections.Content).set(id, { ...row, _id: id });
  }
  const pm = PersistenceManager.get();
  vi.spyOn(pm, "isConnected").mockReturnValue(true);
  vi.spyOn(pm, "find").mockImplementation(
    async (c: string, q: Record<string, unknown>) =>
      [...col(c).values()].filter((d) => matches(d, q)) as never
  );
  vi.spyOn(pm, "findById").mockImplementation(
    async (c: string, id: string) => (col(c).get(id) ?? null) as never
  );
  vi.spyOn(pm, "save").mockImplementation(
    async (c: string, doc: Record<string, unknown>) => {
      const id = (doc._id as string | undefined) ?? `id-${idCounter++}`;
      col(c).set(id, { ...doc, _id: id });
      return id;
    }
  );
  spySaveMany(pm);
  // The boot audit counts the records apart from its scan (money-sweep D9).
  vi.spyOn(pm, "distinct").mockImplementation(
    async (c: string, field: string) => [...new Set([...col(c).values()].map((d) => d[field]))] as never
  );
  vi.spyOn(pm, "delete").mockImplementation(async (c: string, id: string) => {
    col(c).delete(id);
  });
  WorldClockApi._setNowProviderForTesting(() => 4242);
  // Custody comes ONLY from the app setting (no code default). Fall
  // through to the REAL reader first — a test that warms/pokes the real
  // AppSettings cache keeps its values — and only when it throws
  // (unwarmed) supply the yaml-seeded custodian; every other key reads
  // unset ("" — the same fallback outcomes as an unwarmed AppSettings).
  const realSetting = AppApi.setting.bind(AppApi);
  vi.spyOn(AppApi, "setting").mockImplementation((k: string) => {
    try {
      return realSetting(k);
    } catch {
      return k === AppSettingKeys.bankingDefaultCustodianBank
        ? seededDefaultCustodian()
        : "";
    }
  });
  SupplyAggregate._resetForTesting();
  StuffApi.clearAll();
}

/**
 * Once, between the first read of `collection` that `when` accepts and its
 * answer reaching the reader, do `act`: the reader then works from a list
 * that is already out of date, which is what two hands at once look like.
 * Answers whether it happened.
 */
export function onceAfterRead(
  collection: string,
  when: (query: Record<string, unknown>) => boolean,
  act: () => Promise<unknown>,
): () => boolean {
  const pm = PersistenceManager.get();
  const find = pm.find.bind(pm);
  let done = false;
  vi.spyOn(pm, "find").mockImplementation((async (c: string, q: Record<string, unknown>, ...rest: unknown[]) => {
    // Copies, as a store answers: what the act changes is not in them.
    const rows = structuredClone(await (find as (...a: unknown[]) => Promise<unknown>)(c, q, ...rest));
    if (!done && c === collection && when(q)) {
      done = true;
      await act();
    }
    return rows;
  }) as never);
  return () => done;
}

/**
 * Add one content row to the harness's store — the seam a suite uses
 * when it clones something the kernel rows do not cover.
 */
export function seedRow(row: Record<string, unknown>): void {
  const id = `seeded-${String(row.path)}`;
  col(Collections.Content).set(id, { ...row, _id: id });
}

/**
 * Somebody holds the ground at `extent`, so it has coffers: every path under it
 * pays from them and is paid into them. For a suite that is not about whose
 * ground is whose (`Coffers.test` stands the real registry up).
 */
export function onGround(...extents: string[]): void {
  vi.spyOn(ParcelApi, "coffersOf").mockImplementation((path: string) => ({
    extent: extents.find((e) => path === e || path.startsWith(`${e}/`)) ?? null,
    parcel: null,
  }));
}

/** Tear down the harness (mirror of {@link installBankingHarness}). */
export function teardownBankingHarness(): void {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
  SupplyAggregate._resetForTesting();
  StuffApi.clearAll();
}

/** Read the account rows a suite wrote by hand into the tracked index, as the nightly wipe does. */
export function rewarmAccounts(): Promise<void> {
  return asModule("/api/record#RecordApi", () => BankingApi.rewarm());
}

/** The balance the tracked index holds for an account — 0 for one it has never seen. */
export function heldBalance(accountId: string): number {
  return asModule(
    "/platform/idea/api/BankingLogic#BankingLogic",
    () => TrackedApi.value(BankingLogic.ACCOUNTS, accountId)?.balance ?? 0,
  );
}

/** Every account id the tracked index holds. */
export function heldAccountIds(): string[] {
  return asModule("/platform/idea/api/BankingLogic#BankingLogic", () => [
    ...TrackedApi.members(BankingLogic.ACCOUNTS_BY_OWNER),
  ]);
}

export { asModule };

/** The modules the reserve's doors name (money-sweep D7), for {@link asModule}. */
export const DOOR_CALLERS = {
  powerLedger: "/system/energy/idea/PowerLedger",
  contractLogic: "/platform/idea/api/ContractLogic#ContractLogic",
  overrideController: "/platform/idea/cmd/banking/reserve/ReserveOverrideController",
  supplyController: "/platform/idea/cmd/banking/reserve/ReserveSupplyController",
  retireController: "/platform/idea/cmd/banking/reserve/ReserveRetireController",
} as const;
