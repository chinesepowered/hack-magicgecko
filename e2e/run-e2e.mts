// Local end-to-end test for Candle Rush. Mirrors OnchainGame in src/lib/game.ts against
// a local base validator, a local MagicBlock ER, the Next app and the CoinGecko test stub.
// Run: node --experimental-strip-types e2e/run-e2e.mts   (from the app root)
import { Buffer } from "buffer";
import { Connection, Keypair, PublicKey, Transaction } from "@solana/web3.js";
import {
  DELEGATION_PROGRAM_ID, decodePlayer, playerPda, refillIx, saveProgressIx, cashOutIx,
  DIR_UP, OUTCOME_WIN, type PlayerState,
} from "../src/lib/candle.ts";

const APP = process.env.APP_URL || "http://127.0.0.1:3100";
const STUB = process.env.STUB_URL || "http://127.0.0.1:4010";
const base = new Connection(process.env.BASE_RPC || "http://127.0.0.1:8899", "confirmed");
const er = new Connection(process.env.ER_RPC || "http://127.0.0.1:7799", "confirmed");
const programId = new PublicKey(process.env.PROGRAM_ID || "EMXMJc7ivTmkTqxQuZ7hchpa7o1gbHYWMbRrzb1EzDKP");
const STAKE = 100;
const COIN = process.env.COIN || "dogwifcoin";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const results: { step: string; ok: boolean; info?: string }[] = [];
const rec = (step: string, ok: boolean, info = "") => { results.push({ step, ok, info }); console.log(`${ok ? "PASS" : "FAIL"} ${step} ${info}`); };

const burner = Keypair.generate();
const pda = playerPda(programId, burner.publicKey);
console.log("burner", burner.publicKey.toBase58(), "pda", pda.toBase58());

