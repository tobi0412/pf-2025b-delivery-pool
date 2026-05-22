# Correcciones recomendadas al informe — 3er ciclo de entregables

Referencia del informe: [`3er ciclo de entregables.md`](./3er%20ciclo%20de%20entregables.md) (fecha 22/05/2026).  
Contraste con el código en `api/`, `web/`, `mobile/` — revisión **mayo 2026** (actualizada tras nueva versión del informe).

Documentos relacionados:

- [`pendientes-3er-ciclo.md`](./pendientes-3er-ciclo.md) — matriz detallada REQ → código.
- [`informe-alcance.md`](./informe-alcance.md) — qué está cubierto para la defensa.
- [`mobile-offline-sync.md`](./mobile-offline-sync.md) — implementación offline (spec 019).
- [`pool-operativa.md`](./pool-operativa.md) — auto-asignación sin aceptar/rechazar.

---

## Resumen ejecutivo

El informe describe bien la **visión del producto** y gran parte del **diseño técnico** (optimizador, Supabase, honorarios). La **nueva versión** corrige varios desalineamientos previos: completó la sección **offline mobile**, alineó **REQ 4** con auto-asignación (sin aceptar/rechazar), renombró el caso **6.1** a liquidación semanal y simplificó los casos **4.x** del repartidor.

El circuito principal **sí está resuelto** en código: pools, pedidos, auto-asignación, turnos/check-in, honorarios, liquidaciones semanales, incidencias, CBU, geocoding, auth Supabase, push/email en backend, **y cola offline mobile (spec 019)**.

Los gaps más sensibles para la defensa se concentran ahora en:

1. **Antifraude de efectivo** como producto (rendición bilateral, dónde rendir, compensación entre comercios).
2. **Casos de prueba manuales** que aún describen UI o flujos distintos al producto real.
3. **Arquitectura** descrita parcialmente con términos de otra implementación (SPA, WebSocket propio como camino principal).
4. **Secciones editoriales** vacías o con inconsistencias internas (cronograma, interfaces, numeración de figuras).

---

## Cambios respecto a la versión anterior del informe

| Tema | Versión anterior | Versión actual (mayo 2026) | Estado vs código |
|------|------------------|----------------------------|------------------|
| Offline mobile | Sección **TODO** | § *Tolerancia a Pérdidas de Conexión* completa | ✅ Alineado (spec 019) |
| REQ 4 | Mencionaba aceptar/rechazar | Auto-asignación + hitos (asignado, en viaje, entregado) | ✅ Alineado con `pool-operativa.md` |
| Caso 6.1 | Liquidación **diaria** | Liquidación **semanal** | 🟡 Título OK; paso 1 aún dice “cierre del día” |
| Casos 4.x | Flujo Retirado → En camino → Entregado + notif. comercio | 4.1 recepción push; 4.2 incidencia | 🟡 Parcial (estados e incidencias) |
| Caso 7.3 | Export PDF/CSV | Historial de costos + descarga **CSV** | 🟡 Listado ✅; export CSV ❌ |
| Geoapify | Solo como ejemplo genérico de GPS | Proveedor actual explícito en § Backend | ✅ |
| Glosario | — | Ampliado (términos técnicos) | ✅ Editorial |

---

## Leyenda

| Símbolo | Significado |
|---------|-------------|
| ✅ | Alineado con implementación |
| 🟡 | Parcial o comportamiento distinto |
| ❌ | No implementado |
| ⛔ | Fuera de alcance decidido (documentar en defensa) |
| 🔬 | Código existe; falta validación manual |

---

## 1. Correcciones urgentes (impactan la defensa)

### 1.1 Offline mobile — resuelto en informe y código

**Estado anterior:** La sección estaba marcada como **TODO** mientras la user story §4 la prometía.

**Estado actual del informe:** La § *Tolerancia a Pérdidas de Conexión en la Aplicación Móvil* describe cola AsyncStorage, snapshots optimistas, flush FIFO, reconciliación y exclusiones (rendición de efectivo y GPS requieren red).

**Estado en código (mayo 2026):** ✅ Implementado (spec 019, fases A + B). Módulo `mobile/src/offline/`, integración en `DeliverySyncContext` y `PedidosScreen`, tests Jest. Detalle en [`mobile-offline-sync.md`](./mobile-offline-sync.md).

