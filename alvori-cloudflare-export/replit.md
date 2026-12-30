# Alvori · Menú y compra

Alvori arma un menú semanal de recetas y una lista de compras según el supermercado, presupuesto y preferencias de cada persona.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/simplia-comidas/src/App.tsx` — configurador, menú, recetas y lista de compras.
- `artifacts/simplia-comidas/src/lib/meal-planning.ts` — catálogo, filtros, generación del plan y cantidades.
- `artifacts/simplia-comidas/src/lib/pricing-engine.ts` — validación de resultados oficiales recientes, cotización y ajuste al presupuesto.
- `artifacts/simplia-comidas/index.html` — idioma y metadatos.
- `lib/api-spec/openapi.yaml` y `artifacts/api-server/` — API compartida; no realiza búsquedas de supermercados.

## Architecture decisions

- El menú y el progreso se guardan solo en el navegador; la app no necesita una base de datos para planificar.
- El motor de precios solo acepta productos disponibles, observados hace menos de 30 minutos y publicados bajo el dominio HTTPS oficial de la tienda elegida.
- El costo consumido y el total de envases a pagar se calculan por separado.
- Los totales requieren cotizar todos los ingredientes; una búsqueda parcial no se presenta como cotización completa.

## Product

- Personas en Montevideo eligen tienda, presupuesto, días, comensales, comidas, restricciones, ingredientes a evitar, gustos y equipos.
- Si su tienda no aparece, pueden ingresar el nombre y el sitio oficial HTTPS; el dominio aún no se verifica automáticamente.
- Alvori genera recetas internas, ajusta cantidades al hogar y agrupa la lista por categorías.
- La búsqueda web de precios y disponibilidad aún no está conectada; no mostrar precios simulados ni afirmar que el plan cumple el presupuesto.

## User preferences

- Mantener la opción gratuita y no activar servicios con costo sin autorización.
- Buscar los productos en la web oficial de la tienda elegida, sin una API individual por cadena ni una base de precios permanente.
- Mostrar las recetas dentro de la app, sin mandar al usuario a enlaces de recetas.

## Gotchas

- Sin resultados de precios recientes y completos, el presupuesto no está verificado.
- Las cantidades y valores nutricionales del catálogo son aproximados; no sustituyen una indicación médica ni una verificación de etiquetas.
- Ejecutar las pruebas con `node --experimental-strip-types --test artifacts/simplia-comidas/src/lib/*.test.ts`.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
