/**
 * Writes down every pack file a process reads, per lint gate (pack-folders,
 * the read census): a gate that stops reading a file passes on nothing.
 *
 *   PACK_CENSUS_OUT=<dir> NODE_OPTIONS="--require <this file>" pnpm lint:<gate>
 *
 * One file per gate (`npm_lifecycle_event`), pack-relative paths, sorted.
 */
const fs = require("fs");
const path = require("path");
const out = process.env.PACK_CENSUS_OUT;
const gate = process.env.npm_lifecycle_event || "none";
if (out && gate.startsWith("lint:") && gate !== "lint:family") {
  const seen = new Set();
  const note = (f) => {
    if (typeof f !== "string") return;
    const at = f.indexOf("packages/content/");
    if (at >= 0 && !f.includes("node_modules")) seen.add(f.slice(at + "packages/content/".length));
  };
  for (const name of ["readFileSync", "readFile", "createReadStream"]) {
    const real = fs[name];
    fs[name] = function (f, ...rest) {
      note(f);
      return real.call(this, f, ...rest);
    };
  }
  const realPromise = fs.promises.readFile;
  fs.promises.readFile = function (f, ...rest) {
    note(f);
    return realPromise.call(this, f, ...rest);
  };
  require("module").syncBuiltinESMExports();
  process.on("exit", () => {
    if (seen.size === 0) return;
    fs.mkdirSync(out, { recursive: true });
    fs.appendFileSync(path.join(out, gate.replace(":", "-") + ".txt"), [...seen].sort().join("\n") + "\n");
  });
}