**Ajustes menores opcionales en el informe:**

| Detalle | Informe | Código |
|---------|---------|--------|
| Modo `degraded` | No mencionado | Tipo definido; NetInfo solo distingue online/offline |
| GPS offline | Excluido explícitamente | ✅ Coherente |
| Índice / ancla | Enlace roto `#heading=h.tlpz3btbj063` | Corregir referencia interna |

**Acción:** ninguna corrección urgente; opcional mencionar validación manual en campo con conectividad intermitente real.

---

### 1.2 Añadir subsección “Decisiones de implementación vs diseño”

Varios ítems del informe siguen siendo **visión de producto** válida, pero **no coinciden con el sistema actual**. Conviene una tabla explícita (apéndice o § al final de requisitos):

| Tema en el informe | Qué hace el sistema hoy | Estado |
|--------------------|---------------------------|--------|
| Fig. 2 / Def. admin: aprobar/rechazar ingresos | Link/token copiable; sin bandeja de solicitudes | 🟡 / ⛔ |
| Invitación por email + “pendiente de aceptación” (caso 1.2) | Token/link; email opcional vía SMTP si configurado | 🟡 |
| Rendición con confirmación del comercio (Fig. 4) | Rendición unilateral del rider (`POST /payments/cash-settlement`) | 🟡 |
| Liquidaciones diarias **o** semanales (user story §6) | Solo cierre **semanal** automático | 🟡 |
| Costo fijo mensual de plataforma (propuesta §) | Mencionado; no modelado en honorarios | ❌ |
| Export CSV historial costos (caso 7.3) | Listado visible; sin botón/endpoints de export | ❌ |
| Reportes operativos básicos (comercio) | No implementados | ❌ |
| Modificar/cancelar pedido antes de asignación (REQ 2) | Cancelación parcial; edición limitada | 🟡 |
| Caso 3.3: estado “En espera de repartidor” + notif. admin | Pedido `READY` sin rider; sin ese estado ni notificación | ❌ |

**Ya alineados** (no incluir como gap): auto-asignación sin aceptar/rechazar (REQ 4 actualizado), offline mobile (spec 019), proveedor Geoapify.

Referencia extendida: [`informe-alcance.md`](./informe-alcance.md) y [`pendientes-3er-ciclo.md`](./pendientes-3er-ciclo.md).

---

### 1.3 Actualizar casos de prueba manuales

El informe mejoró varios casos, pero varios pasos/resultados **aún no coinciden** con la UI o el backend real:

| Caso | Problema | Estado sugerido |
|------|----------|-----------------|
| **1.1** — tope de efectivo al crear pool | Web no envía `cash_limit_default` | 🟡 Backend ✅; web ❌ |
| **1.2** — invitar por correo | Hay link/token; no formulario de emails ni listado “pendiente” | 🟡 |
| **1.3** — baja de integrantes | Implementado | ✅ |
| **2.1–2.2** — crear pedido | Implementado | ✅ |
| **2.3** — mapa tiempo real | Dashboard operativo ✅; `/map` demo con datos hardcodeados | 🟡 |
| **3.1** — asignación automática | Resultado esperado dice “En viaje”; tras assign es `ASSIGNED` | 🟡 Reescribir estado |
| **3.3** — “En espera de repartidor” + notif. admin | Pedido queda `READY` sin rider; sin ese estado ni notificación | ❌ |
| **4.1** — recepción push | Backend ✅; mobile 🔬; estado esperado “En viaje” vs `ASSIGNED` | 🟡 |
| **4.2** — reporte de incidencia | Cancela pedido; comercio sin detalle; no queda “pausado” | 🟡 / ❌ |
| **5.1** — registrar transferencia post-entrega | Transferencia se registra **al crear el pedido** | 🟡 Reescribir |
| **5.2** — tope en optimizador | Implementado | ✅ |
| **5.3** — bloqueo por rendiciones pendientes | Flag `cash_settlement_blocked` ✅; activación automática limitada | 🟡 |
| **6.1** — liquidación semanal | Título alineado; paso 1 dice “cierre del **día**” | 🟡 Corregir paso 1 |
| **6.2** — saldos entre comercios | Totales agregados; sin matriz origen/destino | 🟡 |
| **6.3** — compensación por faltante | Parcial vía `cash_compensation` en honorarios del rider | 🟡 |
| **7.1–7.2** — costos y distribución | Motor y UI de cierre ✅ | ✅ |
| **7.3** — historial + CSV | Listado ✅; export CSV ❌ | 🟡 |

