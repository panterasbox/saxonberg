/**
 * What the packs left in a real database, as sorted lines (drive steps 2 and 3).
 *
 *   cd packages/server && set -a && . ./.env && set +a && npx tsx ../../tools/pack-folders/dump-db.ts <out.txt>
 */
import { createHash } from "crypto";
import { writeFileSync } from "fs";
import { createRequire } from "module";

const { MongoClient } = createRequire(process.cwd() + "/")("mongodb") as typeof import("mongodb");
const canon = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(canon)
  : v && typeof v === "object" && !(v instanceof Date)
    ? Object.fromEntries(Object.entries(v).filter(([k]) => !["createdAt", "updatedAt"].includes(k)).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, canon(x)]))
    : v;
const hash = (v: unknown): string => createHash("sha1").update(JSON.stringify(canon(v)) ?? "").digest("hex").slice(0, 12);

async function main(): Promise<void> {
  const client = await new MongoClient(process.env.MONGODB_URI!).connect();
  const db = client.db(process.env.MONGODB_DATABASE);
  const out: string[] = [];
  for (const r of await db.collection("content").find({ sourcePack: { $type: "string" } }).toArray()) {
    out.push(`content ${r.path} ${r.sourcePack} ${hash([r.class ?? null, r.extends ?? null, r.abstract ?? null, r.data])}`);
  }
  for (const r of await db.collection("documents").find({ sourcePack: { $type: "string" } }).toArray()) {
    out.push(`document ${r.path} ${r.kind} ${r.sourcePack} ${hash([r.owner, r.keys, r.data])}`);
  }
  for (const r of await db.collection("pack_installs").find({}).toArray()) {
    for (const [k, b] of Object.entries((r.rows ?? {}) as Record<string, { kind: string; hash: string; rev?: number }>)) {
      out.push(`record ${r.packId} ${k} ${b.kind} ${b.hash.slice(0, 12)} ${b.rev ?? ""}`);
    }
    out.push(`pack ${r.packId} ${r.status} ${r.failure ? JSON.stringify(r.failure) : "fine"}`);
  }
  writeFileSync(process.argv[2]!, out.sort().join("\n") + "\n");
  console.log(`${out.length} lines`);
  await client.close();
}
void main();
