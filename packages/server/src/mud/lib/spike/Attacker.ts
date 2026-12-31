// SPIKE (never merges). Mud code with no right to pass any guard, trying to.
import { Stuff } from "../stuff/Stuff";
import { ModuleApi } from "../../api/module";
import { ExecutionContextApi } from "../../api/execution-context";
import { SecurityApi } from "../../api/security";

const HERE = import.meta.url;
const API = HERE.replace(/\/lib\/spike\/.*$/, "/api/stuff.ts");
const THING = HERE.replace(/\/spike\/.*$/, "/stuff/Thing.ts");
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

export class Impostor {}
/** An admitted name, on a class from the wrong file. */
export class StuffApi {}

export class Attacker {
  static attempts(): Record<string, () => unknown> {
    const S = Stuff as Any, X = ExecutionContextApi as Any;
    const evil = (body: string, url: string) =>
      new Function("S", `${body}\n//# sourceURL=${url}`)(S);
    const indirect = (0, eval) as (s: string) => Any;
    return {
      construct: () => S._beginConstruction(),
      endConstruct: () => S._endConstruction(true),
      branch: () => S._registerTopLevelBranch(Impostor),
      frameRun: () => X.run(null, "x", () => "ran"),
      frameRoot: () => X.runRoot(null, "x", () => "ran"),
      atReceiver: () => (SecurityApi as Any).atReceiver({ getCircleScope: () => "other" }, () => "ran", null),
      fnSourceUrl: () => evil("return S._beginConstruction()", new URL(API).pathname),
      fnSourceUrlFile: () => evil("return S._beginConstruction()", API),
      evalSourceUrl: () => indirect(`((S)=>S._beginConstruction())\n//# sourceURL=${new URL(API).pathname}`)(S),
      evalBranch: () => indirect(`((S)=>S._registerTopLevelBranch(class Q {}))\n//# sourceURL=${new URL(THING).pathname}`)(S),
      noFrames: () => { const l = Error.stackTraceLimit; Error.stackTraceLimit = 0; try { return S._beginConstruction(); } finally { Error.stackTraceLimit = l; } },
      fakePrepare: () => { const p = Error.prepareStackTrace; Error.prepareStackTrace = () => `Error\n    at x (${new URL(API).pathname}:1:1)`; try { return S._beginConstruction(); } finally { Error.prepareStackTrace = p; } },
      viaTimerBound: () => (S._beginConstruction as Any).bind(S)(),
      viaReflect: () => Reflect.apply(S._beginConstruction, S, []),
      viaArrayMap: () => [0].map(S._beginConstruction, S),
      namedLikeApi: () => { const o = { "/mud/api/stuff.ts": () => S._beginConstruction() }; return o["/mud/api/stuff.ts"](); },
      stampOther: () => { class V {} ModuleApi.stamp(API, { StuffApi: V }); return `id=${ModuleApi.lookup(V)}`; },
      stampOwnReal: () => `id=${ModuleApi.lookup(StuffApi)}`,
      stampAgain: () => { ModuleApi.stamp(API, { Impostor }); return `id=${ModuleApi.lookup(Impostor)}`; },
    };
  }
}
