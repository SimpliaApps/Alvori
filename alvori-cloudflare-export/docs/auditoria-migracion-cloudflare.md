# Auditoría y plan de migración de Simplia

**Fecha de revisión:** 23 de diciembre de 2026  
**Alcance:** auditoría del código disponible y plan de migración. No se migró, publicó, contrató ni conectó ningún servicio. No se leyeron valores secretos.

## Resumen ejecutivo

Simplia ya tiene un planificador web que funciona en el navegador: recoge preferencias, arma un menú con un catálogo local, muestra recetas y consolida la lista. No usa inteligencia artificial ni consulta el backend para generar ese plan. La configuración y el avance quedan en `localStorage`.

La búsqueda de productos y precios actuales no está implementada. `pricing-engine.ts` es un módulo de cálculo que acepta observaciones de productos que otra parte del sistema debería conseguir; no busca en Internet, no identifica productos por sí mismo y no está conectado a la interfaz. Por eso, el presupuesto ingresado no se aplica al plan actual.

El servidor Express existente solo tiene una ruta de salud. La biblioteca PostgreSQL/Drizzle no contiene tablas de la aplicación y el frontend no la utiliza. El producto puede migrar inicialmente sin una base de datos. D1 tendría sentido solamente si después se decide guardar resultados de búsqueda por un período corto para reutilizarlos.

**Recomendación:** conservar el proyecto actual de Replit intacto; crear una copia controlada en GitHub; publicar el frontend estático en Cloudflare Pages; reemplazar el servidor Node/Express por un Worker nativo solo cuando se apruebe un endpoint de precios; no crear D1 ni R2 hasta validar que hagan falta; y no contratar un proveedor de búsqueda. Primero habría que aprobar la fuente, el límite de gasto y los permisos de consulta.

## 1. Auditoría funcional

| Área | Estado observado |
| --- | --- |
| Configurador | Implementado en siete pasos: tienda, presupuesto/personas/días, momentos de comida, restricciones, ingredientes a evitar, gustos, equipo y metas opcionales. |
| Tiendas | Hay cinco comercios escritos en la interfaz y una opción para ingresar nombre y URL HTTPS. La URL personalizada solo se valida como texto HTTPS con dominio; la app no verifica que pertenezca al comercio ni la consulta. |
| Menú | Generación local y determinista a partir de 14 recetas incluidas en el código. No se usa IA ni una API. Puede dejar un momento vacío si no encuentra una receta compatible. |
| Filtros | Restricciones, ingredientes a evitar, equipo y preferencias influyen mediante reglas y puntuación. La verificación de ingredientes se basa en texto y no sustituye una revisión de alérgenos o contaminación cruzada. |
| Nutrición | Calorías y proteína son aproximaciones del catálogo. Las metas influyen en la selección, pero no son una garantía nutricional ni médica. |
| Cantidades/lista | La lista consolida ingredientes iguales, escala las cantidades por personas y agrupa los productos por categoría. El estado de la lista se guarda en el navegador. |
| Presupuesto | El formulario lo recoge, pero el generador actual no lo usa para elegir recetas ni calcular un total. La interfaz informa que el presupuesto no está verificado. |
| Precios/productos | No hay búsqueda web, consulta a un supermercado, extracción de precio, marca, presentación, promoción o disponibilidad. No se encontraron datos reales de comercios en el proyecto. |
| Módulo de cotización | Hay funciones preparadas para consumir datos externos, validar tienda/dominio/antigüedad y calcular envases completos frente al costo consumido. No hay un proveedor que llene esos datos ni una conexión desde la pantalla. Los tests usan productos ficticios de prueba, no cotizaciones reales. |
| Persistencia | Preferencias, plan actual, avance y checklist usan `localStorage`. No hay cuenta, autenticación ni sincronización entre dispositivos. |
| Servicios de IA | No hay integración de IA en el frontend o el backend. La generación actual depende del catálogo local. Google AI Studio puede quedar como herramienta de desarrollo; no reemplaza el backend de producción. Usar Gemini desde la app sería una integración aparte, con precio y límites por modelo. |

