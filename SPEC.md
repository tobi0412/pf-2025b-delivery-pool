# DeliveryPool — Project Specification

> **Purpose:** This document is the **source of truth** for implementing and extending DeliveryPool.  
> It is designed to be consumed directly by a coding agent such as Cursor, Windsurf or any LLM coding partner, and also by developers working on the repository.
>
> **Important:** This specification reflects the **target architecture chosen for the academic MVP**, not the original full-AWS architecture from the written report.

---

## 1. Project Overview

**DeliveryPool** is a cooperative delivery optimization platform for small and medium businesses.

The system allows multiple businesses to share a pool of riders, improving delivery efficiency, reducing idle rider time, and adding traceability to cash handling.

### 1.1 Main Goal

Build an academic MVP that demonstrates:

- shared delivery pools;
- order creation and tracking;
- rider assignment;
- rider mobile workflow;
- realtime operational updates;
- future-ready antifraud logic for cash payments;
- reproducible infrastructure using Terraform.

### 1.2 Users

The system is used by:

- **Business users**: create and monitor delivery orders.
- **Riders**: accept, transport and complete deliveries from the mobile app.
- **Pool administrators**: manage pools, riders, businesses and operational rules.

The system is **not** a marketplace for end customers. Customers do not use the app directly.

---

## 2. Architecture Decision

### 2.1 Selected Architecture

The MVP uses a **hybrid architecture**:

- **AWS** for containerized compute.
- **Supabase** for managed backend services.
- **Terraform** for Infrastructure as Code.

### 2.2 Target Architecture Summary

- Backend API runs as a Docker container on **AWS ECS Fargate**.
- Docker image is stored in **AWS ECR**.
- Backend is exposed through an **Application Load Balancer**.
- PostgreSQL database is managed by **Supabase**.
- Authentication is managed by **Supabase Auth**.
- Realtime updates are handled by **Supabase Realtime**.
- Web and mobile clients consume the backend API for critical operations.
- Web and mobile clients subscribe to Supabase Realtime for live updates.
- Infrastructure is defined under `infra/` using Terraform.

### 2.3 Rationale

This is an academic MVP, not a fully production-operated system.

A full AWS architecture with RDS, Cognito, ElastiCache, multi-AZ networking, private subnets and NAT gateways would be technically valid, but unnecessarily complex for the current project goals.

Supabase is used because it provides:

- managed PostgreSQL;
- authentication;
- realtime subscriptions;
- simpler operational setup;
- faster MVP delivery;
- less infrastructure overhead.

AWS is still used to demonstrate:

- containerization;
- cloud deployment;
- externalized configuration;
- Infrastructure as Code;
- separation between compute and managed services.

### 2.4 Architectural Constraints

The backend remains the **source of truth for business logic**.

Supabase is used for:

- persistence;
- authentication;
- realtime propagation;
- optional storage in the future.

Supabase must **not** be used to replace the core backend logic.

The backend must continue to own:

- order lifecycle;
- rider assignment;
- state transition validation;
- pool rules;
- cash handling rules;
- antifraud rules;
- liquidation logic.

---

## 3. High-Level Architecture

```text
Web App / Mobile App
        |
        | REST API for commands
        v
AWS ALB -> Backend API (Spring Boot Docker on ECS)
        |
        | SQL / JWT validation
        v
Supabase PostgreSQL + Auth + Realtime

Web App / Mobile App also subscribe to Supabase Realtime for live updates.
```

---

## 4. Tech Stack

### 4.1 Backend

- Java 21
- Spring Boot 3.x
- Spring Web
- Spring Data JPA
- Spring Security
- PostgreSQL driver
- Maven
- Docker

### 4.2 Web

- Next.js
- React
- TypeScript
- Tailwind CSS
- Leaflet / React Leaflet
- Supabase JS client
- Geoapify for geocoding/routing where needed

### 4.3 Mobile

- React Native
- Expo
- TypeScript
- AsyncStorage
- Expo Location
- Supabase JS client
- react-native-maps

### 4.4 Managed Services

- Supabase PostgreSQL
- Supabase Auth
- Supabase Realtime

### 4.5 Infrastructure

- AWS ECS Fargate
- AWS ECR
- AWS Application Load Balancer
- AWS Security Groups
- AWS IAM
- Terraform

---

## 5. Repository Structure

The repository should follow this structure:

