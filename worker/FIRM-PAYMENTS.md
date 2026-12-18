# Firm pricing: what is built, and what switching it on takes

Firm pricing was agreed on 18 Dec 2026. It is built and switched **off**. While it is off, firms see nothing about plans or fees, and every introduction stays free. Each introduction is still logged with the fee it would have carried, so the admin page can show what the model would have earned.

## The model

| | Price |
|---|---|
| Plan, monthly | USD 49 |
| Plan, yearly | USD 490 |
| Founding price, first 100 firms, kept while subscribed | USD 29 a month or USD 290 a year |
| No plan: introduction on a manufacturing, development or pilot brief | USD 800 |
| No plan: introduction on a lab test brief | USD 200 |
| A firm's first introduction | free |
| A brief through the firm's own link | always free |

- The fee is due only when a buyer chooses to meet the firm (the introduction).
- Claiming, the Verified tag, reading briefs, asking questions and saying yes stay free.
- Payment never changes matching or ranking.
- A plan includes:
  - every introduction;
  - demand insights for the firm's field (counts by step, scale, region and month);
  - up to 15 open capacity slots, against 5 without a plan.
- The prices live in `FIRM_PRICING` in `wrangler.toml`.
- The logic lives in `src/firmplan.js`.

## Switches

1. **Show plans and fees in the firm portal.** Set `FIRM_PRICING_ON = "1"` in `wrangler.toml`.
   - Firms can then *reserve* a plan, and a founding place counts against the 100.
   - Introductions are logged as `waived`. Nothing is charged.
2. **Show the prices on public pages.** Set `FIRM_PRICING_PUBLIC = True` in `source/gen.py`, then rebuild. This swaps in the priced "What it costs" section on /makers/for-manufacturers/. In the same PR, add a fees paragraph to the terms page and a pricing line to llms.txt.
3. **Take money.** Save the payment provider's keys as GitHub secrets, after the code below exists.
   - Once `STRIPE_SECRET_KEY` reaches the Worker, the portal says "Subscribe" instead of "Reserve".
   - The subscribe call then refuses until the checkout code exists. It never marks a plan paid without a payment.

## What taking money needs (later)

**Owner setup:**
- A Stripe account, or Paddle or Lemon Squeezy as merchant of record, which handle EU and UK VAT for a sole trader.
- The business details and a payout bank account.
- Two prices: USD 49 a month and USD 490 a year.
- Two founding prices: USD 29 and USD 290.
- One-off prices of USD 800 and USD 200 for introductions, or invoices sent from the provider.
- The keys saved as GitHub secrets `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`.
- Both names added to the secrets loop in `.github/workflows/case-matcher.yml`.
- Written clearance from the employer before any paid feature goes live.

**Code still to write:**
- In `setPlan`: create a hosted checkout session for the ref, period and price, and return its URL.
- `POST /stripe/webhook`: verify the signature, then:
  - set `firm_subs.status = 'active'` and `provider_id`;
  - mark `firm_charges` rows `paid`;
  - on cancellation or failed renewal, set the plan back to `cancelled`.
- For an introduction fee, choose one:
  - store a card at "Yes, we are interested" and charge it when the buyer accepts; or
  - send an invoice when the buyer accepts (simplest, and suits purchase orders).
- Before switching on, email reserved firms their price and the date charging starts. Nothing is charged without that notice.
