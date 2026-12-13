/**
 * `SeatIssuerMixin` — the issue-on-joining protocol's default REFUSES,
 * loudly: a seat that names an issuer which answers nothing is a content
 * error, never a quiet no-op.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach } from 'vitest';
import { SeatIssuerMixin } from '../SeatIssuer';
import { Idea } from '../../stuff/Idea';
import { MixinApi } from '../../../api/mixin';
import { StuffApi } from '../../../api/stuff';
import BusinessEntity from '../../../platform/idea/Business';
import { makeStuffAtPath } from '../../security/__tests__/test-setup';

class BareIssuer extends SeatIssuerMixin(Idea) {}

describe('SeatIssuerMixin', () => {
  beforeEach(() => StuffApi.clearAll());

  it('is narrowed by MixinApi.isSeatIssuer', () => {
    const issuer = makeStuffAtPath(() => new BareIssuer(), '/test/issuer/idea/bare');
    expect(MixinApi.isSeatIssuer(issuer)).toBe(true);
    const plain = makeStuffAtPath(() => new Idea(), '/test/issuer/idea/plain');
    expect(MixinApi.isSeatIssuer(plain)).toBe(false);
  });

  it('refuses by default — it issues nothing and throws', async () => {
    const issuer = makeStuffAtPath(() => new BareIssuer(), '/test/issuer/idea/bare');
    const org = makeStuffAtPath(() => new BusinessEntity(), '/test/issuer/idea/guild');
    const holder = makeStuffAtPath(() => new Idea(), '/test/issuer/agent/mara');
    await expect(issuer.issueOnJoining(holder, org, 'member')).rejects.toThrow(/issues nothing on joining/);
  });
});
