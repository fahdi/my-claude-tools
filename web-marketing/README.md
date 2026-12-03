# Web Marketing

Skills for the measurement side of running a website: tags, events, campaign
links and ad accounts. Skills load lazily, so only their descriptions sit in
context until a task needs them.

---

## Setup

As a plugin (recommended, updates with the marketplace):

```
/plugin marketplace add fahdi/my-claude-tools
/plugin install web-marketing@my-claude-tools
```

As a standalone skill, without the plugin system:

```bash
git clone https://github.com/fahdi/my-claude-tools ~/Code/my-claude-tools
ln -s ~/Code/my-claude-tools/web-marketing/skills/google-ads-analytics-tracking \
      ~/.claude/skills/google-ads-analytics-tracking
```

The symlink keeps the skill current with `git pull`. Copy the folder instead
if you want a frozen version. Use one path or the other, not both, or the
skill shows up twice.

---

## Skills

### `google-ads-analytics-tracking`

A playbook for any website that sells something and runs Google Ads: count
every sale exactly once, join it to the session that produced it, and let Ads
bid on sales rather than clicks.

It covers:

- Architecture: gtag.js vs Google Tag Manager, GA4 as source of truth, Ads
  conversions as GA4 imports vs native tags, double counting, consent mode v2,
  and server-side purchases from payment webhooks via the GA4 Measurement
  Protocol, joined to the browser's client and session ids.
- Event design: GA4 ecommerce and promotion events, CTA, outbound and download
  events, naming, a data attributes pattern, deduplication and debugging.
- UTM conventions per channel and content type, auto-tagging and final URL suffix.
- Google Ads hygiene for sale and coupon campaigns: time zones, end dates and
  pause rules, assets that name a coupon, landing pages, location targeting,
  search terms, bidding, learning periods and judging on sales.
- An audit checklist, a Playwright verification recipe (with a capture script
  that records and aborts every GA4 and Ads hit), and a release checklist item.
- Lessons learned from a real audit, anonymised.

It triggers on GA4, GTM, gtag, conversions, UTMs, consent mode, Measurement
Protocol, Google Ads campaigns, "sales are not showing in Analytics", and site
redesigns that might break tracking.

The capture script needs Playwright in the project you run it from
(`npm i -D playwright && npx playwright install chromium`).

---

## Files

```
web-marketing/
├── .claude-plugin/
│   └── plugin.json
├── README.md
└── skills/
    └── google-ads-analytics-tracking/
        ├── SKILL.md
        ├── references/
        │   ├── architecture.md
        │   ├── events.md
        │   ├── utm.md
        │   ├── google-ads.md
        │   ├── audit-checklist.md
        │   └── lessons-learned.md
        └── scripts/
            └── capture-tracking.mjs
```

Adding another skill means adding a sibling directory under `skills/` with its
own `SKILL.md`; no manifest change is needed.

---

## License

MIT.
