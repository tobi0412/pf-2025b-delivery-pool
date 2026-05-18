# Spec 015 — Realtime mobile con Supabase (deprecar STOMP)

**Estado:** pendiente  
**Docs:** [`realtime.md`](../documentacion/realtime.md)

## Objetivo

Mobile deja de usar STOMP; suscripción a `orders` y `riders` vía Supabase Realtime (solo lectura). Escrituras siguen por REST API.

## Prerrequisitos

- Supabase configurado en mobile (env).
- Web ya usa `use-delivery-realtime` como referencia.

## Entregables

### Mobile

- [ ] Cliente Supabase (`@supabase/supabase-js` o equivalente Expo).
- [ ] Hook `useDeliveryRealtime` → refetch pedidos / estado rider.
- [ ] Eliminar o feature-flag `websocket.service.ts` STOMP.
- [ ] Probar con app en foreground y background (sin push aún).

### Backend

- [ ] Sin cambios de escritura; opcional publicar tablas nuevas en 015+: `shift_bookings` si se quiere live grilla.

### Docs

- [ ] Marcar STOMP deprecated en `CONTEXTO_IA.md` o README.

## Criterios de aceptación

1. Crear pedido en web → mobile rider ve actualización sin STOMP.
2. Cambio `available` → mapa/web refleja (si aplica).
3. Build mobile Expo sin errores.

## Verificación

```bash
cd mobile && npx tsc --noEmit
# Manual: dos dispositivos / simulador + web
```

## Fuera de alcance

- Push (016).
- RLS exhaustivo (validar políticas básicas).

## Commit sugerido

```text
feat(spec-015): Supabase Realtime en mobile, remover STOMP
```