### Pruebas encontradas

Hay ocho pruebas unitarias: tres para planificación/listas y cinco para cotización/optimización con datos de prueba. No se encontraron pruebas de navegador, proveedor real, scraping, costos o publicación. El typecheck y estas pruebas se ejecutaron durante la auditoría; los resultados se resumen al final.

## 2. Inventario técnico y acoplamientos

### Repositorio y frontend

- El proyecto usa un workspace pnpm con TypeScript, React 19, Vite 7 y Tailwind CSS 4.
- El frontend se compila a archivos estáticos y tiene una regla de fallback a `index.html`. Esto permite alojarlo en Pages sin que el servidor Express atienda la interfaz.
- La configuración Vite exige `PORT` y `BASE_PATH` en el proceso de desarrollo/build. Cloudflare no debe depender de los puertos y rutas que asigna Replit; conviene mantener una configuración de compilación portátil.
- Vite importa un complemento de errores de Replit y carga otros complementos de Replit cuando existe `REPL_ID`. El paquete de la app declara esos complementos. Hay marcas de comentarios de Replit en algunos componentes de UI.
- El alias `@assets` apunta a `attached_assets`. Debe revisarse si algún archivo de esa carpeta se importa en la aplicación antes de mover el frontend. El video de referencia no debe acabar en el bundle público por accidente.
- El root exige pnpm en el script `preinstall` y elimina archivos de lock de npm/yarn. Para GitHub se debe conservar `pnpm-lock.yaml` y fijar explícitamente Node/pnpm en el flujo de CI.
- `@replit/connectors-sdk` figura como dependencia raíz, pero no hay referencias de uso en el código encontrado.
- El cliente API generado aparece como dependencia del frontend, pero no se encontraron llamadas a sus hooks desde la app.

### Backend y almacenamiento

- El API Server usa Express 5, CORS abierto, Pino y un empaquetado de esbuild dirigido a Node.
- Solo está registrada `GET /api/healthz`; no hay endpoints para planificar, buscar, cotizar ni guardar datos.
- El servidor actual usa APIs de Node y está empaquetado para ejecutarse como proceso Node. No se puede trasladar sin cambios a Cloudflare Workers: hay que reemplazar el servidor por el handler Fetch de Workers y adaptar cualquier dependencia incompatible.
- La biblioteca DB usa `pg` y Drizzle con PostgreSQL y exige `DATABASE_URL` al inicializarse. El esquema está vacío salvo comentarios de ejemplo; no se encontraron tablas de Simplia ni rutas que lean o escriban datos de la aplicación.
- `replit.md` describe `DATABASE_URL` como requisito del proyecto, pero el flujo actual del frontend y la ruta de salud no necesitan esa base.
- No se encontró uso de R2 ni carga de archivos desde la aplicación.

### Configuración y nombres de variables

Referencias detectadas en código/configuración: `PORT`, `BASE_PATH`, `REPL_ID`, `NODE_ENV`, `DATABASE_URL`, `LOG_LEVEL`, `import.meta.env.BASE_URL` e `import.meta.env.DEV`. No se inspeccionó ningún valor secreto. La configuración de Replit incluye dos puertos, workflows y un deployment autoscale.

`SESSION_SECRET` no aparece en las referencias de código revisadas; no se debe crear una sesión o sistema de cuentas en la migración sin una necesidad aprobada.

### Qué es específico de Replit

1. Plugins de desarrollo/diagnóstico en Vite.
2. Variables `REPL_ID`, `PORT` y `BASE_PATH` suministradas por workflows.
3. `.replit`, configuración de puertos y deployment autoscale.
4. `@replit/connectors-sdk` en el root, sin uso localizado.
5. El workspace contiene un mockup sandbox con complementos de Replit. No es parte del flujo público de Simplia; debe decidirse si queda en el repositorio de trabajo o se excluye del despliegue de producción.

