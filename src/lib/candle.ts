// Shared (browser + server) helpers for the Candle Rush Solana program:
// PDAs, instruction builders and account decoding. No Anchor client needed:
// instructions are encoded by hand with Anchor's discriminators.
import { Buffer } from "buffer";
import {
  PublicKey,
  SystemProgram,
  TransactionInstruction,
  type AccountMeta,
} from "@solana/web3.js";

export const PLAYER_SEED = Buffer.from("player");
export const PRICE_SCALE = 1_000_000_000_000; // prices are USD * 1e12
export const COIN_ID_LEN = 32;
export const ROUND_SECS = 60;
export const MIN_STAKE = 10;
export const START_CHIPS = 1000;
export const PLAYER_ACCOUNT_SIZE = 257;

export const DIR_UP = 1;
export const DIR_DOWN = 2;
export const OUTCOME_WIN = 1;
export const OUTCOME_LOSS = 2;
export const OUTCOME_TIE = 3;

// MagicBlock programs (same ids on devnet and mainnet)
export const DELEGATION_PROGRAM_ID = new PublicKey(
  "DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh",
);
export const MAGIC_PROGRAM_ID = new PublicKey(
  "Magic11111111111111111111111111111111111111",
);
export const MAGIC_CONTEXT_ID = new PublicKey(
  "MagicContext1111111111111111111111111111111",
);

// sha256("global:<name>")[0..8]
const DISC = {
  initPlayer: [114, 27, 219, 144, 50, 15, 228, 66],
  delegatePlayer: [235, 159, 245, 102, 161, 199, 254, 89],
  openRound: [66, 235, 123, 240, 8, 35, 185, 159],
  settleRound: [40, 101, 18, 1, 31, 129, 52, 77],
  refill: [128, 207, 142, 11, 54, 232, 38, 201],
  saveProgress: [122, 59, 152, 216, 161, 181, 173, 253],
  cashOut: [1, 110, 57, 58, 159, 157, 243, 192],
} as const;
// sha256("account:Player")[0..8]
export const PLAYER_DISCRIMINATOR = Buffer.from([205, 222, 112, 7, 165, 155, 206, 218]);

export function playerPda(programId: PublicKey, authority: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync([PLAYER_SEED, authority.toBuffer()], programId)[0];
}

export function delegationPdas(programId: PublicKey, account: PublicKey) {
  return {
    buffer: PublicKey.findProgramAddressSync(
      [Buffer.from("buffer"), account.toBuffer()],
      programId,
    )[0],
    record: PublicKey.findProgramAddressSync(
      [Buffer.from("delegation"), account.toBuffer()],
      DELEGATION_PROGRAM_ID,
    )[0],
    metadata: PublicKey.findProgramAddressSync(
      [Buffer.from("delegation-metadata"), account.toBuffer()],
      DELEGATION_PROGRAM_ID,
    )[0],
  };
}

/** Encodes a CoinGecko coin id (e.g. "dogwifcoin") into 32 zero-padded bytes. */
export function encodeCoinId(id: string): Buffer {
  const bytes = Buffer.from(id, "utf8");
  if (bytes.length === 0 || bytes.length > COIN_ID_LEN) {
    throw new Error(`Coin id must be 1-${COIN_ID_LEN} bytes: ${id}`);
  }
  const out = Buffer.alloc(COIN_ID_LEN);
  bytes.copy(out);
  return out;
}

export function decodeCoinId(bytes: Uint8Array): string {
  const end = bytes.indexOf(0);
  return Buffer.from(bytes.subarray(0, end === -1 ? bytes.length : end)).toString("utf8");
}

