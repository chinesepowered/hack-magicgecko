// TEST STUB ONLY: a fake CoinGecko API for local end-to-end tests and UI checks.
// Coins are obviously fake ("Testcoin N"). Never point a real deployment at this.
// GET  /simple/price?ids=<id>&...   -> { <id>: { usd, last_updated_at, ... } }
// GET  /coins/markets, /search, /search/trending, /coins/<id>/market_chart
// POST /bump?usd=<price>&dt=<secs>  -> moves the price (optional) and bumps last_updated_at to now (or +dt)
// GET  /state                        -> current stub state
// STUB_DRIFT=1 makes prices random-walk and re-quote every 20s on their own.
import http from "node:http";
const PORT = Number(process.env.STUB_PORT || 4010);
const state = { usd: Number(process.env.STUB_PRICE || 2.5), lastUpdatedAt: Math.floor(Date.now() / 1000) - 5 };
const coins = Array.from({ length: 100 }, (_, i) => ({
  id: i === 0 ? "dogwifcoin" : `testcoin-${i}`,
  symbol: i === 0 ? "wif" : `tst${i}`,
  name: i === 0 ? "dogwifhat (stub)" : `Testcoin ${i}`,
  image: "",
  current_price: +(Math.exp(Math.sin(i) * 6) / 50).toPrecision(5),
  market_cap: 5e7 / (i + 1),
  market_cap_rank: 300 + i,
  total_volume: 1e6 / (i + 1),
  price_change_percentage_1h_in_currency: Math.sin(i * 3) * 2,
  price_change_percentage_24h_in_currency: Math.cos(i * 2) * 18,
  price_change_percentage_7d_in_currency: Math.sin(i) * 30,
  ath_change_percentage: -60,
  last_updated: new Date().toISOString(),
}));
if (process.env.STUB_DRIFT) {
  setInterval(() => {
    state.usd = +(state.usd * (1 + (Math.random() - 0.5) * 0.01)).toPrecision(8);
    state.lastUpdatedAt = Math.floor(Date.now() / 1000);
  }, 20_000);
}
http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  const send = (code, body) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
  const p = u.pathname;
  if (req.method === "POST" && p.endsWith("/bump")) {
    if (u.searchParams.get("usd")) state.usd = Number(u.searchParams.get("usd"));
    const dt = Number(u.searchParams.get("dt") || 0);
    state.lastUpdatedAt = Math.max(state.lastUpdatedAt + 1, Math.floor(Date.now() / 1000) + dt);
    return send(200, state);
  }
  if (p.endsWith("/state")) return send(200, state);
  if (p.endsWith("/simple/price")) {
    const out = {};
    for (const id of (u.searchParams.get("ids") || "").split(",").filter(Boolean)) {
      out[id] = { usd: state.usd, usd_market_cap: 1e9, usd_24h_vol: 1e7, usd_24h_change: 1.23, last_updated_at: state.lastUpdatedAt };
    }
    return send(200, out);
  }
  if (p.endsWith("/coins/markets")) {
    const ids = u.searchParams.get("ids");
    const rows = ids ? coins.filter((c) => ids.split(",").includes(c.id)) : coins;
    return send(200, rows.map((c) => (c.id === "dogwifcoin" ? { ...c, current_price: state.usd } : c)));
  }
  if (p.endsWith("/search/trending")) return send(200, { coins: coins.slice(0, 10).map((c) => ({ item: { id: c.id, name: c.name, symbol: c.symbol, thumb: "", market_cap_rank: c.market_cap_rank } })) });
  if (p.endsWith("/search")) return send(200, { coins: coins.slice(0, 8).map((c) => ({ id: c.id, name: c.name, symbol: c.symbol, thumb: "", market_cap_rank: c.market_cap_rank })) });
  const m = p.match(/\/coins\/([^/]+)\/market_chart$/);
  if (m) {
    const now = Date.now();
    const prices = Array.from({ length: 288 }, (_, i) => [now - (288 - i) * 300_000, state.usd * (1 + Math.sin(i / 20) * 0.05 + Math.sin(i / 3) * 0.01)]);
    return send(200, { prices });
  }
  send(404, { error: "stub: unknown path " + p });
}).listen(PORT, "127.0.0.1", () => console.log("CoinGecko TEST STUB on", PORT));
