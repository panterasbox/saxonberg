/**
 * A keeper recounted against a fresh rebuild, for the suites that keep one:
 * read first by the class that declares it (nobody else may present it,
 * sweep-2 D207), then recounted by name as the test world's harness does.
 */
import { KeptApi, type KeptAudit, type KeptDeclaration } from '../kept';
import { TestHarnessLogic } from '../../platform/idea/api/TestHarnessLogic';
import { withRootContext } from '../../lib/security/__tests__/test-setup';

export async function recountKept(owner: object, decl: { readonly name: string }): Promise<KeptAudit> {
  await withRootContext(owner, 'test', () => KeptApi.ready(decl as KeptDeclaration));
  return (await withRootContext(TestHarnessLogic, 'recount', () => KeptApi.auditNamed(decl.name)))!;
}