```text
deliverypool/
├── api/                  # Spring Boot backend
│   ├── Dockerfile
│   ├── pom.xml
│   └── src/
├── web/                  # Next.js web dashboard
├── mobile/               # React Native / Expo rider app
├── infra/                # Terraform infrastructure
│   ├── main.tf
│   ├── providers.tf
│   ├── variables.tf
│   ├── outputs.tf
│   ├── networking.tf
│   ├── ecr.tf
│   ├── ecs.tf
│   ├── alb.tf
│   ├── iam.tf
│   ├── security_groups.tf
│   └── supabase.tf
├── SPEC.md
├── TASK.md
├── README.md
└── .env.example
```

### 5.1 Important Repository Rule

`SPEC.md` describes the target behavior and architecture.

`TASK.md` should describe the concrete work plan for coding agents: what to implement, in what order, and which files are likely to change.

---

## 6. Current Implementation Context

The current repository already includes:

### 6.1 Backend

- Spring Boot backend.
- REST endpoints for orders, riders and businesses.
- PostgreSQL persistence through JPA.
- WebSocket/STOMP implementation.
- Permissive security configuration.
- Some incomplete service/controller stubs.

### 6.2 Web

- Next.js dashboard.
- Order creation.
- Order list by business.
- Rider list.
- Map-related functionality.
- Current realtime flow based on WebSocket/STOMP.

### 6.3 Mobile

- React Native + Expo app.
- Rider selection.
- Order acceptance and delivery flow.
- Location tracking.
- Current realtime flow based on WebSocket/STOMP.

### 6.4 Known Existing Stubs / Partial Areas

- `AuthService` is incomplete.
- `PaymentService` is incomplete.
- `PoolController` is incomplete or empty.
- Security is not enforced yet.
- WebSocket/STOMP exists but should be migrated away from as the primary realtime strategy.
- Some UI/map code may contain prototype or hardcoded data.

---

## 7. Domain Model

### 7.1 Business

Represents a business participating in DeliveryPool.

Suggested fields:

```text
id
name
address
latitude
longitude
active
pool_id
created_at
updated_at
```

### 7.2 Rider

Represents a delivery rider.

Suggested fields:

```text
id
name
phone
on_shift
active
current_latitude
current_longitude
current_cash_amount
cash_limit
pool_id
created_at
updated_at
```

### 7.3 Order

Represents a delivery order created by a business.

Suggested fields:

```text
id
business_id
rider_id
status
customer_address
customer_latitude
customer_longitude
payment_method
cash_amount
notes
created_at
assigned_at
picked_up_at
delivered_at
cancelled_at
updated_at
```

### 7.4 Pool

Represents a cooperative group of businesses and riders.

Suggested fields:

```text
id
name
admin_business_id
cash_limit_default
operation_radius_meters
active
created_at
updated_at
```

### 7.5 Payment / Cash Movement

Represents cash events and settlements.

Suggested fields:

```text
id
rider_id
business_id
order_id
type
amount
status
created_at
confirmed_at
```

Possible types:

```text
CASH_COLLECTED
CASH_SETTLED
CASH_ADJUSTMENT
LIQUIDATION_COMPENSATION
```

### 7.6 Liquidation

Represents a period closing between businesses and riders.

Suggested fields:

```text
id
pool_id
period_start
period_end
status
created_at
closed_at
```

---

## 8. Order Lifecycle

### 8.1 Order States

```text
PENDING -> ASSIGNED -> IN_TRAVEL -> DELIVERED
                      \-> CANCELLED
```

### 8.2 State Definitions

| State | Meaning |
|---|---|
| `PENDING` | Order was created but has not been assigned to a rider. |
| `ASSIGNED` | Order has been assigned to a rider. |
| `IN_TRAVEL` | Rider started the delivery route. |
| `DELIVERED` | Order was delivered successfully. |
| `CANCELLED` | Order was cancelled before completion. |

### 8.3 Allowed Transitions

| From | To |
|---|---|
| `PENDING` | `ASSIGNED` |
| `PENDING` | `CANCELLED` |
| `ASSIGNED` | `IN_TRAVEL` |
| `ASSIGNED` | `CANCELLED` |
| `IN_TRAVEL` | `DELIVERED` |

Invalid transitions must be rejected by the backend.

### 8.4 Backend Requirement

The backend must validate all state transitions. Clients must not be trusted to mutate order state directly in Supabase.

---

## 9. Core Business Rules

### 9.1 Order Creation

When a business creates an order:

1. The backend validates that the business exists and is active.
2. The backend validates the order data.
3. The order is stored in Supabase PostgreSQL with status `PENDING`.
4. Supabase Realtime emits the database change to subscribed clients.

### 9.2 Rider Assignment

A rider can be assigned only if:

- the order exists;
- the order status is `PENDING`;
- the rider exists;
- the rider is active;
- the rider has an active check-in in the current shift slot (`on_shift`);
- the rider belongs to the same pool as the business, once pools are implemented;
- the rider does not violate cash limit rules, once cash rules are implemented.

### 9.3 Rider shift eligibility

A rider can only receive orders when:

```text
active == true
on_shift == true
```

(`on_shift` is computed from an active shift reservation with check-in and no check-out in the current slot.)

### 9.4 Assignment Algorithm

For the MVP, the assignment algorithm may be simple.

Minimum acceptable approach:

1. Get pending orders.
2. Get riders on shift (`GET /api/riders/on-shift`).
3. Filter riders by active status.
4. Filter by same pool once pools exist.
5. Score riders by distance to pickup/delivery.
6. Select the best candidate.
7. Assign through backend API.

The scoring can initially live in the backend or remain temporarily in the web app if that is already implemented, but the target architecture should move assignment decisions into the backend.

### 9.5 Cash Handling

Cash logic should be implemented incrementally.

The target behavior:

1. Orders may be paid in cash or by digital means.
2. Digital payments are recorded but not processed by DeliveryPool.
3. Cash payments increase the rider's current cash amount.
4. Each rider has a maximum cash limit.
5. If a rider reaches the cash limit, the backend must prevent assigning new cash orders.
6. The rider must settle cash at a designated business.
7. Failed settlement may block the rider.

### 9.6 Antifraud

Antifraud logic is not expected to be fully production-grade.

Minimum academic MVP:

- track cash collected;
- track cash settled;
- detect when rider exceeds cash limit;
- block or mark rider when settlement is missing;
- expose enough data for admin review.

---

## 10. Backend API Contract

The backend API is the command layer of the system. Critical writes must go through this API.

### 10.1 Orders

Current / expected endpoints:

```http
GET /api/orders
GET /api/orders/pending
GET /api/orders/{id}
POST /api/orders
PATCH /api/orders/{id}/status
POST /api/orders/{id}/assign/{riderId}
```

#### `GET /api/orders`

Optional query parameters:

```text
status
businessId
riderId
```

#### `POST /api/orders`

Creates a new order.

Minimum request body:

```json
{
  "businessId": 1,
  "customerAddress": "Av. Example 123",
  "customerLatitude": -34.0,
  "customerLongitude": -58.0,
  "paymentMethod": "CASH",
  "cashAmount": 12000,
  "notes": "Ring bell"
}
```

Expected behavior:

- validates business;
- creates order with `PENDING`;
- persists to Supabase PostgreSQL.

#### `POST /api/orders/{id}/assign/{riderId}`

Assigns an order to a rider.

Expected behavior:

- validates order exists;
- validates rider exists;
- validates order is `PENDING`;
- validates rider is active and on shift;
- updates order to `ASSIGNED`;
- sets `riderId`;
- sets `assignedAt`.

#### `PATCH /api/orders/{id}/status`

Updates order status.

Minimum request body:

```json
{
  "status": "IN_TRAVEL"
}
```

Expected behavior:

- validates allowed transition;
- updates timestamp according to status;
- persists change.

### 10.2 Riders

Expected endpoints:

```http
GET /api/riders
GET /api/riders/on-shift
GET /api/riders/{id}
POST /api/riders
PUT /api/riders/{id}
PATCH /api/riders/{id}/location
```

#### `PATCH /api/riders/{id}/location`

Minimum request body:

```json
{
  "latitude": -34.0,
  "longitude": -58.0
}
```

(`on_shift` is read-only, computed from shift check-in state.)

### 10.3 Businesses

Expected endpoints:

```http
GET /api/businesses
GET /api/businesses/{id}
POST /api/businesses
PUT /api/businesses/{id}
```

### 10.4 Pools

Target endpoints:

```http
GET /api/pools
GET /api/pools/{id}
POST /api/pools
PUT /api/pools/{id}
POST /api/pools/{id}/businesses/{businessId}
POST /api/pools/{id}/riders/{riderId}
DELETE /api/pools/{id}/businesses/{businessId}
DELETE /api/pools/{id}/riders/{riderId}
```

### 10.5 Payments / Cash

Target endpoints:

```http
GET /api/payments
POST /api/payments/cash-collected
POST /api/payments/cash-settlement
GET /api/riders/{id}/cash-balance
```

### 10.6 Health

Required endpoint:

```http
GET /health
```

or, if the current root endpoint already exists:

```http
GET /
```

Recommended response:

```json
{
  "status": "running",
  "service": "DeliveryPool API",
  "environment": "development"
}
```

---