**Recomendación:** marcar cada caso como **Implementado / Parcial / Fuera de alcance v1** o reescribir pasos y resultados esperados según el producto real. Priorizar corrección de estados (`ASSIGNED` → `IN_TRAVEL` → `DELIVERED`).

---

## 2. Alineación técnica (arquitectura y diseño de bajo nivel)

### 2.1 Frontend web: Next.js, no SPA clásica

| Informe | Implementación |
|---------|----------------|
| “SPA implementada con React” | **Next.js App Router** (`web/app/`), SSR/SSG híbrido |

**Corrección:** describir Next.js como framework web; mencionar React como librería de UI.

---

### 2.2 Realtime: Supabase, no WebSocket propio del backend

| Informe / diseño bajo nivel | Implementación |
|-----------------------------|----------------|
| Configuración WebSocket en backend; migración futura a Redis + WebSockets | **Supabase Realtime** en web (`use-delivery-realtime.ts`) y mobile (`DeliverySyncContext`) |
| Escrituras críticas | Solo vía **REST API**; Realtime en lectura |

Existe `WebSocketConfig.java` en el backend, pero no es el camino principal documentado en [`realtime.md`](./realtime.md).

**Corrección:** distinguir **arquitectura actual** (Supabase Realtime) de **evolución futura** (Redis, Cognito, WebSocket propio — § Estrategia de migración).

---

### 2.3 Proveedor de mapas y geocoding

| Informe | Implementación |
|---------|----------------|
| Geoapify como proveedor actual (§ Backend) | ✅ **Geoapify** en backend + web + mobile |
| Riesgo genérico “falla de GPS” (§ Riesgos) | Aceptable como ejemplo; opcional nombrar Geoapify también ahí |

**Estado:** ✅ Resuelto en la sección de backend. Mantener coherencia en análisis de riesgos.

---

### 2.4 Nomenclatura de estados de pedido

Agregar glosario de equivalencias informe ↔ código (el glosario actual no incluye estados operativos):

| Informe (lenguaje usuario) | Código (`OrderStatus`) | UI mobile (ejemplo) |
|----------------------------|------------------------|---------------------|
| Pendiente | `PENDING` | — |
| Listo | `READY` | — |
| Asignado / En retiro | `ASSIGNED` | “Aceptado” |
| En camino / En viaje | `IN_TRAVEL` | “En Camino” |
| Entregado | `DELIVERED` | “Entregado” |

Flujo real del rider: **`ASSIGNED` → `IN_TRAVEL` → `DELIVERED`**. Varios casos de prueba (3.1, 4.1) saltan directo a “En viaje” tras la asignación.

---

### 2.5 Figura 4 (antifraude) vs implementación

**Informe (Fig. 4):** supera tope → sistema indica **dónde rendir** → comercio **confirma** → recién asigna. Si no rinde, marca fraudulento.

**Implementación actual:**

| Paso del informe | Estado |
|------------------|--------|
| Excluir rider por tope en assign | ✅ Optimizador + `OrderService` |
| Indicar dónde rendir | ✅ `GET /api/riders/me/settlement-suggestion` + hints en `RiderDTO` / mobile |
| Confirmación del comercio | ✅ Rendición bilateral PENDING → confirm/reject |
| Marca fraudulento / bloqueo | 🟡 Auto-bloqueo por N rechazos + tope vencido + toggle admin; sin modo estricto de comercio sugerido |
| Compensación en liquidación | ✅ Tab Balance de efectivo + snapshot al cierre |

---

## 3. Secciones vacías o incompletas del informe

