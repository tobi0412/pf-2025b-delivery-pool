# DeliveryPool — TASK.md

> Operational execution plan for coding agents (Cursor/LLMs).
> This file complements SPEC.md and defines WHAT to build, in WHAT order, and WHERE.

---

## 1. Current Repo State (Assumed)

Backend:
- Spring Boot running
- Basic CRUD for orders, riders, businesses
- WebSocket STOMP implemented
- No auth enforced

Web:
- Next.js dashboard working
- Uses WebSocket
- Some hardcoded data

Mobile:
- Expo app working
- Rider flow implemented
- Uses WebSocket

Infra:
- Not implemented (no Terraform yet)

---

## 2. Global Rules (CRITICAL)

DO:
- Keep backend as source of truth
- Use Supabase ONLY for DB/Auth/Realtime
- Use backend API for ALL writes
- Keep endpoints stable

DO NOT:
- Move logic to frontend
- Replace backend with Supabase
- Use Supabase Realtime for writes
- Break existing flows

---

## 3. Execution Plan

---

## PHASE 1 — Backend Stabilization

### Goal
Ensure backend is reliable before integrations

### Tasks

1. Verify controllers:
   - OrderController
   - RiderController
   - BusinessController

2. Fix endpoints if inconsistent

3. Validate:
   - Order creation
   - Assignment
   - Status transitions

4. Add basic validations:
   - Rider must be active
   - Rider must be available
   - Order must be PENDING for assignment

5. Add health endpoint:
   - GET /health

---

## PHASE 2 — Supabase DB Integration

### Goal
Replace local DB with Supabase PostgreSQL

### Tasks

1. Create Supabase project (manual)

2. Update backend config:
   - SPRING_DATASOURCE_URL
   - username/password

3. Test:
   - create order
   - fetch order
   - assign order

4. Ensure no local DB dependency

---

## PHASE 3 — Realtime Migration (IMPORTANT)

### Goal
Replace WebSocket with Supabase Realtime

### Tasks

WEB:

1. Install Supabase client
2. Configure env:
   - NEXT_PUBLIC_SUPABASE_URL
   - NEXT_PUBLIC_SUPABASE_ANON_KEY

3. Subscribe to:
   - orders table
   - riders table

4. Replace STOMP subscriptions

MOBILE:

1. Install Supabase client
2. Subscribe to:
   - orders
   - riders

3. Replace WebSocket logic

BACKEND:

- NO changes required for realtime
- Only ensure DB writes are correct

---

## PHASE 4 — Auth Integration

### Goal
Use Supabase Auth

### Tasks

1. Enable Supabase Auth
2. Add JWT validation in backend
3. Protect endpoints:
   - Orders
   - Riders
4. Map roles:
   - ADMIN
   - BUSINESS
   - RIDER

---

## PHASE 5 — Terraform Infra

### Goal
Deploy backend to AWS ECS

### Tasks

Create infra/ folder:

- providers.tf
- main.tf
- ecs.tf
- ecr.tf
- alb.tf

Steps:

1. Create ECR repo
2. Create ECS cluster
3. Create task definition
4. Create service
5. Create ALB
6. Add security groups

7. Add env vars:
   - DB (Supabase)
   - Supabase keys

---

## PHASE 6 — Pools

### Goal
Implement cooperative logic

### Tasks

1. Create Pool entity
2. Create PoolService
3. Create PoolController
4. Link:
   - business → pool
   - rider → pool

5. Enforce:
   - assignment only within pool

6. **Auto-asignación en backend** (ver `documentacion/optimizador.md` §6):
   - Servicio que intente emparejar cuando en un pool hay **≥1 rider libre** (`available`, `active`, reglas cash/radio) **y** **≥1 pedido** `PENDING` del mismo pool.
   - Disparadores sugeridos: creación de pedido, rider marca disponible, pedido entregado/cancelado (libera capacidad); scheduler de respaldo por pool.
   - Integrar con pre-filtro/ranking antes del route planner cuando escale la cola.
   - La web no debe ser la única fuente de la decisión; puede quedar botón “reintentar” o solo lectura.

---

## PHASE 7 — Payments (Cash)

### Goal
Track cash

### Tasks

1. Add cash fields to Rider
2. Add PaymentService
3. On delivery:
   - increase rider cash

4. Add cash limit validation

5. Add settlement endpoint

---

## PHASE 8 — Demo Ready

### Tasks

1. Seed data:
   - businesses
   - riders
   - orders

2. Clean UI:
   - remove hardcoded data

3. Ensure flows:
   - create order
   - assign
   - deliver
   - realtime updates

---

## 4. Files Likely to Change

Backend:
- OrderService
- RiderService
- Controllers
- SecurityConfig
- application.yml

Web:
- map/page.tsx
- order components
- realtime hooks

Mobile:
- HomeScreen
- MapScreen
- Realtime logic

Infra:
- infra/*.tf (all new)

---

## 5. Commands

Backend:
```
mvn spring-boot:run
```

Web:
```
npm run dev
```

Mobile:
```
npx expo start
```

Terraform:
```
terraform init
terraform plan
terraform apply
```

---

## 6. Common Mistakes

- ❌ Writing directly to Supabase from frontend
- ❌ Keeping both WebSocket + Supabase realtime forever
- ❌ Breaking backend endpoints
- ❌ Overengineering Terraform
- ❌ Adding unnecessary AWS services

---

## 7. Definition of Done

- Orders flow works end-to-end
- Realtime via Supabase works
- Backend deployed in AWS
- Terraform runs successfully
- Mobile + Web integrated
