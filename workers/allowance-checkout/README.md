# Optional allowance checkout worker

This worker is disabled until the owner configures payment credentials, a delivery profile, funded allowances, spending limits, and explicitly unfreezes spending. No personal configuration or payment credentials are included.

Install its pinned dependencies separately with `npm ci` in this directory and provision the matching Playwright Chromium browser. It is deliberately outside the main workspace dependency tree. The backend defaults to this directory; `ALLOWANCE_CHECKOUT_WORKER` can override the executable path.

Card details arrive over stdin and are not saved. Checkout enforces merchant hosts, quoted totals, one-time purchases, and challenge refusal. Merchant changes can still break automation. Test fixtures use only a local fake checkout; run `npm test` here.