## 11. Realtime Strategy

### 11.1 Selected Realtime Approach

The MVP uses **Supabase Realtime** as the primary realtime mechanism.

Supabase Realtime should be used for:

- order created;
- order assigned;
- order status changed;
- rider shift status changed;
- rider location changed;
- future pool membership changes.

### 11.2 Rationale

Supabase Realtime is selected because:

- the system already uses Supabase PostgreSQL;
- realtime can be driven by persisted database changes;
- it reduces backend infrastructure complexity;
- it avoids maintaining custom WebSocket infrastructure;
- it is sufficient for an academic MVP;
- it keeps realtime state aligned with the database.

### 11.3 Backend Responsibility

The backend must:

- validate business rules;
- write changes to Supabase PostgreSQL;
- allow Supabase Realtime to notify subscribed clients.

The backend must not:

- rely on clients to write critical domain state directly;
- move assignment logic into the frontend;
- move business logic into database triggers unless explicitly documented.

### 11.4 Client Responsibility

Web and mobile clients may subscribe to Supabase Realtime channels.

Allowed subscriptions:

- `orders`;
- `riders`;
- `businesses`;
- `pools` once implemented;
- `payments` once implemented, if needed.

### 11.5 Legacy WebSocket/STOMP

The current WebSocket/STOMP implementation is considered **legacy**.

Current legacy components:

- endpoint `/ws`;
- topic `/topic/pedidos`;
- STOMP clients in web/mobile.

Migration options:

1. Keep WebSocket temporarily while Supabase Realtime is integrated.
2. Remove WebSocket after all clients use Supabase Realtime.
3. Keep WebSocket only for specific backend-originated events if strictly necessary.

Target decision:

- New features should not depend on STOMP WebSocket.
- Supabase Realtime is the preferred realtime mechanism.
- Do not maintain two realtime systems long-term.

### 11.6 Migration Requirements

When migrating to Supabase Realtime:

1. Add Supabase client configuration to web and mobile.
2. Subscribe to changes on `orders`.
3. Replace STOMP order subscriptions.
4. Subscribe to `riders` for location and pool updates.
5. Remove or isolate legacy WebSocket client code.
6. Keep backend state changes unchanged.
7. Verify web and mobile update automatically after DB changes.

---

## 12. Persistence Strategy

### 12.1 Current State

The project may currently run with local PostgreSQL through Docker Compose.

### 12.2 Target State

Supabase PostgreSQL is the target database for the MVP.

### 12.3 Migration Strategy

The backend should be able to run against:

- local PostgreSQL for development/testing;
- Supabase PostgreSQL for shared/staging deployment.

This means DB configuration must be environment-driven.

Required environment variables:

```bash
SPRING_DATASOURCE_URL=
SPRING_DATASOURCE_USERNAME=
SPRING_DATASOURCE_PASSWORD=
SPRING_JPA_HIBERNATE_DDL_AUTO=
```

### 12.4 Schema Management

For the MVP, schema management may use one of these approaches:

1. Spring JPA `ddl-auto=update` for development only.
2. SQL migration scripts.
3. Flyway or Liquibase if time allows.

Production-like deployments should avoid `ddl-auto=create`.

Recommended target:

```text
development: ddl-auto=update
local reset: ddl-auto=create or migrations
shared/staging: migrations or controlled update
```

---

## 13. Authentication and Authorization

### 13.1 Current State

Security is currently permissive.

Typical current state:

```text
anyRequest().permitAll()
```

This is acceptable only during early development.

### 13.2 Target State

Authentication is handled by Supabase Auth.

The backend validates Supabase JWTs.

### 13.3 Roles

Minimum roles:

```text
ADMIN
BUSINESS
RIDER
```

### 13.4 Role Responsibilities

| Role | Permissions |
|---|---|
| `ADMIN` | manage pools, businesses, riders, configuration and reports |
| `BUSINESS` | create orders, view own orders, manage business-specific data |
| `RIDER` | view assigned/pending orders, accept orders if allowed, update delivery status, update location |

### 13.5 Authorization Rules

Critical endpoints must be protected.

Examples:

- only a business can create orders for itself;
- only a rider can update its own location;
- only admin can create pools;
- only admin or pool owner can add riders/businesses to a pool;
- rider cannot assign orders to other riders;
- clients cannot bypass backend and mutate critical state directly in Supabase.

### 13.6 Supabase Row Level Security

RLS is recommended but not mandatory for the first academic MVP.

If clients subscribe directly through Supabase Realtime, RLS policies should eventually be configured so users only see data they are allowed to see.