/** USD price -> program integer (1e12 scale). Uses string math to avoid float drift. */
export function toScaledPrice(usd: number): bigint {
  if (!Number.isFinite(usd) || usd <= 0) throw new Error(`Bad price ${usd}`);
  // Shortest decimal form of the double ("65432.1", "6.343e-7"), then shift the point by hand.
  const [mant, expStr = "0"] = String(usd).toLowerCase().split("e");
  const [ip, fp = ""] = mant.split(".");
  const shift = Number(expStr) + 12; // decimal places to move right
  const digits = ip + fp;
  const point = ip.length + shift;
  const whole = point <= 0 ? "0" : (digits + "0".repeat(Math.max(0, point - digits.length))).slice(0, point);
  const scaled = BigInt(whole || "0");
  if (scaled <= 0n) throw new Error(`Price too small to represent: ${usd}`);
  if (scaled > 18_446_744_073_709_551_615n) throw new Error(`Price too large: ${usd}`);
  return scaled;
}

export function fromScaledPrice(v: bigint): number {
  return Number(v) / PRICE_SCALE;
}

function u64(v: bigint | number): Buffer {
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(BigInt(v));
  return b;
}
function i64(v: bigint | number): Buffer {
  const b = Buffer.alloc(8);
  b.writeBigInt64LE(BigInt(v));
  return b;
}
function data(disc: readonly number[], ...parts: Buffer[]): Buffer {
  return Buffer.concat([Buffer.from(disc), ...parts]);
}

export function initPlayerIx(programId: PublicKey, authority: PublicKey, house: PublicKey) {
  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: playerPda(programId, authority), isSigner: false, isWritable: true },
      { pubkey: authority, isSigner: true, isWritable: false },
      { pubkey: house, isSigner: true, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: data(DISC.initPlayer),
  });
}

export function delegatePlayerIx(
  programId: PublicKey,
  payer: PublicKey,
  authority: PublicKey,
  validator?: PublicKey,
) {
  const pda = playerPda(programId, authority);
  const d = delegationPdas(programId, pda);
  // Field order generated by the #[delegate] macro.
  const keys: AccountMeta[] = [
    { pubkey: payer, isSigner: true, isWritable: true },
    { pubkey: authority, isSigner: false, isWritable: false },
    { pubkey: d.buffer, isSigner: false, isWritable: true },
    { pubkey: d.record, isSigner: false, isWritable: true },
    { pubkey: d.metadata, isSigner: false, isWritable: true },
    { pubkey: pda, isSigner: false, isWritable: true },
    { pubkey: programId, isSigner: false, isWritable: false },
    { pubkey: DELEGATION_PROGRAM_ID, isSigner: false, isWritable: false },
    { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
  ];
  if (validator) keys.push({ pubkey: validator, isSigner: false, isWritable: false });
  return new TransactionInstruction({ programId, keys, data: data(DISC.delegatePlayer) });
}

export function openRoundIx(
  programId: PublicKey,
  authority: PublicKey,
  house: PublicKey,
  args: { coinId: string; direction: number; stake: number; entryPrice: bigint; priceTs: number },
) {
  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: playerPda(programId, authority), isSigner: false, isWritable: true },
      { pubkey: authority, isSigner: true, isWritable: false },
      { pubkey: house, isSigner: true, isWritable: false },
    ],
    data: data(
      DISC.openRound,
      encodeCoinId(args.coinId),
      Buffer.from([args.direction]),
      u64(args.stake),
      u64(args.entryPrice),
      i64(args.priceTs),
    ),
  });
}

export function settleRoundIx(
  programId: PublicKey,
  player: PublicKey,
  house: PublicKey,
  args: { exitPrice: bigint; priceTs: number },
) {
  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: player, isSigner: false, isWritable: true },
      { pubkey: house, isSigner: true, isWritable: false },
    ],
    data: data(DISC.settleRound, u64(args.exitPrice), i64(args.priceTs)),
  });
}

export function refillIx(programId: PublicKey, authority: PublicKey) {
  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: playerPda(programId, authority), isSigner: false, isWritable: true },
      { pubkey: authority, isSigner: true, isWritable: false },
    ],
    data: data(DISC.refill),
  });
}

