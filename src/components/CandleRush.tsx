"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Capybara, { capyLine, type Mood } from "./Capybara";
import Attribution from "./Attribution";
import PriceChart, { type Pt } from "./PriceChart";
import {
  OnchainGame,
  PracticeGame,
  fetchJson,
  getQuote,
  type Game,
  type GameView,
  type Quote,
  type TxLog,
} from "@/lib/game";
import { DIR_DOWN, DIR_UP, MIN_STAKE, OUTCOME_LOSS, OUTCOME_TIE, OUTCOME_WIN, ROUND_SECS } from "@/lib/candle";
import { ONCHAIN, explorerAccount, explorerTx } from "@/lib/config";

interface Coin {
  id: string;
  name: string;
  symbol: string;
  image?: string;
  price?: number | null;
  rank?: number | null;
  change24h?: number | null;
  change1h?: number | null;
  change7d?: number | null;
  marketCap?: number | null;
  volume?: number | null;
}

type Tab = "longtail" | "trending" | "top" | "search";

const fmtUsd = (v: number | null | undefined) => {
  if (v == null || !Number.isFinite(v)) return "-";
  if (v >= 1) return `$${v.toLocaleString(undefined, { maximumFractionDigits: 4 })}`;
  if (v >= 0.0001) return `$${v.toPrecision(4)}`;
  return `$${v.toExponential(3)}`;
};
const fmtBig = (v: number | null | undefined) => {
  if (v == null) return "-";
  if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(1)}K`;
  return `$${v.toFixed(0)}`;
};
const fmtPct = (v: number | null | undefined, digits = 2) =>
  v == null || !Number.isFinite(v) ? "-" : `${v >= 0 ? "+" : ""}${v.toFixed(digits)}%`;
const short = (s: string) => `${s.slice(0, 4)}...${s.slice(-4)}`;

/** Plain-language takeaways from a finished round, built from CoinGecko market data. */
function lessons(coin: Coin | null, last: NonNullable<GameView["last"]>): string[] {
  const out: string[] = [];
  const move = ((last.exitPrice - last.entryPrice) / last.entryPrice) * 100;
  if (last.outcome === OUTCOME_TIE) {
    out.push("CoinGecko's price didn't change during your round. Quiet coins are hard to call.");
  } else {
    out.push(`${coin?.symbol?.toUpperCase() ?? last.coinId} moved ${fmtPct(move, 3)} while you watched.`);
  }
  if (coin?.rank && coin.rank > 300) {
    out.push(`It ranks #${coin.rank} by market cap. Small caps can swing hard on a few trades.`);
  }
  if (coin?.volume && coin?.marketCap) {
    const turnover = (coin.volume / coin.marketCap) * 100;
    if (turnover < 2) out.push(`Only ${turnover.toFixed(1)}% of its market cap traded today, so prices can jump in gaps.`);
    else if (turnover > 50) out.push(`${turnover.toFixed(0)}% of its market cap traded in 24h. That's a very busy coin.`);
  }
  if (coin?.change24h != null && Math.abs(coin.change24h) > 15) {
    out.push(`It moved ${fmtPct(coin.change24h, 1)} in 24 hours. Big swings cut both ways.`);
  }
  return out.slice(0, 3);
}