Initial MVP may use broad realtime access if time is constrained, but this limitation must be documented.

---

## 14. Infrastructure — Terraform Requirement

### 14.1 Mandatory Rule

All deployable infrastructure must be defined using Terraform.

The project must include an `infra/` folder.

### 14.2 Required Infra Folder

```text
infra/
├── main.tf
├── providers.tf
├── variables.tf
├── outputs.tf
├── networking.tf
├── ecr.tf
├── ecs.tf
├── alb.tf
├── iam.tf
├── security_groups.tf
└── supabase.tf
```

### 14.3 Terraform Scope

Terraform must manage the AWS compute layer.

Minimum AWS resources:

- ECR repository;
- ECS cluster;
- ECS task definition;
- ECS service;
- ALB;
- target group;
- listener;
- security groups;
- IAM execution role;
- environment variables for the container.

### 14.4 Supabase Terraform Scope

Supabase full provisioning through Terraform is optional because Supabase provider support and project creation may vary.

Minimum requirement:

- Terraform must expose variables for Supabase integration.
- Terraform must pass Supabase-related environment variables to ECS.
- Manual Supabase project creation is allowed, but must be documented.

Required Supabase-related variables:

```hcl
variable "supabase_url" {}
variable "supabase_anon_key" {}
variable "supabase_service_role_key" {
  sensitive = true
}
variable "database_url" {
  sensitive = true
}
```

### 14.5 Backend Container Environment Variables

The ECS task definition must configure:

```text
SPRING_PROFILES_ACTIVE
SPRING_DATASOURCE_URL
SPRING_DATASOURCE_USERNAME
SPRING_DATASOURCE_PASSWORD
SUPABASE_URL
SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY
JWT_SECRET or SUPABASE_JWT_SECRET
CORS_ALLOWED_ORIGINS
```

### 14.6 Backend Deployment Contract

The backend must be:

- built as a Docker image;
- pushed to AWS ECR;
- deployed as an ECS Fargate service;
- reachable through the ALB URL;
- configured through environment variables.

### 14.7 Networking Scope

Keep networking simple for the MVP.

Allowed approaches:

1. Use default VPC for simplicity.
2. Create a minimal VPC if the team wants full reproducibility.

Do not overengineer networking.

Do not add:

- NAT Gateway unless strictly necessary;
- private subnets unless needed;
- multi-AZ production-grade topology unless required by the professor.

### 14.8 Terraform Acceptance Criteria

Infrastructure is valid when:

1. `terraform init` works.
2. `terraform plan` works.
3. `terraform apply` provisions AWS resources.
4. ECR repository exists.
5. ECS service runs the backend container.
6. ALB exposes the backend.
7. Backend can connect to Supabase.
8. Backend health endpoint responds publicly.

---

## 15. Web App Requirements

### 15.1 Purpose

The web app is the operational dashboard for businesses and administrators.

### 15.2 Current Responsibilities

- list businesses;
- create orders;
- list and filter orders;
- show riders;
- show map data;
- assign orders manually or automatically;
- receive realtime updates.

### 15.3 Target Requirements

The web app should:

- use backend REST API for critical operations;
- use Supabase Realtime for live updates;
- not write critical order state directly to Supabase;
- display current order status;
- display rider on-shift status;
- support business selection;
- support order creation;
- support assignment flow;
- show loading and error states.

### 15.4 Supabase Realtime Web Requirement

The web app should subscribe to:

```text
orders changes
riders changes
```

When a relevant event is received, the web app should update local state or refetch from backend.

---

## 16. Mobile App Requirements

### 16.1 Purpose

The mobile app is used by riders.

### 16.2 Current Responsibilities

- select rider;
- store rider session locally;
- check-in / check-out shift reservations;
- list pending orders;
- list assigned orders;
- accept orders;
- update order status;
- track location;
- show route/map.

### 16.3 Target Requirements

The mobile app should:

- use backend API for critical writes;
- use Supabase Realtime for order/rider updates;
- update rider location through backend;
- keep lightweight local session until Auth is implemented;
- later migrate to Supabase Auth.

### 16.4 Mobile Auth Transition

Temporary MVP flow:

```text
select rider -> store rider in AsyncStorage -> operate as that rider
```

Target flow:

```text
Supabase Auth login -> JWT -> backend verifies token -> rider identity resolved
```

---

## 17. Backend Implementation Requirements

### 17.1 Layering

Backend should keep clear separation:

```text
controller -> service -> repository -> database
```

### 17.2 Controllers

Controllers should be thin.

They should:

- validate input shape;
- delegate to services;
- return DTOs;
- not implement business logic.

