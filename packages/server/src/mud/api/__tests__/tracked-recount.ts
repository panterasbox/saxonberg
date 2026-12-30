/**
 * A tracker recounted against a fresh rebuild, for the suites that keep one:
 * read first by the class that declares it (nobody else may present it,
 * sweep-2 D207), then recounted by name as the test world's harness does.
 */
import { TrackedApi, type TrackedAudit, type TrackedDeclaration } from '../tracked';
import { TestHarnessLogic } from '../../platform/idea/api/TestHarnessLogic';
import { withRootContext } from '../../lib/security/__tests__/test-setup';

export async function recountTracked(owner: object, decl: { readonly name: string }): Promise<TrackedAudit> {
  await withRootContext(owner, 'test', () => TrackedApi.ready(decl as TrackedDeclaration));
  return (await withRootContext(TestHarnessLogic, 'recount', () => TrackedApi.auditNamed(decl.name)))!;
}
