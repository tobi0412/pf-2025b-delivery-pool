# Geocoding y coordenadas

Reglas para pedidos y negocios **con dirección pero sin coordenadas**. Complementa `optimizador.md` y asignación por geocerca.

---

## 1. Regla general

Si existe **dirección textual** y faltan `latitude` / `longitude`:

1. El **backend** geocodifica en **fallback** (Geoapify u otro proveedor ya usado en web).
2. **Persiste** coords en el pedido (o negocio) antes de considerar el registro “listo para asignación”.
3. Reintento acotado si falla → pedido queda `PENDING` con flag `geocode_failed` y alerta al comercio.

**No** se asigna automáticamente un pedido sin coords resueltas.

---

## 2. Momentos de geocodificación

| Evento | Acción |
|--------|--------|
| `POST` crear pedido | Geocode async o sync según latencia aceptable; ideal **sync** si &lt; 2 s |
| Actualizar dirección | Re-geocode e invalidar cache |
| Crear / editar negocio | Igual para sede del local |

La web puede **previsualizar** en mapa, pero la fuente de verdad de coords es el backend tras persistir.

---

## 3. Asignación y geocerca del pool

- `assertCoordinatesInsidePoolGeofence` usa coords del **destino** y del **comercio**.
- Sin coords → pedido **excluido del batch** hasta resolver (no “FIFO degradado” sin geo en producción pool).

---

## 4. Mapa web

- Mostrar pin con coords persistidas.
- Si solo hay dirección y geocode en curso → estado “ubicación pendiente”.

---

## 5. Observabilidad

- Log: `order_id`, proveedor, éxito/fallo, coords resultantes.
- Métrica: `geocode_failures_total` por pool.

---

## 6. Referencias

- `optimizador.md` §4.1 — señal proximidad requiere geo.
- `pool-operativa.md` — filtros duros.
