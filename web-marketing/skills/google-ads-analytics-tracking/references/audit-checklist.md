# Audit checklist and verification recipe

Work top to bottom. Record each item as checked / evidence / verdict, with
timestamps and zones. Read live state, not notes.

## 0. Inventory (write it down first)

- [ ] Domains and the GA4 property, data stream and measurement id for each.
- [ ] Tag loader: gtag.js, GTM (container ids and published version numbers), or both.
- [ ] Google Ads account, its **time zone** and currency.
- [ ] Payment provider, checkout type (overlay, hosted page, on-site), webhook endpoint.
- [ ] Consent tool and mode (basic or advanced).
- [ ] Where server-side tracking runs, its config (names of env vars, not values) and health endpoint.
- [ ] Current offers: coupon codes, their ids, start and end in UTC.

## 1. Site

- [ ] Exactly one loader per measurement id (view source; search for `gtag/js?id=` and `gtm.js?id=`).
- [ ] Consent defaults are set before any Google tag loads; update fires on choice.
- [ ] Buy and CTA links carry `data-track` (or equivalent) with item, coupon and location.
- [ ] Promotions send `view_promotion` and `select_promotion` with id, name, creative and slot.
- [ ] `begin_checkout` fires with value, currency, coupon and items when the checkout opens.
- [ ] `begin_checkout` posts client_id, session_id, plan and consent to the server (when consent allows).
- [ ] `purchase` fires once on the provider's success callback, with transaction_id, value, tax, currency, coupon (as applied), items.
- [ ] Coupon id to code map covers every live coupon.
- [ ] Sale landing pages return 200; ended sale pages are noindex "ended" pages, not 404s.
- [ ] Every clickable card, tile and button added since the last audit sends an event.
- [ ] In-app or email buy links reach a page on the site before the checkout (UTMs on a provider's checkout URL are lost).
- [ ] No PII in any event parameter, URL or dataLayer push.

## 2. GTM (if used)

- [ ] Fetch `https://www.googletagmanager.com/gtm.js?id=GTM-XXXX` and list what is published: tag types, triggers, event names, ids.
- [ ] Compare with what the team believes is live; check for unpublished workspaces.
- [ ] No GA4 config tag duplicating a gtag snippet.
- [ ] Ads conversion tags (if any) use transaction_id, value, currency, and exclude test or sandbox purchases.
- [ ] Automatic user-provided data collection matches the privacy policy.
- [ ] Export the container JSON into the repo.

## 3. GA4 admin

- [ ] `purchase` is a key event; other key events are deliberate.
- [ ] Referral exclusions include every payment and 3DS domain.
- [ ] Internal Traffic and Developer Traffic data filters are **Active**.
- [ ] Custom dimensions exist for parameters you report on (coupon, plan).
- [ ] Google Ads link is present and complete.
- [ ] Data stream receiving traffic; read any data quality flags (for example both Google tag and Measurement Protocol sending purchase: confirm the transaction_ids match).
- [ ] Measurement Protocol API secret exists for the stream (name only).
- [ ] Reconcile: GA4 purchases by transaction_id vs the provider's payments for the same UTC range. Note duplicates, missing sales and "(not set)" sources.
- [ ] Annotations for sale starts, ends and tracking changes.

## 4. Google Ads

- [ ] Goals > Conversions, status "All", range "All time": list every action with source, category, primary or secondary, count, window, value setting.
- [ ] Exactly one primary purchase action; clicks and begin_checkout are secondary or absent.
- [ ] Auto-tagging on; final URLs keep `gclid` through redirects; `?gclid=test` on a landing page sets the `_gcl_aw` cookie.
- [ ] Ads containers or tags that only send remarketing pings, with no audiences in use, are flagged for removal.
- [ ] Final URL suffix or inline UTMs follow the convention.
- [ ] Campaign end dates vs coupon end, converted to account time; scheduled rules exist, conditions match, last run log read.
- [ ] Ads, sitelinks, callouts, promotions: none name an expired code, percent or date.
- [ ] Location option (presence vs presence or interest) is the intended one.
- [ ] Search terms reviewed; negatives in place.
- [ ] Impression share lost to rank vs budget read before any budget change.
- [ ] Each Ads conversion matched to a provider payment (time, country, plan).
- [ ] Account notices: advertiser verification, payment, policy.

## 5. Server side

- [ ] Health endpoint reports Measurement Protocol and provider keys configured.
- [ ] Webhook verifies signatures (bad signature returns 401) and dedupes by event id.
- [ ] Join order: exact reference, then fallback, then synthetic; each logged.
- [ ] Same transaction_id rule as the browser.
- [ ] Consent from the checkout row is sent; DENIED only when the buyer denied.
- [ ] Sandbox payments carry `debug_mode` and `traffic_type=internal`.
- [ ] Per-purchase log line with a no-PII summary.
- [ ] A signed dry run against `/debug/mp/collect` returns 0 validation messages.
- [ ] Tests use dates relative to the run, not fixed dates that age out of the join window.
- [ ] Rollback steps written down (previous file hash or image, the command).

## Verification recipe

Do this on the built site before deploy and on production after deploy.

### A. Browser events with Playwright (nothing reaches GA4 or Ads)

Use [../scripts/capture-tracking.mjs](../scripts/capture-tracking.mjs). It
records every GA4 and Ads request, decodes the event and parameters, and
aborts the request.

```bash
# local preview of the build (Astro, Next, Vite: whatever serves dist)
node scripts/capture-tracking.mjs http://localhost:4321/pricing \
  --consent '#consent-accept' \
  --click '[data-track="checkout_click"][data-item-id="pro_annual_10"]' \
  --wait 5000 > hits.jsonl
```

Check in `hits.jsonl`:

| Step | Expect |
|---|---|
| Page load | `page_view`; consent state in `gcs` (`G111` granted, `G100` denied) |
| Promotions | `view_promotion` with `promotion_id`, `promotion_name`, `creative_slot` |
| Plan view | `view_item` with `value`, `currency`, `pr1` containing `id`, `pr`, `cp` |
| Click buy | `select_promotion` or `select_item`, then `begin_checkout` with `value`, `coupon` |
| Server join | A POST to your checkout endpoint with client and session ids (check with `page.on('request')` or the server log) |

For a redesign, run the same page list and click cases against **production
and the new build** and diff the two: every event and parameter live today
must still fire in the build. Use a fixed locale and a stored consent choice
so both runs see the same consent state.

Count GA4 events on `*google-analytics.com` only; the Google tag may send a
copy of each hit to `www.google.com`.

For the purchase, the provider usually cannot run end to end in a headless
browser. Two options:

1. **Provider sandbox / test mode**: a real test purchase with a test card.
   Confirm the browser purchase hit, then the webhook, then the server event
   flagged as debug and internal.
2. **Stub the provider callback** in the page (replace the checkout object
   with one that calls your success handler with fake data) and confirm the
   purchase payload: transaction_id rule, value, tax, coupon from the applied
   coupon id, debug flag. Include a case where the applied coupon differs from
   the link's coupon.

### B. Server events

- Send a signed webhook fixture to the endpoint in validation mode (pointing
  at `/debug/mp/collect`) for each live offer; expect 0 validation messages
  and the right coupon and value.
- Send one with a bad signature; expect 401.
- Run the unit tests for the join (exact, fallback, synthetic, sandbox, utm cleaning).

### C. In the tools

- GA4 DebugView: the test purchase appears with its parameters (debug traffic
  only).
- GA4 Realtime after a production deploy: page_view and promotion events flow.
- Next day: the test purchase is **not** in revenue reports (filters work).
- Ads: Goals > Conversions status for the purchase action is "Recording" or
  "No recent conversions", not "Inactive" or "Misconfigured".

## Release checklist item (add to every site project)

- [ ] **After any redesign, template change, checkout change or provider
      change: re-run the verification recipe on the built site, again on
      production, and record the evidence.** Tracking breaks silently; a
      release is not done until begin_checkout, purchase and promotion events
      are captured with the right parameters.
