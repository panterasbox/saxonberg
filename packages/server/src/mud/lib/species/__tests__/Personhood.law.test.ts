/**
 * ⭐ The law's lines that DESCRIBE THE CODE say what the code does (species
 * finalize, the owner's 2026-12-17 ruling: *update to "person"*). The crime
 * reading (`deriveBlame`) and the splash gate ask whether a body is a
 * PERSON (`isPerson()`, the Personhood capability) — the word `sentient`
 * no longer names anything in the code — and a law of nature's receiving
 * citation names a source file that exists.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'fs';
import { parse } from 'yaml';

const LAW = new URL('../../../../../../content/compact-law/content/law/', import.meta.url);
const MUD = new URL('../../../', import.meta.url);

interface Provision { id: string; text?: string; judges?: { criterion?: string }; deliberation?: string[] }
interface Article { id: string; provisions?: Provision[] }

function provision(file: string, id: string): Provision {
  const doc = parse(readFileSync(new URL(file, LAW), 'utf8')) as { articles?: Article[]; data?: { articles?: Article[] } };
  const articles = doc.articles ?? doc.data?.articles ?? [];
  for (const a of articles) for (const p of a.provisions ?? []) if (p.id === id) return p;
  throw new Error(`${file}: no provision ${id}`);
}

function lines(p: Provision): string {
  return [p.text ?? '', p.judges?.criterion ?? '', ...(p.deliberation ?? [])].join('\n');
}

describe('the law names the person the code asks for', () => {
  it.each([
    ['harm-act.yaml', '2.3'],
    ['harm-act.yaml', '3.2'],
    ['interpretation-act.yaml', '6.1'],
  ])('%s %s says person, never sentient', (file, id) => {
    const said = lines(provision(file, id));
    expect(said).not.toMatch(/sentient/i);
    expect(said).toMatch(/person/);
  });

  it("the crime reading's deliberation is the code's predicate", () => {
    expect(provision('harm-act.yaml', '3.2').deliberation).toContain(
      'deriveBlame — death → lethal ∧ ¬consented ∧ person; harm → ¬consented ∧ person',
    );
  });
});

describe("a law of nature's citation names code that exists", () => {
  const files = (readdirSync(new URL('nature/', LAW), { recursive: true }) as string[]).filter((f) => f.endsWith('.yaml'));
  it('every cited source file is there', () => {
    const missing: string[] = [];
    for (const f of files) {
      const text = readFileSync(new URL(`nature/${f}`, LAW), 'utf8');
      for (const [cited] of text.matchAll(/\b(?:lib|platform|api)\/[A-Za-z/]+\.ts\b/g)) {
        if (!existsSync(new URL(cited, MUD))) missing.push(`${f}: ${cited}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