async function post(path: string, body: unknown) {
  const res = await fetch(APP + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return { status: res.status, body: (await res.json().catch(() => ({}))) as any };
}

async function send(conn: Connection, tx: Transaction): Promise<{ sig: string; err: unknown; logs?: string[] | null; firstReadHadLogs?: boolean }> {
  if (!tx.feePayer) tx.feePayer = burner.publicKey;
  const msg = tx.compileMessage();
  const signers = msg.accountKeys.slice(0, msg.header.numRequiredSignatures);
  if (signers.some((k) => k.equals(burner.publicKey))) tx.partialSign(burner);
  const sig = await conn.sendRawTransaction(tx.serialize(), { skipPreflight: true });
  for (let i = 0; i < 60; i++) {
    const st = (await conn.getSignatureStatuses([sig])).value[0];
    if (st && (st.confirmationStatus === "confirmed" || st.confirmationStatus === "finalized" || st.err)) {
      const get = async () => (await conn.getTransaction(sig, { maxSupportedTransactionVersion: 0, commitment: "confirmed" }).catch(() => null))?.meta?.logMessages;
      let logs = await get();
      const firstReadHadLogs = !!logs;
      for (let j = 0; j < 10 && !logs && st.err; j++) { await sleep(300); logs = await get(); }
      return { sig, err: st.err, logs, firstReadHadLogs };
    }
    await sleep(300);
  }
  throw new Error("not confirmed: " + sig);
}

function checkServerTx(tx: Transaction, feePayer: PublicKey) {
  if (!tx.feePayer?.equals(feePayer)) throw new Error("Unexpected fee payer from server");
  for (const ix of tx.instructions) if (!ix.programId.equals(programId)) throw new Error("Unexpected program in server tx");
}

async function readEr(): Promise<PlayerState | null> {
  const info = await er.getAccountInfo(pda, "confirmed");
  if (!info || !info.owner.equals(programId)) return null;
  return decodePlayer(info.data);
}

async function main() {
  const house = new PublicKey((await (await fetch(APP + "/api/game/status")).json()).house);

  // 1. onboard: init + delegate in one tx (server default)
  {
    const { blockhash } = await base.getLatestBlockhash("confirmed");
    const r = await post("/api/game/onboard", { player: burner.publicKey.toBase58(), blockhash, step: "both" });
    if (r.status !== 200) throw new Error("onboard " + r.status + " " + JSON.stringify(r.body));
    const tx = Transaction.from(Buffer.from(r.body.tx, "base64"));
    checkServerTx(tx, house);
    const s = await send(base, tx);
    rec("onboard init+delegate (1 tx) on base", !s.err, s.err ? JSON.stringify(s.err) + "\n" + s.logs?.join("\n") : s.sig);
    if (s.err) throw new Error("onboard failed");
    const bi = await base.getAccountInfo(pda);
    rec("base PDA owned by delegation program", !!bi?.owner.equals(DELEGATION_PROGRAM_ID), bi?.owner.toBase58());
  }

  // 2. wait for ER to clone it
  let st: PlayerState | null = null;
  const t0 = Date.now();
  for (let i = 0; i < 40 && !st; i++) { st = await readEr().catch(() => null); if (!st) await sleep(750); }
  rec("ER picked up player account", !!st, st ? `chips=${st.chips} after ${Date.now() - t0}ms` : "timeout");
  if (!st) throw new Error("ER did not clone");

  // 3. refill while chips >= 10 should fail (NotBroke)
  {
    const { blockhash } = await er.getLatestBlockhash("confirmed");
    const tx = new Transaction({ feePayer: burner.publicKey, recentBlockhash: blockhash }).add(refillIx(programId, burner.publicKey));
    try {
      const s = await send(er, tx);
      // 6009 = CandleError::NotBroke
      const notBroke = JSON.stringify(s.err) === '{"InstructionError":[0,{"Custom":6009}]}';
      rec("refill rejected with NotBroke (6009) while chips>=10", notBroke, JSON.stringify(s.err));
      // game.ts reads the error message from getTransaction logs right after the status shows an error.
      console.log(`INFO first getTransaction after error status had logs: ${s.firstReadHadLogs}`);
      rec("failed ER tx logs readable with retry (game.ts error message)", !!s.logs?.some((l) => /Error Message:/.test(l)), s.logs?.find((l) => /Error Message:/.test(l)) ?? "no logs");
    } catch (e) { rec("refill rejected with NotBroke while chips>=10", false, String(e)); }
  }

  // 4. open a round UP
  let openedAt = 0;
  {
    const { blockhash } = await er.getLatestBlockhash("confirmed");
    const r = await post("/api/game/open", { player: burner.publicKey.toBase58(), blockhash, coinId: COIN, direction: DIR_UP, stake: STAKE });
    if (r.status !== 200) { rec("open route", false, r.status + " " + JSON.stringify(r.body)); throw new Error("open"); }
    const tx = Transaction.from(Buffer.from(r.body.tx, "base64"));
    checkServerTx(tx, burner.publicKey);
    const s = await send(er, tx);
    rec("open_round on ER", !s.err, s.err ? JSON.stringify(s.err) + "\n" + s.logs?.join("\n") : s.sig);
    if (s.err) throw new Error("open failed");
    const p = (await readEr())!;
    openedAt = p.round.openedAt;
    rec("chips dropped by stake, round active", p.chips === st.chips - STAKE && p.round.active && p.round.coinId === COIN,
      `chips=${p.chips} active=${p.round.active} openedAt(ER clock)=${p.round.openedAt} wall=${Math.floor(Date.now() / 1000)}`);
  }

  // 5. early settle should be 202 waiting
  {
    const { blockhash } = await er.getLatestBlockhash("confirmed");
    const r = await post("/api/game/settle", { player: burner.publicKey.toBase58(), blockhash });
    rec("early settle returns 202 waiting(round)", r.status === 202 && r.body.reason === "round", JSON.stringify(r.body));
  }

  // 6. wait out the round, bump the stub price up, settle
  await sleep(Math.max(0, (openedAt + 61) * 1000 - Date.now()));
  const cur = (await (await fetch(STUB + "/state")).json()) as { usd: number };
  await fetch(STUB + `/bump?usd=${(cur.usd * 1.1).toFixed(6)}`, { method: "POST" });
  let settled = false;
  for (let attempt = 0; attempt < 40 && !settled; attempt++) {
    const { blockhash } = await er.getLatestBlockhash("confirmed");
    const r = await post("/api/game/settle", { player: burner.publicKey.toBase58(), blockhash });
    if (r.status === 202) { console.log("settle waiting", JSON.stringify(r.body)); await sleep(Math.min(15000, Math.max(2000, r.body.retryInMs ?? 5000))); continue; }
    if (r.status !== 200) { rec("settle route", false, r.status + " " + JSON.stringify(r.body)); break; }
    const tx = Transaction.from(Buffer.from(r.body.tx, "base64"));
    checkServerTx(tx, burner.publicKey);
    const s = await send(er, tx);
    rec(`settle_round on ER (attempt ${attempt})`, !s.err, s.err ? JSON.stringify(s.err) + "\n" + s.logs?.join("\n") : s.sig);
    if (s.err) { await sleep(2000); continue; }
    settled = true;
  }
  const after = (await readEr())!;
  rec("outcome WIN, chips +2x stake, stats", settled && after.last.outcome === OUTCOME_WIN && after.chips === st.chips + STAKE && !after.round.active && after.wins === 1 && after.rounds === 1,
    `chips=${after.chips} outcome=${after.last.outcome} entry=${after.last.entryPrice} exit=${after.last.exitPrice} wins=${after.wins}`);

  // 6b. round 2: all-in DOWN; settle must wait for a fresh quote; price goes up -> LOSS -> 0 chips -> refill works
  {
    const { blockhash } = await er.getLatestBlockhash("confirmed");
    const r = await post("/api/game/open", { player: burner.publicKey.toBase58(), blockhash, coinId: COIN, direction: 2, stake: after.chips });
    const tx = Transaction.from(Buffer.from(r.body.tx, "base64"));
    checkServerTx(tx, burner.publicKey);
    const s = await send(er, tx);
    rec("round 2 open all-in DOWN", !s.err, s.err ? JSON.stringify(s.err) : "");
    const p2 = (await readEr())!;
    await sleep(Math.max(0, (p2.round.openedAt + 61) * 1000 - Date.now()));
    const { blockhash: bh2 } = await er.getLatestBlockhash("confirmed");
    const w = await post("/api/game/settle", { player: burner.publicKey.toBase58(), blockhash: bh2 });
    rec("settle waits for a newer quote (202 reason=quote)", w.status === 202 && w.body.reason === "quote", JSON.stringify(w.body));
    const cur2 = (await (await fetch(STUB + "/state")).json()) as { usd: number };
    await fetch(STUB + `/bump?usd=${(cur2.usd * 1.05).toFixed(6)}`, { method: "POST" });
    let r3: { status: number; body: any } = { status: 0, body: {} };
    for (let a = 0; a < 10; a++) {
      const { blockhash: bh3 } = await er.getLatestBlockhash("confirmed");
      r3 = await post("/api/game/settle", { player: burner.publicKey.toBase58(), blockhash: bh3 });
      if (r3.status !== 202) break;
      await sleep(Math.min(15000, Math.max(2000, r3.body.retryInMs ?? 5000))); // same back-off as game.ts
    }
    if (r3.status === 200) {
      const t3 = Transaction.from(Buffer.from(r3.body.tx, "base64"));
      checkServerTx(t3, burner.publicKey);
      const s3 = await send(er, t3);
      const p3 = (await readEr())!;
      rec("round 2 settles as LOSS, chips 0", !s3.err && p3.last.outcome === 2 && p3.chips === 0 && p3.losses === 1 && p3.streak === 0, `err=${JSON.stringify(s3.err)} chips=${p3.chips} outcome=${p3.last.outcome}`);
    } else rec("round 2 settle route", false, r3.status + JSON.stringify(r3.body));
    const { blockhash: bh4 } = await er.getLatestBlockhash("confirmed");
    const t4 = new Transaction({ feePayer: burner.publicKey, recentBlockhash: bh4 }).add(refillIx(programId, burner.publicKey));
    const s4 = await send(er, t4);
    const p4 = (await readEr())!;
    rec("refill when broke -> +1000 chips", !s4.err && p4.chips === 1000 && p4.refills === 1, `err=${JSON.stringify(s4.err)} chips=${p4.chips} refills=${p4.refills}`);
    after.chips = p4.chips; (after as any).rounds = p4.rounds;
  }

  // 7. save_progress (commit) and verify base copy
  {
    const { blockhash } = await er.getLatestBlockhash("confirmed");
    const tx = new Transaction({ feePayer: burner.publicKey, recentBlockhash: blockhash }).add(saveProgressIx(programId, burner.publicKey));
    const s = await send(er, tx);
    rec("save_progress on ER", !s.err, s.err ? JSON.stringify(s.err) + "\n" + s.logs?.join("\n") : s.sig);
    let ok = false; let last = "";
    for (let i = 0; i < 40 && !s.err; i++) {
      const bi = await base.getAccountInfo(pda, "confirmed");
      if (bi) { const b = decodePlayer(bi.data); last = `base chips=${b.chips} rounds=${b.rounds} owner=${bi.owner.toBase58()}`; if (b.chips === after.chips && b.rounds === after.rounds) { ok = true; break; } }
      await sleep(750);
    }
    rec("base copy updated after commit (still delegated)", ok, last);
  }

  // 8. cash_out (commit + undelegate) -- not used by the web client, but in the program
  if (process.env.CASH_OUT) {
    const { blockhash } = await er.getLatestBlockhash("confirmed");
    const tx = new Transaction({ feePayer: burner.publicKey, recentBlockhash: blockhash }).add(cashOutIx(programId, burner.publicKey));
    const s = await send(er, tx);
    rec("cash_out on ER", !s.err, s.err ? JSON.stringify(s.err) + "\n" + s.logs?.join("\n") : s.sig);
    let owner = "";
    for (let i = 0; i < 40 && !s.err; i++) { const bi = await base.getAccountInfo(pda); owner = bi?.owner.toBase58() ?? ""; if (bi?.owner.equals(programId)) break; await sleep(750); }
    rec("base PDA owned by program after cash_out", owner === programId.toBase58(), owner);
  }
}

main().catch((e) => { console.error("ABORT:", e); }).finally(() => {
  console.log("\nSUMMARY"); for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.step}`);
  process.exit(results.every((r) => r.ok) && results.length > 0 ? 0 : 1);
});
