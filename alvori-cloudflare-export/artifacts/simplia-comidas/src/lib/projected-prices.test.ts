import assert from 'node:assert/strict';
import test from 'node:test';
import { quoteVerifiedProducts } from './pricing-engine.ts';
import { projectShoppingCost } from './projected-prices.ts';

const now = Date.parse('2026-12-16T12:00:00.000Z');

test('completa con precio proyectado cuando la tienda no devolvió nada', () => {
  const projection = projectShoppingCost({
    requirements: [{ ingredientKey: 'arroz', name: 'Arroz', amounts: [{ quantity: 250, unit: 'g' }] }],
    quote: null,
  });
  const line = projection.lines.arroz;
  assert.equal(line?.published, false);
  assert.equal(line?.packages, 1);
  assert.equal(projection.consumedTotal, 18.75);
  assert.equal(projection.checkoutTotal, 75);
  assert.deepEqual(projection.projectedIngredients, ['Arroz']);
});

test('respeta los precios publicados y solo proyecta lo que falta', () => {
  const quote = quoteVerifiedProducts({
    store: 'Tienda de prueba',
    officialHost: 'super.test',
    budget: 500,
    requirements: [
      { ingredientKey: 'arroz', name: 'Arroz', amounts: [{ quantity: 250, unit: 'g' }] },
      { ingredientKey: 'cebolla', name: 'Cebolla', amounts: [{ quantity: 1500, unit: 'g' }] },
    ],
    products: [{
      id: 'test-arroz',
      ingredientKey: 'arroz',
      name: 'Arroz publicado',
      store: 'Tienda de prueba',
      price: 100,
      packageQuantity: 500,
      unit: 'g',
      available: true,
      productUrl: 'https://www.super.test/productos/arroz',
      observedAt: '2026-12-16T11:30:00.000Z',
    }],
    now,
  });
  const projection = projectShoppingCost({
    requirements: [
      { ingredientKey: 'arroz', name: 'Arroz', amounts: [{ quantity: 250, unit: 'g' }] },
      { ingredientKey: 'cebolla', name: 'Cebolla', amounts: [{ quantity: 1500, unit: 'g' }] },
    ],
    quote,
  });
  assert.equal(projection.lines.arroz?.published, true);
  assert.equal(projection.lines.arroz?.productName, 'Arroz publicado');
  assert.equal(projection.lines.cebolla?.published, false);
  assert.equal(projection.lines.cebolla?.packages, 2);
  assert.equal(projection.consumedTotal, 50 + 82.5);
  assert.equal(projection.checkoutTotal, 100 + 110);
  assert.deepEqual(projection.projectedIngredients, ['Cebolla']);
  assert.deepEqual(projection.publishedIngredients, ['Arroz']);
});

test('proyecta también un ingrediente que no está en la lista de referencia', () => {
  const projection = projectShoppingCost({
    requirements: [{ ingredientKey: 'chia', name: 'Chía', amounts: [{ quantity: 100, unit: 'g' }] }],
    quote: null,
  });
  assert.equal(projection.lines.chia?.published, false);
  assert.equal(projection.consumedTotal, 24);
  assert.equal(projection.checkoutTotal, 120);
});
