/**
 * SubjectApi — thin facade over the SubjectCatalogue singleton.
 *
 * Stable caller-facing surface for the `subject` controller, the chat
 * retrofit (`ChannelCatalogue` reads audience + subscriptions through
 * here), and the forum board substrate (Wave 1+). Mirrors `ChatApi`.
 *
 * Thin, security-gated forwarding shell: the logic lives in the
 * hot-reloadable {@link SubjectLogic} singleton at `/platform/idea/api/subject`,
 * reached synchronously via `StuffApi.singletonSync`. `dest
 * /platform/idea/api/subject` reloads it.
 */

import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import type { Stuff } from '../lib/stuff/Stuff';
import type Subject from '../lib/forum/Subject';
import type { SubjectSurface } from '../lib/forum/Subject';
import type SubjectCatalogue from '../platform/idea/catalogue/SubjectCatalogue';
import type {
  SubjectSubscription,
  MakeSubjectOptions,
} from '../platform/idea/catalogue/SubjectCatalogue';
import type Avatar from '../lib/character/Avatar';
import { SubjectLogic } from '../platform/idea/api/SubjectLogic';
import { fileURLToPath } from 'url';
import { SecurityApi } from './security';

const LOGIC_PATH = '/platform/idea/api/subject';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/SubjectLogic', import.meta.url),
);

/** Resolve the HMR-able SubjectLogic singleton (sync). */
function logic(): SubjectLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'SubjectLogic',
      ) as typeof SubjectLogic | null) ?? SubjectLogic)(),
  );
}

export class SubjectApi {
  static async makeSubject(
    owner: Stuff,
    title: string,
    opts?: MakeSubjectOptions,
  ): Promise<Subject> {
    return logic().makeSubject(owner, title, opts);
  }

  static async makeThreadSubject(
    owner: Stuff,
    parent: Subject,
    threadName: string,
  ): Promise<Subject> {
    return logic().makeThreadSubject(owner, parent, threadName);
  }

  static async resolveByTitle(title: string): Promise<Subject | null> {
    return logic().resolveByTitle(title);
  }

  static async resolveById(id: string): Promise<Subject | null> {
    return logic().resolveById(id);
  }

  static async resolveBoardScoped(
    boardTitle: string,
    threadName: string,
  ): Promise<Subject | null> {
    return logic().resolveBoardScoped(boardTitle, threadName);
  }

  static async addManifestation(
    subject: Subject,
    surface: SubjectSurface,
    ref: string,
  ): Promise<void> {
    return logic().addManifestation(subject, surface, ref);
  }

  static async renameSubject(subject: Subject, newTitle: string): Promise<void> {
    return logic().renameSubject(subject, newTitle);
  }

  static async deleteSubject(subject: Subject): Promise<void> {
    return logic().deleteSubject(subject);
  }

  static async getBackingGroupIds(): Promise<ReadonlySet<string>> {
    return logic().getBackingGroupIds();
  }

  static async reservedNames(): Promise<ReadonlySet<string>> {
    return logic().reservedNames();
  }

  static async catalogue(): Promise<SubjectCatalogue> {
    return logic().catalogue();
  }
}

SecurityApi.decorateApiClass(SubjectApi);
