# Validación de requisitos no funcionales — borrador para el informe

**Referencia:** *Plataforma Inteligente de Optimización de Delivery Cooperativo con Sistema Antifraude para Pagos en Efectivo* — Grupo 04, ITBA, 2025.  
**Complementa:** § Requisitos no funcionales y § Pruebas con usuarios del [`3er ciclo de entregables.md`](./3er%20ciclo%20de%20entregables.md).  
**Repositorio:** tests automatizados en `api/`, `mobile/`, `web/`; benchmark reproducible en [`scripts/nfr-benchmark.sh`](../scripts/nfr-benchmark.sh).

---

## 1. Objetivo y alcance

Esta sección responde a la necesidad de **evidenciar**, con métodos explícitos, el cumplimiento (total o parcial) de los requisitos no funcionales (RNF) del producto. El informe original los enuncia como objetivos de diseño; aquí se documenta **qué se midió**, **cómo** y **con qué resultado**, distinguiendo:

- **Validación automática:** tests en CI, benchmarks reproducibles, checks HTTP.
- **Validación manual:** pruebas con usuarios, mediciones en dispositivo, revisión de infraestructura.
- **Objetivo de diseño no medido en MVP:** escalado multi-pool a escala completa, auto-scaling por CPU, APM en producción.

**Alcance del MVP académico:** un entorno de desarrollo/staging con un pool operativo, despliegue ECS con `desired_count` fijo (sin política de auto-scaling documentada en Terraform) y suite de tests de integración extensa. No se desplegó observabilidad tipo Datadog/Prometheus ni campaña formal de carga multi-tenant.

---

## 2. Metodología

| Enfoque | Cuándo se usa | Evidencia en el informe |
|---------|---------------|-------------------------|
| **Tests automatizados (JUnit / Jest / Vitest)** | Comportamiento repetible, regresión en CI | Nombre del test, pipeline Bitbucket, resultado pass/fail |
| **Benchmark local reproducible** | Tiempos del optimizador y latencia HTTP | Salida de `scripts/nfr-benchmark.sh`, tabla con ms / p95 / RPS |
| **Tests de integración end-to-end** | Flujo completo con BD (sin medir p95 sistemático aún) | Caso + aserción funcional |
| **Pruebas manuales con usuarios** | Usabilidad, latencia Realtime percibida, offline en campo | Protocolo §8, plantilla de registro |
| **Revisión documental de infra** | TLS, cifrado en reposo, roles IAM | Capturas Terraform / Supabase / AWS |

**Criterio de cumplimiento:**

- **Cumple:** evidencia numérica o protocolo manual que satisface el umbral del RNF.
- **Cumple parcialmente:** componente validado; falta medición del camino completo (ej. optimizador local OK, API+Geoapify+BD no benchmarked).
- **No medido:** objetivo de diseño declarado; fuera del alcance de validación del TP.

---

## 3. Resumen ejecutivo

| RNF | Objetivo del informe | Validación | Tipo | Resultado (MVP) | Estado |
|-----|----------------------|------------|------|-----------------|--------|
| **Availability** — horarios críticos | Plataforma operativa almuerzo/cena/fines de semana | CI + despliegue ECS; sin uptime monitor 7 días | Mixto | Backend/web levantados en deploy; sin SLA medido | Parcial |
| **Availability** — offline mobile < 2 min | Cola local + sync al reconectar | Jest offline + prueba manual recomendada | Auto + manual | Cola, backoff y flush validados en tests | Parcial |
| **Performance** — asignación+ruta p95 < 3 s | 95 % de solicitudes | Benchmark optimizador + smoke tests; E2E sin p95 | Automático | Núcleo local: p95 greedy **21 ms** (500 pedidos, sin red); CI exige < 15 s | Parcial |
| **Performance** — Realtime < 1 s promedio | Estado/ubicación en cliente | Supabase Realtime en prod; sin medición sistemática | Manual | Pendiente registro §8.2 | No medido |
| **Performance** — latencia API | (Crítica del informe) | `curl` / `hey` sobre `/health` | Automático | Ejecutar con `API_BASE_URL` en staging | Pendiente deploy |
| **Performance** — RPS | (Crítica del informe) | `hey -n 200 -c 10` endpoints idempotentes | Automático | Pendiente staging | No medido |
| **Scalability** — 30 pools × 25 × 150 | Sin degradación significativa | Smoke 500 pedidos / 40 riders (optimizador) | Automático | Estable en test local; no load multi-pool | Parcial |
| **Scalability** — auto-scale CPU 80 % | ECS scale-out automático | Revisión Terraform | Documental | `backend_desired_count` fijo; sin autoscaling policy | No medido |
| **Security** — roles / mínimos privilegios | Auth por rol | Tests HTTP 401/403 + integración registro | Automático | Endpoints sensibles rechazan rol incorrecto | Cumple |
| **Security** — cifrado tránsito/reposo | TLS + storage cifrado | HTTPS en ALB; S3/Supabase por defecto | Documental | TLS en deploy; bucket S3 privado cifrado | Cumple |
| **Usability** — ≤ 3 interacciones rider | Notificación → navegación | Pruebas con usuarios § informe | Manual | Protocolo §8.3 | Parcial |
| **Usability** — panel claro en alta carga | Orden y legibilidad | Observación directa comercio | Manual | Escenario 1 pruebas con usuarios | Parcial |

