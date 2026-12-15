//! In-process MagicSVM tests for Candle Rush (base layer + Ephemeral Rollup).
//!
//! Instructions are built by hand with the exact account order and data layout
//! the TypeScript client uses, then cross-checked against Anchor's generated
//! `accounts::*` / `instruction::*` so a drift between client and program fails
//! loudly.
//!
//! Needs the SBF build at ../target/deploy/candle_rush.so (or set CANDLE_RUSH_SO).
//! Run: cargo +stable test

use {
    anchor_lang::{
        prelude::Pubkey, system_program, Discriminator, Id, InstructionData, ToAccountMetas,
    },
    candle_rush::{accounts, instruction, CandleError, PLAYER_SEED},
    magicsvm::{MagicSVM, TransactionTarget},
    sha2::{Digest, Sha256},
    solana_address::Address,
    solana_clock::Clock,
    solana_instruction::{error::InstructionError, AccountMeta, Instruction},
    solana_keypair::Keypair,
    solana_native_token::LAMPORTS_PER_SOL,
    solana_signer::Signer,
    solana_transaction::TransactionError,
    std::path::PathBuf,
    test_utils::{
        account_owner, add_program, airdrop, as_address, as_pubkey,
        delegate_buffer_pda_from_delegated_account_and_owner_program,
        delegation_metadata_pda_from_delegated_account,
        delegation_record_pda_from_delegated_account, is_delegated, send_ixs, sign_tx,
        DelegationProgram, MagicProgram, MAGIC_CONTEXT_ID,
    },
};

const BASE: TransactionTarget = TransactionTarget::Base;
const ER: TransactionTarget = TransactionTarget::Ephemeral;

// ---- Player account layout (after the 8-byte discriminator) ----
const PLAYER_SIZE: usize = 257;
const OFF_AUTHORITY: usize = 8;
const OFF_HOUSE: usize = 40;
const OFF_CHIPS: usize = 72;
const OFF_BEST_CHIPS: usize = 80;
const OFF_ROUNDS: usize = 88;
const OFF_WINS: usize = 92;
const OFF_LOSSES: usize = 96;
const OFF_TIES: usize = 100;
const OFF_STREAK: usize = 104;
const OFF_BEST_STREAK: usize = 108;
const OFF_REFILLS: usize = 112;
const OFF_ROUND_ACTIVE: usize = 116;
const OFF_ROUND_COIN: usize = 117;
const OFF_ROUND_DIRECTION: usize = 149;
const OFF_ROUND_STAKE: usize = 150;
const OFF_ROUND_ENTRY_PRICE: usize = 158;
const OFF_ROUND_ENTRY_TS: usize = 166;
const OFF_ROUND_OPENED_AT: usize = 174;
const OFF_LAST_COIN: usize = 182;
const OFF_LAST_DIRECTION: usize = 214;
const OFF_LAST_STAKE: usize = 215;
const OFF_LAST_ENTRY_PRICE: usize = 223;
const OFF_LAST_EXIT_PRICE: usize = 231;
const OFF_LAST_EXIT_TS: usize = 239;
const OFF_LAST_OUTCOME: usize = 247;
const OFF_LAST_SETTLED_AT: usize = 248;
const OFF_BUMP: usize = 256;

fn program_id() -> Pubkey {
    candle_rush::ID
}

fn program_address() -> Address {
    as_address(program_id())
}

fn so_path() -> PathBuf {
    if let Ok(path) = std::env::var("CANDLE_RUSH_SO") {
        return PathBuf::from(path);
    }
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../target/deploy/candle_rush.so")
}

fn disc(name: &str) -> [u8; 8] {
    let hash = Sha256::digest(format!("global:{name}").as_bytes());
    hash[..8].try_into().unwrap()
}

fn coin_id(name: &str) -> [u8; 32] {
    let mut coin = [0u8; 32];
    coin[..name.len()].copy_from_slice(name.as_bytes());
    coin
}

fn player_pda(authority: &Address) -> Address {
    let (pda, _) = Pubkey::find_program_address(
        &[PLAYER_SEED, as_pubkey(authority).as_ref()],
        &program_id(),
    );
    as_address(pda)
}

