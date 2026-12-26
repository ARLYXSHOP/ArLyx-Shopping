# ARLYX SHOPPING — shared product reviews

The catalogue now has a ratings/reviews interface. To make reviews genuinely shared between visitors, connect a Supabase project:

1. Create a Supabase project (or use a dedicated project for ARLYX SHOPPING).
2. Open **SQL Editor** and run the complete contents of `supabase/reviews.sql`.
3. In **Project Settings → API**, copy the Project URL and the publishable/anon key.
4. Put those two public values in `reviews-config.js`:
   - `window.ARLYX_SUPABASE_URL`
   - `window.ARLYX_SUPABASE_ANON_KEY`
5. Never put a `service_role` key or database password in this public website.

## Behaviour

- Ratings from 1 to 5 stars, review title and comment.
- Shared public review list and average rating per product.
- One review per product per browser identity (unique database constraint).
- Input limits and row-level security.
- Reviews are community-submitted, not verified-purchase reviews.

## Abuse-prevention note

The anonymous browser identity and public insert policy are a lightweight first layer, not strong identity verification. A determined visitor can clear or replace browser storage. Before broad promotion, add CAPTCHA/Turnstile and a server-side rate-limited Edge Function or require authenticated accounts. Never describe these reviews as verified purchases.


## Current deployment

Connected to the MDC Studio Supabase project in region eu-west-1. The database table was created and verified on 2026-12-26. This shared table is currently hosted in the existing MDC_Digital_Market Supabase project, alongside its marketplace data. The frontend uses only its publishable key. If ARLYX SHOPPING later needs separate data isolation, move this review table to a dedicated project.