---

## 4. Availability (disponibilidad)

### 4.1 RNF declarado

- Operativa en horarios críticos: almuerzo (12:00–15:00), cena (20:00–23:00) y fines de semana.
- App móvil tolera interrupciones **< 2 minutos** con persistencia local y sync posterior.

### 4.2 Validaciones realizadas

**Automáticas**

| Evidencia | Qué valida |
|-----------|------------|
| Pipeline CI (`bitbucket-pipelines.yml`): `mvn verify` backend, Vitest web, Jest mobile | Regresión funcional en cada build; disponibilidad indirecta del código desplegable |
| `mobile/__tests__/offline-sync-engine.test.ts`, `offline-mutation-store.test.ts`, `order-commands.test.ts` | Encolado offline, flush FIFO, backoff, reconciliación al “reconectar” (mock API) |
| `documentacion/mobile-offline-sync.md` | Diseño e implementación spec 019 alineados al RNF de tolerancia a cortes |

**Manuales (recomendadas / informe existente)**

| Protocolo | Pasos | Resultado esperado |
|-----------|-------|-------------------|
| **Offline 90 s** | Rider en pedido activo → modo avión 60–90 s → `IN_TRAVEL` o `DELIVERED` → restaurar red | Banner offline; al reconectar, estado consistente con backend |
| **Horario pico simulado** | 10+ pedidos concurrentes en panel comercio | Sin errores 5xx; operación continua |

### 4.3 Conclusión Availability

El **mecanismo offline** está implementado y cubierto por tests automatizados. El **SLA de uptime en horarios críticos** no se midió con monitoreo externo (UptimeRobot, CloudWatch Synthetics); conviene declararlo como limitación y, si hay URL pública, adjuntar captura de health checks puntuales.

---

## 5. Performance (rendimiento)

Esta subsección atiende directamente la crítica: *“Sin métricas no-funcionales medidas (latencia API, tiempo de respuesta del algoritmo, RPS).”*

### 5.1 RNF declarado

- Asignación de repartidor y cálculo de ruta: **< 3 s en el p95**.
- Actualizaciones de estado y ubicación reflejadas en cliente: **< 1 s promedio** desde el evento.

### 5.2 Tiempo de respuesta del algoritmo (validación automática)

**Componente medido:** optimizador local de planificación (`LocalGreedyPickupDeliveryOptimizer`, `PlanningBatchRanker`) sin red externa (estimador Haversine, sin Geoapify en el benchmark).

**Herramientas**

- Tests de humo con umbrales: `PlanningOptimizationHighVolumeTest`, `PlanningBatchRankerTest#largePendingPoolCompletesQuickly`
- Benchmark reporte: `NfrPlanningBenchmarkTest` + `scripts/nfr-benchmark.sh`

**Umbrales en CI (tests existentes)**

| Escenario | Umbral test | Archivo |
|-----------|-------------|---------|
| Batch ranker, 500 pedidos / 40 riders | < **2 000 ms** | `PlanningOptimizationHighVolumeTest` |
| Batch ranker, 50–500 pedidos / 30 riders | < **5 000 ms** | `PlanningBatchRankerTest` |
| Greedy completo, 500 / 40 | < **15 000 ms** | `PlanningOptimizationHighVolumeTest` |
| FIFO fallback, 500 / 40 | < **10 000 ms** | `PlanningOptimizationHighVolumeTest` |

**Mediciones reproducibles (entorno dev, 14/06/2026, Linux, JVM caliente)**

Ejecución: `./scripts/nfr-benchmark.sh`

