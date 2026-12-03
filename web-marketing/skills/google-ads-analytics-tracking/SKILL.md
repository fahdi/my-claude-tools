---
name: google-ads-analytics-tracking
description: Set up, audit and fix Google Analytics 4, Google Tag Manager and Google Ads tracking on any website, including ecommerce and SaaS checkouts. Covers gtag.js vs GTM, GA4 as source of truth, Ads conversions (GA4 import vs native tag), double counting, consent mode v2, server-side purchase events from payment webhooks (Stripe, Paddle, Freemius, Polar, WooCommerce) via the Measurement Protocol, GA4 event design, UTM conventions, sale and coupon campaigns, and a verification recipe with Playwright. Use this whenever the user mentions GA4, gtag, GTM, dataLayer, conversions, key events, purchase or checkout tracking, UTMs, gclid, Measurement Protocol, consent mode, Google Ads campaigns, promo or sale campaigns, "sales are not showing in Ads or Analytics", attribution "(not set)", or a site redesign that might have broken tracking, even if they do not say "tracking".
---

# Google Ads, Analytics and event tracking

A working playbook for any website that sells something and runs Google Ads.
The goal is always the same: **every real sale is counted exactly once, joined
to the session that produced it, and Google Ads bids on sales, not on clicks.**

Read the reference file for the area you are working on; this file is the map
and the rules that apply everywhere.

| Task | Read |
|---|---|
| Choosing gtag vs GTM, Ads import vs native tag, consent, server-side purchases | [references/architecture.md](references/architecture.md) |
| Naming and building events, ecommerce payloads, data attributes, dedupe, debugging | [references/events.md](references/events.md) |
| UTM rules, per-channel patterns, final URL suffix, gclid | [references/utm.md](references/utm.md) |
| Running campaigns, sales and coupons, assets, targeting, judging results | [references/google-ads.md](references/google-ads.md) |
| Auditing an existing setup, verifying with Playwright, release checklist | [references/audit-checklist.md](references/audit-checklist.md) |
| What went wrong in a real audit, and the fix for each | [references/lessons-learned.md](references/lessons-learned.md) |

## Rules that apply everywhere

1. **GA4 is the source of truth for behaviour; the payment provider is the
   source of truth for money.** Reconcile GA4 purchases against the provider's
   payment list, never against Ads alone.
2. **Exactly one primary purchase conversion in Google Ads.** Everything else
   (checkout clicks, sign-ups, video views) is secondary, or bidding optimises
   for the wrong thing.
