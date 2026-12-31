// SPIKE (never merges). The ordinary config plus the pack; SPIKE_PACK names the
// pack's directory. With it unset this IS the ordinary run.
import base from "../../vitest.config";
export default {
  ...base,
  test: { ...(base as { test: object }).test, root: new URL("../..", import.meta.url).pathname, setupFiles: process.env.SPIKE_PACK ? ["./spike/test-load/setup-pack.mjs"] : [] },
};
