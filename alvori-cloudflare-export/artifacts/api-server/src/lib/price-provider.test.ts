import assert from 'node:assert/strict';
import test from 'node:test';
import { isProcessedVariant, parseGduListing, parseGduPrice, parsePackageSize } from './price-provider.ts';

test('lee el tamaño del envase de los nombres publicados', () => {
  assert.deepEqual(parsePackageSize('Arroz blanco SAMAN 1 kg'), { quantity: 1000, unit: 'g' });
  assert.deepEqual(parsePackageSize('Leche Descremada Blancanube 1 Lt'), { quantity: 1000, unit: 'ml' });
  assert.deepEqual(parsePackageSize('Galletas CEREALITAS Arroz 160 g'), { quantity: 160, unit: 'g' });
  assert.deepEqual(parsePackageSize('Yogur Conaprole 6 x 200 ml'), { quantity: 1200, unit: 'ml' });
  assert.equal(parsePackageSize('Pan Blanco Visconti'), null);
});

test('convierte los precios de la tienda sin confundir miles con decimales', () => {
  assert.equal(parseGduPrice('75'), 75);
  assert.equal(parseGduPrice('1.990'), 1990);
  assert.equal(parseGduPrice('35,00'), 35);
  assert.equal(parseGduPrice('3.488,70'), 3488.7);
  assert.equal(parseGduPrice('0,00'), null);
  assert.equal(parseGduPrice(''), null);
});

test('descarta productos procesados que no son el ingrediente pedido', () => {
  assert.equal(isProcessedVariant('Cebolla Knorr Deshidratada 100gr', ['cebolla']), true);
  assert.equal(isProcessedVariant('Ajo La Trinidad En Polvo 50gr', ['ajo']), true);
  assert.equal(isProcessedVariant('Espinaca Knorr Deshidratada 50gr', ['espinaca']), true);
  assert.equal(isProcessedVariant('Caldo de verduras Knorr 2 un', ['caldo', 'verduras']), false);
  assert.equal(isProcessedVariant('Cebolla roja aprox. 150 g', ['cebolla']), false);
});

test('lee nombre, precio y enlace de las tarjetas de la búsqueda', () => {
  const html = `
    <div class="products-grid-list">
      <div class="product-item"><div class="prod-item-box">
        <h3><a href="/product/arroz-blanco-saman-1-kg/523035" role="button">Arroz blanco SAMAN 1 kg</a></h3>
        <div class="desc-prices"><div class="price"><span class="mon">$</span> <span class="val">75</span></div></div>
      </div></div>
      <div class="product-item"><div class="prod-item-box">
        <h3><a href="/product/galleta-de-arroz-saman-clasica-140-g/744573" role="button">Galleta de arroz SAMAN Cl&#xE1;sica 140 g</a></h3>
        <div class="desc-prices"><div class="price"><span class="mon">$</span> <span class="val">78</span></div></div>
      </div></div>
      <div class="product-item"><div class="prod-item-box">
        <h3><a href="/product/sin-precio/1" role="button">Producto sin precio</a></h3>
      </div></div>
    </div>`;

  const cards = parseGduListing(html, 'https://www.disco.com.uy');
  assert.equal(cards.length, 2);
  assert.deepEqual(cards[0], {
    name: 'Arroz blanco SAMAN 1 kg',
    price: 75,
    available: true,
    productUrl: 'https://www.disco.com.uy/product/arroz-blanco-saman-1-kg/523035',
  });
  assert.equal(cards[1]!.name, 'Galleta de arroz SAMAN Clásica 140 g');
});
