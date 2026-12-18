/**
 * What `bench-gate-hooks.js` resolves `vitest` to. Any use throws: the
 * bench must never run a fixture body that needed the real thing.
 *
 * The one exception is a setup hook `test-bootstrap` registers at its
 * module tail (`beforeAll`/`beforeEach` → act as the test): the bench runs
 * as one long test, so each such hook runs once, now. A hook that throws
 * still fails the bench loudly.
 */
const refuse = () => {
  throw new Error('bench-gate: a vitest fixture ran outside vitest');
};
const runNow = (fn) => {
  if (typeof fn === 'function') fn();
};
export const vi = new Proxy({}, { get: () => refuse });
export const expect = refuse;
export const describe = refuse;
export const it = refuse;
export const test = refuse;
export const beforeAll = runNow;
export const afterAll = refuse;
export const beforeEach = runNow;
export const afterEach = refuse;
