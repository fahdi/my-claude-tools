# Architecture options

Pick the simplest setup that counts every sale once and joins it to the session.

## Contents

1. Tag loader: gtag.js vs Google Tag Manager
2. GA4 as the source of truth
3. Google Ads conversions: GA4 import vs native Ads tag
4. Avoiding double counting
5. Consent mode v2 basics
6. Server-side purchases from a payment webhook
7. Payment providers: join fields and notes
8. Migrating off a payment provider
9. What breaks attribution

## 1. Tag loader: gtag.js vs Google Tag Manager

| | gtag.js direct | Google Tag Manager |
|---|---|---|
| Best for | Developer-owned sites, static or framework builds, few tags | Marketing-owned tags, several vendors, frequent changes without deploys |
| Changes | Code deploy | Publish a container version |
| Reviewable in git | Yes | No, unless you export the container JSON into the repo |
| Risk | Little | Tags changed with no code review; unpublished workspaces drift from what people believe is live |
| Events | `gtag('event', ...)` in code | `dataLayer.push({event: ...})` in code, tags and triggers in GTM |

Rules:

- Do not load the same GA4 measurement id from both gtag and GTM; that doubles
  every event.
- With GTM, push one clean `dataLayer` event per business action and keep
  parameter names identical to GA4's; GTM should map, not invent.
- Export the published container JSON (or at least its version number and tag
  list) into the repo after every publish, so audits can diff it.
- Remove containers and tags nobody uses. A container holding only the Ads
  base tag is redundant when Ads conversions are a GA4 import and no
  remarketing audiences are used: the GA4 tag alone stores the gclid
  (`_gcl_aw`). Test with `?gclid=test` and the extra container blocked before
  removing it. Ads will then show its Google tag as inactive; that is
  expected, do not add a website conversion to "fix" it.
- To see what is really live, fetch `https://www.googletagmanager.com/gtm.js?id=GTM-XXXX`
  and search it for tag types, event names and ids. That is the published
  version, whatever the workspace says.

## 2. GA4 as the source of truth

- One GA4 property per product or site family, one web data stream per domain.
- `purchase` is a key event. Do not mark clicks (checkout_click, cta_click) as
  key events unless you also keep them secondary in Ads.
- Referral exclusions (Admin > Data streams > Configure tag settings > List
  unwanted referrals): the payment domains (checkout provider, PayPal, 3DS
  pages). Without them, returning buyers start a new session from the payment
  domain and the sale loses its source.
- Data filters: "Internal Traffic" and "Developer Traffic" set to **Active**.
  Testing state only labels the data.
- Register custom dimensions only for parameters you will report on
  (for example `coupon` event scoped, `plan`, `billing_cycle`). Promotion and
  item fields are built in and need no registration.
- Link GA4 to Google Ads (Admin > Product links) with personalised advertising
  on if consent allows.

## 3. Google Ads conversions: GA4 import vs native Ads tag

| | GA4 import (key event imported into Ads) | Native Ads conversion tag (gtag `conversion` or GTM Ads Conversion tag) |
|---|---|---|
| Setup | Link accounts, import `purchase` | Create action in Ads, add tag with `send_to`, value, currency, transaction_id |
| Source of truth | One: GA4 | Two: GA4 and Ads counted separately |
| Server-side purchases | Count automatically if sent to GA4 via Measurement Protocol with consent | Need offline conversion import (gclid or enhanced conversions for leads) |
| Speed into Ads | Slower (hours, sometimes a day) | Faster |
| Enhanced conversions | Via the Google tag user-provided data settings | Native |
| Best for | Small accounts, server-side purchases, one truth | High-volume accounts that need fast, Ads-native signals |

Default: **GA4 import of `purchase` as the only primary purchase action.**
Use a native tag only when you need its speed or Ads-specific features, and
then make the GA4 import secondary (or remove it).

Settings for the purchase action: category Purchase, value "use the value from
the event", count "Every" for stores where one click can lead to several
orders, "One" when a click should never count more than one sale (single
licence products) or while a duplicate risk is unresolved. Click-through window
30 days unless the sales cycle is longer.

## 4. Avoiding double counting

- Exactly one **primary** purchase action in Ads > Goals > Conversions (filter
  status "All", date range "All time" so removed and inactive actions show).
