# UTM conventions

UTMs exist to make GA4's source / medium / campaign reports readable. They only
work if everyone writes them the same way.

## Rules

- Lowercase only. GA4 is case sensitive: `Google` and `google` are two sources.
- No spaces; use `_` inside values, `-` only where it reads better (slugs).
  ASCII letters, digits, `_`, `-`, `.`. Clean anything else on the server side
  before storing it.
- `utm_source` = who sends the visit (a site, platform or list): `google`,
  `bing`, `linkedin`, `newsletter`, `partner_name`.
- `utm_medium` = the channel type, from a fixed list that matches GA4's
  default channel grouping: `cpc`, `paid_social`, `display`, `email`,
  `social`, `referral`, `affiliate`, `video`, `qr`.
- `utm_campaign` = the campaign or offer, stable for its lifetime:
  `yearend2026`, `launch_v2`, `evergreen_search`. Never put the date of a
  single post here.
- `utm_content` = which creative or link inside the campaign:
  `hero_cta`, `footer_link`, `ad_variant_b`, `post_2026_12_03`.
- `utm_term` = keyword, for paid search on engines without auto-tagging.
- Organic social posts always carry `utm_medium=social`. GA4's Organic Social
  channel matches a fixed list of source names; without the medium a short or
  new source name (`x`, a new network) can fall into Unassigned or Referral.
- Never UTM internal links. A UTM on an internal link starts a new session and
  overwrites the real source.
- No personal data (emails, names, user ids) in any parameter.
- Keep a shared UTM sheet or file with every campaign value in use.

## Per-channel patterns

| Channel | source | medium | campaign | content |
|---|---|---|---|---|
| Google Ads | (auto-tagging: none needed) or `google` | `cpc` | campaign slug | ad group or ad |
| Microsoft Ads | `bing` | `cpc` | campaign slug | ad group |
| Paid social | `facebook`, `linkedin`, `x`, `reddit` | `paid_social` | campaign slug | ad or creative |
| Organic social post | `linkedin`, `x`, `youtube` | `social` | topic or offer | post date or id |
| Newsletter | `newsletter` (or the list name) | `email` | issue or offer | link position |
| Transactional or cart-recovery email | provider or `app` | `email` | `cart_recovery`, `onboarding` | step |
| Partner or affiliate | partner slug | `referral` or `affiliate` | program or offer | placement |
| Directory or marketplace listing | listing site | `referral` | `listing` | page |
| In-app upgrade links (plugin, SaaS dashboard, mobile app) | `app` or the product name | one fixed value: `in-app`, `wp-admin` | the current sale's campaign during a sale, else `upsell` | the screen (`upgrade_page`, `banner`, `plugins_list`) |
| QR codes, print, events | `event_name` or `print` | `qr` | offer | placement |

Per content type:

- Blog post shared in several places: same `utm_campaign` (the post slug),
  different `utm_source` and `utm_content` per place.
- Sale: one campaign value for the whole sale (`yearend2026`) on every channel,
  so one filter shows all its traffic.

UTMs only work on pages that run your tag. UTMs on a third-party checkout URL
(a provider's hosted checkout) are lost. Send in-app and email buy links to a
page on your own site that starts the session, records the checkout row and
then opens the checkout.

## Google Ads: auto-tagging, gclid and UTMs

- Keep **auto-tagging on**. It adds `gclid` (and `gbraid` / `wbraid`), which is
  what links a GA4 session to the exact click and makes Ads conversions work.
  GA4 reads source / medium from the gclid as `google / cpc` with the Ads
  campaign name.
- Do not strip query parameters on redirects: a redirect that drops `gclid`
  breaks attribution. Test every final URL with `?gclid=test` and check it
  survives to the landing page.
- When gclid is present, GA4 takes source, medium and campaign from the linked
  Ads data rather than from manual UTMs on the same URL. UTMs are still useful
  for tools that cannot read gclid (server logs, checkout stores, CRM, Slack
  sale cards), so matching UTMs do no harm.
- **Final URL suffix vs inline UTMs**: put UTMs in the account or campaign
  level **Final URL suffix** (`utm_source=google&utm_medium=cpc&utm_campaign={_campaign}`
  with a custom parameter, or `{campaignid}` ValueTrack) rather than inline in
  every ad's final URL. One place to change, no edits to ads (editing an ad's
  final URL resets its review and stats). Inline UTMs are acceptable for a
  short sale where every ad already points at one sale page. Write the
  chosen rule in the measurement plan and record exceptions.
- ValueTrack helpers: `{campaignid}`, `{adgroupid}`, `{creative}`,
  `{keyword}`, `{matchtype}`, `{device}`, `{network}`.
- Never use `utm_source=google&utm_medium=organic` on ads; it mixes paid into
  organic reports.