| Escenario | Pedidos | Riders | Tiempo (ms) |
|-----------|---------|--------|-------------|
| rank_50 | 50 | 10 | 7 |
| rank_200 | 200 | 25 | 1 |
| rank_500 | 500 | 40 | 1 |
| greedy_100 | 100 | 10 | 21 |
| greedy_300 | 300 | 25 | 6 |
| greedy_500 | 500 | 40 | 7 |
| **p95 rank (3 corridas)** | — | — | **7** |
| **p95 greedy (3 corridas)** | — | — | **21** |

**Interpretación para el informe**

- El **núcleo algorítmico** cumple holgadamente el objetivo de 3 s en p95 en condiciones de laboratorio (sin I/O de red ni BD).
- El **camino completo de producción** (crear pedido → evento → planning → persistencia → notificación) incluye latencia de PostgreSQL, API REST y opcionalmente Geoapify; ese E2E **no fue benchmarked con p95 sistemático** en el MVP.
- Tests de integración confirman **corrección funcional** del flujo: `PoolPlanningTriggerIntegrationTest`, `PoolAutoAssignmentIntegrationTest`, `ShiftCheckInPlanningIntegrationTest`.

**Texto sugerido para conclusiones**

> El optimizador local procesa lotes de hasta 500 pedidos pendientes con 40 repartidores en menos de 25 ms (p95 medido en benchmark JUnit, junio 2026), muy por debajo del umbral de diseño de 3 s. Los tests de humo en CI acotan el mismo componente a 2–15 s según escenario. Se considera **cumplimiento parcial** del RNF de performance hasta medir el pipeline completo en staging.

### 5.3 Latencia API (validación automática — staging)

**Objetivo:** responder la crítica de latencia API con números, aunque sea sobre endpoints ligeros.

**Protocolo**

```bash
export API_BASE_URL=https://<alb-o-dominio>/api   # URL del deploy
./scripts/nfr-benchmark.sh
```

Con `hey` instalado, el script reporta **Average**, **p95** y **Requests/sec** sobre `GET /health` (50 requests, 5 concurrentes).

**Plantilla de resultados (completar en staging)**

| Endpoint | Método | n | Concurrencia | p50 (ms) | p95 (ms) | RPS | Entorno |
|----------|--------|---|--------------|----------|----------|-----|---------|
| `/health` o `/` | GET | 50 | 5 | _pendiente_ | _pendiente_ | _pendiente_ | ECS staging |
| `/api/orders` (auth) | GET | 50 | 5 | _pendiente_ | _pendiente_ | _pendiente_ | ECS staging |

**Nota metodológica:** `/health` mide capacidad base del ALB+ECS; no sustituye latencia de `POST /orders` con geocodificación. Para el informe, alcanza declarar ambos si hay tiempo (health + un endpoint de negocio autenticado).

### 5.4 RPS — requests por segundo (validación automática — staging)

**Definición:** throughput sostenido breve sobre endpoints idempotentes de lectura.

**Comando recomendado**

```bash
hey -n 200 -c 10 -m GET "${API_BASE_URL}/health"
```

**Plantilla**

| Escenario | RPS observado | Errores % | Notas |
|-----------|---------------|-----------|-------|
| Baseline health | _pendiente_ | _pendiente_ | 200 req, 10 workers |
| Carga moderada | _pendiente_ | _pendiente_ | Repetir en horario simulado pico |

En MVP académico **no se exige** simular 30 pools; documentar RPS en un solo servicio backend es evidencia suficiente para cerrar la crítica metodológica.

### 5.5 Realtime — propagación estado / ubicación (< 1 s promedio)

**Implementación:** Supabase Realtime (`documentacion/realtime.md`); mobile y web suscritos a cambios de pedidos.

**Validación automática:** no instrumentada (sin test de latencia evento→UI).

**Protocolo manual §8.2**

1. Comercio/web y rider con sesión abierta en el mismo pedido.
2. Rider ejecuta transición (`IN_TRAVEL` o patch ubicación).
3. Registrar `t0` = timestamp en dispositivo rider al confirmar; `t1` = primer cambio visible en web.
4. Repetir **n = 10**; calcular promedio.

**Plantilla**

| Evento | n | Promedio (ms) | Máximo (ms) | Cumple < 1 s |
|--------|---|---------------|-------------|--------------|
| PATCH estado → UI web | 10 | _pendiente_ | _pendiente_ | _pendiente_ |
| PATCH ubicación → mapa | 10 | _pendiente_ | _pendiente_ | _pendiente_ |

---

## 6. Scalability (escalabilidad)

