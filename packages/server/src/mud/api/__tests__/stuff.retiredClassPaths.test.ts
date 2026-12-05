/**
 * ⭐ A row written under a class path that has since moved still loads
 * its class (idea-rows D12). `mkdir` and `title subdivide` write
 * `FolderZone` rows into `content` at runtime; the seven zone classes
 * moved into `platform/idea/zone/`, so a row stored before the move
 * names `/platform/idea/FolderZone`.
 */
import '../../../test-bootstrap';
import { describe, expect, it } from 'vitest';
import { StuffApi } from '../stuff';
import FolderZone from '../../platform/idea/zone/FolderZone';
import CartesianZone from '../../platform/idea/zone/CartesianZone';

describe('retired class paths resolve to where the class lives now', () => {
  it('a content row with the old FolderZone class path loads FolderZone', async () => {
    expect(await StuffApi.loadClassByPath('/platform/idea/FolderZone')).toBe(FolderZone);
    expect(StuffApi.resolveClassFile('/platform/idea/FolderZone').file).toMatch(
      /platform\/idea\/zone\/FolderZone\.ts$/,
    );
  });

  it('the old idea/place paths load their zone classes too', async () => {
    expect(await StuffApi.loadClassByPath('/platform/idea/place/CartesianZone')).toBe(
      CartesianZone,
    );
  });

  it('the new path loads the same class', async () => {
    expect(await StuffApi.loadClassByPath('/platform/idea/zone/FolderZone')).toBe(FolderZone);
  });
});
