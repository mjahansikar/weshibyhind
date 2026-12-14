// WESHI by HIND - Ziina checkout (Cloudflare Worker)
//
// Keeps the Ziina API key secret. The website sends only the fabric id and
// quantity; this worker reads the price from the live website itself, so a
// customer cannot change the amount.
//
// Settings (Cloudflare > Worker > Settings > Variables and Secrets):
//   ZIINA_KEY   (Secret)    your Ziina API key
//   SITE_URL    (Text)      https://mjahansikar.github.io/weshibyhind/
//   ZIINA_TEST  (Text)      "true" for test payments, "false" for real money
//   MAX_QTY     (Text, optional) largest quantity per order, default 20

const ZIINA = "https://api-v2.ziina.com/api";

export default {
  async fetch(req, env) {
    const site = new URL(env.SITE_URL);
    const cors = {
      "Access-Control-Allow-Origin": site.origin,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin",
    };
    const json = (obj, status = 200) =>
      new Response(JSON.stringify(obj), { status, headers: { ...cors, "Content-Type": "application/json" } });

    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const url = new URL(req.url);

    try {
      if (req.method === "GET" && url.pathname === "/") return json({ ok: true, test: env.ZIINA_TEST !== "false" });

      if (req.method === "POST" && url.pathname === "/checkout") {
        const body = await req.json().catch(() => ({}));
        const id = String(body.id || "").slice(0, 80);
        const maxQ = Math.max(1, parseInt(env.MAX_QTY || "20", 10));
        const qty = Math.min(maxQ, Math.max(1, parseInt(body.qty, 10) || 1));
        const clean = (s, n) => String(s || "").replace(/[\r\n\t]+/g, " ").replace(/[<>]/g, "").trim().slice(0, n);
        const name = clean(body.name, 60), phone = clean(body.phone, 30), address = clean(body.address, 160);
        const lang = body.lang === "ar" ? "ar" : "en";
        if (!name || phone.replace(/\D/g, "").length < 7) return json({ error: "details" }, 400);

        const fabric = (await loadFabrics(env)).find((f) => f.id === id);
        if (!fabric) return json({ error: "not_found" }, 404);
        if (fabric.badge === "Sold out") return json({ error: "sold_out" }, 409);
        const price = Number(fabric.pricePerPiece);
        if (!(price > 0)) return json({ error: "no_price" }, 409);

        const amountFils = Math.round(price * qty * 100);
        if (amountFils < 200) return json({ error: "too_small" }, 409);

        const back = (q) => {
          const u = new URL(site.href);
          u.search = q + (lang === "ar" ? "&lang=ar" : "");
          return u.href;
        };
        const message = clean(`WESHI by HIND | ${fabric.name} x ${qty} | ${name} | ${phone}${address ? " | " + address : ""}`, 240);

        const r = await fetch(ZIINA + "/payment_intent", {
          method: "POST",
          headers: { Authorization: "Bearer " + env.ZIINA_KEY, "Content-Type": "application/json" },
          body: JSON.stringify({
            amount: amountFils,
            currency_code: "AED",
            message,
            success_url: back("pay=ok&pi={PAYMENT_INTENT_ID}"),
            cancel_url: back("pay=cancel"),
            failure_url: back("pay=fail"),
            test: env.ZIINA_TEST !== "false",
          }),
        });
        const pi = await r.json().catch(() => ({}));
        if (!r.ok || !pi.redirect_url) {
          console.log("ziina create failed", r.status, JSON.stringify(pi).slice(0, 500));
          return json({ error: "gateway" }, 502);
        }
        return json({ url: pi.redirect_url, id: pi.id });
      }

      if (req.method === "GET" && url.pathname === "/status") {
        const id = (url.searchParams.get("id") || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 80);
        if (!id) return json({ error: "id" }, 400);
        const r = await fetch(ZIINA + "/payment_intent/" + id, { headers: { Authorization: "Bearer " + env.ZIINA_KEY } });
        const pi = await r.json().catch(() => ({}));
        if (!r.ok) return json({ error: "not_found" }, 404);
        return json({ status: pi.status, amount: (pi.amount || 0) / 100, currency: pi.currency_code, message: pi.message || "" });
      }

      return json({ error: "not_found" }, 404);
    } catch (e) {
      console.log("worker error", String(e));
      return json({ error: "server" }, 500);
    }
  },
};

// Reads the fabric list (with prices) from the published website. Cached for 60 seconds.
let cache = { at: 0, list: [] };
async function loadFabrics(env) {
  if (Date.now() - cache.at < 60000 && cache.list.length) return cache.list;
  const r = await fetch(new URL("index.html", env.SITE_URL).href, { cf: { cacheTtl: 60 } });
  const html = await r.text();
  const m = html.match(/<script id="data" type="application\/json">([\s\S]*?)<\/script>/);
  if (!m) throw new Error("data block not found on site");
  const data = JSON.parse(m[1]);
  cache = { at: Date.now(), list: Array.isArray(data.fabrics) ? data.fabrics : [] };
  return cache.list;
}
