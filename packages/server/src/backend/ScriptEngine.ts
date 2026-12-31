/**
 * ⚠ SPIKE (spike/tolla-in-a-box). What the script box needs from outside the game: the engine's package, the
 * author's files, the switch and the log. Here because driver packages and file reads live in `backend/`.
 */
import { appendFileSync, readFileSync, statSync } from 'node:fs';
import * as nodeModule from 'node:module';
import { fileURLToPath } from 'node:url';
import { getQuickJS } from 'quickjs-emscripten';

/** Node 22 has it; `@types/node` 20 does not say so. */
const { stripTypeScriptTypes } = nodeModule as unknown as { stripTypeScriptTypes(source: string): string };
const at = (p: string): string => fileURLToPath(new URL(p, import.meta.url));
const SCRIPTS = at('../../../content/panterasbox-lounge/box/tolla/');
const SWITCH = at('../../.tolla-box');
const LOG = at('../../.tolla-box.log');

export class ScriptEngine {
  static load = getQuickJS;
  static prelude = (): string => readFileSync(at('./script-box-prelude.js'), 'utf8');
  static strip = (source: string): string => stripTypeScriptTypes(source);

  /** When `name` was last saved, or null when there is no such script. */
  static savedAt(name: string): number | null {
    return statSync(`${SCRIPTS}${name}.ts`, { throwIfNoEntry: false })?.mtimeMs ?? null;
  }
  static source = (name: string): string => readFileSync(`${SCRIPTS}${name}.ts`, 'utf8');

  /** The switch file says `off` for the ordinary Tolla; anything else, or no file, is the boxed one. */
  static isOn(): boolean {
    if (statSync(SWITCH, { throwIfNoEntry: false }) === undefined) return true;
    return readFileSync(SWITCH, 'utf8').trim() !== 'off';
  }
  static log(line: string): void {
    appendFileSync(LOG, `${new Date().toTimeString().slice(0, 8)} ${line}\n`);
  }
}
