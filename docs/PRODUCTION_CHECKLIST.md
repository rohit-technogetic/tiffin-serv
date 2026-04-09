# Production Readiness Checklist

- Configure all environment variables from `.env.example` files.
- Enable Supabase phone OTP provider and SMS credentials.
- Apply all SQL migrations in `supabase/migrations`.
- Seed plans and active pricing for `starter`, `regular`, `family`, `one_time`.
- Configure Razorpay webhook URL to `/webhooks/razorpay`.
- Set strict CORS origin for frontend domain in API.
- Enable monitoring and logs for Node API process.
- Run test suite and build before deployment:
  - `npm run test`
  - `npm run build`