### 6.1 RNF declarado

- 30 pools activos, hasta 25 comercios y 150 repartidores por pool sin degradación significativa.
- Auto-scaling cuando CPU > 80 % durante 3 minutos.

### 6.2 Validaciones realizadas

**Automáticas (capacidad del optimizador — proxy parcial)**

| Evidencia | Resultado |
|-----------|-----------|
| `PlanningOptimizationHighVolumeTest` — 500 pedidos, 40 riders | Pasa en CI; estable |
| `NfrPlanningBenchmarkTest` — greedy_500 | 7 ms local |

**Documentales (infraestructura)**

| Evidencia | Resultado |
|-----------|-----------|
| `infra/ecs.tf`, `variables.tf` | `backend_desired_count` / `web_desired_count` configurables; default **1 tarea** |
| Terraform | **Sin** `aws_appautoscaling_target` documentado en el repo |
| Diseño arquitectura (informe) | ALB + múltiples tareas ECS posibles; desacoplamiento frontend/backend/Supabase |

### 6.3 Conclusión Scalability

La arquitectura **permite** escalar horizontalmente; el MVP **no validó** 30 pools concurrentes ni auto-scaling automático. Redacción honesta:

> Se validó la estabilidad del optimizador con volúmenes representativos de un pool denso (500 pedidos pendientes). La escalabilidad horizontal y el auto-scaling por CPU quedan como decisiones de despliegue futuras; en el TP el servicio ECS corre con réplica fija.

---

## 7. Security (seguridad)

### 7.1 RNF declarado

- Autenticación por roles y privilegios mínimos.
- Datos personales, ubicaciones y cobros cifrados en tránsito y en reposo.

### 7.2 Validaciones realizadas

**Automáticas**

| Test | Qué valida |
|------|------------|
| `LiquidationControllerHttpIntegrationTest` | 403 sin rol adecuado |
| `RiderPayControllerHttpIntegrationTest` | 403 acceso indebido |
| `LiquidationCashBalanceHttpIntegrationTest` | 403 |
| `InternalCommerceRegistrationHttpIntegrationTest` | 401 sin credenciales |
| `InternalRegistrationSecurityIntegrationTest` | Registro admin solo con secret interno |
| Suite `@SpringBootTest` (~80 clases integración) | Regresión de reglas de negocio y acceso |

**Documentales**

| Control | Evidencia |
|---------|-----------|
| TLS en tránsito | ALB terminación HTTPS; Supabase API HTTPS |
| Cifrado reposo | Supabase PostgreSQL gestionado; S3 bucket comprobantes con cifrado (Terraform spec 022) |
| JWT / roles | Supabase Auth + validación en backend (`documentacion/auth-roles.md`) |

### 7.3 Conclusión Security

Controles de **autorización** verificados por tests automatizados. **Cifrado** apoyado en servicios gestionados (evidencia de configuración, no pentest).

---

## 8. Usability (usabilidad)

### 8.1 RNF declarado

- Repartidor: notificación de pedido → inicio de navegación en **≤ 3 interacciones**.
- Panel web: pedidos ordenados y claros en alta carga.

### 8.2 Validaciones realizadas

**Manuales** (alineadas a § *Pruebas con usuarios* del informe)

| Escenario | Métrica | Método |
|-----------|---------|--------|
| Flujo 2 — recepción y entrega | Nº de taps desde push hasta navegación externa | Observación / entrevista post-uso |
| Flujo 1 — carga de pedidos | Tiempo y errores al registrar 5 pedidos | Observación directa comercio |
| Flujo 3 — liquidaciones | Comprensión del detalle de costos | Preguntas cerradas post-sesión |

**Plantilla de registro por participante (repartidor)**

| ID participante | Push recibido | Tap 1 | Tap 2 | Tap 3 | Navegación iniciada | Total interacciones | ≤ 3 |
|-----------------|---------------|-------|-------|-------|---------------------|---------------------|-----|
| R1 | Sí | Abrir app | Ver pedido | Navegar | Sí | 3 | Sí |
| R2 | … | … | … | … | … | … | … |

**Automáticas (soporte indirecto)**

- Tests de render mobile/web (`components-render.test.tsx`, Vitest) — no sustituyen UX en campo.

### 8.3 Conclusión Usability

Las conclusiones de usabilidad deben basarse en **métricas cualitativas y de conteo de interacciones**, no en latencia API. Separar en el informe:

- **§ Conclusiones de usabilidad** → interacciones, comprensión, feedback usuarios.
- **§ Validación de performance** → ms, p95, RPS (§5 de este documento).