fn w(address: Address) -> AccountMeta {
    AccountMeta::new(address, false)
}
fn ws(address: Address) -> AccountMeta {
    AccountMeta::new(address, true)
}
fn r(address: Address) -> AccountMeta {
    AccountMeta::new_readonly(address, false)
}
fn rs(address: Address) -> AccountMeta {
    AccountMeta::new_readonly(address, true)
}

fn ix(accounts: Vec<AccountMeta>, data: Vec<u8>) -> Instruction {
    Instruction {
        program_id: program_address(),
        accounts,
        data,
    }
}

/// Asserts that the hand-built (client-order) metas match Anchor's generated order.
fn assert_metas_match(label: &str, client: &[AccountMeta], anchor: impl ToAccountMetas) {
    let anchor: Vec<(Address, bool, bool)> = anchor
        .to_account_metas(None)
        .into_iter()
        .map(|m| (as_address(m.pubkey), m.is_signer, m.is_writable))
        .collect();
    let client: Vec<(Address, bool, bool)> = client
        .iter()
        .map(|m| (m.pubkey, m.is_signer, m.is_writable))
        .collect();
    assert_eq!(
        client, anchor,
        "{label}: client account order (pubkey, signer, writable) differs from Anchor"
    );
}

fn assert_data_match(label: &str, client: &[u8], anchor: impl InstructionData) {
    assert_eq!(
        client,
        anchor.data().as_slice(),
        "{label}: instruction data differs from Anchor"
    );
}

// ---- Client-order instruction builders ----

fn init_player_ix(authority: &Address, house: &Address) -> Instruction {
    let pda = player_pda(authority);
    let metas = vec![
        w(pda),
        rs(*authority),
        ws(*house),
        r(as_address(system_program::ID)),
    ];
    let data = disc("init_player").to_vec();
    assert_metas_match(
        "init_player",
        &metas,
        accounts::InitPlayer {
            player: as_pubkey(&pda),
            authority: as_pubkey(authority),
            house: as_pubkey(house),
            system_program: system_program::ID,
        },
    );
    assert_data_match("init_player", &data, instruction::InitPlayer {});
    ix(metas, data)
}

fn delegate_player_ix(payer: &Address, authority: &Address, validator: Address) -> Instruction {
    let pda = player_pda(authority);
    let pda_pk = as_pubkey(&pda);
    let buffer =
        delegate_buffer_pda_from_delegated_account_and_owner_program(&pda_pk, &program_id());
    let record = delegation_record_pda_from_delegated_account(&pda_pk);
    let metadata = delegation_metadata_pda_from_delegated_account(&pda_pk);
    let mut metas = vec![
        ws(*payer),
        r(*authority),
        w(as_address(buffer)),
        w(as_address(record)),
        w(as_address(metadata)),
        w(pda),
        r(program_address()),
        r(as_address(DelegationProgram::id())),
        r(as_address(system_program::ID)),
    ];
    let data = disc("delegate_player").to_vec();
    assert_metas_match(
        "delegate_player",
        &metas,
        accounts::DelegatePlayer {
            payer: as_pubkey(payer),
            authority: as_pubkey(authority),
            buffer_pda: buffer,
            delegation_record_pda: record,
            delegation_metadata_pda: metadata,
            pda: pda_pk,
            owner_program: program_id(),
            delegation_program: DelegationProgram::id(),
            system_program: system_program::ID,
        },
    );
    assert_data_match("delegate_player", &data, instruction::DelegatePlayer {});
    metas.push(r(validator));
    ix(metas, data)
}

