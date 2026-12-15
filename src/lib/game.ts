"use client";
// Browser game engine. Two modes behind one interface:
// - OnchainGame: burner wallet + MagicBlock Ephemeral Rollup + house co-signed CoinGecko prices.
// - PracticeGame: same rules and real CoinGecko prices, state kept in localStorage.
import { Buffer } from "buffer";
import { Connection, Keypair, PublicKey, Transaction } from "@solana/web3.js";
import {
  DELEGATION_PROGRAM_ID,
  decodePlayer,
  playerPda,
  refillIx,
  saveProgressIx,
  outcomeFor,
  toScaledPrice,
  fromScaledPrice,
  ROUND_SECS,
  START_CHIPS,
  MIN_STAKE,
  OUTCOME_WIN,
  OUTCOME_LOSS,
  type PlayerState,
} from "./candle";
import { ER_RPC, SOLANA_RPC, PROGRAM_ID, HOUSE_PUBKEY } from "./config";

if (typeof window !== "undefined") {
  (window as unknown as { Buffer: typeof Buffer }).Buffer ??= Buffer;
}

export interface Quote {
  id: string;
  usd: number;
  lastUpdatedAt: number;
  change24h: number | null;
  marketCap: number | null;
  volume24h: number | null;
}

export interface TxLog {
  sig: string;
  layer: "base" | "er";
  label: string;
  at: number;
}

export interface GameView {
  chips: number;
  bestChips: number;
  rounds: number;
  wins: number;
  losses: number;
  ties: number;
  streak: number;
  bestStreak: number;
  round: null | {
    coinId: string;
    direction: number;
    stake: number;
    entryPrice: number;
    entryPriceTs: number;
    openedAt: number;
  };
  last: null | {
    coinId: string;
    direction: number;
    stake: number;
    entryPrice: number;
    exitPrice: number;
    exitPriceTs: number;
    outcome: number;
    settledAt: number;
  };
}

export type SettleProgress = (msg: string) => void;

export interface Game {
  mode: "onchain" | "practice";
  wallet: PublicKey | null;
  init(onLog: (l: TxLog) => void, onProgress: (msg: string) => void): Promise<GameView>;
  refresh(): Promise<GameView>;
  open(coinId: string, direction: number, stake: number): Promise<{ view: GameView; quote: Quote }>;
  settle(onProgress: SettleProgress): Promise<{ view: GameView; quote: Quote | null }>;
  refill(): Promise<GameView>;
  save?(): Promise<void>;
}

export async function fetchJson<T>(url: string, init?: RequestInit): Promise<{ status: number; body: T }> {
  const res = await fetch(url, init);
  const body = (await res.json().catch(() => ({}))) as T;
  return { status: res.status, body };
}

export async function getQuote(id: string): Promise<Quote> {
  const { status, body } = await fetchJson<Quote & { error?: string }>(
    `/api/coins/quote?id=${encodeURIComponent(id)}`,
  );
  if (status !== 200) throw new Error(body.error || `Price lookup failed (${status})`);
  return body;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function viewFromState(s: PlayerState): GameView {
  return {
    chips: s.chips,
    bestChips: s.bestChips,
    rounds: s.rounds,
    wins: s.wins,
    losses: s.losses,
    ties: s.ties,
    streak: s.streak,
    bestStreak: s.bestStreak,
    round: s.round.active
      ? {
          coinId: s.round.coinId,
          direction: s.round.direction,
          stake: s.round.stake,
          entryPrice: fromScaledPrice(s.round.entryPrice),
          entryPriceTs: s.round.entryPriceTs,
          openedAt: s.round.openedAt,
        }
      : null,
    last:
      s.last.outcome !== 0
        ? {
            coinId: s.last.coinId,
            direction: s.last.direction,
            stake: s.last.stake,
            entryPrice: fromScaledPrice(s.last.entryPrice),
            exitPrice: fromScaledPrice(s.last.exitPrice),
            exitPriceTs: s.last.exitPriceTs,
            outcome: s.last.outcome,
            settledAt: s.last.settledAt,
          }
        : null,
  };
}

// ---------------------------------------------------------------- burner wallet
const BURNER_KEY = "candle-rush:burner:v1";
export function loadBurner(): Keypair {
  const saved = localStorage.getItem(BURNER_KEY);
  if (saved) {
    try {
      return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(saved)));
    } catch {
      /* fall through */
    }
  }
  const kp = Keypair.generate();
  localStorage.setItem(BURNER_KEY, JSON.stringify(Array.from(kp.secretKey)));
  return kp;
}

