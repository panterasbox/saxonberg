/**
 * `SeatIssuerMixin` — the issue-on-joining protocol's default REFUSES,
 * loudly: a seat that names an issuer which answers nothing is a content
 * error, never a quiet no-op.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach } from 'vitest';
import { SeatIssuerMixin } from '../SeatIssuer';
import { Idea } from '../../stuff/Idea';
import type { Stuff } from '../../stuff/Stuff';
import { MixinApi } from '../../../api/mixin';
import { StuffApi } from '../../../api/stuff';
import BusinessEntity from '../../../platform/idea/Business';
import { makeStuffAtPath } from '../../security/__tests__/test-setup';

class BareIssuer extends SeatIssuerMixin(Idea) {}
class OverridingIssuer extends SeatIssuerMixin(Idea) {
  public override async issueOnJoining(_holder: Stuff, _organization: Stuff, _positionKey: string): Promise<null> {
    // issues nothing, quietly — reachable only if the gate is not inherited
    return null;
  }
}

describe('SeatIssuerMixin', () => {
  beforeEach(() => StuffApi.clearAll());

  it('is narrowed by MixinApi.isSeatIssuer', () => {
    const issuer = makeStuffAtPath(() => new BareIssuer(), '/test/issuer/idea/bare');
    expect(MixinApi.isSeatIssuer(issuer)).toBe(true);
    const plain = makeStuffAtPath(() => new Idea(), '/test/issuer/idea/plain');
    expect(MixinApi.isSeatIssuer(plain)).toBe(false);
  });

  it('only employment asks an issuer to issue — any other caller is refused by the gate', async () => {
    const issuer = makeStuffAtPath(() => new BareIssuer(), '/test/issuer/idea/bare');
    const org = makeStuffAtPath(() => new BusinessEntity(), '/test/issuer/idea/guild');
    const holder = makeStuffAtPath(() => new Idea(), '/test/issuer/agent/tolla');
    // The gate refuses before the method runs: a SecurityError, not the default's refusal.
    await expect(Promise.resolve().then(() => issuer.issueOnJoining(holder, org, 'member'))).rejects.toThrow(
      /denied issueOnJoining/,
    );
  });

  it('an override keeps the gate', async () => {
    const issuer = makeStuffAtPath(() => new OverridingIssuer(), '/test/issuer/idea/over');
    const org = makeStuffAtPath(() => new BusinessEntity(), '/test/issuer/idea/guild');
    const holder = makeStuffAtPath(() => new Idea(), '/test/issuer/agent/tolla');
    await expect(Promise.resolve().then(() => issuer.issueOnJoining(holder, org, 'member'))).rejects.toThrow(
      /denied issueOnJoining/,
    );
  });
});