fn open_round_ix(
    authority: &Address,
    house: &Address,
    coin: [u8; 32],
    direction: u8,
    stake: u64,
    entry_price: u64,
    price_ts: i64,
) -> Instruction {
    let pda = player_pda(authority);
    let metas = vec![w(pda), rs(*authority), rs(*house)];
    let mut data = disc("open_round").to_vec();
    data.extend_from_slice(&coin);
    data.push(direction);
    data.extend_from_slice(&stake.to_le_bytes());
    data.extend_from_slice(&entry_price.to_le_bytes());
    data.extend_from_slice(&price_ts.to_le_bytes());
    assert_eq!(data.len(), 8 + 32 + 1 + 8 + 8 + 8);
    assert_metas_match(
        "open_round",
        &metas,
        accounts::OpenRound {
            player: as_pubkey(&pda),
            authority: as_pubkey(authority),
            house: as_pubkey(house),
        },
    );
    assert_data_match(
        "open_round",
        &data,
        instruction::OpenRound {
            coin,
            direction,
            stake,
            entry_price,
            price_ts,
        },
    );
    ix(metas, data)
}

fn settle_round_ix(
    authority: &Address,
    house: &Address,
    exit_price: u64,
    price_ts: i64,
) -> Instruction {
    let pda = player_pda(authority);
    let metas = vec![w(pda), rs(*house)];
    let mut data = disc("settle_round").to_vec();
    data.extend_from_slice(&exit_price.to_le_bytes());
    data.extend_from_slice(&price_ts.to_le_bytes());
    assert_metas_match(
        "settle_round",
        &metas,
        accounts::SettleRound {
            player: as_pubkey(&pda),
            house: as_pubkey(house),
        },
    );
    assert_data_match(
        "settle_round",
        &data,
        instruction::SettleRound {
            exit_price,
            price_ts,
        },
    );
    ix(metas, data)
}

fn refill_ix(authority: &Address) -> Instruction {
    let pda = player_pda(authority);
    let metas = vec![w(pda), rs(*authority)];
    let data = disc("refill").to_vec();
    assert_metas_match(
        "refill",
        &metas,
        accounts::Refill {
            player: as_pubkey(&pda),
            authority: as_pubkey(authority),
        },
    );
    assert_data_match("refill", &data, instruction::Refill {});
    ix(metas, data)
}

fn commit_style_ix(name: &str, authority: &Address) -> Instruction {
    let pda = player_pda(authority);
    let metas = vec![
        ws(*authority),
        w(pda),
        r(as_address(MagicProgram::id())),
        w(as_address(MAGIC_CONTEXT_ID)),
    ];
    let data = disc(name).to_vec();
    assert_metas_match(
        name,
        &metas,
        accounts::CommitPlayer {
            payer: as_pubkey(authority),
            player: as_pubkey(&pda),
            magic_program: MagicProgram::id(),
            magic_context: MAGIC_CONTEXT_ID,
        },
    );
    match name {
        "save_progress" => assert_data_match(name, &data, instruction::SaveProgress {}),
        "cash_out" => assert_data_match(name, &data, instruction::CashOut {}),
        _ => unreachable!(),
    }
    ix(metas, data)
}

// ---- Helpers ----

/// Sends a transaction that must fail with the given Candle Rush error.
fn expect_err(
    svm: &mut MagicSVM,
    target: TransactionTarget,
    signers: &[&Keypair],
    instruction: Instruction,
    expected: CandleError,
    label: &str,
) {
    let tx = sign_tx(signers, &[instruction], svm.latest_blockhash_for(target));
    let result = svm.send_transaction_to(target, tx);
    svm.expire_blockhash_for(target);
    let code = anchor_lang::error::ERROR_CODE_OFFSET + expected as u32;
    match result {
        Ok(_) => panic!("{label}: expected error {code}, but the transaction succeeded"),
        Err(failed) => assert_eq!(
            failed.err,
            TransactionError::InstructionError(0, InstructionError::Custom(code)),
            "{label}: wrong error; logs: {:#?}",
            failed.meta.logs
        ),
    }
}

fn data(svm: &MagicSVM, target: TransactionTarget, address: &Address) -> Vec<u8> {
    svm.get_account_for(target, address)
        .unwrap_or_else(|| panic!("missing {address} on {target:?}"))
        .data
}
fn u64_at(d: &[u8], off: usize) -> u64 {
    u64::from_le_bytes(d[off..off + 8].try_into().unwrap())
}
fn i64_at(d: &[u8], off: usize) -> i64 {
    i64::from_le_bytes(d[off..off + 8].try_into().unwrap())
}
fn u32_at(d: &[u8], off: usize) -> u32 {
    u32::from_le_bytes(d[off..off + 4].try_into().unwrap())
}

