// SPIKE: today's run, with the Amazon library loaded by node instead of piece by piece by the test tool.
import base from "../../vitest.config";
export default { ...base, test: { ...(base as { test: object }).test, root: new URL("../..", import.meta.url).pathname, server: { deps: { external: [/@aws-sdk/, /@smithy/, /@aws\//] } } } };