## 3. Búsqueda web de precios: alternativas y límites

### Conclusión técnica

No existe un motor genérico que garantice que cualquier supermercado publique sus precios de una forma que se pueda consultar automáticamente. Un diseño reutilizable puede usar el mismo flujo para todos los comercios, pero la cobertura depende de que cada sitio exponga páginas públicas, resultados indexados o datos legibles. La app debe poder responder “sin precio verificable” en lugar de inventar un precio o afirmar que buscó cuando no pudo.

El flujo correcto tiene dos partes distintas:

1. **Encontrar páginas candidatas:** usar un proveedor de búsqueda web con consultas como “site:dominio oficial + ingrediente + Montevideo”.
2. **Verificar el producto en el comercio:** abrir solo páginas del dominio oficial, extraer precio, marca, presentación, disponibilidad y fecha, normalizar unidades y rechazar resultados incompletos o antiguos.

Los snippets de un buscador no bastan para cotizar: pueden estar desactualizados, apuntar a un revendedor o no incluir la presentación/localidad. Una consulta de búsqueda no equivale a una cotización oficial actual.

### Comparación observada en páginas oficiales

Los valores siguientes se consultaron en páginas de precios públicas el 23/12/2026. Son referencias que pueden cambiar; no son una autorización de contratación ni activación.

| Opción | Precio/cuota publicada | Qué resuelve | Límites para Simplia |
| --- | --- | --- | --- |
| **Firecrawl** | 1.000 créditos mensuales gratis, sin tarjeta. La búsqueda cuesta 2 créditos cada 10 resultados; el scrape básico cuesta 1 crédito por página. El plan Hobby publicado cuesta USD 19/mes por 15.000 créditos. | Combina búsqueda y extracción de páginas. Es el candidato más directo para un primer experimento, sin garantizar cobertura de cada cadena. | Una muestra de 30 ingredientes con una búsqueda y una página extraída por ingrediente consumiría aprox. 90 créditos por planificación (60 de búsqueda + 30 de extracción), antes de reintentos o formatos avanzados. Con 1.000 créditos serían unas 11 planificaciones de ese tamaño/mes, como máximo teórico. |
| **Tavily** | 1.000 créditos mensuales gratis y sin tarjeta. Búsqueda básica: 1 crédito; avanzada: 2. Pago por uso publicado: USD 0,008/crédito; hay planes mensuales. | Búsqueda web útil para descubrir páginas. | Debe verificarse el precio en la página oficial de la tienda por separado. Si se usa pago por uso después de agotar la cuota, 2.000 créditos extra serían USD 16. No configurar el cobro automático sin aprobación y un límite. |
| **Brave Search API** | La página publica USD 5 por 1.000 solicitudes y describe créditos gratis mensuales “hasta miles” según el plan. La página consultada indica que pide tarjeta incluso para usar solo los créditos gratis. | Índice de búsqueda para hallar páginas. | No extrae por sí solo precios estructurados de la tienda. El número exacto de créditos gratis no queda fijado en la página pública revisada; además, pedir tarjeta no encaja bien con una prueba sin compromiso de pago. |
| **Cloudflare Browser Run** | Workers Free: 10 minutos de navegador por día. Workers Paid incluye 10 horas mensuales, luego USD 0,09 por hora adicional; Workers Paid tiene un cargo base de USD 5/mes. | Automatiza un navegador para páginas dinámicas a partir de una URL conocida. | No es un buscador web. No soluciona páginas protegidas, login, disponibilidad por local ni condiciones de uso. No usar para evadir CAPTCHA, controles de acceso o bloqueos. |
| **HTTP `fetch` desde Worker** | No requiere un proveedor de scraping aparte; está sujeto a los límites del Worker. | Lee HTML público simple y permite intentar JSON-LD/Schema.org u otros datos expuestos por el comercio. | No ejecuta necesariamente el JavaScript del sitio y puede ser bloqueado. No es una alternativa universal a un navegador ni a una API de búsqueda. |

