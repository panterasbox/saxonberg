/**
 * A throwaway content tree for a gate's own test: packs and their files, named
 * by ADDRESS. `PackLayout` says where each one sits, so no test spells a pack's
 * folders and a fixture is laid out as a shipped pack is.
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import YAML from 'yaml';
import { PackLayout, type PackGrounds, type PackTree } from '../../src/mud/lib/pack/PackLayout';

/** A file's text, or the value to write as YAML. */
type Body = string | object;

export class PackFixture {
  private readonly layouts = new Map<string, PackLayout>();

  /** @param contentDir where the packs stand; a new directory when not given. */
  constructor(readonly contentDir: string = mkdtempSync(join(tmpdir(), 'packs-'))) {}

  /** A pack: its manifest and its `package.json`. */
  pack(id: string, root: string, more: { depends?: string[]; dev?: string[]; manifest?: string; grounds?: PackGrounds } = {}): this {
    const deps = (ids: string[] = []): object => Object.fromEntries(ids.map((d) => [`@saxonberg/content-${d}`, 'workspace:*']));
    this.layouts.set(id, new PackLayout(root, more.grounds));
    this.put(join(this.contentDir, id, 'pack.yaml'), `id: ${id}\nroot: ${root}\n${more.grounds ? YAML.stringify({ grounds: more.grounds }) : ''}${more.manifest ?? ''}`);
    this.put(
      join(this.contentDir, id, 'package.json'),
      JSON.stringify({ name: `@saxonberg/content-${id}`, dependencies: deps(more.depends), devDependencies: deps(more.dev) }),
    );
    return this;
  }

  /** A row at `address`. → its file. */
  row(pack: string, address: string, body: Body): string {
    return this.put(this.fileOf(pack, 'content', address), body);
  }

  /** A document of `kind` at `address`. → its file. */
  document(pack: string, address: string, kind: string, body: Body): string {
    return this.put(this.fileOf(pack, 'documents', address, kind), body);
  }

  /** A module at `address` (`/trade/x/__tests__/a.test`). → its file. */
  code(pack: string, address: string, body: string): string {
    return this.put(this.fileOf(pack, 'source', address), body);
  }

  /** The absolute file an address sits in, written or not. */
  fileOf(pack: string, tree: PackTree, address: string, kind?: string): string {
    const layout = this.layouts.get(pack);
    if (layout === undefined) throw new Error(`the fixture has no pack '${pack}'`);
    return join(this.contentDir, pack, layout.fileOf(tree, address, kind));
  }

  private put(file: string, body: Body): string {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, typeof body === 'string' ? body : YAML.stringify(body));
    return file;
  }
}