| Sección | Problema | Acción |
|---------|----------|--------|
| **Cronograma** (Tabla 1) | Filas sin marcas de avance | Completar meses o eliminar tabla |
| **Interfaces Web / Mobile** | Encabezados sin contenido | Agregar capturas o wireframes (pool, pedidos, mapa, mobile, liquidación) |
| **Numeración de figuras** | “Figura 6” duplicada (arquitectura candidata y capas) | Renumerar |
| **Pruebas con usuarios** | Escenario repartidor asume continuidad operativa; ahora coherente con offline | 🔬 Validación en campo |
| **Índice offline** | Ancla rota en tabla de contenidos | Corregir enlace |

---

## 4. Ajustes por requerimiento funcional

### REQ 1 — Pools y acceso

| Ítem | Estado | Nota |
|------|--------|------|
| Crear pool, radio, miembros | ✅ | |
| Tope de efectivo al crear/editar | 🟡 | Backend ✅; UI web ❌ |
| Invitaciones | 🟡 | Token/link; email opcional vía SMTP si configurado |
| Aprobar/rechazar solicitudes | ⛔ | Modelo por invitación, no cola de solicitudes |

### REQ 2 — Pedidos

| Ítem | Estado | Nota |
|------|--------|------|
| Crear con dirección, ETA, notas, pago | ✅ | |
| Seguimiento mapa | 🟡 | Dashboard operativo ✅ |
| Modificar/cancelar antes de asignar | 🟡 | Edición limitada |
| Reportes operativos | ❌ | |

### REQ 3 — Asignación

| Ítem | Estado | Nota |
|------|--------|------|
| Auto-asignación optimizador | ✅ | Hungarian, prefetch, anti-starvation |
| Refill / recálculo ruta | ✅ | Política conservadora |
| Sin rider disponible (3.3) | 🟡 | Backend ✅; sin estado “en espera” ni notif. admin en UI |
| Reassign manual admin | 🟡 | API ✅; botón web ❌ |

### REQ 4 — App repartidor

| Ítem | Estado | Nota |
|------|--------|------|
| Notificaciones + hitos de recorrido | ✅ | REQ 4 actualizado; alineado con auto-assign |
| Estados e incidencias | ✅ | |
| Offline | ✅ | Spec 019 implementado |
| Push asignación | 🟡 | 🔬 en dispositivo |
| Libre/ocupado | 🟡 | Toggle `available` + turno/check-in |

### REQ 5 — Efectivo

| Ítem | Estado | Nota |
|------|--------|------|
| Tope y exclusión en assign | ✅ | |
| Transferencia | ✅ | Registro al crear pedido; sin pasarela |
| Rendición bilateral | ❌ | |
| “Dónde rendir” sugerido | ❌ | |

### REQ 6 — Liquidaciones

| Ítem | Estado | Nota |
|------|--------|------|
| CRUD, cierre, snapshot honorarios | ✅ | |
| Periodicidad diaria | ❌ | Solo semanal |
| Compensación inter-comercio en UI | ❌ | |

### REQ 7 — Costos del servicio

| Ítem | Estado | Nota |
|------|--------|------|
| Motor α + dinámico (7.1) | ✅ | Tests `HonorarioReq71IntegrationTest` |
| Distribución al cierre (7.2) | ✅ | Web + E2E |
| Historial + export CSV (7.3) | 🟡 | Listado ✅; export ❌ |
| Fee mensual plataforma | ❌ | Mencionado en propuesta § |

---

## 5. Sección de pruebas automatizadas

### Fortalecer (lo que sí tienen)

- Integración Java: `PaymentServiceIntegrationTest`, `HonorarioReq71IntegrationTest`, `HonorarioInformeBoundaryIntegrationTest`, `PoolNoRiderAvailableIntegrationTest`, `LiquidationClosedDistributionIntegrationTest`, etc.
- E2E web: `web/e2e/liquidacion-distribucion.spec.ts` (`npm run test:e2e`).
- Mobile offline: Jest en `mobile/__tests__/` (`offline-sync-engine`, `order-commands`, `mutation-store`, etc.).
- Verificación: `cd api && mvn test`; `cd mobile && npm test`.

### Ajustar expectativas

| Afirmación en informe | Corrección sugerida |
|-----------------------|---------------------|
| 80 % cobertura servicios/controllers | Presentar como **meta stretch**, salvo medición real |
| Jest + RTL como foco web | Peso real: backend Maven + Playwright E2E selectivo |
| `AuthService` en pruebas | Aclarar: auth es **Supabase JWT**; `AuthService` mapea perfil rider/comercio |
| Pruebas mobile | Jest configurado; offline cubierto en spec 019 |