### Estimación de consultas

Supuesto ilustrativo: 30 ingredientes únicos por planificación, una consulta de búsqueda y una extracción de página oficial por ingrediente, sin reintentos.

- **10 planificaciones/mes:** Firecrawl ≈900 créditos; Tavily ≈300 créditos básicos de búsqueda, más extracción aparte si el `fetch` normal no alcanza. Ambos caben en sus cuotas gratuitas publicadas, pero puede no haber suficientes resultados fiables.
- **100 planificaciones/mes:** Firecrawl ≈9.000 créditos; supera la cuota gratis y entra en el orden del plan Hobby publicado de 15.000 créditos por USD 19/mes. Tavily sería ≈3.000 créditos básicos: 1.000 gratis + 2.000 de pago por uso ≈USD 16, si se permite el cobro por uso y no se elige otro plan.
- Si hay 50 ingredientes, varios productos por ingrediente, páginas bloqueadas o reintentos, el consumo crece proporcionalmente. No se ha comprobado rendimiento ni cobertura real con Ta‑Ta o con otra tienda en esta auditoría.

### Riesgos legales y de calidad

- Antes de extraer datos de cada comercio hay que revisar sus términos de uso, `robots.txt`, límites de solicitudes y condiciones de redistribución/visualización. `robots.txt` no reemplaza asesoramiento legal ni determina por sí solo todos los permisos.
- No se deben saltar autenticación, CAPTCHA, paywalls, controles anti-bot ni medidas de acceso.
- Los precios pueden depender de la sucursal, ciudad, inicio de sesión, promociones o fecha. El usuario debe elegir una tienda y el resultado debe mostrar fuente y hora de consulta.
- El servicio de búsqueda también impone condiciones sobre almacenamiento, atribución, uso comercial y retención. Se deben revisar antes de activar producción.
- El nombre y URL de “Otra tienda” son datos ingresados por la persona; no prueban que el sitio sea oficial. Si el Worker los usa para hacer solicitudes, hay riesgo de SSRF. Debe bloquear IPs privadas/reservadas, redirects hacia redes internas, esquemas que no sean HTTPS y respuestas excesivas, o derivar la búsqueda al proveedor y validar el host devuelto.
- Almacenar preferencias alimentarias y presupuesto en una cuenta o servidor sería un cambio respecto al comportamiento actual. Antes de persistir esos datos habría que revisar minimización, consentimiento, borrado y la normativa de protección de datos aplicable en Uruguay (Ley 18.331).

## 4. Arquitectura recomendada

### Primera etapa: publicar la app actual sin base de datos

```text
GitHub (copia versionada, sin borrar Replit)
  └── Cloudflare Pages: React/Vite estático
      └── el generador de menú sigue funcionando en el navegador
```

Esta etapa conserva las funciones existentes. Puede operar con recetas locales y `localStorage`; no genera un total real ni debe presentar el presupuesto como cumplido. Conviene desplegar el frontend primero para separar el trabajo de portabilidad del trabajo de búsqueda.

### Segunda etapa: API independiente, solo si se aprueba búsqueda real

```text
Navegador → Cloudflare Worker → proveedor de búsqueda aprobado
                           ├→ páginas públicas oficiales permitidas
                           └→ D1 opcional para observaciones temporales
```

- El Worker guarda la clave del proveedor como secreto del entorno; el navegador nunca la recibe.
- Usar un handler Workers nativo o un framework compatible, no portar el servidor Express/Node tal cual.
- Endpoint propuesto: recibir tienda, presupuesto y lista consolidada de ingredientes; imponer límite de ingredientes/resultados, timeout, rate limit y límite de gasto.
- Un adaptador común normaliza observaciones de productos. No se programa una API privada distinta por cadena. La extracción genérica puede fallar de forma explícita por tienda.
- Solo aceptar resultados con tienda/host coincidente, HTTPS, disponibilidad, presentación/unidad válida y fecha reciente. La cotización final muestra tanto lo consumido como envases completos a pagar; solo optimizar cuando la lista esté cotizada completamente.
- Mantener catálogo de recetas estático al comienzo. La IA es opcional, no necesaria para portar el planificador; si se evalúa, los secretos y límites van en el Worker y no se activa ningún modelo hasta aprobar uso/costo.

