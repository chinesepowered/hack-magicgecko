// Server-only CoinGecko client. The API key stays on the server (env var);
// the browser only ever talks to our /api/coins/* routes.
import "server-only";

const TIER = (process.env.COINGECKO_API_TIER || "demo").toLowerCase();
const KEY = process.env.COINGECKO_API_KEY || "";
// COINGECKO_BASE_URL is only for local tests against a stub server; never set it in production.
const BASE =
  process.env.COINGECKO_BASE_URL ||
  (KEY && TIER === "pro" ? "https://pro-api.coingecko.com/api/v3" : "https://api.coingecko.com/api/v3");
const KEY_HEADER = TIER === "pro" ? "x-cg-pro-api-key" : "x-cg-demo-api-key";

type CacheEntry = { at: number; value: unknown; pending?: Promise<unknown> };
const cache = new Map<string, CacheEntry>();

export class CoinGeckoError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

/** GET a CoinGecko path with an in-memory cache (per server instance). */
export async function cg<T>(path: string, params: Record<string, string>, ttlMs: number): Promise<T> {
  const qs = new URLSearchParams(params).toString();
  const url = `${BASE}${path}${qs ? `?${qs}` : ""}`;
  const hit = cache.get(url);
  const now = Date.now();
  if (hit && now - hit.at < ttlMs) return hit.value as T;
  if (hit?.pending) return hit.pending as Promise<T>;

  const pending = (async () => {
    const res = await fetch(url, {
      headers: { accept: "application/json", ...(KEY ? { [KEY_HEADER]: KEY } : {}) },
      cache: "no-store",
    });
    if (!res.ok) {
      // Serve stale data on rate limits rather than failing the game.
      if (hit && res.status === 429) return hit.value;
      throw new CoinGeckoError(`CoinGecko ${res.status} for ${path}`, res.status);
    }
    const value = await res.json();
    cache.set(url, { at: Date.now(), value });
    return value;
  })();
  cache.set(url, { at: hit?.at ?? 0, value: hit?.value, pending });
  try {
    return (await pending) as T;
  } catch (e) {
    if (hit) cache.set(url, { at: hit.at, value: hit.value });
    else cache.delete(url);
    throw e;
  }
}

export interface Quote {
  id: string;
  usd: number;
  lastUpdatedAt: number; // unix seconds, CoinGecko's own timestamp
  change24h: number | null;
  marketCap: number | null;
  volume24h: number | null;
}

/** Live quote with CoinGecko's own last-updated timestamp. Short cache. */
export async function getQuote(id: string, ttlMs = 5_000): Promise<Quote> {
  if (!/^[a-z0-9-]{1,32}$/.test(id)) throw new CoinGeckoError("Bad coin id", 400);
  const res = await cg<Record<string, Record<string, number>>>(
    "/simple/price",
    {
      ids: id,
      vs_currencies: "usd",
      include_last_updated_at: "true",
      include_24hr_change: "true",
      include_market_cap: "true",
      include_24hr_vol: "true",
      precision: "full",
    },
    ttlMs,
  );
  const row = res[id];
  if (!row || typeof row.usd !== "number") throw new CoinGeckoError(`No USD price for ${id}`, 404);
  return {
    id,
    usd: row.usd,
    lastUpdatedAt: row.last_updated_at,
    change24h: row.usd_24h_change ?? null,
    marketCap: row.usd_market_cap ?? null,
    volume24h: row.usd_24h_vol ?? null,
  };
}

export const isKeyConfigured = () => Boolean(KEY);
