# Despliegue de Alvori en Cloudflare

Esta guía no despliega nada por sí sola, no activa servicios pagos y no cambia
de plataforma: Cloudflare Pages (frontend) y Cloudflare Workers (API) son el
destino de producción configurado en este repositorio.

## Qué se publica

- **Frontend:** compilación estática de React/Vite (`artifacts/simplia-comidas/dist/public`)
  en Cloudflare Pages.
- **API:** el Worker de `cloudflare/api/`, que importa el mismo proveedor de
  precios que el servidor Express (`artifacts/api-server/src/lib/price-provider.ts`).
  Expone `GET /api/healthz`, `GET /api/prices/stores` y `POST /api/prices`.
- **Datos:** no hay tablas de Alvori ni migraciones. No se necesita D1, R2 ni
  PostgreSQL.

El navegador calcula el total y el presupuesto; el Worker solo devuelve precios
publicados por la tienda, con producto, precio, envase, enlace oficial y hora
de consulta.

## Estado real de las tiendas (verificado el 2/1/2027)

| Tienda | Fuente pública | Resultado con una lista de 42 ingredientes |
| --- | --- | --- |
| El Dorado | API de catálogo VTEX (`www.eldorado.com.uy`) | 30–32 con precio |
| Disco | página de búsqueda pública (tarjetas con precio) | 33–34 con precio |
| Devoto | página de búsqueda pública (tarjetas con precio) | 33–34 con precio |
| Ta-Ta | API de Intelligent Search (`tatauy`) | 0–2: su índice público solo tiene una parte mínima del catálogo |
| Tienda Inglesa | — | 0: desafío anti-bots HTTP 403 en todas sus páginas públicas |
| Otra tienda (cualquier dirección HTTPS) | la propia web de la tienda: API de catálogo VTEX, API de búsqueda de Shopify, API de tienda de WooCommerce o los productos publicados como datos estructurados (JSON-LD) en su buscador | depende del sitio: se leen los precios que publica; si los dibuja solo en el navegador o bloquea las consultas, la lista lo dice y completa ese ingrediente con precio proyectado marcado como tal |

No se evaden bloqueos y no se marca un artículo como disponible sin una
respuesta reciente de la fuente oficial. El precio publicado nunca se reemplaza
por una estimación: cuando la tienda no responde por un ingrediente en ese
momento, la interfaz completa la lista con un **precio proyectado**, en otro
color, con la etiqueta «Precio proyectado» y la aclaración de que no es el
precio de la tienda. La proyección usa una lista de precios de referencia de
Montevideo (`artifacts/simplia-comidas/src/lib/projected-prices.ts`) y los
totales que la incluyen se muestran en ámbar, nunca con el color de un precio
publicado.

Para una tienda que no es una de las cadenas, el lector prueba en orden la API
de catálogo VTEX, la API de búsqueda de Shopify, la API de tienda de
WooCommerce y, por último, los productos publicados como datos estructurados
(JSON-LD) en el buscador del sitio. La primera que responde queda recordada por
host, así que el resto de la lista cuesta una consulta por ingrediente. La
dirección la escribe la persona: solo se aceptan hosts HTTPS públicos (nunca
`localhost`, IP privadas ni nombres internos).

## Orden de publicación

El Worker tiene que existir antes de compilar el frontend, porque la compilación
necesita su URL. Por eso se publica primero el Worker.

### 1. Publicar la API (Worker)

Requisitos: una cuenta de Cloudflare (el plan gratuito alcanza para el Worker) y
Wrangler en tu equipo. Nada de esto se ejecuta desde Base44 Code.

```sh
pnpm dlx wrangler login
cd cloudflare/api
pnpm dlx wrangler deploy
```

Wrangler imprime la URL publicada, con la forma:

```
https://alvori-api.<tu-subdominio>.workers.dev
```

Comprobación inmediata:

```sh
curl https://alvori-api.<tu-subdominio>.workers.dev/api/healthz
# {"status":"ok"}
curl -X POST https://alvori-api.<tu-subdominio>.workers.dev/api/prices \
  -H 'content-type: application/json' \
  -d '{"store":"Disco","items":[{"key":"arroz","name":"Arroz"}]}'
```

La segunda llamada debe devolver productos con `price`, `productUrl` y
`observedAt`. Si devuelve `products: []`, revisá la sección de límites.

### 2. Publicar el frontend (Pages)

1. En Cloudflare: **Workers & Pages → Create → Pages → Connect to Git**.
2. Autorizá GitHub y elegí el repositorio de Alvori y la rama que quieras
   publicar (`main` una vez integrados los cambios).
3. Configurá:
   - **Root directory:** `alvori-cloudflare-export`
   - **Install command:** `pnpm install --frozen-lockfile`
   - **Build command:**
     ```sh
     PORT=5173 BASE_PATH=/ VITE_API_BASE_URL=https://alvori-api.<tu-subdominio>.workers.dev pnpm --filter @workspace/simplia-comidas run build
     ```
   - **Build output directory:** `artifacts/simplia-comidas/dist/public`
4. Guardá y esperá el primer despliegue. La URL publicada será
   `https://<nombre-del-proyecto>.pages.dev`.

`VITE_API_BASE_URL` se lee en `src/lib/store-prices.ts`; si falta, la app llama a
`/api` en el mismo dominio y en Pages no hay nada escuchando ahí. Es la variable
que conecta la interfaz con el servicio correcto en producción.

Para compilar localmente sin publicar:

```sh
PORT=5173 BASE_PATH=/ pnpm --filter @workspace/simplia-comidas run build
```

### 3. Dominio propio (opcional)

En Pages → **Custom domains** podés agregar un dominio ya tuyo. No hace falta
comprar nada para probar la URL `pages.dev`.

## Límites conocidos del plan gratuito de Workers

Cada petición a `POST /api/prices` hace una consulta por ingrediente a la tienda
(una o dos por artículo). Una lista de 42 ingredientes ronda las 42–84
subpeticiones, y el plan gratuito permite 50 por petición. Con listas largas
puede fallar por ese límite.

Opciones, ninguna activada:

- Publicar el Worker en el plan de pago de Workers (USD 5/mes) y aprobar el
  gasto antes de hacerlo.
- Reducir la lista a menos de ~40 ingredientes por consulta.

No se activó ningún servicio pago.

## Integrar los cambios

Los cambios de esta rama se integran con una **solicitud de cambios (pull
request)** desde la rama de trabajo hacia la rama base del repositorio en
GitHub. Una vez aprobada y fusionada, Cloudflare Pages vuelve a compilar solo con
la rama configurada. El Worker se republica a mano con `wrangler deploy` cuando
cambia `cloudflare/api/` o el proveedor de precios.

## Lo que no hace esta guía

- No crea cuentas, no compra dominios y no activa planes pagos.
- No publica desde Base44 Code: su vista previa es un entorno de desarrollo, no
  una publicación.