// ---------------------------------------------------------------- on-chain
export class OnchainGame implements Game {
  mode = "onchain" as const;
  wallet: PublicKey;
  private burner: Keypair;
  private base = new Connection(SOLANA_RPC, "confirmed");
  private er = new Connection(ER_RPC, "confirmed");
  private programId = PROGRAM_ID!;
  private house = HOUSE_PUBKEY!;
  private pda: PublicKey;
  private onLog: (l: TxLog) => void = () => {};

  constructor() {
    this.burner = loadBurner();
    this.wallet = this.burner.publicKey;
    this.pda = playerPda(this.programId, this.wallet);
  }

  get playerAccount() {
    return this.pda;
  }

  private async readEr(): Promise<PlayerState | null> {
    const info = await this.er.getAccountInfo(this.pda, "confirmed");
    if (!info || !info.owner.equals(this.programId)) return null;
    return decodePlayer(info.data);
  }

  /** Sends a transaction that the server already partially signed (or a local one). */
  private async send(
    conn: Connection,
    tx: Transaction,
    layer: "base" | "er",
    label: string,
  ): Promise<string> {
    if (!tx.feePayer) tx.feePayer = this.wallet;
    const msg = tx.compileMessage();
    const signers = msg.accountKeys.slice(0, msg.header.numRequiredSignatures);
    if (signers.some((k) => k.equals(this.wallet))) tx.partialSign(this.burner);
    const sig = await conn.sendRawTransaction(tx.serialize(), { skipPreflight: true });
    let err: unknown = null;
    let confirmed = false;
    for (let i = 0; i < 60 && !confirmed; i++) {
      const st = (await conn.getSignatureStatuses([sig])).value[0];
      if (st && (st.confirmationStatus === "confirmed" || st.confirmationStatus === "finalized" || st.err)) {
        confirmed = true;
        err = st.err;
      } else {
        await sleep(layer === "er" ? 150 : 600);
      }
    }
    if (!confirmed) throw new Error(`Transaction not confirmed yet: ${sig}`);
    if (err) {
      // The status can show the error before the transaction itself is queryable, so retry briefly.
      let logs: string[] | null | undefined;
      for (let i = 0; i < 10 && !logs; i++) {
        logs = (
          await conn
            .getTransaction(sig, { maxSupportedTransactionVersion: 0, commitment: "confirmed" })
            .catch(() => null)
        )?.meta?.logMessages;
        if (!logs) await sleep(300);
      }
      const reason = logs?.find((l) => l.includes("Error Message:"))?.split("Error Message:")[1]?.trim();
      throw new Error(reason || `Transaction failed: ${JSON.stringify(err)}`);
    }
    this.onLog({ sig, layer, label, at: Date.now() });
    return sig;
  }

  private checkServerTx(tx: Transaction, feePayer: PublicKey) {
    // Never sign something we didn't expect: only our program, expected fee payer.
    if (!tx.feePayer?.equals(feePayer)) throw new Error("Unexpected fee payer from server");
    for (const ix of tx.instructions) {
      if (!ix.programId.equals(this.programId)) throw new Error("Unexpected program in server transaction");
    }
  }

