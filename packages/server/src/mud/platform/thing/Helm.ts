/**
 * Helm — the instrument of steering, and what affords `course`, `anchor`
 * and `hail` (maritime D11).
 *
 * ⭐ The instrument affords the verb, not the furniture: a deck with a
 * helm on it is somewhere you can lay a course, and a building — a
 * Structure with no helm — is never offered one, so nothing has to
 * refuse it. A fixture: fixed in place by the class, like a ladder.
 */

import Good from '../../lib/stuff/Good';
import type { CommandContributions } from '../../api/command';

const STEERING = [
  'platform/cmd/movement/course.yaml',
  // The bare read and the steer are two shapes of `course` (W7a).
  'platform/cmd/movement/course-steer.yaml',
  'platform/cmd/movement/anchor.yaml',
  'platform/cmd/social/speech/hail.yaml',
];

export default class Helm extends Good {
  public override fixedInPlace = true;

  static commandContributions: CommandContributions = {
    peers: STEERING,
  };
}
