# Spec 016 — Notificaciones push y email operativas

**Estado:** pendiente  
**Docs:** [`notificaciones.md`](../documentacion/notificaciones.md)

## Objetivo

Avisar al rider fuera de la app: asignación de pedido, recordatorio check-in, no-show. Email para invitaciones y liquidación cerrada.

## Prerrequisitos

- Spec 004, 010, 015 recomendado.

## Entregables

### Backend

- [ ] Campo `expo_push_token` en `Rider` (nullable).
- [ ] `PATCH /api/riders/me/push-token`.
- [ ] `NotificationService`:
  - [ ] Tras `assignRider` → push al rider.
  - [ ] Job 15 min antes de slot sin check-in → push.
  - [ ] No-show → push rider + email admin pool (si email configurado).
- [ ] Integración Expo Push API (HTTP) con API key en env.
- [ ] Email: invitación pool (link join) — SMTP o Supabase edge mínimo.
- [ ] Email opcional: liquidación cerrada a comercios.

### Mobile

- [ ] Solicitar permiso notificaciones; registrar token al login.
- [ ] Deep link a pedido asignado (opcional).

## Criterios de aceptación

1. Assign en backend → push recibido en dispositivo físico o Expo Go.
2. Sin token → assign no falla (degradación silenciosa + log).
3. Tests unitarios de `NotificationService` con cliente HTTP mock.

## Verificación

```bash
cd api && mvn -q test -Dtest='*Notification*'
# Manual: Expo push tool + pedido assign
```

## Fuera de alcance

- SMS.
- Notificaciones in-app rich (solo push/email).

## Commit sugerido

```text
feat(spec-016): push Expo y emails operativos de pool
```