3. **Every purchase carries a `transaction_id` that is identical on every path**
   (browser, server, GTM). That id is what dedupes, so define its rule once
   (for example "subscription id for a first subscription payment, payment id
   otherwise") and reuse it everywhere.
4. **Read the live state, not the notes.** Fetch the published GTM container,
   open Ads > Goals > Conversions, open GA4 Admin. Notes and memory drift; a
   claim like "purchase goes through GTM to Ads" must be checked in the
   published container before anyone relies on it.
5. **Times carry a zone.** Ads runs in the account time zone, GA4 reports in the
   property time zone, coupons and servers usually run in UTC. Convert before
   comparing or scheduling (see the sale rules below).
6. **Test traffic never counts as revenue.** Sandbox payments are sent with
   `debug_mode` and `traffic_type=internal`, and GA4's Internal and Developer
   traffic data filters are Active, not Testing.
7. **No personal data in events, logs or UTMs.** Hash or drop email, name and
   address; keep payment logs to ids, amounts, coupon, plan and consent flags.
8. **Change one layer at a time and verify it** (site, GTM, GA4, Ads, server).
   Record what changed, when (with zone) and how to roll it back.

## Default architecture (pick this unless there is a reason not to)

```
browser: Google tag (gtag.js or GTM) + consent mode v2
   view_item, view_promotion, select_promotion, begin_checkout, CTA clicks
   begin_checkout also POSTs {client_id, session_id, plan, coupon, consent} to your server
payment provider checkout (overlay or hosted)
   browser purchase on the provider's success callback (fast, carries session)
   provider webhook -> your server -> GA4 Measurement Protocol purchase
      joined to the stored client_id/session_id, same transaction_id
GA4 (source of truth) -> imported "purchase" key event -> Google Ads primary conversion
```

When to deviate, and the trade-offs, are in
[references/architecture.md](references/architecture.md).

## Workflow

### Setting up tracking on a site

1. Inventory: which tag loader (gtag or GTM), which GA4 property and stream,
   which Ads account, which payment provider, which consent tool.
2. Agree the event list and parameter names before writing code
   ([references/events.md](references/events.md)). Write it down in the repo.
3. Implement consent mode v2 defaults before any tag fires.
4. Add browser events with a data attributes pattern, not per-link scripts.
5. Add the server-side purchase from the payment webhook, joined to the
   browser ids captured at begin_checkout.
6. In GA4: mark `purchase` as a key event, register needed custom dimensions,
   set referral exclusions for the payment domains, activate data filters.
7. In Ads: link GA4, import `purchase` as the single primary purchase action,
   everything else secondary. Keep auto-tagging on.
8. Verify end to end ([references/audit-checklist.md](references/audit-checklist.md),
   "Verification recipe") and write down the evidence.

### Auditing a site that "isn't tracking sales"

Run the checklist in [references/audit-checklist.md](references/audit-checklist.md)
top to bottom. The most common causes, in the order they usually turn up:

| Symptom | Usual cause |
|---|---|
| Sale in provider, nothing in GA4 | Browser purchase lost (ad blocker, overlay closed early, redirect) and no server-side path, or the server path is missing its API secret |
| Sale in GA4, source "(not set)" or "direct" | Server event used a made-up client_id; no join to the browser session; payment domain not in referral exclusions; buy link (in-app, email) went straight to the provider's checkout, skipping the site |
| Sale in GA4, nothing in Ads | Not imported, import not primary, `ad_user_data` denied on the event, click outside the conversion window, or the buyer never clicked an ad |
| Every sale counted twice | Browser and server both send purchase with different transaction_ids, or both a GA4 import and an Ads tag are primary |
| Ads optimises toward junk | A click or begin_checkout event is a primary conversion |
| Revenue includes test orders | Sandbox purchases not flagged, or GA4 data filters in Testing state |

### Running a sale or coupon campaign

Before launch:

- [ ] Landing page returns 200 and its copy matches the ads (code, percent, end date and zone).
- [ ] Coupon start and end time written down in UTC and in the Ads account zone.
- [ ] Campaign end date set to the **day after** the coupon ends in account time, and a
      one-time automated rule pauses the campaigns a few hours **after** the coupon
      expires. Never let the end date stop ads before the coupon does.
- [ ] Promotion asset created early (review takes hours), with the coupon and dates.
- [ ] Every ad, sitelink, callout and promotion that names the coupon or the
      date is listed so it can be paused or rewritten when the sale ends.
- [ ] Coupon id or code mapped in the site and server so purchases report it.
- [ ] GA4 annotation on the start.

At the end:

- [ ] Check the pause rule's run log said it changed something. "No changes"
      usually means the campaigns were already Ended or the condition did not match.
- [ ] Pause or rewrite every asset that names the expired coupon.
- [ ] Repoint final URLs away from the sale page (which should become a
      noindex "this sale ended" page, not a 404).
- [ ] Save the totals (campaign table and provider payments) for the range in
      account time before renaming campaigns.

Details: [references/google-ads.md](references/google-ads.md).

### After every site redesign, checkout change or payment provider move

Tracking breaks silently when templates, link markup, checkout flows or the
payment provider change. Before choosing or moving to a provider, check its
current status (shutdowns, migrations, merchant of record terms); for example
Lemon Squeezy is winding down (see "Migrating off a payment provider" in
[references/architecture.md](references/architecture.md)).
Run the verification recipe against production and the new build with the
same page list and clicks, and diff them: everything that fires live today
must still fire in the build. Then run it once more on production after
deploying. A redesign is not done until the purchase,
begin_checkout and promotion events are captured with the right parameters.

## Judging results

- Judge campaigns on **sales reconciled to the payment provider**, then cost
  per sale. Clicks, CTR and "conversions" from engagement actions are
  diagnostics, not results.
- Give a new or changed campaign its learning period (about 1 to 2 weeks, or
  15 to 30 clicks per ad group on small budgets) before cutting it, unless it
  is plainly spending on junk (search terms, placements).
- Read lost impression share: lost to **rank** means bids or Quality Score;
  lost to **budget** means budget. Fix the one that is actually losing.

## Output conventions

When reporting an audit or a change:

- One table per layer (site, GTM, GA4, Ads, server) with what was checked, the
  evidence and the verdict.
- Every timestamp with its zone, and the UTC equivalent when zones differ.
- A rollback line for every change made.
- An "Open items" list for things that need the owner's decision or UI access.
- No customer names, emails, payment card data or API secrets.
