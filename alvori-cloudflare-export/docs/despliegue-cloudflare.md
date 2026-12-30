# Despliegue de Alvori en Cloudflare

Esta guía no requiere la integración automática de GitHub de Replit. No
despliega nada por sí sola y no activa servicios pagos.

## Qué puede publicarse hoy

- **Frontend:** archivos estáticos de React/Vite en Cloudflare Pages.
- **Backend:** el servidor Node/Express existente puede ejecutarse localmente,
  pero no debe subirse directamente a Workers. `cloudflare/api/` incluye un
  Worker mínimo equivalente a la única ruta existente: `GET /api/healthz`.
- **Datos:** no hay tablas de Alvori ni migraciones de base de datos. La app
  actual funciona sin PostgreSQL, D1 ni R2.
- **Precios reales:** la búsqueda web de supermercados todavía no está
  conectada. Esta exportación no simula resultados ni cotizaciones.

## Publicar el frontend desde un repositorio GitHub

1. Descomprime el ZIP y sube sus archivos a un repositorio privado de GitHub.
   No subas el ZIP como un archivo único.
2. Inicia sesión directamente en Cloudflare y crea un proyecto de Pages desde
   **Workers & Pages → Create → Pages → Connect to Git**.
3. Autoriza GitHub desde Cloudflare y selecciona el repositorio privado.
4. Configura:
   - Root directory: `/`
   - Comando de instalación: `pnpm install --frozen-lockfile`
   - Comando de compilación: `PORT=5173 BASE_PATH=/ pnpm --filter @workspace/simplia-comidas run build`
   - Directorio de salida: `artifacts/simplia-comidas/dist/public`
5. Usa la URL de vista previa de Cloudflare y recorre el planificador antes de
   asignar un dominio propio.

Para compilar localmente sin publicar:

```sh
PORT=5173 BASE_PATH=/ pnpm --filter @workspace/simplia-comidas run build
```

Los archivos de salida no se incluyen en el ZIP; se regeneran con ese comando.

## Publicar el endpoint de salud en Workers

El Worker de `cloudflare/api/` es deliberadamente pequeño y no sustituye
funciones que todavía no existen en Express. Para desplegarlo, instala la CLI
oficial Wrangler y autentícate en Cloudflare en tu propio equipo:

```sh
pnpm dlx wrangler login
cd cloudflare/api
pnpm dlx wrangler deploy
```

La primera publicación crea el Worker configurado como `alvori-api`. La ruta
disponible será `/api/healthz` en el dominio `workers.dev` asignado por
Cloudflare. El nombre del Worker puede cambiarse en `wrangler.toml`.

No hay secretos requeridos para este endpoint. No agregues claves al código
fuente ni a archivos versionados. Si en el futuro se conecta un proveedor de
búsqueda, sus credenciales deben configurarse como secretos del Worker y el
costo debe aprobarse antes de habilitarlo.

## GitHub: subir el código

GitHub no descomprime un ZIP subido como archivo. Descomprime la exportación en
tu computadora; luego, desde el repositorio privado vacío, usa **Add file →
Upload files** para cargar el contenido. Para una carga inicial grande, también
puedes usar GitHub Desktop o Git local:

```sh
git init
git add .
git commit -m "Importar Alvori"
git branch -M main
git remote add origin URL_DEL_REPOSITORIO_PRIVADO
git push -u origin main
```

Reemplaza `URL_DEL_REPOSITORIO_PRIVADO` por la URL que GitHub muestre. No
incluyas archivos `.env` reales ni claves.

## Base de datos y migraciones

El ZIP conserva `lib/db/` y `drizzle.config.ts`. El esquema actual está vacío;
no hay scripts SQL de migración ni datos que transferir. No crees una base D1
para publicar esta versión: el frontend no depende de ella. Si se agregan
tablas después, habrá que diseñar y probar migraciones específicas para D1.

## Limitaciones conocidas

- Cloudflare Pages ejecuta el frontend estático; el servidor Express se
  conserva para desarrollo local y no es el backend de Cloudflare.
- El Worker de ejemplo implementa solo el endpoint de salud.
- El presupuesto recogido por la app todavía no se comprueba contra precios
  reales de tiendas.
- No se deben presentar resultados de búsqueda, disponibilidad ni precios como
  actuales hasta implementar y validar un proveedor/fuente real.
