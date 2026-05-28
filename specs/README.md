# Specs de implementación — DeliveryPool

**Resumen para el equipo:** [`resumen-spec.md`](./resumen-spec.md) (estado global y flujos clave).

Cada archivo `NNN-*.md` es **una corrida / commit** que debe dejar el sistema **funcional** (API levanta, tests existentes pasan, flujos previos siguen operando).

Al completar **001 → 016** (en orden) se cubre la documentación en [`documentacion/`](../documentacion/). Ver mapa abajo.

## Orden de implementación

| # | Spec | Documentación principal |
|---|------|-------------------------|
| 001 ✅ | [pool-operativa-asignacion-automatica](./001-pool-operativa-asignacion-automatica.md) | `pool-operativa.md` |
| 002 ✅ | [turnos-slots-catalogo](./002-turnos-slots-catalogo.md) | `turnos-planificacion.md`, `gobierno-pool.md` |
| 003 ✅ | [turnos-reservas-y-join-rider](./003-turnos-reservas-y-join-rider.md) | `turnos-planificacion.md`, `auth-roles.md`, `gobierno-pool.md` |
| 004 | [turnos-checkin-y-filtro-planning](./004-turnos-checkin-y-filtro-planning.md) | `turnos-planificacion.md`, `optimizador.md`, `pool-operativa.md` |
| 005 | [geocoding-al-crear-pedido](./005-geocoding-al-crear-pedido.md) | `geocoding.md` |
| 006 | [incidencias-y-cancelacion](./006-incidencias-y-cancelacion.md) | `excepciones-pedido.md`, `pool-operativa.md` |
| 007 | [reassign-pedidos-abandonados](./007-reassign-pedidos-abandonados.md) | `pool-operativa.md`, `honorario.md` §5.11 |
| 008 | [pool-config-honorarios](./008-pool-config-honorarios.md) | `honorario.md`, `gobierno-pool.md`, `dinero-liquidacion.md` |
| 009 | [honorario-calculo-y-preview](./009-honorario-calculo-y-preview.md) | `honorario.md` |
| 010 | [liquidacion-cierre-y-costos-comercio](./010-liquidacion-cierre-y-costos-comercio.md) | `dinero-liquidacion.md`, `honorario.md` |
| 011 | [web-liquidacion-y-costos](./011-web-liquidacion-y-costos.md) | `dinero-liquidacion.md`, REQ 7 |
| 012 | [penalizaciones-y-ajustes-honorario](./012-penalizaciones-y-ajustes-honorario.md) | `honorario.md` §6 |
| 013 | [planning-fin-de-turno-y-ready-window](./013-planning-fin-de-turno-y-ready-window.md) | `turnos-planificacion.md`, `pedidos-y-ventanas.md`, `optimizador.md` |
| 014 | [terminos-join-y-cumplimiento](./014-terminos-join-y-cumplimiento.md) | `honorario.md` §5.12, `gobierno-pool.md` |
| 015 | [realtime-mobile-supabase](./015-realtime-mobile-supabase.md) | `realtime.md` |
| 016 | [notificaciones-push-y-email](./016-notificaciones-push-y-email.md) | `notificaciones.md` |
| 017 ✅ | [informe-cierre-cbu-liquidacion](./017-informe-cierre-cbu-liquidacion.md) | `informe-alcance.md` |
| 018 ✅ | [shift-reservations-vs-history](./018-shift-reservations-vs-history.md) | `turnos-planificacion.md` |
| 019 ✅ | [mobile-offline-sync](./019-mobile-offline-sync.md) | `mobile-offline-sync.md` |
| 020 ✅ | [antifraude-rendicion-bilateral](./020-antifraude-rendicion-bilateral.md) | `antifraude-efectivo-bilateral.md` |
| 021 ✅ | [rendicion-proximo-local-y-saldos](./021-rendicion-proximo-local-y-saldos.md) | `antifraude-efectivo-bilateral.md` |
| 022 ✅ | [compensacion-diaria-comprobantes](./022-compensacion-diaria-comprobantes.md) | `antifraude-efectivo-bilateral.md` §3.3.1 |
| 023 📋 | [rendicion-gracia-en-proximo-local](./023-rendicion-gracia-en-proximo-local.md) | `antifraude-efectivo-bilateral.md` §5.4, §8 |

## Reglas entre specs

1. **No saltar números** salvo que un spec esté explícitamente marcado como opcional (ninguno lo está hoy).
2. Cada spec incluye **verificación mínima** (comandos o checklist manual).
3. Si un ítem de `documentacion/` no aparece en la tabla, está cubierto dentro de un spec listado (p. ej. `optimizador.md` base ya en repo → completado en 004 y 013).
4. Tras cada spec, actualizar [`checklist.md`](./checklist.md) y [`documentacion/implementacion-checklist.md`](../documentacion/implementacion-checklist.md).

## Cobertura de `documentacion/`

| Doc | Specs |
|-----|-------|
| `guide.md` | README (este archivo) |
| `pool-operativa.md` | 001, 004, 006, 007 |
| `turnos-planificacion.md` | 002, 003, 004, 013 |
| `optimizador.md` | 004, 007, 013 (+ código existente) |
| `honorario.md` | 008, 009, 010, 012, 014 |
| `dinero-liquidacion.md` | 008, 010, 011 |
| `excepciones-pedido.md` | 006 |
| `geocoding.md` | 005 |
| `pedidos-y-ventanas.md` | 013 (+ existente refill) |
| `auth-roles.md` | 003, 014 |
| `gobierno-pool.md` | 002, 003, 008, 014 |
| `realtime.md` | 015 (+ web existente) |
| `notificaciones.md` | 016 |
| `mobile-offline-sync.md` | 019 |
| `antifraude-efectivo-bilateral.md` | 020, 021 |
| `implementacion-checklist.md` | Mantenimiento tras cada spec |

## Commit sugerido

```text
feat(spec-NNN): <título corto del spec>
```

Un spec = un PR preferible; si es grande, sub-commits dentro del mismo PR referenciando el número.