- Browser and server purchase send the **same** `transaction_id`, value,
  currency. GA4 dedupes purchases with the same transaction_id; Ads dedupes
  conversions with the same transaction id on the same action. Different ids
  on the two paths means two sales.
- One tag loader per measurement id.
- A GA4 data quality warning that both "Google tag" and "Measurement Protocol"
  send purchase is normal for a dual path; it is only a problem if the ids differ.
- Reconcile: count purchases in GA4 (Explore, event name = purchase, by
  transaction_id) against the provider's payment list for the same range. More
  rows than payments means duplicates; fewer means losses.

## 5. Consent mode v2 basics

Four signals: `analytics_storage`, `ad_storage`, `ad_user_data`,
`ad_personalization`. Set defaults before any tag loads, update on the user's
choice:

```html
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('consent', 'default', {
    analytics_storage: 'denied', ad_storage: 'denied',
    ad_user_data: 'denied', ad_personalization: 'denied',
    wait_for_update: 500
  });
  // optional: region-specific defaults, e.g. granted outside the EEA/UK if your policy allows
</script>
<!-- then the Google tag or GTM -->
```

```js
// on the banner choice
gtag('consent', 'update', {
  analytics_storage: analytics ? 'granted' : 'denied',
  ad_storage: ads ? 'granted' : 'denied',
  ad_user_data: ads ? 'granted' : 'denied',
  ad_personalization: ads ? 'granted' : 'denied'
});
```

- **Advanced** mode loads tags with denied defaults and sends cookieless pings
  (modelled conversions). **Basic** mode blocks tags until consent. Advanced
  recovers more conversions; basic is simpler to defend. The owner decides.
- Region defaults are allowed (denied in the EEA, UK and Switzerland, granted
  elsewhere) if the privacy policy says so. Re-apply a stored choice before
  GTM or the Google tag loads.
- Persist the choice in a first-party cookie your server can read, so the
  server-side purchase can send the same consent state.
- Server-side events carry consent too: Measurement Protocol `consent:
  {ad_user_data, ad_personalization}`. If the server always sends DENIED, a
  server-only sale can never reach Ads.
- If Google tag "automatic user-provided data collection" (enhanced
  conversions) is on, check it matches the privacy policy.

## 6. Server-side purchases from a payment webhook

Why: browser purchases get lost (ad blockers, overlay closed before the
callback, redirects, provider pages on another domain). The webhook always
arrives.

Flow:

1. At `begin_checkout` the browser reads its GA ids and posts them to your
   server with what will identify the purchase:

   ```js
   gtag('get', 'G-XXXXXXX', 'client_id', cid => {
     gtag('get', 'G-XXXXXXX', 'session_id', sid => {
       navigator.sendBeacon('/api/track/checkout', JSON.stringify({
         client_id: cid, session_id: sid, plan, cycle, quantity, coupon,
         consent: { analytics: true, ads: adsGranted },
         utm: { source, medium, campaign }   // cleaned, no PII
       }));
     });
   });
   ```

   Only do this when analytics consent is granted. Pass a reference to the
   provider too if it supports passthrough (see section 7).
2. Store the row with a short expiry (for example 30 days) and no personal data.
3. On the webhook: verify the signature, ignore duplicates by the provider's
   event id, find the checkout row (passthrough reference first, else a
   fallback match on plan, quantity, coupon and a time window), then send:

   ```json
   POST https://www.google-analytics.com/mp/collect?measurement_id=G-XXXXXXX&api_secret=SECRET
   {
     "client_id": "<from the checkout row>",
     "timestamp_micros": "<payment time>",
     "consent": { "ad_user_data": "GRANTED", "ad_personalization": "GRANTED" },
     "events": [{
       "name": "purchase",
       "params": {
         "session_id": "<from the checkout row>",
         "engagement_time_msec": 1,
         "transaction_id": "<same rule as the browser>",
         "value": 0.0, "tax": 0.0, "currency": "USD",
         "coupon": "<code actually applied>",
         "items": [{ "item_id": "<plan id>", "item_name": "<plan>", "price": 0.0, "quantity": 1, "coupon": "<code>" }]
       }
     }]
   }
   ```

   Consent values come from the stored row; send DENIED when the buyer did
   not grant ads.
4. Test against `https://www.google-analytics.com/debug/mp/collect` (validation
   only, records nothing). The live endpoint returns 204 even for bad payloads.