### 17.3 Services

Services contain business logic.

Important services:

- `OrderService`
- `RiderService`
- `BusinessService`
- `PoolService`
- `PaymentService`
- `AuthService`

### 17.4 Repositories

Repositories should use Spring Data JPA.

### 17.5 DTOs

DTOs should be used for API request/response boundaries.

Avoid exposing entity internals directly when possible.

### 17.6 Validation

Use validation for incoming requests.

Examples:

- non-null business ID;
- valid coordinates;
- valid status transition;
- positive cash amount;
- active rider checks.

---

## 18. Implementation Phases

### Phase 0 — Documentation and Cleanup

Goal: align repo documentation with actual target architecture.

Steps:

1. Add this `SPEC.md`.
2. Add `TASK.md`.
3. Update `README.md`.
4. Document environment variables.
5. Document how to run local backend/web/mobile.

Acceptance criteria:

- repo has clear architecture docs;
- old full-AWS assumptions are not presented as the current target;
- current implementation status is documented.

### Phase 1 — Stabilize Existing Backend

Goal: ensure current backend works reliably before infra/auth changes.

Steps:

1. Verify actual endpoints in controllers.
2. Ensure `/api/orders` flow works.
3. Ensure rider assignment works.
4. Ensure status transitions are validated.
5. Add or improve health endpoint.
6. Replace `ddl-auto=create` for shared environments.
7. Add basic tests for order flow if missing.

Acceptance criteria:

- order creation works;
- order assignment works;
- order status update works;
- rider check-in works;
- health endpoint works.

### Phase 2 — Supabase PostgreSQL Integration

Goal: run backend against Supabase PostgreSQL.

Steps:

1. Create Supabase project manually if Terraform provider is not used.
2. Configure database connection env vars.
3. Update backend config to support Supabase DB.
4. Validate SSL connection if required.
5. Run schema creation/migration.
6. Test backend against Supabase.

Acceptance criteria:

- backend starts using Supabase PostgreSQL;
- orders persist in Supabase;
- riders persist in Supabase;
- businesses persist in Supabase.

### Phase 3 — Supabase Realtime Migration

Goal: replace WebSocket/STOMP as the main realtime mechanism.

Steps:

1. Add Supabase client to web app.
2. Add Supabase client to mobile app.
3. Subscribe web to `orders` and `riders`.
4. Subscribe mobile to `orders` and `riders`.
5. Keep backend writes unchanged.
6. Remove or isolate STOMP subscriptions.
7. Verify realtime updates after DB writes.

Acceptance criteria:

- web updates when an order is created;
- web updates when an order is assigned;
- mobile updates when an order is assigned;
- mobile updates when order status changes;
- STOMP is no longer required for the main flow.

### Phase 4 — Supabase Auth Integration

Goal: use Supabase Auth and JWT validation.

Steps:

1. Configure Supabase Auth.
2. Add frontend login flow if needed.
3. Add mobile login or temporary rider mapping.
4. Validate Supabase JWT in backend.
5. Add role mapping.
6. Protect critical endpoints.

Acceptance criteria:

- unauthenticated users cannot call protected endpoints;
- authenticated users can call allowed endpoints;
- role restrictions are enforced for core flows.

### Phase 5 — Terraform AWS Backend Deployment

Goal: deploy backend container to AWS using Terraform.

Steps:

1. Add `infra/` folder.
2. Define AWS provider.
3. Create ECR repo.
4. Create ECS cluster.
5. Create task definition.
6. Create ECS service.
7. Create ALB, target group and listener.
8. Configure security groups.
9. Pass Supabase env vars to ECS.
10. Expose backend health endpoint.

Acceptance criteria:

- `terraform apply` provisions AWS resources;
- backend container runs on ECS;
- ALB URL reaches backend health endpoint;
- backend connects to Supabase.

### Phase 6 — Pool Implementation

Goal: implement real pool management.

Steps:

1. Implement `Pool` entity.
2. Implement `PoolController`.
3. Implement `PoolService`.
4. Associate businesses with pools.
5. Associate riders with pools.
6. Enforce same-pool assignment.

Acceptance criteria:

- pool can be created;
- businesses can join a pool;
- riders can join a pool;
- assignment only happens inside the same pool.

### Phase 7 — Cash Handling and Antifraud MVP

Goal: implement core cash tracking.

Steps:

1. Add cash fields to orders/riders if missing.
2. Implement `PaymentService`.
3. Record cash collected on delivery.
4. Track current rider cash amount.
5. Enforce cash limit.
6. Implement cash settlement.
7. Block or flag rider when required.

