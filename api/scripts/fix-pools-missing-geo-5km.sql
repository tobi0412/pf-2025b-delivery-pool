-- Pools sin área geográfica completa: completar centro y radio 5 km.
-- Ejecutar en Supabase (SQL Editor) o: psql "$DATABASE_URL" -f fix-pools-missing-geo-5km.sql
--
-- Alcance del paso 3 (radio 5 km):
--   Solo actualiza filas con operation_radius_meters NULL o <= 0 (sin tope efectivo en BD).
--   NO modifica pools que ya tienen un radio positivo (p. ej. 50000 si lo definieron al crear la pool).
--
-- Cómo se define el radio en la app (PoolService.createPool + entidad Pool):
--   - Si en el DTO mandás operation_radius_meters, se guarda ese valor.
--   - Si venía null y el pool se persiste vía JPA, @PrePersist en Pool pone por defecto 50_000 m (50 km).
--   Filas con NULL/0 suelen ser datos viejos, INSERT manual o migraciones sin ese campo.
--
-- Orden:
-- 1) Centro desde el comercio administrador del pool (si tiene coordenadas).
-- 2) Centro por defecto CABA (Obelisco) si sigue faltando.
-- 3) Radio operativo 5000 m (5 km) solo donde no había radio válido (NULL o <= 0).

UPDATE pools p
SET
    center_latitude = b.latitude,
    center_longitude = b.longitude
FROM businesses b
WHERE p.admin_business_id = b.id
  AND b.latitude IS NOT NULL
  AND b.longitude IS NOT NULL
  AND (p.center_latitude IS NULL OR p.center_longitude IS NULL);

UPDATE pools
SET
    center_latitude = -34.6037,
    center_longitude = -58.3816
WHERE center_latitude IS NULL OR center_longitude IS NULL;

UPDATE pools
SET operation_radius_meters = 5000
WHERE operation_radius_meters IS NULL OR operation_radius_meters <= 0;