### D1: esquema mínimo opcional para caché temporal

No se recomienda crear D1 en la primera publicación. Si las pruebas muestran que es necesario reutilizar una búsqueda dentro de una planificación, D1 puede guardar observaciones temporales, no un catálogo permanente. No almacenar HTML original, perfiles o historial de alimentación.

Esquema conceptual (no aplicado):

```sql
CREATE TABLE search_sessions (
  id TEXT PRIMARY KEY,
  store_name TEXT NOT NULL,
  official_host TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE product_observations (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES search_sessions(id) ON DELETE CASCADE,
  ingredient_key TEXT NOT NULL,
  product_name TEXT NOT NULL,
  brand TEXT,
  package_quantity REAL,
  package_unit TEXT NOT NULL,
  price_minor INTEGER NOT NULL,
  currency TEXT NOT NULL,
  available INTEGER NOT NULL,
  product_url TEXT NOT NULL,
  observed_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX product_observations_by_session
  ON product_observations(session_id, ingredient_key);
CREATE INDEX product_observations_by_expiry
  ON product_observations(expires_at);
```

Definir una retención corta, por ejemplo 24 horas, y un proceso programado que elimine sesiones/observaciones vencidas. Ese plazo es una propuesta técnica que requiere aprobación y debe respetar los términos del proveedor. Si la app no necesita compartir búsquedas entre requests, no hace falta escribir en D1.

### Componentes que no recomiendo ahora

- **R2:** no hay archivos de usuario ni imágenes generadas que guardar. Excluirlo reduce complejidad y costo.
- **Autenticación:** no hay cuentas ni persistencia multi-dispositivo en el producto actual.
- **IA generativa:** no es necesaria para el catálogo de 14 recetas actual; usarla aumentaría costo, validación y riesgo de recetas inseguras.
- **Base histórica de precios:** contradice el requisito de no mantener precios permanentes.

## 5. Costos de Cloudflare y estimaciones

Valores de las páginas oficiales consultadas el 23/12/2026:

- **Workers:** Free incluye hasta 100.000 solicitudes por día y 10 ms de CPU por invocación. Los activos estáticos se indican como gratuitos/ilimitados en la página de Workers. Workers Paid publica un cargo base de USD 5/mes, incluye 10 millones de solicitudes y 30 millones de milisegundos de CPU por mes, con costos adicionales sobre esos límites.
- **D1:** Free incluye 5 millones de filas leídas/día, 100.000 filas escritas/día y 5 GB totales. En Paid, la documentación publica 25.000 millones de filas leídas y 50 millones escritas incluidas por mes, 5 GB incluidos; excedentes publicados de USD 0,001 por millón de filas leídas, USD 1 por millón de filas escritas y USD 0,75 por GB-mes. Para el producto actual, el uso previsto sería cero si no se crea D1.
- **R2:** la cuota gratuita publicada incluye 10 GB-mes de almacenamiento Standard, 1 millón de operaciones Clase A y 10 millones Clase B al mes; no se justifica para este producto hoy.
- **Workers AI:** publica 10.000 Neurons por día sin cargo y USD 0,011 por cada 1.000 Neurons por encima de la asignación. El costo real depende del modelo y la carga; la app actual no consume IA.
- **Gemini Developer API:** la página oficial muestra niveles gratuitos para ciertos modelos y cobro por modelo/uso para producción. No hay un modelo de Simplia elegido ni uso de tokens medido, por lo que no corresponde inventar un costo por planificación. AI Studio como ayuda de desarrollo no implica que la app tenga una API de Gemini en producción.
- **Costos no incluidos:** dominio propio, impuestos, comisión de tarjeta/moneda, proveedor de búsqueda o aumentos de uso.

