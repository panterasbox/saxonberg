import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { GroupApi } from '../group';
import { StuffApi } from '../stuff';
import { SecurityError } from '../../lib/security/errors';
import type { GroupLogic } from '../../platform/idea/api/GroupLogic';
import type { GroupRef } from '../../lib/social/GroupProvider';

describe('GroupApi.parseRef', () => {
  it('a path is a group kept there (paths D5)', () => {
    expect(GroupApi.parseRef('/test/groups/abc' as GroupRef)).toEqual({
      source: '/',
      id: '/test/groups/abc',
    });
  });

  it('keeps later colons in the id', () => {
    expect(GroupApi.parseRef('mql:zone:/a/b' as GroupRef)).toEqual({
      source: 'mql',
      id: 'zone:/a/b',
    });
  });

  it('throws on a malformed ref', () => {
    expect(() => GroupApi.parseRef('nocolon' as GroupRef)).toThrow();
  });
});

describe('GroupLogic singleton encapsulation', () => {
  beforeEach(() => {
    StuffApi.clearAll();
  });
  afterEach(() => {
    StuffApi.clearAll();
  });

  it('lives at /platform/idea/api/group once the facade has materialized it', () => {
    GroupApi.parseRef('/test/groups/abc' as GroupRef);
    const logic = StuffApi.findByTemplatePath('/platform/idea/api/group');
    expect(logic).toBeDefined();
    expect(StuffApi.findByPathGlob('/platform/idea/api/*')).toContain(logic);
  });

  it('denies a direct logic-method call from a non-GroupApi caller', () => {
    GroupApi.parseRef('/test/groups/abc' as GroupRef);
    const logic = StuffApi.findByTemplatePath<GroupLogic>('/platform/idea/api/group');
    expect(logic).toBeDefined();
    // The test module is not `mud/api/group#GroupApi`, so the FromModule
    // gate on the logic's own methods denies the call.
    expect(() => logic!.parseRef('/test/groups/abc' as GroupRef)).toThrow(
      SecurityError
    );
  });
});
