/**
 * A book standing on an open holder in the room is in reach of `read`'s scope
 * (religion W0): the shelf needs no scope of its own. The holder is a plain
 * kept-in-place `Holder`; a book in the next room is the negative control.
 */
import '../../../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ContainmentApi } from '../../../../../api/containment';
import { MqlApi } from '../../../../../api/mql';
import { StuffApi } from '../../../../../api/stuff';
import { makeStuff } from '../../../../../lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { CommandGiverMixin } from '../../../../../lib/command/CommandGiver';
import { Creature } from '../../../../../lib/creature/Creature';
import Location from '../../../../../lib/place/Location';
import Holder from '../../../../../lib/stuff/Holder';
import type { Stuff } from '../../../../../lib/stuff/Stuff';
import Book from '../../../../thing/Book';

class Reader extends CommandGiverMixin(Creature) {}
class Shelf extends Holder {
  public override fixedInPlace = true;
}

let me: Reader;

beforeEach(() => {
  installV1QuantityMarshallers();
  const [room, next] = [makeStuff(() => new Location()), makeStuff(() => new Location())];
  me = makeStuff(() => new Reader());
  ContainmentApi.move(me, room);
  const book = (words: string[], on: Stuff): void => {
    const b = makeStuff(() => new Book());
    b.setShortDescription(words[0]!);
    b.setKeywords(words);
    ContainmentApi.move(b, on as never);
  };
  const shelf = makeStuff(() => new Shelf());
  shelf.setShortDescription('a bookshelf');
  ContainmentApi.move(shelf, room);
  book(['pamphlet'], shelf);
  book(['atlas'], next);
});
afterEach(() => StuffApi.clearAll());

const reached = (word: string): string | undefined =>
  MqlApi.resolveOne(word, { commandGiver: me as never, scope: '~reachable' }).stuff?.getPresentation();

describe('a book on a shelf', () => {
  it('⭐ is in reach by its own word, from where the reader stands', () => expect(reached('pamphlet')).toMatch(/pamphlet/));
  it('one in the next room is not', () => expect(reached('atlas')).toBeUndefined());
});
