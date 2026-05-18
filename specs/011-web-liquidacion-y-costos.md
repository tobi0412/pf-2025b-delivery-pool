# Spec 011 — Web: liquidación, honorarios y costos del servicio

**Estado:** pendiente  
**Docs:** [`dinero-liquidacion.md`](../documentacion/dinero-liquidacion.md), REQ 7 informe

## Objetivo

Panel para admin pool y comercios: ver preview/cierre, distribución por comercio, honorarios por rider. La liquidación es la **vista unificada** honorario + efectivo.

## Prerrequisitos

- Spec 010.

## Entregables

### Web

- [ ] Sección “Liquidaciones” en pool admin: crear período, preview, cerrar.
- [ ] Pantalla “Costos del servicio” / distribución por comercio (`costos-comercio`).
- [ ] Detalle por rider: horas, bruto, neto, ajustes (vacío hasta 012).
- [ ] Comercio: solo su fila (equal + dynamic + total) + efectivo del período.
- [ ] Aviso “valores provisorios” en preview (B22).

## Criterios de aceptación

1. Admin cierra liquidación desde UI → estado CLOSED → datos no cambian al refrescar.
2. Comercio autenticado ve solo su pool.
3. `npm run build` en `web/` OK.

## Verificación

```bash
cd web && npm run build
# Manual: login admin pool, cerrar liquidación demo
```

## Fuera de alcance

- Export PDF/CSV (informe 7.3 opcional).

## Commit sugerido

```text
feat(spec-011): UI web liquidación y costos por comercio
```
