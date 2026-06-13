-- Datos semilla MVP (después de que Hibernate crea el esquema con ddl-auto=create)
INSERT INTO admin_profiles (id, auth_user_id, email, name, payout_cbu, payout_alias, created_at, updated_at)
VALUES (1, 'demo-admin-sub', 'admin@test.com', 'Admin Pool Demo', '0070123456789012345678', 'admin.pool.demo', now(), now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO pools (id, name, admin_auth_user_id, cash_limit_default, operation_radius_meters, center_latitude, center_longitude, active, created_at, updated_at)
VALUES (1, 'Pool CABA Demo', 'demo-admin-sub', 500000.00, 50000, -34.6037, -58.3816, true, now(), now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO businesses (id, name, email, phone, address, active, latitude, longitude, pool_id, auth_user_id)
VALUES
(1, 'Pizzería Norte', 'norte@test.com', '111111', 'Altolaguirre 2210, Villa Urquiza, C1431 Buenos Aires, Argentina', true, -34.575, -58.485, 1, NULL),
(2, 'Sushi Belgrano', 'sushi@test.com', '222222', 'Juramento 3456, Belgrano, C1428 Buenos Aires, Argentina', true, -34.56, -58.46, 1, NULL),
(3, 'Café Colegiales', 'cafe@test.com', '333333', 'Conde 1800, Colegiales, C1426 Buenos Aires, Argentina', true, -34.57, -58.45, 1, NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO riders (id, first_name, surname, email, phone, identification, type, license_plate, active, latitude, longitude, pool_id, current_cash_amount, cash_limit, cash_settlement_blocked)
VALUES
(1, 'Juan', 'Pérez', 'juan@test.com', '444444', '301', 'BIKE', 'ABC123', true, -34.58, -58.48, 1, 0.00, 500000.00, false),
(2, 'María', 'González', 'maria@test.com', '555555', '302', 'MOTORCYCLE', 'DEF456', true, -34.59, -58.47, 1, 100.00, 500000.00, false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO orders (id, description, destination_address, destination_latitude, destination_longitude, status, business_id, rider_id, amount, creation_date, assigned_date, delivered_date, notes, client_phone, estimated_ready_time, payment_method, picked_up_date, cancelled_date)
VALUES
(1, 'Pizza demo', 'Av. Corrientes 1000, CABA', NULL, NULL, 'PENDING', 1, NULL, 1500.00, now(), NULL, NULL, '', '111', NULL, 'CASH', NULL, NULL)
ON CONFLICT (id) DO NOTHING;

SELECT setval(pg_get_serial_sequence('pools', 'id'), COALESCE((SELECT MAX(id) FROM pools), 1));
SELECT setval(pg_get_serial_sequence('admin_profiles', 'id'), COALESCE((SELECT MAX(id) FROM admin_profiles), 1));
SELECT setval(pg_get_serial_sequence('businesses', 'id'), COALESCE((SELECT MAX(id) FROM businesses), 1));
SELECT setval(pg_get_serial_sequence('riders', 'id'), COALESCE((SELECT MAX(id) FROM riders), 1));
SELECT setval(pg_get_serial_sequence('orders', 'id'), COALESCE((SELECT MAX(id) FROM orders), 1));