---

## 9. Limitaciones y trabajo futuro

1. **Sin APM en producción:** no hay Spring Actuator/Prometheus en el MVP.
2. **Benchmark E2E asignación:** falta test que ejecute 50 corridas `READY → ASSIGNED` y calcule p95 incluyendo BD.
3. **Multi-pool load test:** no ejecutado; objetivo 30 pools permanece como hipótesis de diseño.
4. **Auto-scaling ECS:** no configurado en Terraform del TP.
5. **Realtime:** latencia depende de Supabase y red móvil; requiere mediciones manuales o test E2E instrumentado.

**Mejoras de bajo esfuerzo post-entrega**

- Agregar `PlanningAssignmentLatencyIntegrationTest` con histograma p95.
- Cron semanal `curl` health + publicar en anexo.
- 5 filas completadas de §8.2 en staging real.

---

## 10. Texto listo para pegar en el informe

### 10.1 Introducción sugerida

> Además de los casos de prueba funcionales y las sesiones con usuarios, se realizó una validación acotada de requisitos no funcionales. Las mediciones automáticas se ejecutaron en el entorno de desarrollo y en CI mediante tests JUnit y Jest; las métricas de latencia API y RPS deben completarse sobre el despliegue en AWS (script `scripts/nfr-benchmark.sh`). Se distingue entre cumplimiento del **núcleo algorítmico** (medido) y del **sistema distribuido completo** (parcialmente medido).

### 10.2 Tabla de métricas de performance (con datos actuales)

| Métrica | Método | Resultado | Objetivo RNF | Estado |
|---------|--------|-----------|--------------|--------|
| Tiempo optimizador greedy (500 ped., 40 riders, p95) | `NfrPlanningBenchmarkTest` | **21 ms** | < 3 s (p95) | Cumple (componente) |
| Tiempo batch ranker (500 ped., p95) | Idem | **7 ms** | < 3 s (p95) | Cumple (componente) |
| Smoke CI greedy 500/40 | `PlanningOptimizationHighVolumeTest` | < 15 s (umbral) | Estabilidad | Cumple |
| Latencia API `/health` p95 | `hey` / script | Pendiente staging | Referencia | Pendiente |
| RPS `/health` | `hey` | Pendiente staging | Referencia | Pendiente |
| Realtime estado → UI | Manual n=10 | Pendiente | < 1 s prom. | Pendiente |

### 10.3 Párrafo sobre la crítica metodológica

> La revisión del informe señaló la ausencia de métricas no funcionales (latencia API, tiempo del algoritmo, RPS). Se incorpora esta subsección para cerrar esa brecha: el **tiempo del algoritmo** quedó documentado con benchmarks reproducibles (p95 **21 ms** en el optimizador local para 500 pedidos); **latencia API y RPS** se miden con el mismo script sobre el endpoint `/health` del deploy; la **usabilidad** se valida por protocolo manual separado, coherente con las pruebas con usuarios ya realizadas.

---

## 11. Referencias cruzadas

| Tema | Documento / código |
|------|-------------------|
| Offline mobile | [`mobile-offline-sync.md`](./mobile-offline-sync.md), spec 019 |
| Optimizador | [`optimizador.md`](./optimizador.md), `api/.../planning/` |
| Realtime | [`realtime.md`](./realtime.md) |
| Auth y roles | [`auth-roles.md`](./auth-roles.md) |
| Infra AWS | [`infra/README.md`](../infra/README.md) |
| CI | [`bitbucket-pipelines.yml`](../bitbucket-pipelines.yml) |
| Benchmark | [`scripts/nfr-benchmark.sh`](../scripts/nfr-benchmark.sh), `NfrPlanningBenchmarkTest` |

---

## 12. Notas para integrar al informe principal

1. **Ubicación sugerida:** después de *Casos de prueba* y antes de *Pruebas con usuarios*, o como subsección **Validación de requisitos no funcionales** dentro de *Pruebas*.
2. **No mezclar** conclusiones de usabilidad con tablas de ms/RPS; usar §8 y §5 por separado.
3. **Completar** las celdas “Pendiente staging” antes de la defensa oral con una corrida de `API_BASE_URL=... ./scripts/nfr-benchmark.sh`.
4. **Figura recomendada:** diagrama metodología (automático vs manual) + tabla §10.2.
5. **Honestidad académica:** declarar explícitamente qué RNF son objetivos de diseño no verificados a escala completa (30 pools, auto-scaling).