export default function CandleRush() {
  const gameRef = useRef<Game | null>(null);
  const [view, setView] = useState<GameView | null>(null);
  const [status, setStatus] = useState("Waking Kapi up...");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [logs, setLogs] = useState<TxLog[]>([]);

  const [tab, setTab] = useState<Tab>("longtail");
  const [page, setPage] = useState(3);
  const [coins, setCoins] = useState<Coin[]>([]);
  const [query, setQuery] = useState("");
  const [coin, setCoin] = useState<Coin | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [history, setHistory] = useState<Pt[]>([]);
  const [live, setLive] = useState<Pt[]>([]);
  const [stake, setStake] = useState(100);
  const [now, setNow] = useState(() => Date.now());
  const [mood, setMood] = useState<Mood>("idle");
  const [seed, setSeed] = useState(0);

  const log = useCallback((l: TxLog) => setLogs((x) => [l, ...x].slice(0, 30)), []);
  const [recent, setRecent] = useState<NonNullable<GameView["last"]>[]>([]);

  // ------------------------------------------------------------ boot
  useEffect(() => {
    const g: Game = ONCHAIN ? new OnchainGame() : new PracticeGame();
    gameRef.current = g;
    g.init(log, setStatus)
      .then((v) => {
        setView(v);
        setStatus("");
        if (v.round) setMood("focus");
      })
      .catch((e) => {
        setError((e as Error).message);
        setStatus("");
      });
  }, [log]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);

  // ------------------------------------------------------------ coin lists
  useEffect(() => {
    if (tab === "search") return;
    const url = tab === "longtail" ? `/api/coins/longtail?page=${page}` : `/api/coins/${tab}`;
    fetchJson<{ coins?: Coin[]; error?: string }>(url).then(({ body }) => {
      if (body.coins) setCoins(body.coins);
      else setError(body.error || "Could not load coins from CoinGecko");
    });
  }, [tab, page]);

  useEffect(() => {
    if (tab !== "search") return;
    const q = query.trim();
    if (q.length < 2) {
      setCoins([]);
      return;
    }
    const t = setTimeout(() => {
      fetchJson<{ coins?: Coin[] }>(`/api/coins/search?q=${encodeURIComponent(q)}`).then(({ body }) =>
        setCoins(body.coins || []),
      );
    }, 350);
    return () => clearTimeout(t);
  }, [tab, query]);

  // ------------------------------------------------------------ selected coin
  const selectCoin = useCallback(async (c: Coin) => {
    setCoin(c);
    setHistory([]);
    setLive([]);
    setQuote(null);
    const [info, chart] = await Promise.all([
      fetchJson<Coin & { error?: string }>(`/api/coins/info?id=${c.id}`),
      fetchJson<{ prices?: [number, number][] }>(`/api/coins/chart?id=${c.id}`),
    ]);
    if (info.status === 200) setCoin((prev) => (prev?.id === c.id ? { ...c, ...info.body } : prev));
    if (chart.body.prices) setHistory(chart.body.prices.map(([t, p]) => ({ t, p })));
  }, []);

  // When a round is running, keep the chosen coin in sync with it.
  useEffect(() => {
    const id = view?.round?.coinId;
    if (id && coin?.id !== id) selectCoin({ id, name: id, symbol: id });
  }, [view?.round?.coinId, coin?.id, selectCoin]);

  // Poll the live quote for the selected coin.
  useEffect(() => {
    if (!coin) return;
    let stop = false;
    const tick = async () => {
      try {
        const q = await getQuote(coin.id);
        if (stop) return;
        setQuote(q);
        setLive((pts) => {
          const t = q.lastUpdatedAt * 1000;
          if (pts.length && pts[pts.length - 1].t >= t) return pts;
          return [...pts, { t, p: q.usd }].slice(-200);
        });
      } catch {
        /* keep last quote */
      }
    };
    tick();
    const t = setInterval(tick, 12_000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [coin?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // ------------------------------------------------------------ actions
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
      setStatus("");
    } finally {
      setBusy(false);
    }
  };

  const settle = useCallback(async () => {
    const g = gameRef.current;
    if (!g) return;
    setStatus("Settling with CoinGecko's latest price...");
    let res: Awaited<ReturnType<Game["settle"]>>;
    try {
      res = await g.settle((m) => setStatus(m));
    } catch (e) {
      setStatus("");
      if (/no round/i.test((e as Error).message)) {
        // Already settled (for example in another tab): just show the latest state.
        const v = await g.refresh();
        setView(v);
        return;
      }
      throw e;
    }
    setView(res.view);
    setStatus("");
    const settled = res.view.last;
    if (settled) setRecent((r) => [settled, ...r].slice(0, 6));
    const o = res.view.last?.outcome;
    setMood(o === OUTCOME_WIN ? "win" : o === OUTCOME_LOSS ? "lose" : "tie");
    setSeed((s) => s + 1);
    if (res.quote) {
      const q = res.quote;
      setLive((pts) => [...pts, { t: q.lastUpdatedAt * 1000, p: q.usd }]);
    }
  }, []);

  const bet = (direction: number) =>
    run(async () => {
      if (!coin || !gameRef.current) return;
      setStatus("Locking in CoinGecko's live price...");
      const res = await gameRef.current.open(coin.id, direction, stake);
      setView(res.view);
      setQuote(res.quote);
      setMood("focus");
      setSeed((s) => s + 1);
      setStatus("");
    });

  // Auto-settle when the timer runs out.
  const roundEndsAt = view?.round ? (view.round.openedAt + ROUND_SECS) * 1000 : null;
  const settledFor = useRef<number | null>(null);
  useEffect(() => {
    if (!roundEndsAt || now < roundEndsAt + 500 || settledFor.current === roundEndsAt) return;
    settledFor.current = roundEndsAt;
    run(settle);
  }, [now, roundEndsAt, settle]); // eslint-disable-line react-hooks/exhaustive-deps

  const surprise = () =>
    run(async () => {
      const p = 3 + Math.floor(Math.random() * 8);
      const { body } = await fetchJson<{ coins?: Coin[] }>(`/api/coins/longtail?page=${p}`);
      const list = body.coins || [];
      if (!list.length) throw new Error("CoinGecko didn't return any coins. Try again.");
      await selectCoin(list[Math.floor(Math.random() * list.length)]);
    });

  const refill = () =>
    run(async () => {
      if (!gameRef.current) return;
      setView(await gameRef.current.refill());
      setMood("idle");
    });

  const save = () =>
    run(async () => {
      await gameRef.current?.save?.();
    });

  // ------------------------------------------------------------ derived
  const chips = view?.chips ?? 0;
  const broke = !!view && !view.round && chips < MIN_STAKE;
  const shownMood: Mood = broke ? "broke" : mood;
  const round = view?.round ?? null;
  const secsLeft = roundEndsAt ? Math.max(0, Math.ceil((roundEndsAt - now) / 1000)) : 0;
  const livePrice = quote?.usd ?? coin?.price ?? null;
  const roundMove = round && livePrice ? ((livePrice - round.entryPrice) / round.entryPrice) * 100 : null;
  const winning =
    round && livePrice != null && roundMove != null
      ? // Entry comes back from the 1e12-scaled on-chain price, so tiny float differences count as flat.
        Math.abs(roundMove) < 0.0005
        ? null
        : (livePrice > round.entryPrice) === (round.direction === DIR_UP)
      : null;
  const last = view?.last ?? null;
  const takeaways = useMemo(() => (last ? lessons(coin?.id === last.coinId ? coin : null, last) : []), [last, coin]);
  const wallet = gameRef.current?.wallet?.toBase58();
  const playerAcct = gameRef.current instanceof OnchainGame ? gameRef.current.playerAccount.toBase58() : null;
  const stakes = [10, 50, 100, 250].filter((s) => s <= Math.max(chips, 10));

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="logo-candle" aria-hidden="true" />
          <div>
            <h1>Candle Rush</h1>
            <p>Call the next minute on any coin. Learn how the long tail moves.</p>
          </div>
        </div>
        <div className="top-right">
          <span className={`mode ${ONCHAIN ? "on" : "practice"}`}>
            {ONCHAIN ? "Solana devnet + MagicBlock ER" : "Practice mode (not on-chain)"}
          </span>
          {wallet && (
            <a className="wallet" href={explorerAccount(wallet, "base")} target="_blank" rel="noreferrer">
              Wallet {short(wallet)}
            </a>
          )}
          <span className="chips" title="Play chips. No real money.">
            <b>{chips.toLocaleString()}</b> chips
          </span>
        </div>
      </header>

      {error && (
        <div className="banner error" role="alert">
          {error}
          <button onClick={() => setError(null)} aria-label="Dismiss">
            x
          </button>
        </div>
      )}
      {status && <div className="banner info">{status}</div>}

      <main className="grid">
        {/* ---------------- coin picker ---------------- */}
        <section className="panel picker">
          <div className="tabs">
            {(["longtail", "trending", "top", "search"] as Tab[]).map((t) => (
              <button key={t} className={tab === t ? "active" : ""} onClick={() => setTab(t)}>
                {t === "longtail" ? "Long tail" : t === "top" ? "Top 50" : t[0].toUpperCase() + t.slice(1)}
              </button>
            ))}
          </div>
          {tab === "search" && (
            <input
              className="search"
              placeholder="Search any coin on CoinGecko"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
            />
          )}
          {tab === "longtail" && (
            <div className="pager">
              <button disabled={page <= 3} onClick={() => setPage((p) => p - 1)}>
                Bigger
              </button>
              <span>
                Ranks {(page - 1) * 100 + 1}-{page * 100}
              </span>
              <button disabled={page >= 25} onClick={() => setPage((p) => p + 1)}>
                Smaller
              </button>
            </div>
          )}
          <button className="surprise" onClick={surprise} disabled={busy || !!round}>
            Surprise me with a long-tail coin
          </button>
          <ul className="coin-list">
            {coins.map((c) => (
              <li key={c.id}>
                <button
                  className={coin?.id === c.id ? "selected" : ""}
                  disabled={!!round}
                  onClick={() => selectCoin(c)}
                >
                  {c.image ? <img src={c.image} alt="" width={22} height={22} /> : <span className="dot" />}
                  <span className="cname">
                    {c.name}
                    <small>
                      {c.symbol?.toUpperCase()} {c.rank ? `#${c.rank}` : ""}
                    </small>
                  </span>
                  <span className="cprice">
                    {c.price != null && fmtUsd(c.price)}
                    {c.change24h != null && (
                      <small className={c.change24h >= 0 ? "up" : "down"}>{fmtPct(c.change24h, 1)}</small>
                    )}
                  </span>
                </button>
              </li>
            ))}
            {!coins.length && <li className="muted">{tab === "search" ? "Type at least 2 letters." : "Loading coins..."}</li>}
          </ul>
          <Attribution compact />
        </section>

        {/* ---------------- play area ---------------- */}
        <section className="panel play">
          {!coin ? (
            <div className="empty">
              <h2>Pick a coin to start</h2>
              <p>Thousands of small coins trade every minute. Get a feel for how wild they are, with free chips.</p>
              <ol className="how">
                <li>
                  <b>1</b>
                  <span>Choose any coin from the long tail, or let Kapi surprise you.</span>
                </li>
                <li>
                  <b>2</b>
                  <span>Call it: will the price be higher or lower in {ROUND_SECS} seconds?</span>
                </li>
                <li>
                  <b>3</b>
                  <span>Win and your stake doubles. If CoinGecko's price doesn't move, you get your chips back.</span>
                </li>
              </ol>
              <button className="surprise big" onClick={surprise} disabled={busy}>
                Surprise me
              </button>
            </div>
          ) : (
            <>
              <div className="coin-head">
                {coin.image && <img src={coin.image} alt="" width={40} height={40} />}
                <div>
                  <h2>
                    {coin.name} <small>{coin.symbol?.toUpperCase()}</small>
                  </h2>
                  <div className="stats-row">
                    <span>Rank {coin.rank ? `#${coin.rank}` : "-"}</span>
                    <span>Mkt cap {fmtBig(coin.marketCap)}</span>
                    <span>24h vol {fmtBig(coin.volume)}</span>
                    <span className={(coin.change1h ?? 0) >= 0 ? "up" : "down"}>1h {fmtPct(coin.change1h)}</span>
                    <span className={(coin.change24h ?? 0) >= 0 ? "up" : "down"}>24h {fmtPct(coin.change24h)}</span>
                  </div>
                </div>
                <div className="price-big">
                  {fmtUsd(livePrice)}
                  {quote && <small>CoinGecko price from {new Date(quote.lastUpdatedAt * 1000).toLocaleTimeString()}</small>}
                </div>
              </div>

              <PriceChart history={history} live={live} entry={round?.entryPrice ?? null} />

              {round ? (
                <div className={`round-box ${winning === true ? "winning" : winning === false ? "losing" : ""}`}>
                  <div className="timer" style={{ ["--p" as string]: `${(secsLeft / ROUND_SECS) * 100}%` }}>
                    <span>{secsLeft > 0 ? secsLeft : "..."}</span>
                  </div>
                  <div>
                    <div className="round-line">
                      You called <b>{round.direction === DIR_UP ? "UP" : "DOWN"}</b> with <b>{round.stake}</b> chips
                    </div>
                    <div className="round-line">
                      Entry {fmtUsd(round.entryPrice)}, now {fmtUsd(livePrice)} ({fmtPct(roundMove, 3)})
                    </div>
                    <div className="round-line muted">
                      {secsLeft > 0
                        ? winning === null
                          ? "Flat so far."
                          : winning
                            ? "You're ahead."
                            : "You're behind."
                        : "Settling with the next CoinGecko price..."}
                    </div>
                  </div>
                  {secsLeft === 0 && !busy && (
                    <button className="ghost" onClick={() => run(settle)}>
                      Settle now
                    </button>
                  )}
                </div>
              ) : (
                <div className="bet-box">
                  <div className="stakes">
                    {stakes.map((s) => (
                      <button key={s} className={stake === s ? "active" : ""} onClick={() => setStake(s)}>
                        {s}
                      </button>
                    ))}
                    <button className={stake === chips ? "active" : ""} onClick={() => setStake(chips)} disabled={chips < MIN_STAKE}>
                      All in
                    </button>
                  </div>
                  <div className="bet-buttons">
                    <button
                      className="up-btn"
                      disabled={busy || !view || stake > chips || stake < MIN_STAKE}
                      onClick={() => bet(DIR_UP)}
                    >
                      Up in {ROUND_SECS}s
                    </button>
                    <button
                      className="down-btn"
                      disabled={busy || !view || stake > chips || stake < MIN_STAKE}
                      onClick={() => bet(DIR_DOWN)}
                    >
                      Down in {ROUND_SECS}s
                    </button>
                  </div>
                </div>
              )}

              {last && !round && (
                <div className={`result ${last.outcome === OUTCOME_WIN ? "win" : last.outcome === OUTCOME_LOSS ? "loss" : "tie"}`}>
                  <div className="mobile-only mini-kapi">
                    <Capybara mood={shownMood} size={96} />
                  </div>
                  <h3>
                    {last.outcome === OUTCOME_WIN
                      ? `You won ${last.stake} chips`
                      : last.outcome === OUTCOME_LOSS
                        ? `You lost ${last.stake} chips`
                        : "Tie, chips refunded"}
                  </h3>
                  <p>
                    {coin?.id === last.coinId ? coin.name : last.coinId} went from {fmtUsd(last.entryPrice)} to{" "}
                    {fmtUsd(last.exitPrice)}. You called {last.direction === DIR_UP ? "up" : "down"}.
                  </p>
                  <ul>
                    {takeaways.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </div>
              )}
              <Attribution />
            </>
          )}
        </section>

        {/* ---------------- Kapi + stats ---------------- */}
        <section className="panel side">
          <div className="kapi">
            <Capybara mood={shownMood} />
            <div className="bubble">{capyLine(shownMood, seed)}</div>
            {broke && (
              <button className="refill" onClick={refill} disabled={busy}>
                Refill 1,000 chips at the hot spring
              </button>
            )}
          </div>
          {view && (
            <div className="stats">
              <div>
                <b>{view.wins}</b>wins
              </div>
              <div>
                <b>{view.losses}</b>losses
              </div>
              <div>
                <b>{view.ties}</b>ties
              </div>
              <div>
                <b>{view.streak}</b>streak
              </div>
              <div>
                <b>{view.bestStreak}</b>best streak
              </div>
              <div>
                <b>{view.bestChips.toLocaleString()}</b>best chips
              </div>
            </div>
          )}
          {recent.length > 0 && (
            <div className="recent">
              <h4>This session</h4>
              <ul>
                {recent.map((r) => (
                  <li key={`${r.settledAt}-${r.coinId}`}>
                    <span className={`pill ${r.outcome === OUTCOME_WIN ? "win" : r.outcome === OUTCOME_LOSS ? "loss" : "tie"}`}>
                      {r.outcome === OUTCOME_WIN ? `+${r.stake}` : r.outcome === OUTCOME_LOSS ? `-${r.stake}` : "0"}
                    </span>
                    <span className="rc">{r.coinId}</span>
                    <span className="muted">
                      {r.direction === DIR_UP ? "up" : "down"} {fmtPct(((r.exitPrice - r.entryPrice) / r.entryPrice) * 100, 2)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {ONCHAIN ? (
            <div className="chain">
              <h4>On-chain activity</h4>
              <p className="muted">
                Bets and settlements run on a MagicBlock Ephemeral Rollup, so they're instant and free. Your burner wallet
                holds no SOL.
              </p>
              {playerAcct && (
                <a href={explorerAccount(playerAcct, "er")} target="_blank" rel="noreferrer">
                  Player account on the rollup
                </a>
              )}
              <button className="ghost" onClick={save} disabled={busy || !view || !!round}>
                Save progress to Solana
              </button>
              <ul className="txlog">
                {logs.map((l) => (
                  <li key={l.sig}>
                    <a href={explorerTx(l.sig, l.layer)} target="_blank" rel="noreferrer">
                      {l.label}
                    </a>
                    <small>{l.layer === "er" ? "rollup" : "devnet"}</small>
                  </li>
                ))}
                {!logs.length && <li className="muted">Your transactions will show up here.</li>}
              </ul>
            </div>
          ) : (
            <div className="chain">
              <h4>Practice mode</h4>
              <p className="muted">
                Real CoinGecko prices, but rounds aren't on-chain yet because this server has no deployed program. See the
                README to switch on Solana + MagicBlock.
              </p>
            </div>
          )}
        </section>
      </main>

      <footer className="foot">
        <Attribution />
        <span>Play chips only. No real money. Solana devnet.</span>
      </footer>
    </div>
  );
}