Acceptance criteria:

- cash order increases rider cash balance;
- rider cannot exceed cash limit;
- cash settlement reduces cash balance;
- missing settlement can flag rider.

### Phase 8 — Liquidations

Goal: generate pool-level settlement summaries.

Steps:

1. Define liquidation period.
2. Aggregate orders by business and rider.
3. Aggregate cash collected and settled.
4. Generate liquidation summary.
5. Expose read endpoints.

Acceptance criteria:

- admin can see period summary;
- business can see own costs/orders;
- rider cash movements are traceable.

### Phase 9 — Polish, Testing and Demo Readiness

Goal: prepare final academic demo.

Steps:

1. Add seed/demo data.
2. Add README demo flow.
3. Add screenshots or architecture diagram.
4. Add tests for critical flows.
5. Remove hardcoded map data or clearly mark it as demo-only.
6. Validate web/mobile/backend integration.

Acceptance criteria:

- project can be demonstrated end-to-end;
- README explains how to run;
- Terraform deployment is documented;
- known limitations are listed.

---

## 19. Testing Requirements

### 19.1 Backend Tests

Minimum recommended tests:

- create order with valid business;
- reject order with invalid business;
- assign pending order to on-shift rider;
- reject assignment to rider not on shift;
- reject invalid status transition;
- update rider location;
- enforce same-pool assignment once pools exist;
- enforce cash limit once payments exist.

### 19.2 Web Tests

Optional but recommended:

- order creation form;
- dashboard renders orders;
- realtime subscription handler updates state;
- error state when backend is unavailable.

### 19.3 Mobile Tests

Optional but recommended:

- rider selection;
- assigned order display;
- status transition buttons;
- location update flow;
- realtime update handling.

### 19.4 Infra Tests

At minimum, manually validate:

- `terraform fmt`;
- `terraform validate`;
- `terraform plan`;
- backend health through ALB;
- backend DB connection to Supabase.

---

## 20. Environment Variables

### 20.1 Backend

```bash
SPRING_PROFILES_ACTIVE=dev
SPRING_DATASOURCE_URL=
SPRING_DATASOURCE_USERNAME=
SPRING_DATASOURCE_PASSWORD=
SPRING_JPA_HIBERNATE_DDL_AUTO=update

SUPABASE_URL=
SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_JWT_SECRET=

CORS_ALLOWED_ORIGINS=
```

### 20.2 Web

```bash
NEXT_PUBLIC_API_URL=
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
NEXT_PUBLIC_GEOAPIFY_API_KEY=
```

### 20.3 Mobile

```bash
EXPO_PUBLIC_API_URL=
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_ANON_KEY=
EXPO_PUBLIC_GEOAPIFY_API_KEY=
```

### 20.4 Terraform

```bash
AWS_REGION=
APP_NAME=
ENVIRONMENT=
CONTAINER_IMAGE_TAG=
SUPABASE_URL=
SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
DATABASE_URL=
```

---

## 21. Local Development

### 21.1 Backend Local

Allowed local options:

1. Local PostgreSQL through Docker Compose.
2. Supabase PostgreSQL.

Recommended commands should be documented in README.

### 21.2 Web Local

Typical flow:

```bash
cd web
npm install
npm run dev
```

### 21.3 Mobile Local

Typical flow:

```bash
cd mobile
npm install
npx expo start
```

When testing on a physical device, `EXPO_PUBLIC_API_URL` must point to a reachable backend URL, not `localhost`.

---

## 22. Deployment Workflow

### 22.1 Backend Image Build

Expected flow:

```bash
cd api
docker build -t deliverypool-api .
```

### 22.2 Push to ECR

Expected flow:

```bash
aws ecr get-login-password --region <region> | docker login --username AWS --password-stdin <account>.dkr.ecr.<region>.amazonaws.com
docker tag deliverypool-api:latest <ecr-url>:latest
docker push <ecr-url>:latest
```

### 22.3 Terraform Apply

Expected flow:

```bash
cd infra
terraform init
terraform plan
terraform apply
```

### 22.4 Validation

After deploy:

```bash
curl http://<alb-url>/health
```

or:

```bash
curl http://<alb-url>/
```

depending on final health endpoint.

---

## 23. Known Issues and Risks

### 23.1 Known Issues

- Current README may not match actual implementation.
- Current backend endpoints may use English names while older docs use Spanish names.
- Current WebSocket/STOMP code is legacy under the new architecture.
- Some map screens may use hardcoded data.
- Security is permissive.
- Pool and payment logic are incomplete.

### 23.2 Risks

