# Lessons learned from a real audit

Worked example: WPMCP, a WordPress plugin sold through Freemius (overlay
checkout), with gtag/GTM on a static site, a small Node track server for
webhooks, GA4 and a new Google Ads account with an account time zone of
UTC+5. Audited in late 2026 across a Black Friday sale and a year-end sale,
then re-checked the next day in a "tracking sync" pass after a site redesign
(rows 31 onward). Account ids, customer data and prices are removed.

## Tracking

| # | What happened | Why it mattered | Fix or rule |
|---|---|---|---|
| 1 | The team's notes said purchases reached Ads through a dataLayer event and a GTM tag. The published Ads container held only the base Google tag: no conversion tag, no trigger. The one Ads conversion came from a **GA4 import** | Anyone "fixing" GTM would have added a second primary purchase action and doubled every sale | Read the published container (`gtm.js?id=`) and Ads > Goals > Conversions before changing anything. Notes drift |
| 2 | GA4 flagged that both the Google tag and the Measurement Protocol send purchase | One sale reaching GA4 twice with different ids would import into Ads twice (count "Every") | Same transaction_id rule on both paths; reconcile GA4 purchases against provider payments |
| 3 | The first sale's server purchase was dropped with `no_api_secret`: the Measurement Protocol secret went live hours later | The sale reached GA4 only because the browser event happened to work | Health endpoint that reports MP configured; alert on dropped purchases; set up the server path before the sale starts |
| 4 | The second sale's browser purchase never reached GA4 (cause never found). The server event did, but with a synthetic client_id because the checkout store did not exist yet | GA4 showed source "(not set)"; no Ads conversion | Store client_id and session_id at begin_checkout and join on the webhook. This is exactly why the server path exists |
| 5 | Server purchases always sent `ad_user_data: DENIED` | A server-only purchase could never reach Ads, even from a buyer who accepted ads | Save the consent choice with the checkout row; send the buyer's real consent |
| 6 | Sandbox payments from the server were sent as normal purchases | Test orders would count as revenue | `debug_mode` plus `traffic_type=internal` on sandbox; GA4 internal and developer filters Active |
| 7 | The coupon reported was the one in the buy link, but buyers can swap codes inside the checkout (cart recovery codes) | Wrong coupon in reports | Report the coupon the provider actually applied (id mapped to code); fall back to the link code, then to `coupon_<id>` |
| 8 | The provider has no passthrough field for a reference | The join needs a fallback: plan, licences, coupon and a 2 hour window | Log which join was used; accept that two buyers of one plan in the window can swap |
| 9 | A coupon typed in the overlay left the checkout row with no coupon, so the exact match failed | Joined sales fell back to synthetic ids | Second-choice join: accept a row with no coupon, or a payment whose coupon could not be resolved |
| 10 | UTM values with odd characters made the server reject the whole checkout row | Lost joins | Clean bad characters to `_` instead of rejecting |
| 11 | Webhook log did not record the parameters sent | The second sale's payload could only be reconstructed from code | One no-PII summary line per purchase: transaction_id, value, tax, currency, coupon, item, join type, consent, sandbox, renewal |
| 12 | Test fixtures used fixed dates | They would have aged out of the 30 day join window and failed weeks later | Fixtures relative to the run time; temp dirs removed on exit |
| 13 | A real sandbox checkout could not be run headless: sandbox mode needs a token signed with the product secret | No end to end browser test | Stub the provider callback in the page for the browser payload; validate the server side with signed webhook dry runs against `/debug/mp/collect` |
| 14 | Value: the Ads conversion value matched the ex-tax amount, not the gross | Mixed definitions make ROAS wrong | Decide ex-tax or gross once; use it on browser and server; check the first sale of each offer against the provider |
| 15 | `checkout_click` was a GA4 key event | If imported as primary, Ads would bid for clicks | Keep click events secondary in Ads |
| 16 | The coupon id map was hardcoded in two places | A new sale needed edits in several files | Build the id to code map from one config of offers; adding a sale is one config change |
| 17 | Five copies of the same promotion name string | Drift between events | One constant per promotion name |

## Google Ads

