#!/bin/bash

# Script para restaurar datos después de reiniciar el backend
# Uso: ./restore-data.sh

API_URL="http://localhost:8080"

echo "=== Restaurando datos en $API_URL ==="
echo ""
echo "Esperando a que el backend esté disponible..."
sleep 2

# 1. Crear Business
echo "1. Creando business..."
curl -X POST "$API_URL/api/businesses" \
  -H 'Content-Type: application/json' \
  -d '{
    "name": "la buenos aires de paco",
    "address": "Altolaguirre 2210, Villa Urquiza, C1431 Buenos Aires, Argentina",
    "email": "contacto@labuenosairesdepaco.com",
    "phone": "+54 11 1234-5678"
  }'
echo ""
echo ""

# Esperar un momento
sleep 1

# 2. Crear Riders
echo "2. Creando riders..."

echo "  - Rider 1: jc b"
curl -X POST "$API_URL/api/riders" \
  -H 'Content-Type: application/json' \
  -d '{
    "first_name": "jc",
    "surname": "b",
    "email": "jboullosagutierrez@itba.edu.ar",
    "phone": "1151218041",
    "identification": "2345643234",
    "type": "BIKE",
    "license_plate": "a",
    "available": true,
    "active": true,
    "latitude": -34.5808479,
    "longitude": -58.495077917
  }'
echo ""

sleep 1

echo "  - Rider 2: pepe pepe"
curl -X POST "$API_URL/api/riders" \
  -H 'Content-Type: application/json' \
  -d '{
    "first_name": "pepe",
    "surname": "pepe",
    "email": "jboullosagutierrez@itba.edu.ar",
    "phone": "1151218041",
    "identification": "2345643234",
    "type": "MOTORCYCLE",
    "license_plate": "a",
    "available": true,
    "active": true,
    "latitude": -34.5810355,
    "longitude": -58.49227861567
  }'
echo ""

sleep 1

# 3. Crear Orders
echo "3. Creando pedidos..."

echo "  - Pedido 1"
curl -X POST "$API_URL/api/orders" \
  -H 'Content-Type: application/json' \
  -d '{
    "description": "pedido 1",
    "destinationAddress": "Nueva York 2264, Agronomía, C1419 HTH Buenos Aires, Argentina",
    "businessId": 1,
    "amount": 10.00,
    "notes": "nta",
    "clientPhone": "+54 9 11 1234-5678",
    "estimatedReadyTime": "2025-11-16T00:42:00",
    "paymentMethod": "EFECTIVO"
  }'
echo ""

sleep 1

echo "  - Pedido 2"
curl -X POST "$API_URL/api/orders" \
  -H 'Content-Type: application/json' \
  -d '{
    "description": "pedido 2",
    "destinationAddress": "Burela 1800, Villa Urquiza, C1431 DOD Buenos Aires, Argentina",
    "businessId": 1,
    "amount": 100.00,
    "notes": "",
    "clientPhone": "+54 9 11 1234-5678",
    "estimatedReadyTime": "2025-11-16T00:51:00",
    "paymentMethod": "EFECTIVO"
  }'
echo ""

sleep 1

echo "  - Pedido 3"
curl -X POST "$API_URL/api/orders" \
  -H 'Content-Type: application/json' \
  -d '{
    "description": "pedidod",
    "destinationAddress": "Burela 1500, Villa Urquiza, C1431 DOD Buenos Aires, Argentina",
    "businessId": 1,
    "amount": 10.00,
    "notes": "pedido",
    "clientPhone": "+54 9 11 1234-5678",
    "estimatedReadyTime": "2025-11-16T00:51:00",
    "paymentMethod": "TRANSFERENCIA"
  }'
echo ""

sleep 1

echo ""
echo "=== Restauración completada ==="
echo ""
echo "Si quieres asignar el pedido 1 al rider 2 (como estaba antes), ejecuta:"
echo "curl -X POST \"$API_URL/api/orders/1/assign/2\""
