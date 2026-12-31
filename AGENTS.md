# AGENTS.md

## Estructura del proyecto
- Órbita es un chat/agente de IA en español con constructor de apps. El frontend es una SPA de React 19 en `src/`; el backend es un único servidor Express (`server.ts` + `server/`) que también sirve la SPA.
- `npm run dev` ejecuta `tsx server.ts`, que levanta Express y monta Vite como middleware en el mismo puerto (`PORT`, por defecto 3000). No iniciar un servidor Vite aparte.
- `npm run build` ejecuta solo `vite build`: compila el cliente en `dist/`, no el servidor. `server.ts` y `server/` se ejecutan desde el código fuente. Con `NODE_ENV=production` y `dist/` existente, `server.ts` sirve `dist/`; si no, usa el middleware de Vite.
- `dist/` y `.aistudio/` son salida generada; editar `src/` y volver a compilar en lugar de tocar `dist/`.
- En `vite.config.ts`, conservar el plugin `copy-unbundled-src-assets` (copia `src/assets` a `dist/src/assets` para URLs de assets con ruta raíz) y el manejo de `DISABLE_HMR`.

## Comandos
- Instalación: `npm install` según el README; el único lockfile en el repo es `bun.lock` (no hay `package-lock.json`).
- Verificación de tipos: `npm run lint` en realidad ejecuta `tsc --noEmit`, no ESLint. No hay script de typecheck aparte.
- `eslint.config.js` solo configura el plugin de reglas de seguridad de Firestore para `firestore.rules`; no hay script de ESLint para el código de la app.
- Pruebas: no hay script `test` en `package.json`. Ejecutar `npx tsx --test tests/core.test.ts` (usa `node:test`; `tests/core.test.ts` es el único archivo de pruebas y cubre lógica pura, no la UI ni el servidor).
- Ejecutar las pruebas y el servidor modifica `data/server-usage.json` (almacén de uso/cuotas en tiempo de ejecución). Las pruebas agregan entradas `test_quota_*`; no commitear ese ruido como datos de la aplicación.
- README.md es la plantilla de AI Studio y está parcialmente desactualizado; confiar en `package.json`, `server.ts` y `.env.example`.