| # | What happened | Why it mattered | Fix or rule |
|---|---|---|---|
| 18 | Sale campaigns had an end date of the last day before the sale's final day, in account time (UTC+5). The coupon ended at 23:59 UTC the next day | Ads stopped about 29 hours before the sale ended and missed the whole last day | End date = the day **after** the coupon ends, in account time; a one-time rule pauses a few hours after the coupon ends |
| 19 | The scheduled pause rule ran and logged "No changes" | The campaigns were already "Ended", which the rule's status condition did not match; the rule gave false comfort | Read the rule's history after it runs; make sure the campaigns are still Enabled when it fires |
| 20 | For the next sale the end date was first set to the coupon's last day in account time, which would again stop ads about 5 hours early | Same bug, second time | Convert every sale boundary to account time and write both zones next to each other |
| 21 | A bulk upload logged "Finished with errors" with 0 changes and no error text; the same file applied cleanly on retry | Silent no-op | Always read the upload log and the change history after a bulk apply |
| 22 | Ads, a sitelink, a promotion and a callout ("Ends ...") named the old code and percent | Expired offers would have kept serving | List every coupon-bearing asset at launch; pause (not remove) them at the end |
| 23 | The sale landing page returned 404 shortly before the new ads were uploaded | Ads would have sent paid clicks to a 404 | Check the final URL returns 200 and its copy matches before enabling ads |
| 24 | Every ad landed on one sale page regardless of theme; every keyword with a score had Quality Score 3/10, landing page experience below average | Higher CPCs, lost impression share | Theme landing pages per ad group; show the offer on them |
| 25 | Location option was "presence or interest": impressions came from countries not targeted, and the only sale came from one of them | Targeting did not match the owner's intent, but the "leak" sold | Decide presence vs interest deliberately; consider targeting the countries that convert |
| 26 | Search campaigns lost 70 to 80% of impression share to rank and none to budget | Budget increases would have done nothing | Raise bids on proven keywords; fix Quality Score |
| 27 | A Demand Gen video campaign on max clicks spent mostly on mobile junk placements with no sales; a search campaign on max conversions with no conversion history bought broad match junk | Spend with no sales | Pause; judge on sales; use conversion bidding only with history |
| 28 | Demand Gen showed "interactions" far above clicks | Misleading totals | Read the Clicks column |
| 29 | Advertiser verification banner with no visible deadline | Ads can stop | Track it as an open item |
| 30 | Decision for the next review: judge on clicks, CPC, search terms and **provider sales**, not only Ads conversions; budget increases pre-approved for winners | Small accounts have too few conversions for Ads to judge alone | Review date set at change time (one week), with the criteria written down |

## Tracking sync after a redesign (next day)

Method: build the new site in a fresh worktree, serve it locally, run headless
Chromium with a fixed locale and stored consent, capture and abort every GA4,
Ads and own `/api/track/*` request across each page type and about 25 click
cases, then run the same script against production and compare. Verdict
format: "nothing that works live today is lost in the new build".

| # | What happened | Why it mattered | Fix or rule |
|---|---|---|---|
| 31 | A second GTM container held only the Google Ads base tag. Ads conversions came from the GA4 import and the account used no remarketing lists | About 40% of the page's tag weight for remarketing pings nobody used | Removed it. Tested first with `?gclid=test` and the Ads container blocked: the GA4 tag alone still set the `_gcl_aw` cookie and sent the gclid. Updated the privacy page in the same change |
| 32 | After removing the Ads tag, Ads shows the Google tag as "no recent activity" | Tempting to "fix" by adding a website purchase conversion | Expected state. Adding a website purchase action next to the GA4 import would double count every sale |
| 33 | New homepage feature cards, the features grid and plan tier cards sent no event | The redesign silently dropped tracking on new elements | Every new clickable element gets `data-track` / `data-cta`; feature navigation sends `select_content` with `content_type` and `content_id`; build check for untracked links |
| 34 | Context parameters were wrong on new pages (`site_section` "landing" for feature pages; `creative_slot` "body" for plan cards) | Reports split one thing across wrong buckets | Derive context from the URL with an explicit map; give every promotion link an explicit slot or a page-specific default |
| 35 | Any YouTube referral counted as a "video landing", including social posts on YouTube | Video and social channels mixed | Classify by `utm_medium` (`video` vs `social`), not by referrer domain alone |
| 36 | The written measurement plan said "no UTMs on Ads final URLs", but the sale ads carried them | Two rules in force; the next person cannot tell which is right | Harmless with auto-tagging (gclid wins), but pick one rule and record exceptions |
| 37 | Upgrade links inside the product's admin screens went straight to the provider's hosted checkout with UTMs | UTMs on a third-party checkout URL go nowhere; no GA session, no checkout row; the purchase reaches GA4 as "(not set)" and never reaches Ads | Route in-app upgrade links through a site page (for example `/upgrade`) that starts the GA session, posts the checkout row and then opens the checkout |
| 38 | In-app links preset the same coupons as the site, so the loose fallback join could attach an in-app purchase to another visitor's open paid checkout row | A false Ads conversion for the wrong click, and the real visitor's later purchase loses its row | Do not use the loose join for rows from paid sources; skip the fallback when the payment shows it came from inside the app |
| 39 | In-app UTMs used a different `utm_medium` per screen and campaign names unrelated to the sale | Channel reports fragmented | In-app: source `app` or product name, one medium (`in-app`, `wp-admin`), campaign = the current sale's campaign during a sale, the screen in `utm_content` |
| 40 | Organic social posts used `utm_source=x` without a medium | GA4's Organic Social rule matches a fixed list of source names; short or new names may land in Unassigned or Referral | Always set `utm_medium=social` on organic posts |