  async init(onLog: (l: TxLog) => void, onProgress: (msg: string) => void): Promise<GameView> {
    this.onLog = onLog;
    const existing = await this.readEr().catch(() => null);
    const baseInfo = await this.base.getAccountInfo(this.pda, "confirmed");
    if (existing && baseInfo?.owner.equals(DELEGATION_PROGRAM_ID)) return viewFromState(existing);

    let step: "both" | "delegate" | null = null;
    if (!baseInfo) step = "both";
    else if (baseInfo.owner.equals(this.programId)) step = "delegate";

    if (step) {
      onProgress(step === "both" ? "Setting up your player account on Solana devnet..." : "Moving your account to the Ephemeral Rollup...");
      const { blockhash } = await this.base.getLatestBlockhash("confirmed");
      const { status, body } = await fetchJson<{ tx?: string; error?: string }>("/api/game/onboard", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ player: this.wallet.toBase58(), blockhash, step }),
      });
      if (status !== 200 || !body.tx) throw new Error(body.error || `Setup failed (${status})`);
      const tx = Transaction.from(Buffer.from(body.tx, "base64"));
      this.checkServerTx(tx, this.house);
      await this.send(this.base, tx, "base", step === "both" ? "Create + delegate player" : "Delegate player");
    }

    onProgress("Waiting for the Ephemeral Rollup to pick up your account...");
    for (let i = 0; i < 40; i++) {
      const s = await this.readEr().catch(() => null);
      if (s) return viewFromState(s);
      await sleep(750);
    }
    throw new Error("The Ephemeral Rollup has not picked up your account yet. Try again in a moment.");
  }

  async refresh(): Promise<GameView> {
    const s = await this.readEr();
    if (!s) throw new Error("Player account not found on the Ephemeral Rollup");
    return viewFromState(s);
  }

  async open(coinId: string, direction: number, stake: number) {
    const { blockhash } = await this.er.getLatestBlockhash("confirmed");
    const { status, body } = await fetchJson<{ tx?: string; quote?: Quote; error?: string }>("/api/game/open", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ player: this.wallet.toBase58(), blockhash, coinId, direction, stake }),
    });
    if (status !== 200 || !body.tx || !body.quote) throw new Error(body.error || `Could not open the round (${status})`);
    const tx = Transaction.from(Buffer.from(body.tx, "base64"));
    this.checkServerTx(tx, this.wallet);
    await this.send(this.er, tx, "er", `Bet ${direction === 1 ? "UP" : "DOWN"} ${stake} on ${coinId}`);
    return { view: await this.refresh(), quote: body.quote };
  }

  async settle(onProgress: SettleProgress) {
    for (let attempt = 0; attempt < 40; attempt++) {
      const { blockhash } = await this.er.getLatestBlockhash("confirmed");
      const { status, body } = await fetchJson<{
        tx?: string;
        quote?: Quote;
        waiting?: boolean;
        reason?: string;
        retryInMs?: number;
        error?: string;
      }>("/api/game/settle", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ player: this.wallet.toBase58(), blockhash }),
      });
      if (status === 202 && body.waiting) {
        onProgress(body.reason === "quote" ? "Waiting for CoinGecko's next price update..." : "Round still running...");
        await sleep(Math.min(15_000, Math.max(2_000, body.retryInMs ?? 5_000)));
        continue;
      }
      if (status !== 200 || !body.tx) throw new Error(body.error || `Could not settle (${status})`);
      const tx = Transaction.from(Buffer.from(body.tx, "base64"));
      this.checkServerTx(tx, this.wallet);
      try {
        await this.send(this.er, tx, "er", "Settle round");
      } catch (e) {
        // The rollup clock can trail the server clock by a moment: wait and retry.
        if (/not finished/i.test((e as Error).message)) {
          onProgress("Round still running...");
          await sleep(3_000);
          continue;
        }
        throw e;
      }
      return { view: await this.refresh(), quote: body.quote ?? null };
    }
    throw new Error("Settlement timed out. Press settle to try again.");
  }

  async refill() {
    const { blockhash } = await this.er.getLatestBlockhash("confirmed");
    const tx = new Transaction({ feePayer: this.wallet, recentBlockhash: blockhash }).add(
      refillIx(this.programId, this.wallet),
    );
    await this.send(this.er, tx, "er", "Hot spring refill");
    return this.refresh();
  }

  async save() {
    const { blockhash } = await this.er.getLatestBlockhash("confirmed");
    const tx = new Transaction({ feePayer: this.wallet, recentBlockhash: blockhash }).add(
      saveProgressIx(this.programId, this.wallet),
    );
    await this.send(this.er, tx, "er", "Commit progress to Solana");
  }
}