Escenarios orientativos:

| Escenario | Estimación de servicios | Decisión recomendada |
| --- | --- | --- |
| Portabilidad del frontend, sin búsqueda ni IA | USD 0 de consumo variable si se mantiene dentro de los niveles gratis publicados; sin D1/R2. | Mejor primera etapa, sin contratación. |
| Piloto pequeño de búsqueda, hasta unas 10 planificaciones/mes y 30 ingredientes | Las cuotas gratis publicadas de Firecrawl/Tavily podrían cubrir el volumen teórico; falta comprobar resultados y extracción real. Cloudflare Free también puede alcanzar para un prototipo. | Aún no activar nada hasta autorizar el proveedor y probar términos/cobertura. |
| Aproximadamente 100 planificaciones/mes, 30 ingredientes | Firecrawl: unos 9.000 créditos/mes frente a 1.000 gratis; Hobby publicado USD 19/mes. Tavily: unos 3.000 créditos de búsqueda básica; excedente teórico USD 16 por uso o plan mensual publicado. Cloudflare puede seguir en Free según solicitudes/CPU reales. | No contratar; medir el piloto y definir topes antes de tomar decisión. |

Estos cálculos suponen una consulta por ingrediente, una página oficial por ingrediente y cero reintentos. No son un presupuesto garantizado. El proveedor debe permitir establecer alertas/cuotas y la app debe frenar búsquedas al alcanzar un máximo, no continuar y generar cargos silenciosos.

## 6. Seguridad, rendimiento y privacidad

1. Mover claves de búsqueda solo a Cloudflare Worker Secrets. No compilarlas como variables `VITE_*` ni enviarlas al navegador.
2. Restringir CORS al dominio publicado; el Express actual usa CORS abierto, aunque hoy solo sirve salud.
3. Limitar solicitudes por IP/sesión y por proveedor; validar JSON, máximo de ingredientes, profundidad y tamaño de respuesta.
4. Prevenir SSRF si se consulta una URL proporcionada por el usuario: rechazar IPs privadas, loopback y link-local; comprobar cada redirect; permitir solo HTTPS; fijar timeout y tamaño máximo.
5. Conservar host, URL de producto, fuente y hora observada; rechazar páginas de terceros, marcas que no coincidan o cotizaciones incompletas.
6. No enviar preferencias personales a un LLM si el catálogo local alcanza. Si en el futuro hay cuentas, definir borrado y retención antes de guardar datos.
7. Usar límites del Worker/D1, monitorizar consumo y configurar un kill switch para desactivar el proveedor. No confiar en límites de cuota del cliente.
8. Evitar extracción concurrente masiva. Consultar a demanda, agrupar ingredientes y reutilizar solo caché temporal permitida.

## 7. Plan de migración propuesto (sin ejecutar)

1. **Preservar el original:** mantener Replit, no borrar ni sobrescribir el proyecto ni sus datos. Crear una copia versionada en GitHub y validar que contiene lo necesario, sin `.env`, secretos, cachés o medios de referencia innecesarios.
2. **Definir alcance:** decidir si el sandbox de mockups se archiva fuera del despliegue; acordar si la primera versión de Cloudflare es solo frontend estático.
3. **Hacer portátil el frontend:** eliminar requisito de `PORT`/`BASE_PATH` del build de producción, separar plugins Replit del build publicado, fijar Node/pnpm y comprobar que no se importan assets que no deban publicarse.
4. **Publicar preview en Pages:** conectar GitHub a Pages, fijar comando/versión de build, mantener rutas SPA y validar build en preview antes de conectar dominio.
5. **Dejar fuera DB/API innecesarias:** no crear una base si no hay usuarios ni persistencia requerida. Si el API de salud se conserva, moverlo a Worker con handler nativo; no migrar el paquete Postgres a D1 sin necesidad.
6. **Aprobar y probar búsqueda por separado:** comparar proveedor/precio/permisos, aprobar un límite mensual, probar la misma búsqueda con Ta‑Ta y después otra tienda pública. Si una página no admite acceso legible, mostrar que no se pudo cotizar; no sortear controles.
7. **Añadir D1 solo si hace falta:** crear caché temporal con vencimiento, pruebas de limpieza y monitoreo de lecturas/escrituras. No guardar base permanente de precios ni preferencias.
8. **Preparar release:** pruebas automatizadas, revisión de privacidad y seguridad, prueba en preview, plan de retorno a Replit y autorización explícita antes de enlazar dominio o reemplazar publicación.

