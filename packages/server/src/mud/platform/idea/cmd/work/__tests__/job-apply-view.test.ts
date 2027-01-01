/**
 * ⭐ **The `job apply` view binds the sheet's syntax** (hiring W2 — the
 * plan's first risk, proved before the controller leans on it): a greedy
 * optional `ad` that ends at `for` / `at`, so the legacy forms still bind;
 * a repeatable `--for`; and an ad title with an apostrophe in it
 * (`job apply moderators' guild`). Run through the real binder over the
 * shipped view — a controller suite builds a bound model by hand and
 * never would see a binder defect.
 */

import '../../../../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { CommandApi } from '../../../../../api/command';
import { CommandLineApi } from '../../../../../api/command-line';
import { CommandDefinition } from '../../../../../lib/command/CommandDefinition';
import type { Stuff } from '../../../../../lib/stuff/Stuff';
import type Place from '../../../../../lib/stuff/Place';
import type { CommandGiver } from '../../../../../lib/command/CommandGiver';

const ctx = {
  commandGiver: {} as Stuff & CommandGiver,
  location: {} as Place,
};

const def = CommandDefinition.fromYaml(
  readFileSync(
    fileURLToPath(
      new URL('../../../../../../../../content/platform/documents/cmd/work/job.command-view.yaml', import.meta.url),
    ),
    'utf8',
  ),
  'job.yaml',
);

function bind(text: string): Record<string, unknown> {
  const parsed = CommandLineApi.parsePipeline(text).commands[0]!;
  const r = CommandApi.assemble(parsed, def, ctx);
  if (!('model' in r)) throw new Error(`bind failed: ${JSON.stringify(r)}`);
  return r.model as Record<string, unknown>;
}

describe('job ad — a number, a title, or a document path (G15)', () => {
  it("⭐ the front page's link: `job ad <path>` binds the path whole", () => {
    const m = bind("job ad /test/ads/moderators-guild");
    expect(m.subcommand).toBe('ad');
    expect(m.ad).toBe('/test/ads/moderators-guild');
  });
});

describe('job apply — the ad, the legacy forms, and --for', () => {
  it('an ad by number', () => {
    const m = bind('job apply 1');
    expect(m.subcommand).toBe('apply');
    expect(m.ad).toBe('1');
    expect(m.position).toBeUndefined();
  });

  it("⭐ an ad title with an apostrophe in it: `job apply moderators' guild`", () => {
    expect(bind("job apply moderators' guild").ad).toBe("moderators' guild");
    expect(bind("job apply Moderators' Guild").ad).toBe("Moderators' Guild");
  });

  it('a title of several words, with repeated --for ticking jobs', () => {
    const m = bind('job apply shop hands --for hand --for porter');
    expect(m.ad).toBe('shop hands');
    expect(m.jobs).toEqual(['hand', 'porter']);
  });

  it('one --for is still a list', () => {
    expect(bind('job apply 2 --for hand').jobs).toEqual(['hand']);
  });

  it('⭐ the legacy forms still bind: `for <position>` and `at <organization>` end the ad', () => {
    const a = bind('job apply for constable at /compact/executive/organization/constabulary');
    expect(a.ad ?? '').toBe('');
    expect(a.position).toBe('constable');
    expect(a.organization).toBe('/compact/executive/organization/constabulary');
    const b = bind('job apply for hand');
    expect(b.ad ?? '').toBe('');
    expect(b.position).toBe('hand');
  });

  it('⭐ a house named in several words is QUOTED, as every name with a space is (hiring drive)', () => {
    const m = bind('job apply for hand at "the testbed chandlery"');
    expect(m.ad ?? '').toBe('');
    expect(m.position).toBe('hand');
    expect(m.organization).toBe('the testbed chandlery');
    expect(() => bind('job apply for hand at the testbed chandlery')).toThrow(/bind failed/);
  });

  it('bare `job apply` binds nothing', () => {
    const m = bind('job apply');
    expect(m.ad ?? '').toBe('');
    expect(m.position).toBeUndefined();
  });
});

describe('job ad · job withdraw · job ads · job application', () => {
  it('`job ad` takes a number or a title', () => {
    expect(bind('job ad 1').ad).toBe('1');
    expect(bind("job ad moderators' guild").ad).toBe("moderators' guild");
  });

  it('`job withdraw` takes an application and an optional --for', () => {
    const m = bind('job withdraw 3 --for porter');
    expect(m.subcommand).toBe('withdraw');
    expect(m.application).toBe('3');
    expect(m.position).toBe('porter');
    expect(bind('job withdraw').application ?? '').toBe('');
  });

  it('`job ads` and `job application` take nothing', () => {
    expect(bind('job ads').subcommand).toBe('ads');
    expect(bind('job application').subcommand).toBe('application');
  });
});