// ---------------------------------------------------------------- practice
const PRACTICE_KEY = "candle-rush:practice:v1";
const blankView = (): GameView => ({
  chips: START_CHIPS,
  bestChips: START_CHIPS,
  rounds: 0,
  wins: 0,
  losses: 0,
  ties: 0,
  streak: 0,
  bestStreak: 0,
  round: null,
  last: null,
});

export class PracticeGame implements Game {
  mode = "practice" as const;
  wallet = null;
  private v: GameView = blankView();

  private persist() {
    localStorage.setItem(PRACTICE_KEY, JSON.stringify(this.v));
  }

  async init() {
    try {
      const saved = localStorage.getItem(PRACTICE_KEY);
      if (saved) this.v = { ...blankView(), ...JSON.parse(saved) };
    } catch {
      /* ignore */
    }
    return this.refresh();
  }

  async refresh() {
    return structuredClone(this.v);
  }

  async open(coinId: string, direction: number, stake: number) {
    if (this.v.round) throw new Error("A round is already running");
    if (stake < MIN_STAKE || stake > this.v.chips) throw new Error("Not enough chips");
    const quote = await getQuote(coinId);
    if (Date.now() / 1000 - quote.lastUpdatedAt > 540) {
      throw new Error("CoinGecko hasn't priced this coin in a while. It barely trades, so pick a livelier coin.");
    }
    this.v.chips -= stake;
    this.v.round = {
      coinId,
      direction,
      stake,
      entryPrice: quote.usd,
      entryPriceTs: quote.lastUpdatedAt,
      openedAt: Math.floor(Date.now() / 1000),
    };
    this.persist();
    return { view: await this.refresh(), quote };
  }

  async settle(onProgress: SettleProgress) {
    const r = this.v.round;
    if (!r) throw new Error("No round is running");
    for (;;) {
      const now = Math.floor(Date.now() / 1000);
      if (now < r.openedAt + ROUND_SECS) {
        onProgress("Round still running...");
        await sleep((r.openedAt + ROUND_SECS - now) * 1000 + 300);
        continue;
      }
      const quote = await getQuote(r.coinId);
      let exit = quote.usd;
      let ts = quote.lastUpdatedAt;
      if (quote.lastUpdatedAt <= r.entryPriceTs) {
        if (now < r.openedAt + 3 * ROUND_SECS) {
          onProgress("Waiting for CoinGecko's next price update...");
          await sleep(8_000);
          continue;
        }
        exit = r.entryPrice;
        ts = r.entryPriceTs;
      }
      const outcome = outcomeFor(r.direction, toScaledPrice(r.entryPrice), toScaledPrice(exit));
      const v = this.v;
      v.rounds++;
      if (outcome === OUTCOME_WIN) {
        v.chips += r.stake * 2;
        v.wins++;
        v.streak++;
        v.bestStreak = Math.max(v.bestStreak, v.streak);
      } else if (outcome === OUTCOME_LOSS) {
        v.losses++;
        v.streak = 0;
      } else {
        v.chips += r.stake;
        v.ties++;
      }
      v.bestChips = Math.max(v.bestChips, v.chips);
      v.last = {
        coinId: r.coinId,
        direction: r.direction,
        stake: r.stake,
        entryPrice: r.entryPrice,
        exitPrice: exit,
        exitPriceTs: ts,
        outcome,
        settledAt: now,
      };
      v.round = null;
      this.persist();
      return { view: await this.refresh(), quote };
    }
  }

  async refill() {
    if (this.v.round) throw new Error("Finish the round first");
    if (this.v.chips >= MIN_STAKE) throw new Error("Refills are for players with fewer than 10 chips");
    this.v.chips += 1000;
    this.persist();
    return this.refresh();
  }
}
