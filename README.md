# Tiffin Service System

Production-oriented tiffin ordering platform built with React, Node.js, Supabase, and Razorpay.

## What This Project Does

This project provides a complete **single-vendor tiffin service order system** with:

- User web app with phone OTP login
- Plan purchase and prepaid payment flow using Razorpay
- Daily order placement by slot (`lunch`, `dinner`, `both`)
- Meal balance tracking (`meals_left`)
- Admin dashboard for user, plan, role, and payment visibility
- Concurrency-safe, idempotent payment and order processing

## Confirmed Product Rules

- Delivery model: delivery only
- Auth: Supabase phone OTP
- Plans: `starter`, `regular`, `family`, `one_time`
- `one_time` = one meal purchase
- Plan duration: admin-configured per pricing row
- Slot-to-meal mapping:
  - `lunch` => 1 meal
  - `dinner` => 1 meal
  - `both` => 2 meals
- Same-day ordering allowed anytime
- Cancellation policy: no refund, meal consumed
- Admin model: multiple admins with role permissions
- User address model: single saved address

## Tech Stack

- **Frontend:** React + TypeScript + Vite
- **Backend:** Node.js + Express + TypeScript
- **Database/Auth:** Supabase PostgreSQL + Supabase Auth (OTP)
- **Payments:** Razorpay
- **Validation:** Zod
- **Tests:** Vitest

## Monorepo Structure

- `apps/web` - React user/admin web app UI
- `apps/api` - Express API and webhook handlers
- `packages/contracts` - Shared request/response schemas
- `supabase/migrations` - SQL migrations
- `docs/TIFFIN_SYSTEM_MASTER_PLAN.md` - Product and architecture master document
- `docs/PRODUCTION_CHECKLIST.md` - Deployment checklist

## Core Flows

### 1) OTP Login
User logs in with phone number via Supabase OTP.

### 2) Plan Purchase
User picks plan -> API creates Razorpay order -> payment captured webhook confirms payment.

### 3) Subscription Credit
On successful webhook, system atomically creates/updates payment state and credits subscription meal balance.

### 4) Daily Ordering
User places order for a date and slot (`lunch/dinner/both`) and meals are deducted atomically.

### 5) Admin Operations
Admin can view users, payments, metrics, and role assignments.

## Reliability and Safety Guarantees

### Payment Safety
- Webhook signature verification using HMAC SHA-256.
- Timing-safe signature compare.
- Event dedup via `payment_webhook_events` unique `event_id`.
- Atomic DB function:
  - captures payment
  - creates subscription
  - prevents duplicate subscription for same payment

### Order Safety
- Atomic DB order placement function (`place_order_atomic`).
- Subscription-level lock + row lock to prevent parallel overspending.
- Idempotency support using `clientRequestId` (unique in `orders.client_request_id`).
- Duplicate/retry-safe response behavior.

## Prerequisites

- Node.js 20+
- npm 10+
- Supabase project
- Razorpay account and API keys

## Local Development Setup

### 1) Install dependencies

```bash
npm install
```

### 2) Configure environment variables

Create local env files from examples:

- `apps/api/.env` from `apps/api/.env.example`
- `apps/web/.env` from `apps/web/.env.example`

Required API env keys:

- `PORT`
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `RAZORPAY_KEY_ID`
- `RAZORPAY_KEY_SECRET`
- `RAZORPAY_WEBHOOK_SECRET`

Required Web env keys:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_API_BASE_URL`

### 3) Apply migrations + seed data automatically

Set `SUPABASE_DB_URL` and run:

```bash
npm run supabase:setup
```

This command:
- applies all SQL files in `supabase/migrations` in sorted order
- seeds default plans and starter pricing

### 4) Manual alternative (optional)

Apply SQL files from:

- `supabase/migrations/20260409163000_init_tiffin_schema.sql`
- `supabase/migrations/20260409170000_payment_idempotency_hardening.sql`
- `supabase/migrations/20260409173000_order_idempotency_and_concurrency.sql`

### 5) Run app

```bash
npm run dev
```

This starts:
- web app on Vite dev server
- API server on configured `PORT` (default `4000`)

### 6) Verify

```bash
npm run test
npm run build
```

## API Summary

### User
- `GET /plans`
- `POST /subscriptions/checkout`
- `POST /orders`
- `GET /orders/me`
- `GET /subscriptions/me`
- `GET /profile/me`
- `PUT /profile/me`

### Webhook
- `POST /webhooks/razorpay`

### Admin
- `GET /admin/users`
- `GET /admin/payments`
- `GET /admin/metrics/overview`
- `POST /admin/roles/grant`

## Deployment Process

Use this sequence for production rollout.

### Step 1: Infrastructure

1. Create production Supabase project.
2. Create production Razorpay keys.
3. Provision hosting:
   - API: Node runtime host (Railway, Render, Fly, EC2, etc.)
   - Web: static host (Vercel, Netlify, Cloudflare Pages, etc.)

### Step 2: Database and Auth

1. Set `SUPABASE_DB_URL` in your CI/CD secret manager.
2. Run:

```bash
npm run supabase:setup
```

3. If your platform does not allow DB direct access from build, run migrations manually via SQL editor.
2. Enable phone OTP provider in Supabase Auth.
3. Configure SMS provider credentials for OTP delivery.
4. Seed plans and initial pricing rows.

### Step 3: Backend Deploy (`apps/api`)

1. Set production env variables.
2. Build and deploy API:

```bash
npm run build -w apps/api
```

3. Expose HTTPS API URL.
4. Configure CORS allowlist to your web domain only.

### Step 4: Razorpay Webhook

1. Create webhook endpoint in Razorpay dashboard:
   - `https://<api-domain>/webhooks/razorpay`
2. Subscribe to at least `payment.captured`.
3. Set `RAZORPAY_WEBHOOK_SECRET` in API env.

### Step 5: Frontend Deploy (`apps/web`)

1. Set web env vars:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_API_BASE_URL=https://<api-domain>`
2. Build and deploy:

```bash
npm run build -w apps/web
```

### Step 6: Post-Deploy Validation

1. OTP login works in production.
2. Checkout creates Razorpay order.
3. Captured payment triggers subscription credit exactly once.
4. Re-sent same webhook does not duplicate processing.
5. Parallel order attempts do not over-deduct meals.
6. Admin endpoints enforce role checks.

### Step 7: Monitoring and Operations

- Enable API logs and alerts.
- Monitor webhook failure rates.
- Track payment capture vs subscription creation consistency.
- Run periodic checks for stuck payments (`created` for too long).

## Idempotent Order Request Example

Use a stable UUID per user action:

```json
{
  "subscriptionId": "a1b2c3d4-e5f6-7890-ab12-cd34ef56ab78",
  "orderDate": "2026-04-09",
  "slot": "both",
  "clientRequestId": "11111111-2222-3333-4444-555555555555"
}
```

If network retries happen, reuse the same `clientRequestId`.

## Scripts

From repo root:

- `npm run dev` - run web + api in development
- `npm run test` - run all tests
- `npm run build` - build contracts, api, and web
- `npm run supabase:setup` - auto apply migrations and seed defaults

## Notes

- Keep `SUPABASE_SERVICE_ROLE_KEY` secret and server-only.
- Never expose Razorpay secret keys in frontend.
- Always apply schema migrations before deploying new API versions.
