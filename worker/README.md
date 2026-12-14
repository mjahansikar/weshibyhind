# Ziina card payments for WESHI by HIND

The website cannot hold the Ziina API key, because anyone can read a GitHub Pages site's code.
This small Cloudflare Worker (free plan is enough) keeps the key secret and creates the Ziina payment.
It reads each fabric's price from the live website, so a customer cannot change the amount.

## One-time setup (about 10 minutes)

1. Sign in at dash.cloudflare.com (free account).
2. Go to **Workers & Pages → Create → Create Worker**. Name it `weshi-pay` and press **Deploy**.
3. Press **Edit code**, delete everything, paste the whole of `ziina-worker.js`, and press **Deploy**.
4. Open the worker's **Settings → Variables and Secrets** and add:
   | Name | Type | Value |
   |---|---|---|
   | `ZIINA_KEY` | Secret | your Ziina API key |
   | `SITE_URL` | Text | `https://mjahansikar.github.io/weshibyhind/` |
   | `ZIINA_TEST` | Text | `true` (test payments, no money taken) |
5. Copy the worker address, e.g. `https://weshi-pay.yourname.workers.dev`.
6. On the website open `#admin`, paste that address in **Ziina checkout address**, and save.

## Test, then go live

- With `ZIINA_TEST=true`, the Ziina page accepts any card number and charges nothing.
- When everything works, change `ZIINA_TEST` to `false` in Cloudflare. Real payments start immediately.
- To switch card payment off, empty the checkout address in the admin panel.

## What the customer sees

Fabric → quantity → **Buy now** → name, mobile, address → **Pay securely** → Ziina page (card, Apple Pay, Google Pay) → back to the site with a thank-you message.
Each payment in your Ziina app shows: fabric, quantity, customer name and mobile (and address if given).

Prices come from the website, so a price you change in the admin panel is used for payments within about a minute.