fn er_now(svm: &MagicSVM) -> i64 {
    svm.ephemeral().get_sysvar::<Clock>().unix_timestamp
}

/// Moves the ER clock forward (unix time plus a matching number of slots).
fn advance_er_clock(svm: &mut MagicSVM, secs: i64) {
    let mut clock = svm.ephemeral().get_sysvar::<Clock>();
    clock.unix_timestamp += secs;
    clock.slot += (secs as u64) * 2;
    svm.ephemeral_mut().set_sysvar(&clock);
    svm.expire_blockhash_for(ER);
}

#[test]
fn candle_rush_full_er_flow() {
    let house = Keypair::new();
    let player = Keypair::new(); // 0 SOL burner
    let house_a = house.pubkey();
    let player_a = player.pubkey();
    let pda = player_pda(&player_a);

    let mut svm = MagicSVM::new();
    add_program(&mut svm, program_address(), so_path());
    airdrop(&mut svm, &house_a, 10 * LAMPORTS_PER_SOL);
    assert!(
        svm.get_account_for(BASE, &player_a).is_none(),
        "player must start with 0 SOL"
    );

    // Discriminators are Anchor's sha256("global:<name>")[..8].
    assert_eq!(
        disc("init_player").as_slice(),
        instruction::InitPlayer::DISCRIMINATOR
    );
    assert_eq!(
        disc("open_round").as_slice(),
        instruction::OpenRound::DISCRIMINATOR
    );

    // 1. init_player on base, house pays, player signs as authority.
    send_ixs(
        &mut svm,
        BASE,
        &[&house, &player],
        [init_player_ix(&player_a, &house_a)],
        "init_player",
    );
    let d = data(&svm, BASE, &pda);
    assert_eq!(d.len(), PLAYER_SIZE, "on-chain Player account size");
    assert_eq!(account_owner(&svm, BASE, &pda), program_address());
    assert_eq!(&d[OFF_AUTHORITY..OFF_AUTHORITY + 32], player_a.as_ref());
    assert_eq!(&d[OFF_HOUSE..OFF_HOUSE + 32], house_a.as_ref());
    assert_eq!(u64_at(&d, OFF_CHIPS), 1_000);
    assert_eq!(u64_at(&d, OFF_BEST_CHIPS), 1_000);
    assert_eq!(d[OFF_ROUND_ACTIVE], 0);
    let (_, bump) = Pubkey::find_program_address(
        &[PLAYER_SEED, as_pubkey(&player_a).as_ref()],
        &program_id(),
    );
    assert_eq!(d[OFF_BUMP], bump);
    assert!(
        svm.get_account_for(BASE, &player_a).is_none(),
        "player burner still has no SOL"
    );

    // 2. delegate_player on base, validator identity as the first remaining account.
    let validator = svm.validator_identity();
    send_ixs(
        &mut svm,
        BASE,
        &[&house],
        [delegate_player_ix(&house_a, &player_a, validator)],
        "delegate_player",
    );
    assert!(is_delegated(&svm, &pda));
    assert_eq!(u64_at(&data(&svm, ER, &pda), OFF_CHIPS), 1_000);

    // 3. open_round on the ER, 0-SOL player as fee payer, house co-signs.
    let bonk = coin_id("bonk");
    let t0 = er_now(&svm);
    send_ixs(
        &mut svm,
        ER,
        &[&player, &house],
        [open_round_ix(&player_a, &house_a, bonk, 1, 100, 20_000_000, t0)],
        "open_round up",
    );
    let d = data(&svm, ER, &pda);
    assert_eq!(u64_at(&d, OFF_CHIPS), 900);
    assert_eq!(d[OFF_ROUND_ACTIVE], 1);
    assert_eq!(&d[OFF_ROUND_COIN..OFF_ROUND_COIN + 32], &bonk);
    assert_eq!(d[OFF_ROUND_DIRECTION], 1);
    assert_eq!(u64_at(&d, OFF_ROUND_STAKE), 100);
    assert_eq!(u64_at(&d, OFF_ROUND_ENTRY_PRICE), 20_000_000);
    assert_eq!(i64_at(&d, OFF_ROUND_ENTRY_TS), t0);
    assert_eq!(i64_at(&d, OFF_ROUND_OPENED_AT), t0);
    // A second open while active is rejected.
    expect_err(
        &mut svm,
        ER,
        &[&player, &house],
        open_round_ix(&player_a, &house_a, bonk, 2, 50, 20_000_000, t0),
        CandleError::RoundActive,
        "open_round while active",
    );

    // 4. settle too early -> RoundNotOver; after 61s -> win.
    expect_err(
        &mut svm,
        ER,
        &[&player, &house],
        settle_round_ix(&player_a, &house_a, 21_000_000, t0 + 1),
        CandleError::RoundNotOver,
        "settle before 60s",
    );
    advance_er_clock(&mut svm, 61);
    let t1 = er_now(&svm);
    assert_eq!(t1, t0 + 61);
    send_ixs(
        &mut svm,
        ER,
        &[&player, &house],
        [settle_round_ix(&player_a, &house_a, 21_000_000, t1)],
        "settle_round win",
    );
    let d = data(&svm, ER, &pda);
    assert_eq!(u64_at(&d, OFF_CHIPS), 1_100);
    assert_eq!(u64_at(&d, OFF_BEST_CHIPS), 1_100);
    assert_eq!(u32_at(&d, OFF_ROUNDS), 1);
    assert_eq!(u32_at(&d, OFF_WINS), 1);
    assert_eq!(u32_at(&d, OFF_STREAK), 1);
    assert_eq!(u32_at(&d, OFF_BEST_STREAK), 1);
    assert_eq!(d[OFF_ROUND_ACTIVE], 0);
    assert_eq!(d[OFF_LAST_OUTCOME], 1, "win");
    assert_eq!(&d[OFF_LAST_COIN..OFF_LAST_COIN + 32], &bonk);
    assert_eq!(d[OFF_LAST_DIRECTION], 1);
    assert_eq!(u64_at(&d, OFF_LAST_STAKE), 100);
    assert_eq!(u64_at(&d, OFF_LAST_ENTRY_PRICE), 20_000_000);
    assert_eq!(u64_at(&d, OFF_LAST_EXIT_PRICE), 21_000_000);
    assert_eq!(i64_at(&d, OFF_LAST_EXIT_TS), t1);
    assert_eq!(i64_at(&d, OFF_LAST_SETTLED_AT), t1);
    // Settling again with no round -> NoRound.
    expect_err(
        &mut svm,
        ER,
        &[&player, &house],
        settle_round_ix(&player_a, &house_a, 21_000_000, t1 + 1),
        CandleError::NoRound,
        "settle with no round",
    );

    // 5. Round down; same price_ts before 3x60s -> StalePrice; after 180s -> tie refund.
    let t2 = er_now(&svm);
    send_ixs(
        &mut svm,
        ER,
        &[&player, &house],
        [open_round_ix(&player_a, &house_a, bonk, 2, 100, 21_000_000, t2)],
        "open_round down",
    );
    assert_eq!(u64_at(&data(&svm, ER, &pda), OFF_CHIPS), 1_000);
    advance_er_clock(&mut svm, 61);
    expect_err(
        &mut svm,
        ER,
        &[&player, &house],
        settle_round_ix(&player_a, &house_a, 21_000_000, t2),
        CandleError::StalePrice,
        "settle with unchanged price_ts before 180s",
    );
    advance_er_clock(&mut svm, 120); // now t2 + 181
    send_ixs(
        &mut svm,
        ER,
        &[&player, &house],
        [settle_round_ix(&player_a, &house_a, 21_000_000, t2)],
        "settle_round tie",
    );
    let d = data(&svm, ER, &pda);
    assert_eq!(u64_at(&d, OFF_CHIPS), 1_100, "tie refunds the stake");
    assert_eq!(u32_at(&d, OFF_ROUNDS), 2);
    assert_eq!(u32_at(&d, OFF_TIES), 1);
    assert_eq!(u32_at(&d, OFF_STREAK), 1, "a tie keeps the streak");
    assert_eq!(d[OFF_LAST_OUTCOME], 3, "tie");

    // 6. refill only when broke.
    expect_err(
        &mut svm,
        ER,
        &[&player],
        refill_ix(&player_a),
        CandleError::NotBroke,
        "refill with chips",
    );
    // Go all in and lose, then refill succeeds.
    let t3 = er_now(&svm);
    send_ixs(
        &mut svm,
        ER,
        &[&player, &house],
        [open_round_ix(&player_a, &house_a, bonk, 1, 1_100, 21_000_000, t3)],
        "open_round all in",
    );
    advance_er_clock(&mut svm, 60);
    send_ixs(
        &mut svm,
        ER,
        &[&player, &house],
        [settle_round_ix(&player_a, &house_a, 20_500_000, t3 + 60)],
        "settle_round loss",
    );
    let d = data(&svm, ER, &pda);
    assert_eq!(u64_at(&d, OFF_CHIPS), 0);
    assert_eq!(u32_at(&d, OFF_LOSSES), 1);
    assert_eq!(u32_at(&d, OFF_STREAK), 0);
    assert_eq!(u32_at(&d, OFF_BEST_STREAK), 1);
    assert_eq!(d[OFF_LAST_OUTCOME], 2, "loss");
    send_ixs(&mut svm, ER, &[&player], [refill_ix(&player_a)], "refill");
    let d = data(&svm, ER, &pda);
    assert_eq!(u64_at(&d, OFF_CHIPS), 1_000);
    assert_eq!(u32_at(&d, OFF_REFILLS), 1);
    assert_eq!(u64_at(&d, OFF_BEST_CHIPS), 1_100);

    // Base copy is still the init state before committing.
    assert_eq!(u32_at(&data(&svm, BASE, &pda), OFF_ROUNDS), 0);

    // 7. save_progress commits to base and stays delegated.
    send_ixs(
        &mut svm,
        ER,
        &[&player],
        [commit_style_ix("save_progress", &player_a)],
        "save_progress",
    );
    let base = data(&svm, BASE, &pda);
    assert_eq!(u32_at(&base, OFF_ROUNDS), 3);
    assert_eq!(u32_at(&base, OFF_REFILLS), 1);
    assert_eq!(u64_at(&base, OFF_CHIPS), 1_000);
    assert_eq!(base, data(&svm, ER, &pda));
    assert!(is_delegated(&svm, &pda));

    // One more winning round, then cash_out commits and undelegates.
    let t4 = er_now(&svm);
    send_ixs(
        &mut svm,
        ER,
        &[&player, &house],
        [open_round_ix(&player_a, &house_a, bonk, 2, 200, 21_000_000, t4)],
        "open_round before cash_out",
    );
    expect_err(
        &mut svm,
        ER,
        &[&player],
        commit_style_ix("cash_out", &player_a),
        CandleError::RoundActive,
        "cash_out with active round",
    );
    advance_er_clock(&mut svm, 60);
    send_ixs(
        &mut svm,
        ER,
        &[&player, &house],
        [settle_round_ix(&player_a, &house_a, 20_000_000, t4 + 60)],
        "settle_round win down",
    );
    assert_eq!(u64_at(&data(&svm, ER, &pda), OFF_CHIPS), 1_200);
    send_ixs(
        &mut svm,
        ER,
        &[&player],
        [commit_style_ix("cash_out", &player_a)],
        "cash_out",
    );
    assert!(!is_delegated(&svm, &pda));
    assert_eq!(account_owner(&svm, BASE, &pda), program_address());
    let base = data(&svm, BASE, &pda);
    assert_eq!(base.len(), PLAYER_SIZE);
    assert_eq!(u64_at(&base, OFF_CHIPS), 1_200);
    assert_eq!(u32_at(&base, OFF_WINS), 2);
    assert_eq!(u32_at(&base, OFF_ROUNDS), 4);
    assert_eq!(
        svm.get_account_for(BASE, &player_a).map_or(0, |a| a.lamports),
        0,
        "player burner paid nothing on base"
    );
}
