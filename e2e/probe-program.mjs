// Probe whether a program is executable on a cluster: invokes it with junk data and prints the logs.
import { Connection, Keypair, PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
const [rpc, pid] = process.argv.slice(2);
const c = new Connection(rpc, "confirmed");
const kp = Keypair.generate();
await c.confirmTransaction(await c.requestAirdrop(kp.publicKey, 1e9));
const tx = new Transaction().add(new TransactionInstruction({ programId: new PublicKey(pid), keys: [], data: Buffer.from([255, 255, 255, 255, 255, 255, 255, 255]) }));
const r = await c.simulateTransaction(tx, [kp]);
console.log(JSON.stringify(r.value.err), r.value.logs);