| Risk | Mitigation |
|---|---|
| Supabase dependency | Keep backend logic independent from Supabase-specific business rules. |
| Realtime migration complexity | Migrate incrementally and keep REST API as source of commands. |
| Auth complexity | Start with JWT validation, then add role-level protection. |
| Terraform overengineering | Keep infra minimal: ECS + ECR + ALB + env vars. |
| Time constraints | Prioritize flows needed for final demo. |

---

## 24. Out of Scope

The following are out of scope for the MVP:

- end-customer marketplace;
- MercadoPago or real payment processing;
- full microservices architecture;
- full multi-AZ production architecture;
- advanced observability stack;
- Kubernetes;
- complex route optimization algorithms;
- background job system unless strictly necessary.

---

## 25. Acceptance Criteria

The MVP is considered complete when:

1. A business can create an order.
2. A rider can be assigned to an order.
3. A rider can move the order through the delivery lifecycle.
4. Web app reflects order/rider changes in realtime through Supabase Realtime.
5. Mobile app reflects assigned orders and status changes.
6. Backend persists data in Supabase PostgreSQL.
7. Backend validates core business rules.
8. Backend runs as a Docker container.
9. Backend can be deployed to AWS ECS using Terraform.
10. Terraform files exist and are documented.
11. Supabase Auth integration is either implemented or clearly staged with documented limitations.
12. Legacy WebSocket/STOMP is not required for the main MVP flow.

---

## 26. Academic Success Criteria

For the final project defense, the system should demonstrate:

- clear architecture decision-making;
- separation of concerns;
- managed services used pragmatically;
- reproducible infrastructure;
- backend-owned business logic;
- working end-to-end delivery flow;
- realtime operational visibility;
- explicit limitations and future work.

Suggested defense statement:

> We chose a hybrid architecture because this is an academic MVP. AWS is used for containerized compute and infrastructure reproducibility, while Supabase provides managed PostgreSQL, Auth and Realtime. This reduces operational complexity while keeping the business logic in our Spring Boot backend, which remains the source of truth for assignments, state transitions and antifraud rules.

---

## 27. Instructions for Coding Agent

You are a senior full-stack engineer working on DeliveryPool.

Follow this specification strictly.

### 27.1 General Rules

1. Do not break existing API contracts unless explicitly instructed.
2. Verify backend controllers before changing frontend/mobile calls.
3. Keep business logic in the backend.
4. Use Supabase for DB/Auth/Realtime, not for assignment logic.
5. Prefer incremental changes over large rewrites.
6. Keep the system demo-ready at all times.
7. Document any deviation from this spec.

### 27.2 Backend Rules

1. Controllers must stay thin.
2. Services own business logic.
3. Repositories own persistence access.
4. Validate all state transitions.
5. Do not trust client-side state.
6. Do not allow direct critical writes from clients to Supabase.

### 27.3 Frontend/Mobile Rules

1. Use backend API for commands.
2. Use Supabase Realtime for subscriptions.
3. Do not mutate order status directly in Supabase.
4. Keep local state synchronized with backend responses and realtime events.
5. Handle loading and error states.

### 27.4 Infrastructure Rules

1. Create and maintain Terraform files under `infra/`.
2. Backend must be deployable to ECS.
3. Supabase values must be passed as environment variables.
4. Do not add unnecessary AWS services.
5. Keep deployment simple and reproducible.

---

## 28. Prompt for Coding Agent

> You are implementing DeliveryPool according to `SPEC.md`.
>
> The target architecture is:
>
> - Spring Boot backend deployed as a Docker container on AWS ECS.
> - Supabase PostgreSQL for persistence.
> - Supabase Auth for authentication.
> - Supabase Realtime for live updates.
> - Terraform under `infra/` for infrastructure.
>
> Rules:
>
> 1. Keep the backend as the source of truth for business logic.
> 2. Do not move assignment, payment, pool or antifraud logic to Supabase or frontend.
> 3. Use backend REST endpoints for critical writes.
> 4. Use Supabase Realtime only for subscriptions/live updates.
> 5. Add or update Terraform files for AWS compute deployment.
> 6. Implement incrementally and keep the current MVP working.
>
> Start by stabilizing existing backend flows, then integrate Supabase PostgreSQL, then migrate realtime to Supabase, then add Terraform deployment.

---

## 29. Recommended Next File: TASK.md

After this specification, create a `TASK.md` file containing:

- current repo state;
- implementation priorities;
- exact tasks by phase;
- files likely to change;
- commands to run;
- known pitfalls;
- prompts for Cursor.

`TASK.md` should be more operational than this file.
