/**
 * CommandGiver line-app seeding (the Exchange build).
 *
 * An app hosted on a person (their line is their own) surfaces its `self`-bucket verbs (the
 * wallet app's `pay` / `wallet`) on that person's `getAffordances()` with
 * the app as the affording source; unhosting retires them. Exercises the
 * no-`onCreate` construction path (the lazy `_ensureSelfEntry` safety net).
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { CommandGiverMixin } from '../CommandGiver';
import { AetherMixin } from '../../message/Aether';
import { HasLineMixin } from '../../augmentation/HasLine';
import WalletApp from '../../../platform/idea/WalletApp';
import { AetherHostMixin } from '../../augmentation/AetherHost';
import { CredentialWalletMixin } from '../../credential/CredentialWallet';
import { Idea } from '../../stuff/Idea';
import { StuffApi } from '../../../api/stuff';
import { makeStuff, stampTemplatePathForTest } from '../../security/__tests__/test-setup';

// A giver with a line (composes CommandGiver + HasLine over the host + wallet).
class TestGiver extends CommandGiverMixin(HasLineMixin(AetherHostMixin(CredentialWalletMixin(AetherMixin(Idea))))) {}

const APP_VERBS = ['pay', 'wallet'];

function affordedVerbs(giver: TestGiver): string[] {
  return giver.getAffordances().map((a) => a.command.getPrimaryVerb());
}

async function giverWithLine(): Promise<{ giver: TestGiver; line: TestGiver }> {
  const giver = makeStuff(() => new TestGiver());
  await giver.openLine();
  return { giver, line: giver };
}

describe('CommandGiver line-app seeding', () => {
  beforeEach(() => {
    vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => {
      const l = makeStuff(() => new WalletApp());
      stampTemplatePathForTest(l, path);
      return l;
    }) as never);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('hosting an app on the person surfaces its verbs on the person, with the app as source', async () => {
    const { giver, line } = await giverWithLine();
    const app = makeStuff(() => new WalletApp());
    line.hostApp(app);

    const affordances = giver.getAffordances();
    const verbs = affordances.map((a) => a.command.getPrimaryVerb());
    for (const v of APP_VERBS) expect(verbs).toContain(v);

    // Every app verb is attributed to the app.
    for (const v of APP_VERBS) {
      const aff = affordances.find((a) => a.command.getPrimaryVerb() === v);
      expect(aff?.source).toBe(app);
    }
  });

  it('unhosting retires the verbs', async () => {
    const { giver, line } = await giverWithLine();
    const app = makeStuff(() => new WalletApp());
    line.hostApp(app);
    expect(affordedVerbs(giver)).toContain('pay');

    line.unhostApp(app);
    const verbs = affordedVerbs(giver);
    for (const v of APP_VERBS) expect(verbs).not.toContain(v);
  });

  it('a giver whose line has no app affords none of the app verbs', async () => {
    const { giver } = await giverWithLine();
    const verbs = affordedVerbs(giver);
    for (const v of APP_VERBS) expect(verbs).not.toContain(v);
  });
});
