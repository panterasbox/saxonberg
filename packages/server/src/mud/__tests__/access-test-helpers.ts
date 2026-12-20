/**
 * Test helpers for the access substrate.
 *
 * `grantTestTitle` titles a fixture extent to a fixture group and puts
 * `playerId` on it — the way a test gives a subject authority over a
 * path now that there is no state default (content-packs wave 3: an
 * untitled path is nobody's). `seedWizardMembership` is the orthogonal
 * code-trust axis.
 *
 * @internal
 */

import { StuffApi } from '../api/stuff';
import { GroupApi } from '../api/group';
import { ParcelApi } from '../api/parcel';

const ACCESS_REGISTRY_PATH = '/platform/idea/registry/AccessRegistry';

/** Ensure the AccessRegistry is cloned (idempotent). */
async function ensureAccessRegistry(): Promise<void> {
  if (StuffApi.findByTemplatePath(ACCESS_REGISTRY_PATH)) return;
  await StuffApi.clone(ACCESS_REGISTRY_PATH);
}

/**
 * Title `extent` (a fixture path, e.g. `/test/<name>`) to the group kept at
 * `/test/groups/<groupName>` (filed if absent) and put `playerId` on it.
 * `owner` (paths D5: the owner role is retired) also gives `playerId` the
 * pen at the group's own path — title over it. Idempotent.
 */
export async function grantTestTitle(
  extent: string,
  groupName: string,
  playerId: string,
  role: 'owner' | 'admin' | 'member' = 'member',
): Promise<void> {
  await ensureAccessRegistry();
  const path = `/test/groups/${groupName}`;
  await ParcelApi.grant({ extent, holder: { kind: 'group', path } });
  await GroupApi.ensureMemberForTest(path, playerId, role === 'admin' ? 'admin' : 'member');
  if (role === 'owner') await ParcelApi.grant({ extent: path, holder: { kind: 'player', templatePath: playerId } });
}

/**
 * Seed `playerId` as a member of the wizards group. Used by tests that
 * exercise the wizard (code-trust) axis (eval / reload / source-tree
 * writes / the code-naming-field gate).
 */
export async function seedWizardMembership(playerId: string): Promise<void> {
  await ensureAccessRegistry();
  await GroupApi.ensureMemberForTest('/platform/groups/wizards', playerId, 'member');
}
