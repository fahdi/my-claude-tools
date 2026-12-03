# Event design

Use GA4's recommended event names wherever one fits. Custom events only for
actions GA4 has no name for. Agree the list before writing code and keep it in
the repo (a table like the one below).

## Naming conventions

- `snake_case`, verb first or object_verb, at most 40 characters: `cta_click`,
  `file_download`, `github_download`, `newsletter_signup`.
- Parameter names `snake_case`, at most 40 characters; values at most 100
  characters. No PII in names or values.
- Same name for the same action everywhere (site, GTM, server). Do not create
  `buy_click`, `checkout_click` and `cta_checkout` for one thing.
- Add a site-wide context parameter if it helps reporting (for example
  `site_section` set from the URL), registered once as a custom dimension.
- Never reuse a recommended event name with a different meaning.

## Ecommerce events (GA4 recommended)

| Event | When | Required or key parameters |
|---|---|---|
| `view_promotion` | A promo bar, banner or sale card is seen | `promotion_id`, `promotion_name`, `creative_name`, `creative_slot`, `items` |
| `select_promotion` | A promotion is clicked | same as above |
| `view_item_list` / `select_item` | A pricing table or plan list is shown / a plan is chosen | `item_list_id`, `item_list_name`, `items` |
| `view_item` | A product or plan detail is shown | `currency`, `value`, `items` |
| `add_to_cart` | Stores with a cart | `currency`, `value`, `items` |
| `begin_checkout` | The checkout opens (overlay or redirect) | `currency`, `value`, `coupon`, `items` |
| `add_payment_info` | Optional, if the checkout exposes it | `currency`, `value`, `payment_type` |
| `purchase` | Payment confirmed | `transaction_id`, `currency`, `value`, `tax`, `coupon`, `items` |
| `refund` | Refund issued (server) | `transaction_id`, `value`, `currency` |

Item fields: `item_id`, `item_name`, `price`, `quantity`, `discount`,
`coupon`, `item_variant` (for example billing cycle), `item_category`, and
`promotion_id` / `promotion_name` when the item came from a promotion.

Promotion fields:

- `promotion_id`: stable code, usually the coupon or campaign code (`SALE20`).
- `promotion_name`: human name (`Year-end sale 20% off`). Keep it in one
  constant; five copies of the same string drift.
- `creative_name`: which creative (`pro-annual-10`, `hero-banner-v2`).
- `creative_slot`: where (`promo_bar`, `pricing_card`, `sale_page_hero`).

Example `purchase`:

```js
gtag('event', 'purchase', {
  transaction_id: 'sub_12345',          // same rule on the server
  value: 80.00, tax: 16.00, currency: 'USD',
  coupon: 'SALE20',                     // the code actually applied, not the one in the link
  items: [{
    item_id: 'pro_annual_10', item_name: 'Pro annual, 10 sites',
    item_variant: 'annual', price: 80.00, discount: 20.00, quantity: 1,
    coupon: 'SALE20', promotion_id: 'SALE20', promotion_name: 'Year-end sale 20% off'
  }]
});
```

Rules for purchase:

- `transaction_id`: one documented rule, shared by browser and server.
- `coupon`: take it from the provider's success data (applied coupon id mapped
  to code) because buyers can swap codes inside the checkout. Fall back to the
  link's code, then to an id-based placeholder like `coupon_<id>`.
- `value`: ex-tax or gross, decided once (see architecture.md).
- Sandbox or test payments: add `debug_mode: true` and `traffic_type: 'internal'`.
- Fire once. Guard the callback so a re-render or a second callback does not
  send it twice.

## CTA, outbound and download events

Enhanced measurement already sends `click` (outbound), `file_download`,
`scroll`, `form_start`/`form_submit` and `video_*`. Turn off the ones you
replace with your own to avoid two events for one click.

Custom events worth adding:

| Event | Parameters |
|---|---|
| `cta_click` | `cta_id`, `cta_text`, `cta_location`, `link_url` |
| `checkout_click` (if the checkout is on another domain) | `item_id`, `coupon`, `cta_location` |
| `outbound_click` (for specific partners) | `link_domain`, `link_url`, `cta_location` |
| `github_download` / `file_download` | `file_name`, `file_extension`, `link_url` |
| `select_content` (recommended; navigation to features, docs, case studies) | `content_type`, `content_id`, `cta_location` |
| `generate_lead`, `sign_up` (recommended names) | `method`, `value` if meaningful |

## Data attributes pattern on links

Mark links in markup and use one listener, so new pages get tracking without code:

```html
<a href="/checkout?plan=pro_annual_10&coupon=SALE20"
   data-track="checkout_click"
   data-item-id="pro_annual_10"
   data-coupon="SALE20"
   data-cta-location="pricing_card">Buy</a>
```

```js
document.addEventListener('click', e => {
  const el = e.target.closest('[data-track]');
  if (!el) return;
  const p = {};
  for (const [k, v] of Object.entries(el.dataset)) {
    if (k === 'track') continue;
    p[k.replace(/[A-Z]/g, c => '_' + c.toLowerCase())] = v;  // itemId -> item_id
  }
  p.link_url = el.href;
  gtag('event', el.dataset.track, { ...p, transport_type: 'beacon' });
  // GTM: dataLayer.push({ event: el.dataset.track, ...p });
});
```

- Use `transport_type: 'beacon'` (gtag) so the hit survives navigation.
- Promotion impressions: an `IntersectionObserver` on `[data-promotion-id]`
  that sends `view_promotion` once per element per page.
- Keep a build check that fails when a buy link has no `data-track`, so a
  redesign cannot silently drop it. New cards, tiles and buttons need the
  attribute too; a redesign that adds clickable elements without it loses
  their clicks.
- Derive context parameters (`site_section`, default `creative_slot`) from an
  explicit URL map, and classify landings by `utm_medium` rather than by
  referrer domain (a YouTube social post is `social`, not `video`).
- Downloads: if a download goes through your own redirect endpoint, count the
  definitive `file_download` on the server there; ad blockers cannot drop it.

## Deduplication

| Duplicate source | Guard |
|---|---|
| Browser and server purchase | Same `transaction_id` on both |
| Repeated webhooks | Store processed provider event ids; ignore repeats |
| Success callback firing twice | A per-transaction flag in `sessionStorage` |
| Thank-you page reload | Same flag, or fire from the callback instead of the page |
| gtag and GTM both loading one measurement id | Remove one |
| GA4 import and native Ads tag both primary | Make one secondary |

## Debugging

- **GA4 DebugView**: enable with the Google Tag Assistant, `debug_mode: true`
  on events, or `?gtm_debug=x` with GTM preview. Shows events and parameters
  within seconds; standard reports lag up to a day.
- **Tag Assistant** (tagassistant.google.com): which tags fired, consent state
  per hit.
- **Network capture**: GA4 hits go to `*/g/collect` with `en=<event>`,
  `ep.<param>=` (string), `epn.<param>=` (number), `pr1=` (item 1, with
  `id`, `nm`, `pr`, `qt`, `cp` coupon, `pi` promotion id, `pn` promotion name),
  `cu=` currency, `gcs`/`gcd` consent state. Ads hits go to
  `googleadservices.com/pagead/conversion` or `google.com/ccm/collect`.
  Capture and abort them in tests so nothing reaches production data (see
  audit-checklist.md).
- **Measurement Protocol**: validate with `/debug/mp/collect`; it returns
  `validationMessages`. The live endpoint always answers 204.
- **Realtime report** for a quick production smoke test after deploy.
