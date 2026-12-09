/**
 * ⭐ Exactly the classes whose instances are a mind compose the meter
 * (mind D1): every player body, every Cast member, a hired mercenary, a
 * wild or working beast, a kept animal — and never an Extra (a role), a
 * corpse, or a bare creature (ranched stock, the silkworm). A new root that
 * forgets the mixin, or a body that gains it by accident, fails here.
 */

import '../../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import { MixinApi } from '../../../api/mixin';
import { Mixins } from '../../mixin';
import PrimaryAvatar from '../../../platform/agent/PrimaryAvatar';
import ShadeAvatar from '../../../platform/agent/ShadeAvatar';
import SandboxAvatar from '../../../platform/agent/sandbox/SandboxAvatar';
import { Cast } from '../../../platform/agent/Cast';
import { Mercenary } from '../../../platform/agent/Mercenary';
import { Beast } from '../../../platform/agent/Beast';
import { DraftAnimal } from '../../../platform/agent/DraftAnimal';
import { KeptAnimal } from '../../../platform/agent/KeptAnimal';
import { Extra } from '../../../platform/agent/Extra';
import Corpse from '../../../platform/thing/Corpse';
import { Creature } from '../../creature/Creature';

describe('the minds (mind D1)', () => {
  it.each([
    ['PrimaryAvatar', PrimaryAvatar],
    ['ShadeAvatar', ShadeAvatar],
    ['SandboxAvatar', SandboxAvatar],
    ['Cast', Cast],
    ['Mercenary', Mercenary],
    ['Beast', Beast],
    ['DraftAnimal', DraftAnimal],
    ['KeptAnimal', KeptAnimal],
  ])('%s is a mind', (_name, cls) => {
    expect(MixinApi.hasMixin(cls as never, Mixins.Equanimity)).toBe(true);
  });

  it.each([
    ['Extra', Extra],
    ['Corpse', Corpse],
    ['Creature', Creature],
  ])('%s is not', (_name, cls) => {
    expect(MixinApi.hasMixin(cls as never, Mixins.Equanimity)).toBe(false);
  });
});
