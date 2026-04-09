# Tiffin Service System Master Plan

## 1. Product Scope

### 1.1 Goal
Build a single-vendor tiffin ordering system with:
- User web app
- Admin web dashboard
- React frontend
- Node.js backend
- Supabase PostgreSQL + Supabase Auth (phone OTP)
- Razorpay prepaid payments
- Glassmorphism dashboard-first UI

### 1.2 Finalized Requirements
- Single vendor, delivery only.
- Login with phone OTP (Supabase Auth).
- Plans: `starter`, `regular`, `family`, `one_time`.
- Plan duration is admin-configurable per plan.
- `one_time` is a one meal purchase.
- Order slots: lunch, dinner, or both.
- Meal deduction rule:
  - lunch: 1 meal
  - dinner: 1 meal
  - both: 2 meals
- Same-day ordering is allowed anytime.
- Cancellation policy: no refund, meal is consumed.
- Admin model: multiple admins with role permissions.
- User address model: one saved address per user.
- V1 notifications: OTP SMS only.

## 2. System Architecture

```mermaid
flowchart LR
browserUser[UserBrowser] --> reactApp[ReactWebApp]
browserAdmin[AdminBrowser] --> reactApp
reactApp --> nodeApi[NodeApi]
nodeApi --> supabaseAuth[SupabaseAuthOTP]
nodeApi --> supabaseDb[SupabasePostgres]
nodeApi --> razorpay[Razorpay]
razorpay --> webhook[RazorpayWebhook]
webhook --> nodeApi
```

### 2.1 Components
- `apps/web`: React + TypeScript + Vite app, user and admin routes.
- `apps/api`: Node.js + TypeScript + Express REST API.
- `supabase/migrations`: SQL migrations for schema + RLS.
- Shared contract package for strict request/response typing.

## 3. Data Model

### 3.1 Tables
- `profiles`: user profile, phone, name, role, single address.
- `admin_roles`: role definitions.
- `admin_user_roles`: mapping between user and admin role.
- `plans`: plan identity and status.
- `plan_pricing`: price, meal_count, duration, effective windows.
- `subscriptions`: active purchased plans and meal balances.
- `orders`: date, slot, meal_units, status.
- `payments`: Razorpay order/payment references and status.
- `audit_logs`: admin activity trail.

### 3.2 Key Constraints
- Only one active default address per user profile.
- `slot` enum restricted to `lunch`, `dinner`, `both`.
- `meal_units` restricted to values 1 or 2.
- Meal balance cannot go negative.
- Payment webhook processing must be idempotent.

### 3.3 Row-Level Security
- Users can read/update only their profile, subscriptions, and orders.
- Admin endpoints use service role key and backend authorization middleware.
- Public access disabled for sensitive tables.

## 4. API Design

### 4.1 Auth
- `POST /auth/session/verify`: verify Supabase JWT and return app role context.

### 4.2 User APIs
- `GET /plans`: list active plans with effective pricing.
- `POST /subscriptions/checkout`: create Razorpay order for selected plan.
- `POST /payments/verify`: optional frontend payment verification callback.
- `POST /orders`: place order for date + slot.
- `GET /orders/me`: list user orders.
- `GET /subscriptions/me`: list user subscriptions and meal balances.
- `GET /profile/me`: fetch profile.
- `PUT /profile/me`: update profile/address.

### 4.3 Admin APIs
- `GET /admin/users`
- `GET /admin/users/:userId`
- `GET /admin/payments`
- `POST /admin/plans`
- `PUT /admin/plans/:planId`
- `POST /admin/plan-pricing`
- `PUT /admin/plan-pricing/:pricingId`
- `GET /admin/metrics/overview`
- `POST /admin/roles/grant`

### 4.4 Webhook
- `POST /webhooks/razorpay`: verify signature and atomically:
  1. mark payment success
  2. create/update subscription
  3. initialize meal balance

## 5. Business Rules

### 5.1 Plan Purchase
- User selects plan.
- Backend creates Razorpay order.
- After webhook success, subscription becomes active.

### 5.2 Meal Consumption
- On order placement:
  - lunch: deduct 1
  - dinner: deduct 1
  - both: deduct 2
- Reject order if meals left are insufficient.

### 5.3 Order Cancellation
- Order can be marked cancelled.
- No monetary refund.
- No meal restoration.

## 6. Glassmorphism UI Specification

### 6.1 Visual Language
- Frosted translucent surfaces with backdrop blur.
- Soft gradient background layers.
- Rounded cards (`16px` to `24px`) with subtle border glow.
- Semi-transparent navigation panels.
- Accessible contrast for text over blur.

### 6.2 User Dashboard Screens
- OTP login screen.
- Onboarding/profile with single address.
- Plan catalog and plan details.
- Razorpay checkout screen.
- Calendar + slot selection (lunch/dinner/both).
- Meal balance and subscription summary.
- Order history.

### 6.3 Admin Dashboard Screens
- KPI overview: active users, active subscriptions, revenue, pending orders.
- Plans and pricing management.
- User management (search/filter/detail).
- Payment log and status tracking.
- Role permissions and admin management.

### 6.4 Component List
- `GlassLayout`, `GlassSidebar`, `GlassTopbar`
- `GlassCard`, `StatCard`, `GlassTable`, `GlassModal`
- `PlanCard`, `MealBalanceCard`, `OrderCalendar`
- `PaymentStatusBadge`, `RoleGuard`, `EmptyState`, `ErrorState`

## 7. Security and Validation
- Strict schema validation with Zod on all API inputs.
- JWT validation with Supabase public keys.
- Role-based middleware for admin APIs.
- Razorpay signature verification for webhook security.
- Rate limiting on auth-sensitive endpoints.
- Structured error responses and request correlation IDs.

## 8. Testing Strategy
- Unit tests for:
  - meal deduction rules
  - order validation
  - role guard logic
- Integration tests for:
  - Razorpay webhook processing
  - subscription activation
  - order placement with meal deduction
- Frontend tests for:
  - auth flow rendering
  - dashboard widgets and role-based visibility
- E2E scenarios:
  - user OTP -> purchase plan -> place order
  - admin login -> manage plan -> inspect payments

## 9. Deployment and Operations
- Environment-specific `.env` templates for web and api.
- Backend hosted on Node-compatible platform.
- Frontend hosted on static hosting.
- Supabase managed PostgreSQL and Auth.
- Centralized logs and health endpoints.

## 10. Milestone Execution Checklist
- [ ] Monorepo scaffold with apps and shared package
- [ ] Supabase schema + RLS + migrations
- [ ] OTP auth integration
- [ ] Razorpay checkout + webhook
- [ ] Subscription and meal-balance lifecycle
- [ ] User ordering workflow
- [ ] Admin dashboards and role controls
- [ ] Test suite and production hardening
