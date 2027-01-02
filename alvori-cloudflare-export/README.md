# Alvori · Menú y compra

Aplicación web para preparar un menú semanal y una lista de compras según el
supermercado, presupuesto y preferencias de la persona.

## Requisitos

- Node.js 24
- pnpm 10

## Instalación

Desde la carpeta raíz:

```sh
pnpm install --frozen-lockfile
```

## Ejecutar fuera de Replit

El frontend es una aplicación Vite independiente. En Linux o macOS:

```sh
PORT=5173 BASE_PATH=/ pnpm --filter @workspace/simplia-comidas run dev
```

En PowerShell:

```powershell
$env:PORT = "5173"
$env:BASE_PATH = "/"
pnpm --filter @workspace/simplia-comidas run dev
```

El servidor Express puede ejecutarse en otra terminal. Usa un puerto distinto
al del frontend:

```sh
PORT=5000 pnpm --filter @workspace/api-server run dev
```

En PowerShell:

```powershell
$env:PORT = "5000"
pnpm --filter @workspace/api-server run dev
```

El backend expone `GET /api/healthz`, `GET /api/prices/stores` y
`POST /api/prices`. La planificación del menú se ejecuta en el navegador; el
backend solo lee los precios publicados por la tienda elegida
(`artifacts/api-server/src/lib/price-provider.ts`) y no necesita base de datos.

El frontend llama a `/api` en la misma origen. En desarrollo el servidor de Vite
lo redirige al backend con `API_PROXY_TARGET` (por defecto
`http://127.0.0.1:8787`); en producción se compila con `VITE_API_BASE_URL`
apuntando al Worker. Ver [docs/despliegue-cloudflare.md](docs/despliegue-cloudflare.md).

## Comprobaciones

```sh
pnpm run typecheck
node --experimental-strip-types --test \
  artifacts/simplia-comidas/src/lib/pricing-engine.test.ts \
  artifacts/simplia-comidas/src/lib/meal-planning.test.ts \
  artifacts/api-server/src/lib/price-provider.test.ts
PORT=5173 BASE_PATH=/ pnpm --filter @workspace/simplia-comidas run build
```

En PowerShell, configura `$env:PORT` y `$env:BASE_PATH` antes del comando de
compilación.

## Cloudflare

Consulta [docs/despliegue-cloudflare.md](docs/despliegue-cloudflare.md) para
compilar y publicar el frontend en Cloudflare Pages y desplegar el endpoint de
salud en Cloudflare Workers.

El Worker de `cloudflare/api/` importa el mismo proveedor de precios que el
servidor Express, así que expone `GET /api/healthz`, `GET /api/prices/stores` y
`POST /api/prices`. Lo que no puede hacer es cotizar solo: el total y el
presupuesto se calculan en el navegador con los precios que devuelve el Worker.

## Base de datos

Se conserva el paquete Drizzle/PostgreSQL y su esquema para completar el
inventario del proyecto. El esquema no contiene tablas de la aplicación y no
hay migraciones generadas. Alvori no necesita `DATABASE_URL` para funcionar
hoy; solo sería necesaria para usar las herramientas PostgreSQL/Drizzle.

## Importar a GitHub

El ZIP es un archivo de exportación, no un repositorio Git. Descárgalo y
descomprímelo primero. Luego crea un repositorio privado vacío en GitHub y
sube el contenido descomprimido, incluida la carpeta oculta `.github` si se
agrega en el futuro. No subas el ZIP como un único archivo si quieres que
GitHub Pages/Cloudflare lea el código fuente.

La exportación excluye `.git`, `node_modules`, compilaciones, cachés, archivos
adjuntos del chat y secretos locales. Conserva los manifiestos pnpm y el
archivo de bloqueo para reinstalar las dependencias.
