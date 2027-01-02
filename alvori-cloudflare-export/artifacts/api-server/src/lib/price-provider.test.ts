import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isProcessedVariant, parseGduListing, parseGduPrice, parseJsonLdProducts, parsePackageSize,
  parseShopifySuggest, parseWooCommerceProducts, resolveStoreSource,
} from './price-provider.ts';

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
  assert.equal(isProcessedVariant('Tostaditas de arroz Molinos Ala 100g', ['arroz']), true);
  assert.equal(isProcessedVariant('Rebozador de arroz integral 500g', ['arroz']), true);
  assert.equal(isProcessedVariant('Arroz blanco Saman 1kg', ['arroz']), false);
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

test('lee el catálogo de una tienda cualquiera desde su propia API', () => {
  const shopify = parseShopifySuggest({
    resources: {
      results: {
        products: [
          { title: 'Quinoa Blanca 250G', price: '111.00', url: '/products/quinoa-blanca-250g?_pos=1&_psq=arroz', available: true },
          { title: 'Sin precio', price: '0.00', url: '/products/sin-precio', available: true },
        ],
      },
    },
  }, 'https://almanaturaluy.com');
  assert.deepEqual(shopify, [{
    name: 'Quinoa Blanca 250G',
    price: 111,
    available: true,
    productUrl: 'https://almanaturaluy.com/products/quinoa-blanca-250g',
  }]);

  const woo = parseWooCommerceProducts([
    { name: 'TOSTADITAS DE ARROZ 100G', permalink: 'https://niter.com.uy/tienda/tostaditas/', is_in_stock: true, prices: { price: '53', currency_minor_unit: 0 } },
    { name: 'Arroz 1 kg', permalink: 'https://niter.com.uy/tienda/arroz/', is_in_stock: false, prices: { price: '9900', currency_minor_unit: 2 } },
  ], 'https://niter.com.uy');
  assert.equal(woo.length, 2);
  assert.equal(woo[0]!.price, 53);
  assert.equal(woo[1]!.price, 99);
  assert.equal(woo[1]!.available, false);
});

test('lee los precios que la tienda publica como datos de producto', () => {
  const html = `
    <script type="application/ld+json">
      {"@context":"https://schema.org","@type":"ItemList","itemListElement":[
        {"@type":"ListItem","item":{"@type":"Product","name":"Arroz Saman 1 kg",
         "offers":{"@type":"Offer","price":"75.00","priceCurrency":"UYU","availability":"https://schema.org/InStock","url":"https://www.tienda.uy/p/arroz"}}},
        {"@type":"ListItem","item":{"@type":"Product","name":"Arroz sin stock",
         "offers":{"@type":"Offer","price":"60","availability":"https://schema.org/OutOfStock","url":"https://www.tienda.uy/p/arroz-2"}}}
      ]}
    </script>`;

  const products = parseJsonLdProducts(html, 'https://www.tienda.uy');
  assert.equal(products.length, 2);
  assert.deepEqual(products[0], {
    name: 'Arroz Saman 1 kg',
    price: 75,
    available: true,
    productUrl: 'https://www.tienda.uy/p/arroz',
  });
  assert.equal(products[1]!.available, false);
});

test('acepta cualquier tienda con dirección HTTPS y no inventa proveedor sin ella', () => {
  assert.equal(resolveStoreSource('Disco')?.kind, 'gdu');
  assert.equal(resolveStoreSource('Disco', 'https://www.otra.com.uy')?.label, 'Disco');

  const generic = resolveStoreSource('Mercado del barrio', 'https://www.mercado.com.uy/catalogo?x=1');
  assert.equal(generic?.kind, 'generic');
  assert.equal(generic?.label, 'Mercado del barrio');
  assert.equal(generic?.officialHost, 'www.mercado.com.uy');
  assert.equal(generic?.base, 'https://www.mercado.com.uy');

  assert.equal(resolveStoreSource('Mercado del barrio'), null);
  assert.equal(resolveStoreSource('Mercado del barrio', 'http://www.mercado.com.uy'), null);
  assert.equal(resolveStoreSource('Mercado del barrio', 'no es una dirección'), null);
  // La dirección la escribe la persona: nunca puede apuntar a la red interna.
  assert.equal(resolveStoreSource('Mercado del barrio', 'https://localhost/catalogo'), null);
  assert.equal(resolveStoreSource('Mercado del barrio', 'https://127.0.0.1/catalogo'), null);
  assert.equal(resolveStoreSource('Mercado del barrio', 'https://192.168.0.10/catalogo'), null);
  assert.equal(resolveStoreSource('Mercado del barrio', 'https://api.internal/catalogo'), null);
});
