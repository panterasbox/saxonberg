/**
 * Menu — the offer object. `resolveOrder` maps an order keyword to an
 * *offered* recipe id (gates on the offer, not craftability), declining
 * un-offered or unknown drinks.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Menu from '../../../platform/thing/Menu';
import RecipeCatalogue from '../../../platform/idea/catalogue/RecipeCatalogue';
import { StuffApi } from '../../../api/stuff';
import { PersistenceManager } from '../../../../backend/PersistenceManager';
import { makeStuff, makeStuffAtPath } from '../../../lib/security/__tests__/test-setup';
import { BankingApi, Money } from '../../../api/banking';
import { CraftingApi } from '../../../api/crafting';
import { EmploymentApi } from '../../../api/employment';
import { Refusal } from '../../../lib/errors';
import { Idea } from '../../../lib/stuff/Idea';
import { ContainerMixin } from '../../../lib/spatial/Container';
import { ContainableMixin } from '../../../lib/spatial/Containable';
import type { Stuff } from '../../../lib/stuff/Stuff';

/** A customer with hands to be given a drink, or a drink to be given. */
class Patron extends ContainerMixin(ContainableMixin(Idea)) {
  static _mixinName = 'MenuTestPatron';
}

let store: Record<string, Record<string, unknown>[]>;

beforeEach(async () => {
  store = {
    recipes: [
      { recipeId: 'martini', name: 'Gin Martini', keywords: ['martini'], inputSlots: [{ slot: 'base', category: 'x', minGrade: 'fair' }], toolCapabilities: [], outputTemplate: '/x', outputMaterial: '/y', baseGradeBand: '' },
      { recipeId: 'daiquiri', name: 'Daiquiri', keywords: ['daiquiri'], inputSlots: [{ slot: 'base', category: 'x', minGrade: 'fair' }], toolCapabilities: [], outputTemplate: '/x', outputMaterial: '/y', baseGradeBand: '' },
    ],
  };
  StuffApi.clearAll();
  const pm = PersistenceManager.get();
  vi.spyOn(pm, 'isConnected').mockReturnValue(true);
  vi.spyOn(pm, 'find').mockImplementation(
    async (col: string, query: Record<string, unknown>) => {
      // Recipes are `documents` rows of kind `recipe` (content-packs wave
      // 2); the fixtures keep the legacy row shape and are wrapped here.
      if (col === 'documents' && query.kind === 'recipe') {
        return (store['recipes'] ?? []).map((d) => ({
          path: `/generic-objects/recipes/${String(d.recipeId)}`,
          owner: '/generic-objects',
          kind: 'recipe',
          data: d,
        })) as never;
      }
      return (store[col] ?? []).filter((d) =>
        Object.entries(query).every(([k, v]) => d[k] === v),
      ) as never;
    },
  );
  const catalogue = makeStuffAtPath(() => new RecipeCatalogue(), '/platform/idea/catalogue/RecipeCatalogue');
  await catalogue.warm();
});

afterEach(() => vi.restoreAllMocks());

describe('Menu.resolveOrder', () => {
  it('resolves an offered cocktail by keyword to its recipe id', async () => {
    const menu = makeStuff(() => new Menu());
    menu.setOfferedRecipes(['martini']);
    expect(await menu.resolveOrder('martini')).toBe('martini');
  });

  it('declines a cocktail the catalogue knows but the menu does not offer', async () => {
    const menu = makeStuff(() => new Menu());
    menu.setOfferedRecipes(['martini']); // daiquiri exists but is not offered here
    expect(await menu.resolveOrder('daiquiri')).toBeNull();
  });

  it('declines an unknown cocktail', async () => {
    const menu = makeStuff(() => new Menu());
    menu.setOfferedRecipes(['martini', 'daiquiri']);
    expect(await menu.resolveOrder('mai-tai')).toBeNull();
  });
});

describe('⭐ #312 — no money, no drink', () => {
  function priced(): Menu {
    const menu = makeStuff(() => new Menu());
    menu.setOfferedRecipes(['martini']);
    menu.setPrice('martini', 2);
    return menu;
  }
  const patron = (): Stuff => makeStuff(() => new Patron()) as unknown as Stuff;
  const ask = (by: Stuff) => ({ by, phrase: 'martini', key: 'martini', subject: null, location: null });

  it('a customer who cannot pay is refused in the short-of-cash words, before anything is made', async () => {
    vi.spyOn(BankingApi, 'canSettle').mockResolvedValue(false);
    const why = vi.spyOn(BankingApi, 'settleRefusal').mockResolvedValue(new Refusal('insufficient-coin', { amount: '⊙2.00', have: '⊙1.00' }));
    const craft = vi.spyOn(CraftingApi, 'craft');
    const refused = await priced().orderPlanFor(ask(patron()) as never).catch((e: unknown) => e);
    expect(refused).toBeInstanceOf(Refusal);
    expect(refused).toMatchObject({ reason: 'insufficient-coin', facts: { amount: '⊙2.00', have: '⊙1.00' } });
    expect(why).toHaveBeenCalledWith(Money.of(200, 'zorkmid'));
    expect(craft).not.toHaveBeenCalled();
  });

  it('⭐ on the house is still on the house; a card the house will not take is not', async () => {
    const drink = makeStuff(() => new Patron());
    vi.spyOn(CraftingApi, 'craft').mockResolvedValue({ ok: true, output: drink } as never);
    vi.spyOn(EmploymentApi, 'settleSale').mockResolvedValue(null);
    const can = vi.spyOn(BankingApi, 'canSettle').mockResolvedValue(true);
    const free = await priced().orderPlanFor(ask(patron()) as never);
    if (!free.ok) throw new Error('no plan');
    expect(await free.onComplete()).toMatchObject({ ok: true, facts: { drink } });
    // Good when it was ordered, and nobody's money by the time it was made.
    vi.spyOn(BankingApi, 'settleRefusal').mockResolvedValue(new Refusal('house-card-declined'));
    const declined = await priced().orderPlanFor(ask(patron()) as never);
    if (!declined.ok) throw new Error('no plan');
    can.mockResolvedValue(false);
    await expect(declined.onComplete()).rejects.toMatchObject({ reason: 'house-card-declined' });
  });

  it('a settlement that fails at the till serves nothing: the drink is poured away and the refusal stands', async () => {
    vi.spyOn(BankingApi, 'canSettle').mockResolvedValue(true);
    const drink = makeStuff(() => new Patron());
    vi.spyOn(CraftingApi, 'craft').mockResolvedValue({ ok: true, output: drink } as never);
    vi.spyOn(EmploymentApi, 'settleSale').mockRejectedValue(new Refusal('insufficient-coin', { amount: '⊙2.00', have: '⊙1.00' }));
    const destruct = vi.spyOn(StuffApi, 'destruct');
    const by = patron();
    const plan = await priced().orderPlanFor(ask(by) as never);
    if (!plan.ok) throw new Error('no plan');
    await expect(plan.onComplete()).rejects.toMatchObject({ reason: 'insufficient-coin' });
    expect(destruct).toHaveBeenCalledWith(drink);
    expect((by as unknown as { getContents(): Stuff[] }).getContents()).not.toContain(drink);
  });
});