function commitIx(programId: PublicKey, authority: PublicKey, disc: readonly number[]) {
  return new TransactionInstruction({
    programId,
    keys: [
      { pubkey: authority, isSigner: true, isWritable: true },
      { pubkey: playerPda(programId, authority), isSigner: false, isWritable: true },
      { pubkey: MAGIC_PROGRAM_ID, isSigner: false, isWritable: false },
      { pubkey: MAGIC_CONTEXT_ID, isSigner: false, isWritable: true },
    ],
    data: data(disc),
  });
}
export const saveProgressIx = (p: PublicKey, a: PublicKey) => commitIx(p, a, DISC.saveProgress);
export const cashOutIx = (p: PublicKey, a: PublicKey) => commitIx(p, a, DISC.cashOut);

export interface RoundState {
  active: boolean;
  coinId: string;
  direction: number;
  stake: number;
  entryPrice: bigint;
  entryPriceTs: number;
  openedAt: number;
}
export interface LastResult {
  coinId: string;
  direction: number;
  stake: number;
  entryPrice: bigint;
  exitPrice: bigint;
  exitPriceTs: number;
  outcome: number;
  settledAt: number;
}
export interface PlayerState {
  authority: PublicKey;
  house: PublicKey;
  chips: number;
  bestChips: number;
  rounds: number;
  wins: number;
  losses: number;
  ties: number;
  streak: number;
  bestStreak: number;
  refills: number;
  round: RoundState;
  last: LastResult;
}

export function decodePlayer(raw: Uint8Array): PlayerState {
  const b = Buffer.from(raw);
  if (b.length < PLAYER_ACCOUNT_SIZE || !b.subarray(0, 8).equals(PLAYER_DISCRIMINATOR)) {
    throw new Error("Not a Candle Rush player account");
  }
  let o = 8;
  const pk = () => {
    const v = new PublicKey(b.subarray(o, o + 32));
    o += 32;
    return v;
  };
  const rU64 = () => {
    const v = b.readBigUInt64LE(o);
    o += 8;
    return v;
  };
  const rI64 = () => {
    const v = b.readBigInt64LE(o);
    o += 8;
    return Number(v);
  };
  const rU32 = () => {
    const v = b.readUInt32LE(o);
    o += 4;
    return v;
  };
  const rU8 = () => b[o++];
  const coin = () => {
    const v = decodeCoinId(b.subarray(o, o + COIN_ID_LEN));
    o += COIN_ID_LEN;
    return v;
  };
  const authority = pk();
  const house = pk();
  const chips = Number(rU64());
  const bestChips = Number(rU64());
  const rounds = rU32();
  const wins = rU32();
  const losses = rU32();
  const ties = rU32();
  const streak = rU32();
  const bestStreak = rU32();
  const refills = rU32();
  const round: RoundState = {
    active: rU8() === 1,
    coinId: coin(),
    direction: rU8(),
    stake: Number(rU64()),
    entryPrice: rU64(),
    entryPriceTs: rI64(),
    openedAt: rI64(),
  };
  const last: LastResult = {
    coinId: coin(),
    direction: rU8(),
    stake: Number(rU64()),
    entryPrice: rU64(),
    exitPrice: rU64(),
    exitPriceTs: rI64(),
    outcome: rU8(),
    settledAt: rI64(),
  };
  return {
    authority,
    house,
    chips,
    bestChips,
    rounds,
    wins,
    losses,
    ties,
    streak,
    bestStreak,
    refills,
    round,
    last,
  };
}

/** Same rule as the program, used by practice mode and for previews. */
export function outcomeFor(direction: number, entry: bigint, exit: bigint): number {
  if (entry === exit) return OUTCOME_TIE;
  return exit > entry === (direction === DIR_UP) ? OUTCOME_WIN : OUTCOME_LOSS;
}