## Entorno y secretos
- `server.ts` importa `dotenv/config`, así que el entorno local se carga desde `.env`, no desde `.env.local` como dice el README. AI Studio inyecta los secretos en tiempo de ejecución.
- Secretos solo del servidor: `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `POLLINATIONS_API_KEY`, `ADMIN_PASSWORD`, `E2B`, `VERCEL`, `GITHUB`, `DATABASE_URL`. Opcionales: `PORT`, `ALLOW_PAID_CARBON=true` (obligatorio para permitir `gemini-4-carbon`; si no, `/api/agent/run` responde 403), `COP_PER_USD`, `E2B_NEXTJS_TEMPLATE`.
- La app funciona en modo 100% local: el cliente ya no importa Firebase/Auth/Firestore y `src/lib/firestoreSync.ts` es una capa no-op. `firebase-applet-config.json`, `firestore.rules` y `security_spec.md` permanecen como legado/auditoría, pero no hay código cliente que sincronice. La auth del servidor es local: `x-orbita-client` identifica al navegador y `ADMIN_PASSWORD` emite sesiones aleatorias en memoria para `/admin` y acciones admin de `/agente` (`server/localAdmin.ts`, `server/agent/auth.ts`).
- Nunca copiar secretos del servidor al código del cliente, proyectos generados, exportaciones ZIP/GitHub/Vercel ni sandboxes de E2B. `server/sandbox/types.ts` impone `FORBIDDEN_SECRET_KEYS`; las exportaciones omiten archivos `.env*` reales.

## Fronteras de arquitectura
- Existen dos APIs de agente distintas y es fácil confundirlas:
  - `POST /api/agent/run` en `server.ts` es el endpoint SSE principal del chat/agente de código. Valida solicitudes con Zod, aplica cuotas del plan, ejecuta herramientas locales (`server/tools.ts`) sobre una copia de `WorkspaceState` por solicitud, emite eventos SSE `activity`, `state_sync`, `assistant_delta`, `confirmation_required`, `usage`, `done` y `error`, y devuelve el estado mutado para que el cliente lo persista.
  - `/api/agente/*` (`server/agent/routes.ts`) es la API del constructor de apps: proyectos/versiones/logs/créditos viven en Neon Postgres (`neonDb.ts`, esquema autocreado por `ensureAgentSchema()`), los archivos Next.js generados se escriben/ejecutan/compilan en un sandbox E2B (`server/sandbox/e2bProvider.ts`) y el agente constructor está en `server/agent/builder.ts`. Los endpoints usan identidad local `x-orbita-client`; las acciones admin aceptan el token de sesión local emitido por `/api/admin/login`. Proyectos/run están limitados a Pro/Ultra o admin; la exportación a GitHub y el despliegue en Vercel son solo para admin y exigen `{ confirmed: true }`.
  - `/api/admin/*` (`server/admin.ts`) es la API secreta de administración: `/login` valida `ADMIN_PASSWORD` y el resto exige un token de sesión local (`Authorization: Bearer`). Lista/edita cuentas del almacén `data/server-usage.json` (plan, estado, nota, reinicio/borrado de registro) y edita en caliente límites/precios de `PLANS_CONFIG` con persistencia en `data/plan-overrides.json`. La UI está en `src/components/AdminPage.tsx` y la ruta History API es `/admin`; no debe enlazarse desde la navegación normal.
- Los contratos compartidos viven en `src/types.ts` y el servidor los importa desde `../src/...` con extensión `.ts` explícita (`allowImportingTsExtensions`). Mantener sincronizados los tipos de cliente y servidor.
- `sanitizeWorkspace()` en `server.ts` solo acepta tasks, notes, inventory, documents, transactions, budgets, movements y memories para `/api/agent/run`; automations, logs, usage, folders, code files, prompts, shared links y payments se descartan ahí.
- Las confirmaciones de herramientas locales se aplican en el servidor en `checkToolConfirmation()` (`server/tools.ts`): las eliminaciones siempre requieren confirmación incluso con `autonomy: 'auto'`; las demás acciones mutantes dependen de la autonomía.
- El estado del frontend es exclusivamente local: IndexedDB `orbita_db_v1` con migración única desde las claves legacy de localStorage `orbita_*` (`src/lib/db.ts`, `src/lib/storage.ts`). `src/lib/firestoreSync.ts` existe solo como fachada vacía para conservar los puntos de llamada; no reintroducir Firebase sin una decisión explícita.
- Los planes, precios, cuotas y modelos permitidos viven en `server/plans.ts` (`PLANS_CONFIG`, con overrides admin en `data/plan-overrides.json`). Las tarjetas/comparativa de precios están duplicadas en `src/components/PlansViews.tsx`; actualizar ambas al cambiar planes. Los modelos abiertos premium (hoy GLM 5.3 y GLM 5.3 Flash) están en `PREMIUM_OPEN_MODELS`, se excluyen de `gratis` y el cliente los marca con `requiredPlan` en `src/lib/models.ts`; el gate definitivo es `evaluateModelPlanGate()` en `/api/agent/run`, y el fallback automático también se filtra por plan.
- `/tareas`, `/agente` y `/admin` son comprobaciones directas de History API en `src/App.tsx`; no hay librería de router. Los textos de UI, prompts y errores están en español; mantener las cadenas nuevas en español.

## Seguridad de Firestore (legado inactivo en el modo local)
- La app actual no inicializa Firebase en el cliente ni sincroniza con Firestore. `firestore.rules`, `firestore-blueprint.json` y `security_spec.md` se conservan como referencia histórica y de una posible reactivación futura.
- Si se reintroduce Firestore, restaurar `src/lib/firebase.ts`/`firestoreSync.ts` y mantener las reglas default-deny alineadas con el blueprint y `security_spec.md` (aislamiento por dueño, `planId` inmutable desde el cliente, usage de solo lectura, timestamps del servidor, IDs estrictos, master gate en enlaces compartidos).
