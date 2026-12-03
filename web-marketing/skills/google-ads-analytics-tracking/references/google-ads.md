# Google Ads hygiene

## Time zones (check first, every time)

- The Ads **account time zone** is fixed at account creation and cannot be
  changed. Campaign start and end dates, ad schedules, automated rules and
  report date ranges all run in it.
- Coupons, payment providers and servers usually run in **UTC**. GA4 reports
  in the property time zone.
- Write every sale boundary in both: "coupon ends 2026-12-31 23:59:59 UTC =
  2027-01-01 04:59:59 account time (+0500)".
- A campaign end date of day D stops ads at 23:59 of D **in account time**. For
  an account east of UTC that is hours before a UTC coupon ends on the same
  date; for an account west of UTC it is hours after.

## Sale and coupon campaigns

| Step | Rule |
|---|---|
| End date | The day **after** the coupon ends, in account time, so the date never cuts the last sale hours |
| Stop | A one-time automated rule that pauses the campaigns a few hours **after** the coupon expires (for example coupon end + 1 hour) |
| Rule condition | Status "Enabled" (and "Paused" if harmless). A rule does not act on campaigns that are already "Ended", so an early end date makes the rule log "No changes" |
| After the run | Open the rule's history: it must say it changed the campaigns. Then check campaign status |
| Ad copy | Every RSA, sitelink, callout and promotion that names the code, the percent or the end date is paused or rewritten when the sale ends. Pause, do not remove, so stats stay |
| Promotion asset | Create it at launch with the code, percent and displayed dates, and an asset schedule end. Review can take hours |
| Landing page | The sale page returns 200 before ads go live, and its copy matches the ads exactly (code, percent, end date and zone). After the sale it becomes a noindex "this sale has ended" page with a link to pricing, and ads move off it |
| Pins | Pin the offer headline to position 1 only if every impression must show it; otherwise it rotates |
| Rename | Rename campaigns for the new offer (for example SALE2026 to YE2026) only after saving the old range's totals |
| Bulk uploads | After applying, read the upload log: "Finished with errors" with 0 changes and no text happens; re-preview and re-apply, then confirm the change in the change history |

## Landing pages per theme

- One landing page per ad group theme (product feature, integration,
  competitor alternative), not one page for every ad. Keyword to page
  relevance drives Quality Score; a single sale page for every theme tends to
  give "Landing page experience: Below average" and Quality Score around 3/10.
- During a sale, show the offer on the theme pages (banner or promo bar)
  instead of sending every ad to the sale page.
- Each landing page: fast, mobile friendly, the keyword in the heading, one
  primary CTA tracked with `data-track`.

## Location targeting

- "Presence: people in or regularly in your targeted locations" targets only
  people physically there.
- "Presence or interest" (the default) also includes people searching about
  the location from elsewhere. Expect impressions from other countries.
- Choose deliberately; record the choice. If sales do come from untargeted
  countries, decide whether to add them as targets rather than leaving it to
  "interest".

## Search terms and negatives

- Review the search terms report at least weekly in the first month.
- Add negatives for: jobs, free downloads you do not offer, tutorials when you
  sell software, competitor names you do not want, wrong products sharing a
  word with yours.
- Keep a shared negative keyword list at account level for universal junk.
- Broad match needs conversion history and Smart Bidding to behave. On new
  accounts start with phrase and exact.

## Bidding and budget

- Maximise conversions or target CPA needs conversion history (rough rule: 15
  to 30 conversions in 30 days). Without it, use manual CPC or maximise clicks
  with a max CPC cap, and move to conversion bidding once purchases flow.
- Impression share lost to **rank** means raise bids or improve Quality
  Score; lost to **budget** means raise budget. Do not raise budget when the
  loss is rank.
- If a keyword is "below first page bid", either raise its bid to the
  estimate or accept it will not show.
- Demand Gen, YouTube and Display with max clicks on a small budget often buy
  cheap junk clicks (mobile apps, unrelated placements) and no sales. Check
  placements and devices in the first days; pause if spend has no sales.
- Demand Gen "interactions" include engagements; read the Clicks column for
  site visits.

## Learning periods

- After launching or materially changing a campaign (bid strategy, budget by
  more than about 20 to 30%, new conversion action, many new ads), allow about
  1 to 2 weeks before judging, and avoid stacking changes in that window.
- Small budgets: wait for 15 to 30 clicks per ad group before pausing it,
  unless the search terms show it is clearly irrelevant.
- Set a review date when making a change, and write down what will be judged.

## Judging results

- The result is **sales reconciled with the payment provider**, then cost per
  sale and return on ad spend. Ads "Conversions" are only as good as the
  primary actions behind them; read Goals > Conversions before trusting the column.
- Match each Ads conversion to a provider payment by time, country and plan
  when volume is low. One real sale is evidence; one counted "conversion" is
  not, until matched.
- Clicks, CTR and CPC are diagnostics. A cheap click that never buys is not a win.
- Compare like with like: the same date range in the same time zone across
  Ads, GA4 and the provider.

## Account housekeeping

- Advertiser verification: check the banner and its deadline; ads stop if it lapses.
- Disapproved assets: check Policy details; fix or remove (claims like "no
  keys exposed" can be read as clickbait).
- Keep a change log in the repo: time with zone, what changed, why, how to
  undo, review date.