5. Sandbox payments: add `debug_mode: true` and `traffic_type: "internal"` to
   params so data filters drop them.
6. Log one line per purchase with a summary: transaction_id, value, tax,
   currency, coupon, plan, whether ids were joined or synthetic, consent,
   sandbox, renewal. No personal data. This is what you reconcile against.
7. Expose a health endpoint that reports whether the API secret and provider
   keys are configured, and alert when a purchase is dropped.

Value: pick ex-tax or gross once and use it on both paths. Ex-tax (net of VAT)
is usual for ROAS. Renewals: send them (as purchase or a separate event) only
if you want recurring revenue in GA4; they have no ad click to attribute.

## 7. Payment providers: join fields and notes

Check the provider's current status and docs before building; providers
change terms, shut down or move sellers.

| Provider | Passthrough for the join | Webhook for the sale | Notes |
|---|---|---|---|
| Stripe Checkout / Payment Links | `client_reference_id`, `metadata` on the Checkout Session | `checkout.session.completed`, `invoice.paid` for subscriptions | Payment Links accept `client_reference_id` as a URL parameter |
| Stripe Managed Payments | Check current docs for metadata support | Stripe events | Merchant of record; does not deliver files or licence keys, so plan delivery separately |
| Paddle Billing | `customData` in `Paddle.Checkout.open` | `transaction.completed` (carries `custom_data`) | Overlay checkout on your domain keeps the session |
| Freemius | None generic: store ids at begin_checkout and fall back to plan, licences, coupon and time window | `payment.created`, `subscription.created` | Browser `purchaseCompleted` / `success` callback for the fast path; sandbox needs a token signed with the secret key, so test with the API or webhook validation instead |
| Polar | `metadata` on the checkout | `order.paid` | Check docs for field names |
| WooCommerce (on-site) | Read the `_ga` cookie and GA session at checkout, store on the order | `woocommerce_payment_complete` or order status hooks | Plugins such as GTM4WP or Google's own extension cover the browser side; still dedupe by order id |

Fallback joins can swap two buyers of the same plan in the same window. Log
which join was used (`exact`, `fallback`, `synthetic`) so the error rate is
visible. Do not apply the loose fallback to rows from paid sources (a wrong
match creates a false Ads conversion), and skip it for payments that started
outside the site (in-app checkouts) when the provider marks them.

## 8. Migrating off a payment provider

Lemon Squeezy is winding down (new stores closed 2026-11-16; it stops
processing payments, renewals included, on 2027-03-31; Stripe is moving its
sellers to Stripe Managed Payments). Do not choose it for new work. When moving
to Stripe Managed Payments, Paddle, Freemius, Polar or similar:

- [ ] Rebuild the webhook handler and signature check for the new provider.
- [ ] Keep `transaction_id` continuity: decide how migrated subscriptions'
      renewals map to ids so they do not look like new first purchases.
- [ ] Re-map plan ids, coupon ids and the value rule (ex-tax or gross).
- [ ] Update referral exclusions for the new checkout domain.
- [ ] Re-run the full verification recipe before and after the switch.

## 9. What breaks attribution

| Cause | Effect | Fix |
|---|---|---|
| In-app upgrade link straight to the provider's checkout | No session, UTMs lost, "(not set)"; a loose fallback join may attach it to someone else's row | Route through a site page that starts the session and posts the checkout row |
| Purchase started outside the site (emailed checkout link, provider dashboard, renewal, sales call) | No browser session to join; server event uses a synthetic client_id | Expected; tag such links with UTMs and accept "(not set)" for renewals |
| client_id missing on the server (no checkout row, analytics consent refused, store not deployed yet) | GA4 shows source "(not set)", Ads gets nothing | Capture ids at begin_checkout; accept the gap for refused consent |
| Synthetic client_id derived from a user hash | New "user" with no source | Only as last resort; log it as synthetic |
| Payment domain not excluded as referrer | Sale attributed to the payment domain | Referral exclusions |
| `session_id` missing on the MP event | Event lands outside the session; source lost | Store and send session_id |
| Event more than 72 hours late | MP drops it | Send promptly; queue and retry |
| ad_user_data DENIED on the server event | Never reaches Ads | Carry the buyer's real consent |
| Buyer clicked no ad, or outside the click window | Correctly not in Ads | Nothing; reconcile with the provider |
