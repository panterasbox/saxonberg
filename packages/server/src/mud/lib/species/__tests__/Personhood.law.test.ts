/**
 * ⭐ The law's lines that DESCRIBE THE CODE say what the code does (species
 * finalize, the owner's 2026-12-17 ruling: *update to "person"*). The crime
 * reading (`deriveBlame`) and the splash gate ask whether a body is a
 * PERSON (`isPerson()`, the Personhood capability) — the word `sentient`
 * no longer names anything in the code — and a law of nature's receiving
 * citation names a source file that exists.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { parse } from 'yaml';
import { documentFile, shippedDocuments } from '../../../../../scripts/pack-roots';

const LAW = '/compact/law/';
const MUD = new URL('../../../', import.meta.url);

interface Provision { id: string; text?: string; judges?: { criterion?: string }; deliberation?: string[] }
interface Article { id: string; provisions?: Provision[] }

function provision(law: string, id: string): Provision {
  const doc = parse(readFileSync(documentFile(`${LAW}${law}`), 'utf8')) as { articles?: Article[]; data?: { articles?: Article[] } };
  const articles = doc.articles ?? doc.data?.articles ?? [];
  for (const a of articles) for (const p of a.provisions ?? []) if (p.id === id) return p;
  throw new Error(`${law}: no provision ${id}`);
}

function lines(p: Provision): string {
  return [p.text ?? '', p.judges?.criterion ?? '', ...(p.deliberation ?? [])].join('\n');
}

describe('the law names the person the code asks for', () => {
  it.each([
    ['harm-act', '2.3'],
    ['harm-act', '3.2'],
    ['interpretation-act', '6.1'],
  ])('%s %s says person, never sentient', (law, id) => {
    const said = lines(provision(law, id));
    expect(said).not.toMatch(/sentient/i);
    expect(said).toMatch(/person/);
  });

  it("the crime reading's deliberation is the code's predicate", () => {
    expect(provision('harm-act', '3.2').deliberation).toContain(
      'deriveBlame — death → lethal ∧ ¬consented ∧ person; harm → ¬consented ∧ person',
    );
  });
});

describe("a law of nature's citation names code that exists", () => {
  const laws = shippedDocuments('law').filter((d) => d.path.startsWith(`${LAW}nature/`));
  it('every cited source file is there', () => {
    expect(laws.length).toBeGreaterThan(0);
    const missing: string[] = [];
    for (const { file, path } of laws) {
      const text = readFileSync(file, 'utf8');
      for (const [cited] of text.matchAll(/\b(?:lib|platform|api)\/[A-Za-z/]+\.ts\b/g)) {
        if (!existsSync(new URL(cited, MUD))) missing.push(`${path}: ${cited}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