---

## 6. Mobile: despliegue y conectividad

Para coherencia con el resto del informe:

| Tema | Realidad del repo |
|------|-------------------|
| Plataformas | React Native / **Expo SDK 54** |
| Validación habitual | **Expo Go** + Metro (no APK/AAB documentado) |
| Conectividad para probar | Supabase + API accesible; **offline operativo** para hitos de pedido |
| Build nativo / Android Studio | Posible vía `expo prebuild`; no hay `eas.json` ni guía en README |

Referencia operativa: `mobile/DOCKER.md`, `mobile/.env.example`, [`mobile-offline-sync.md`](./mobile-offline-sync.md).

---

## 7. Correcciones editoriales menores

| Ubicación / tipo | Corrección |
|------------------|------------|
| § Flujo pedidos (~594) | “mediante por el cual mediante” → redacción única |
| Metodología pruebas usuarios (~1469) | “priorizo” → “priorizó” |
| Definición de usuarios (~388) | “funcionalidades implementadas resuelven” → “buscan resolver” o “implementadas parcialmente” |
| Caso 6.1 paso 1 | “cierre automático del **día**” → “cierre automático **semanal**” |
| Terminología | Unificar *moto / repartidor / rider*; *pool / grupo cooperativo* |
| Referencias [1]–[2] | Verificar que fechas y fuentes soporten el dato del 300 % |
| Propuesta § costo mensual | Aclarar si es requisito v1 o evolución futura |
| Índice § offline | Corregir ancla rota `#heading=h.tlpz3btbj063` |

---

## 8. Plan mínimo antes de entregar / defender

| Prioridad | Acción |
|-----------|--------|
| **Alta** | Apéndice trazabilidad REQ → implementación (1 pág.) |
| **Alta** | Revisar casos de prueba manuales (estados, transferencia, incidencias) |
| **Alta** | Ajustar Fig. 4 antifraude vs implementación v1 |
| **Media** | Glosario de estados de pedido; coherencia caso 6.1 |
| **Media** | Corregir arquitectura: Next.js, Supabase Realtime |
| **Media** | Validación manual push + offline en dispositivo físico |
| **Baja** | Completar cronograma; interfaces con capturas; renumerar figuras |

---

## 9. Texto sugerido para apéndice de trazabilidad (borrador)

> **Alcance de la versión entregada (mayo 2026)**  
> DeliveryPool implementa el circuito cooperativo completo: pools con auto-asignación optimizada, turnos y check-in, app del repartidor con estados e incidencias, motor de honorarios con liquidación semanal automática, registro de efectivo con tope operativo en backend, sincronización en tiempo real vía Supabase, y **cola offline mobile** para hitos de entrega (spec 019).  
>  
> Se documentan explícitamente como **decisiones de producto** (no omisiones accidentales): asignación automática sin workflow de aceptación manual; invitación por enlace en lugar de cola approve/reject; rendición de efectivo unilateral en v1; liquidación semanal únicamente; sin export CSV ni fee mensual de plataforma; compensación inter-comercio parcial.  
>  
> Los casos de prueba manual marcados como “Parcial” reflejan la distinción entre diseño académico e incremento implementado en v1.

---

## 10. Referencias cruzadas

| Recurso | Uso |
|---------|-----|
| [`pendientes-3er-ciclo.md`](./pendientes-3er-ciclo.md) | Detalle por REQ y capa (backend/web/mobile) |
| [`informe-alcance.md`](./informe-alcance.md) | Visión de defensa REQ 1–7 |
| [`specs/checklist.md`](../specs/checklist.md) | Specs 001–019 |
| [`mobile-offline-sync.md`](./mobile-offline-sync.md) | Implementación offline |
| [`pool-operativa.md`](./pool-operativa.md) | Auto-assign, sin PENDING visible al rider |

---

*Documento generado para guiar la revisión del informe académico antes de la entrega/defensa. No modifica el informe original; aplicar cambios en `3er ciclo de entregables.md` según prioridad del equipo.*
