import assert from 'node:assert/strict';
import test from 'node:test';
import { optimizePlanForBudget, quoteVerifiedProducts, shoppingItemsToRequirements, type LiveStoreProduct } from './pricing-engine.ts';
import type { PlanPreferences, Recipe } from './meal-planning.ts';

const now = Date.parse('2026-12-16T12:00:00.000Z');
const sampleProduct: LiveStoreProduct = {
  id: 'test-product-1',
  ingredientKey: 'arroz',
  name: 'Arroz blanco, paquete de prueba',
  store: 'Tienda de prueba',
  price: 100,
  packageQuantity: 500,
  unit: 'g',
  available: true,
  productUrl: 'https://www.super.test/productos/arroz',
  observedAt: '2026-12-16T11:30:00.000Z',
};

test('separa el costo consumido del pago por el envase completo', () => {
  const quote = quoteVerifiedProducts({
    store: 'Tienda de prueba',
    officialHost: 'super.test',
    budget: 150,
    requirements: [{ ingredientKey: 'arroz', name: 'Arroz', amounts: [{ quantity: 250, unit: 'g' }] }],
    products: [sampleProduct],
    now,
  });
  assert.equal(quote.status, 'verified');
  assert.equal(quote.consumedTotal, 50);
  assert.equal(quote.checkoutTotal, 100);
  assert.equal(quote.lines[0]?.packages, 1);
});

test('redondea envases completos y convierte unidades de paquete', () => {
  const quote = quoteVerifiedProducts({
    store: 'Tienda de prueba',
    officialHost: 'super.test',
    budget: 300,
    requirements: shoppingItemsToRequirements([{
      id: 'arroz',
      label: '750 g arroz',
      amounts: [{ quantity: 750, unit: 'g' }],
    }]),
    products: [{ ...sampleProduct, price: 240, packageQuantity: 1, unit: 'kg' }],
    now,
  });
  assert.equal(quote.checkoutTotal, 240);
  assert.equal(quote.consumedTotal, 180);
  assert.equal(quote.lines[0]?.packages, 1);
});

test('marca un presupuesto excedido usando el costo de los envases', () => {
  const quote = quoteVerifiedProducts({
    store: 'Tienda de prueba',
    officialHost: 'super.test',
    budget: 90,
    requirements: [{ ingredientKey: 'arroz', name: 'Arroz', amounts: [{ quantity: 250, unit: 'g' }] }],
    products: [sampleProduct],
    now,
  });
  assert.equal(quote.status, 'over_budget');
  assert.equal(quote.checkoutTotal, 100);
});

test('no cuenta datos viejos ni enlaces fuera del dominio oficial', () => {
  const quote = quoteVerifiedProducts({
    store: 'Tienda de prueba',
    officialHost: 'super.test',
    budget: 200,
    requirements: [{ ingredientKey: 'arroz', name: 'Arroz', amounts: [{ quantity: 250, unit: 'g' }] }],
    products: [
      { ...sampleProduct, id: 'stale', observedAt: '2026-12-16T11:29:00.000Z' },
      { ...sampleProduct, id: 'other-site', productUrl: 'https://otro.test/arroz' },
    ],
    now,
  });
  assert.equal(quote.status, 'incomplete');
  assert.equal(quote.checkoutTotal, null);
  assert.deepEqual(quote.missingIngredients, ['Arroz']);
});

test('cambia una receta por otra compatible cuando el carrito verificable excede el presupuesto', () => {
  const expensive: Recipe = {
    name: 'Opción de arroz', category: 'Prueba', mealMoments: ['Almuerzo'], minutes: 10, calories: 300, protein: 10, carbs: 40,
    accent: 'mint', ingredients: ['Arroz · 100 g'], steps: [], note: '', qualities: [],
  };
  const affordable: Recipe = {
    name: 'Opción de papa', category: 'Prueba', mealMoments: ['Almuerzo'], minutes: 10, calories: 300, protein: 10, carbs: 40,
    accent: 'mint', ingredients: ['Papa · 100 g'], steps: [], note: '', qualities: [],
  };
  const preferences: PlanPreferences = {
    people: 2, days: 1, moments: ['Almuerzo'], momentQualities: [], restrictions: [], tastes: [],
    dislikes: '', calories: '', protein: '', equipment: [],
  };
  const products: LiveStoreProduct[] = [
    { ...sampleProduct, id: 'rice', ingredientKey: 'arroz', name: 'Arroz', price: 120, packageQuantity: 100 },
    { ...sampleProduct, id: 'potato', ingredientKey: 'papa', name: 'Papa', price: 20, packageQuantity: 100 },
  ];
  const result = optimizePlanForBudget({
    initialPlan: [[expensive]],
    preferences,
    store: 'Tienda de prueba',
    officialHost: 'super.test',
    budget: 50,
    products,
    now,
    candidateRecipes: [expensive, affordable],
  });
  assert.equal(result.plan[0]?.[0]?.name, affordable.name);
  assert.equal(result.quote.checkoutTotal, 20);
  assert.equal(result.reachedBudget, true);
  assert.equal(result.swaps, 1);
});
