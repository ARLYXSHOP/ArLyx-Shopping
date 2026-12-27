# ARLYX SHOPPING — shared reviews, reports and moderation

## Database setup

1. Open the connected Supabase project and its **SQL Editor**.
2. Run the complete contents of `supabase/reviews.sql`.
3. The browser uses only the public publishable key in `reviews-config.js`. Never put a `service_role` key or database password in the website.

## Review flow

- Visitors submit a 1–5 star rating, title and comment.
- New reviews enter the database with status `pending`; they are not public immediately.
- Only reviews with status `approved` are readable on the public shop.
- An administrator reviews submissions in **Supabase → Table Editor → product_reviews** and changes status to `approved` or `rejected`.
- Reports are stored in `product_review_reports`. They are not publicly readable; administrators inspect them in the Supabase Table Editor.
- Community reviews are not verified-purchase reviews.

## Abuse prevention

The website includes a hidden honeypot, a minimum completion time, a browser-side cooldown, link filtering, field limits and a one-review-per-browser/product database constraint. These are deterrents, not strong identity verification: browser identities can be reset or spoofed.

For stronger protection before high traffic, add CAPTCHA/Turnstile and a server-side, rate-limited Edge Function, or require authenticated accounts. Do not claim that these checks prove a purchase.

## Moderation checklist

1. Review pending submissions for relevance, abusive language, personal information, spam and unsupported claims.
2. Approve appropriate reviews; reject abusive, irrelevant or fraudulent content.
3. Check `product_review_reports` for flagged review IDs and inspect the linked review.
4. Remove or reject content that violates the shop's review rules.

The review table currently uses the connected MDC Studio Supabase project. The frontend uses its public publishable key only.

## Secure website administrator dashboard

The moderation interface is available at `/admin-reviews.html`. It uses Supabase Auth and database Row Level Security; hiding the page URL is not treated as security.

### One-time administrator setup

1. In Supabase **Authentication → Users**, create an account for the administrator with an email and a strong password. Do not add a public sign-up form to the website.
2. In **SQL Editor**, replace the example email below with that exact account email and run:

   ```sql
   insert into public.review_admins (user_id)
   select id from auth.users where lower(email) = lower('admin@example.com')
   on conflict (user_id) do nothing;
   ```

3. Sign in at `https://arlyxshop.github.io/ArLyx-Shopping/admin-reviews.html`.
4. The dashboard lets the administrator review pending submissions, inspect private reports, approve or reject reviews, and permanently delete reviews.

Only users whose Auth UUID is explicitly present in `review_admins` can access moderation data or perform moderation actions. The table has RLS enabled; authenticated users can only read their own allowlist row. Never expose a service-role key in the browser.

If the SQL statement inserts zero rows, verify that the Auth account exists and that its email matches exactly. To revoke administrator access, delete that user's row from `public.review_admins`.

## Central administrator dashboard

The general administration page is available at `/admin.html`. It uses the existing `marketplace_admins` allowlist (the same authorization function used by marketplace product moderation), not a URL or browser flag.

1. Run the complete `supabase/admin-dashboard.sql` file in the Supabase SQL Editor.
2. Sign in with the Auth account whose UUID is already registered in `public.marketplace_admins`.
3. Open `https://arlyxshop.github.io/ArLyx-Shopping/admin.html`.

The dashboard currently supports product moderation (approve, reject, request changes), a read-only overview of buyer/creator profiles, and a read-only view of recorded orders and order items. It does not mark payments as paid, trigger refunds, or change customer authentication accounts. Those actions require verified payment-provider/server-side workflows and are intentionally not simulated in the browser.