## 8. Pruebas necesarias antes de migrar/publicar

- Typecheck, instalación limpia desde `pnpm-lock.yaml` y build reproducible fuera de Replit.
- E2E: configurador completo, persistencia local, regeneración, recetas, escala de cantidades, lista y modo móvil.
- Dietas/restricciones: casos combinados, alérgenos y momentos sin receta; comprobar que nunca se presenta una sugerencia incompatible como garantizada.
- Búsqueda en fixtures offline: dominio oficial, comercio incorrecto, precio ausente, fecha vencida, promoción, marcas, duplicados, distintos tamaños de envase y conversión de unidades.
- Cotización: coste consumido y total de envases, lista incompleta sin total, presupuesto excedido y sustituciones que mantengan las restricciones.
- Integración real, solo tras autorización: primera demostración con Ta‑Ta y repetición del mismo motor en una segunda tienda, registrando fuente/fecha y costos; no basarse solo en snippets.
- Worker: límite de gasto/consultas, rate limiting, timeout, SSRF/redirects, manejo de bloqueos, CORS, secretos y respuestas demasiado grandes.
- D1 opcional: vencimiento/limpieza, índices, límites y ausencia de datos después de la expiración.
- Cloudflare preview: rutas SPA, assets, logs, health check del Worker y procedimiento de rollback sin borrar Replit.

## 9. Fuentes consultadas

Precios y límites revisados el 23/12/2026. Consultar de nuevo antes de contratar porque cambian.

- [Cloudflare Workers: precios](https://developers.cloudflare.com/workers/platform/pricing/)
- [Cloudflare Workers: límites](https://developers.cloudflare.com/workers/platform/limits/)
- [Cloudflare D1: precios](https://developers.cloudflare.com/d1/platform/pricing/)
- [Cloudflare Pages: integración Git](https://developers.cloudflare.com/pages/configuration/git-integration/)
- [Cloudflare Pages: límites](https://developers.cloudflare.com/pages/platform/limits/)
- [Cloudflare Browser Run: precios](https://developers.cloudflare.com/browser-run/pricing/)
- [Cloudflare R2: precios](https://developers.cloudflare.com/r2/pricing/)
- [Cloudflare Workers AI: precios](https://developers.cloudflare.com/workers-ai/platform/pricing/)
- [Google AI Studio / Gemini Developer API: precios](https://aistudio.google.com/docs/pricing)
- [Firecrawl: precios y créditos](https://www.firecrawl.dev/pricing)
- [Tavily: precios](https://www.tavily.com/pricing)
- [Tavily: créditos de API](https://docs.tavily.com/documentation/api-credits)
- [Brave Search API: precios](https://brave.com/search/api/)
- [IMPO Uruguay: Ley 18.331](https://www.impo.com.uy/bases/leyes/18331-2008)

## 10. Resultado de verificación

- `pnpm run typecheck`: aprobado en todo el workspace.
- `node --experimental-strip-types --test artifacts/simplia-comidas/src/lib/*.test.ts`: 8 pruebas aprobadas.
- `git diff --check`: aprobado.
- No se hizo build de Cloudflare, porque no hay configuración de destino ni se debía ejecutar una migración.

**Estado final:** el plan de migración está definido; no se migró, publicó, contrató ni conectó ningún servicio. La búsqueda de precios sigue siendo la parte bloqueante para una planificación con presupuesto real.
