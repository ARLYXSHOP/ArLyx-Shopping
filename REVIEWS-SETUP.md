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
