# Spec 014 — Términos al join y eventos de cumplimiento

**Estado:** pendiente  
**Docs:** [`honorario.md`](../documentacion/honorario.md) §5.12, [`gobierno-pool.md`](../documentacion/gobierno-pool.md)

## Objetivo

Al unirse al pool, rider/comercio aceptan reglamento versionado; registrar faltas (no-show, etc.) para escalamiento admin.

## Prerrequisitos

- Spec 003, 004.

## Entregables

### Backend

- [ ] `pool_terms_version` (string) + texto markdown o URL en config pool.
- [ ] Campos: `pool_membership_terms_accepted_at`, `terms_version` en membership rider/business.
- [ ] Join endpoints exigen `terms_version` aceptada = actual.
- [ ] Entidad `RiderComplianceEvent`: rider_id, code, at, metadata JSON.
- [ ] Crear evento en no-show, late cancel, reassign abandoned (según config).
- [ ] Escalamiento documentado: 1.ª aviso, 2.ª penalización (012), 3.ª suspensión `active=false` (manual admin).

### Web / Mobile

- [ ] Pantalla términos antes de confirmar join.
- [ ] Checkbox obligatorio.

## Criterios de aceptación

1. Join sin aceptar términos → 400.
2. No-show genera `RiderComplianceEvent` consultable por admin.
3. Join existente sin términos no rompe (migración: grandfather o forzar en próximo login).

## Verificación

```bash
cd api && mvn -q test -Dtest='*Join*','*Compliance*'
```

## Commit sugerido

```text
feat(spec-014): términos de pool y eventos de cumplimiento
```
