// Read-only CoinGecko proxy. Keeps the API key on the server and caches
// responses so many players share a small number of upstream calls.
import { NextResponse } from "next/server";
import { cg, getQuote, CoinGeckoError } from "@/lib/coingecko";

export const dynamic = "force-dynamic";

const ID_RE = /^[a-z0-9-]{1,32}$/;

interface MarketRow {
  id: string;
  symbol: string;
  name: string;
  image: string;
  current_price: number | null;
  market_cap: number | null;
  market_cap_rank: number | null;
  total_volume: number | null;
  price_change_percentage_1h_in_currency?: number | null;
  price_change_percentage_24h_in_currency?: number | null;
  price_change_percentage_7d_in_currency?: number | null;
  ath?: number | null;
  ath_change_percentage?: number | null;
  last_updated?: string;
}

function slimMarket(r: MarketRow) {
  return {
    id: r.id,
    symbol: r.symbol,
    name: r.name,
    image: r.image,
    price: r.current_price,
    marketCap: r.market_cap,
    rank: r.market_cap_rank,
    volume: r.total_volume,
    change1h: r.price_change_percentage_1h_in_currency ?? null,
    change24h: r.price_change_percentage_24h_in_currency ?? null,
    change7d: r.price_change_percentage_7d_in_currency ?? null,
    athChange: r.ath_change_percentage ?? null,
    lastUpdated: r.last_updated ?? null,
  };
}

export async function GET(req: Request, ctx: { params: Promise<{ action: string }> }) {
  const { action } = await ctx.params;
  const url = new URL(req.url);
  try {
    switch (action) {
      // Coins ranked ~250-1250 by market cap: the long tail.
      case "longtail": {
        const page = Math.min(25, Math.max(1, Number(url.searchParams.get("page")) || 3));
        const rows = await cg<MarketRow[]>(
          "/coins/markets",
          {
            vs_currency: "usd",
            order: "market_cap_desc",
            per_page: "100",
            page: String(page),
            price_change_percentage: "1h,24h,7d",
          },
          120_000,
        );
        return NextResponse.json({ page, coins: rows.filter((r) => ID_RE.test(r.id)).map(slimMarket) });
      }
      case "top": {
        const rows = await cg<MarketRow[]>(
          "/coins/markets",
          {
            vs_currency: "usd",
            order: "market_cap_desc",
            per_page: "50",
            page: "1",
            price_change_percentage: "1h,24h,7d",
          },
          120_000,
        );
        return NextResponse.json({ coins: rows.filter((r) => ID_RE.test(r.id)).map(slimMarket) });
      }
      case "trending": {
        const res = await cg<{ coins: { item: { id: string; name: string; symbol: string; thumb: string; market_cap_rank: number | null } }[] }>(
          "/search/trending",
          {},
          300_000,
        );
        return NextResponse.json({
          coins: res.coins
            .map((c) => c.item)
            .filter((i) => ID_RE.test(i.id))
            .map((i) => ({ id: i.id, name: i.name, symbol: i.symbol, image: i.thumb, rank: i.market_cap_rank })),
        });
      }
      case "search": {
        const q = (url.searchParams.get("q") || "").trim().slice(0, 40);
        if (q.length < 2) return NextResponse.json({ coins: [] });
        const res = await cg<{ coins: { id: string; name: string; symbol: string; thumb: string; market_cap_rank: number | null }[] }>(
          "/search",
          { query: q },
          300_000,
        );
        return NextResponse.json({
          coins: res.coins
            .filter((c) => ID_RE.test(c.id))
            .slice(0, 25)
            .map((c) => ({ id: c.id, name: c.name, symbol: c.symbol, image: c.thumb, rank: c.market_cap_rank })),
        });
      }
      case "quote": {
        const id = url.searchParams.get("id") || "";
        return NextResponse.json(await getQuote(id, 10_000));
      }
      case "info": {
        const id = url.searchParams.get("id") || "";
        if (!ID_RE.test(id)) throw new CoinGeckoError("Bad coin id", 400);
        const rows = await cg<MarketRow[]>(
          "/coins/markets",
          { vs_currency: "usd", ids: id, price_change_percentage: "1h,24h,7d" },
          60_000,
        );
        if (!rows[0]) throw new CoinGeckoError("Unknown coin", 404);
        return NextResponse.json(slimMarket(rows[0]));
      }
      case "chart": {
        const id = url.searchParams.get("id") || "";
        if (!ID_RE.test(id)) throw new CoinGeckoError("Bad coin id", 400);
        const res = await cg<{ prices: [number, number][] }>(
          `/coins/${id}/market_chart`,
          { vs_currency: "usd", days: "1" },
          180_000,
        );
        return NextResponse.json({ prices: res.prices });
      }
      default:
        return NextResponse.json({ error: "Unknown action" }, { status: 404 });
    }
  } catch (e) {
    const status = e instanceof CoinGeckoError ? e.status : 502;
    return NextResponse.json({ error: (e as Error).message }, { status });
  }
}
