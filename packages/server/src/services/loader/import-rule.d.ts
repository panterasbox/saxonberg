/**
 * Types for `import-rule.js` — the import boundary's one rule (cms D24),
 * plain JS because the loader hook reads it; read from TypeScript by the
 * lint (`scripts/check-mud-imports.ts`) and by `eval`'s refusal
 * (`ScriptLogic.compileSandboxed`).
 */

export type KernelTier = 'mudlib' | 'api' | 'objapi' | 'test';

export declare const ALWAYS_ALLOWED: ReadonlySet<string>;
export declare const API_BUILTINS: ReadonlySet<string>;
export declare const API_NPM: ReadonlySet<string>;
export declare const API_OUT_OF_TREE_PREFIXES: readonly string[];

export declare function tierOf(rel: string): KernelTier;
export declare function bareKey(spec: string): string;
export declare function allowedKey(tier: KernelTier | 'pack', key: string): boolean;
export declare function refusalLine(file: string, specifier: string): string;
export declare function importRefusal(importerUrl: string, specifier: string, resolvedUrl: string): string | null;
