import assert from 'node:assert/strict';
import test from 'node:test';
import { buildShoppingList, generateWeeklyPlan, recipes, recipeMatchesFood, requestedFoodCoverage, type PlanPreferences } from './meal-planning.ts';

const basePreferences: PlanPreferences = {
  people: 2,
  days: 7,
  moments: ['Almuerzo', 'Meriendas saludables', 'Cena'],
  momentQualities: [],
  restrictions: [],
  tastes: ['Casera', 'Rápida'],
  dislikes: '',
  calories: '',
  protein: '',
  equipment: ['Horno'],
};

test('creates a complete week with varied recipes and selected moments', () => {
  const plan = generateWeeklyPlan(basePreferences);
  assert.equal(plan.length, 7);
  assert.ok(plan.every((day) => day.length === 3 && day.every(Boolean)));
  assert.ok(new Set(plan.flat().map((recipe) => recipe?.name)).size >= 5);
});

test('respects vegan restrictions and ingredients to avoid', () => {
  const plan = generateWeeklyPlan({
    ...basePreferences,
    days: 3,
    moments: ['Almuerzo', 'Meriendas saludables'],
    restrictions: ['Vegana'],
    dislikes: 'ajo',
  });
  const forbidden = /\b(pollo|huevo|yogur|queso|leche|miel)\b/i;
  for (const recipe of plan.flat()) {
    if (!recipe) continue;
    const ingredients = recipe.ingredients.join(' ').toLocaleLowerCase('es-UY');
    assert.equal(forbidden.test(ingredients), false);
    assert.equal(ingredients.includes('ajo'), false);
  }
});

test('places a requested food on exactly the requested number of days', () => {
  const preferences: PlanPreferences = { ...basePreferences, mustInclude: [{ name: 'pollo', days: 2 }] };
  const plan = generateWeeklyPlan(preferences);
  assert.deepEqual(requestedFoodCoverage(plan, preferences.mustInclude), [{ name: 'pollo', requested: 2, covered: 2 }]);
  assert.equal(plan.filter((day) => day.some((recipe) => recipe !== null && recipeMatchesFood(recipe, 'pollo'))).length, 2);
});

test('matches requested foods without accents and without partial words', () => {
  const chicken = recipes.find((recipe) => recipe.name === 'Pollo al horno con boniato');
  const rice = recipes.find((recipe) => recipe.name === 'Arroz salteado con verduras');
  assert.ok(chicken && rice);
  assert.equal(recipeMatchesFood(chicken, 'POLLO'), true);
  assert.equal(recipeMatchesFood(chicken, 'boniato'), true);
  assert.equal(recipeMatchesFood(rice, 'morron'), true);
  assert.equal(recipeMatchesFood(chicken, 'poll'), false);
});

test('reports a requested food it cannot place without breaking the restrictions', () => {
  const preferences: PlanPreferences = { ...basePreferences, restrictions: ['Vegana'], mustInclude: [{ name: 'pollo', days: 3 }] };
  const plan = generateWeeklyPlan(preferences);
  assert.deepEqual(requestedFoodCoverage(plan, preferences.mustInclude), [{ name: 'pollo', requested: 3, covered: 0 }]);
});

test('builds one grouped shopping item and scales quantities for people and repeats', () => {
  const lentils = recipes.find((recipe) => recipe.name === 'Guiso de lentejas de olla');
  assert.ok(lentils);
  const list = buildShoppingList([[lentils], [lentils]], 4);
  const lentilItem = list.find((item) => item.id === 'lentejas');
  assert.ok(lentilItem);
  assert.match(lentilItem.label, /1\.000 g lentejas/);
});
