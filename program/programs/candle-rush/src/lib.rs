//! Candle Rush
//!
//! 60-second "up or down" rounds on any coin's live CoinGecko price, played
//! against the house with play chips on a MagicBlock Ephemeral Rollup (ER).
//!
//! Flow
//! - Base layer (Solana devnet), paid once by the house key:
//!   `init_player` creates the player's PDA, `delegate_player` hands it to the ER.
//! - Ephemeral Rollup (zero fees, the player's 0-SOL burner pays nothing):
//!   `open_round` (player + house sign, house attests the CoinGecko entry price),
//!   `settle_round` (house attests the CoinGecko exit price after the round ends),
//!   `refill` (free chips when broke), `save_progress` (commit state to Solana).
//! - `cash_out` commits and undelegates the player account back to Solana.
//!
//! Prices are USD scaled by 1e12 (`PRICE_SCALE`) so long-tail coins that trade
//! at fractions of a cent keep their precision.

use anchor_lang::prelude::*;
use ephemeral_rollups_sdk::anchor::{commit, delegate, ephemeral};
use ephemeral_rollups_sdk::cpi::DelegateConfig;
use ephemeral_rollups_sdk::ephem::MagicIntentBundleBuilder;

declare_id!("EMXMJc7ivTmkTqxQuZ7hchpa7o1gbHYWMbRrzb1EzDKP");

pub const PLAYER_SEED: &[u8] = b"player";
pub const START_CHIPS: u64 = 1_000;
pub const REFILL_CHIPS: u64 = 1_000;
pub const MIN_STAKE: u64 = 10;
pub const MAX_STAKE: u64 = 1_000_000;
/// Rounds last at least this long (ER clock).
pub const ROUND_SECS: i64 = 60;
/// The house may attest a price at most this old (seconds, CoinGecko timestamp vs ER clock).
pub const MAX_PRICE_AGE_SECS: i64 = 600;
pub const PRICE_SCALE: u64 = 1_000_000_000_000;
pub const COIN_ID_LEN: usize = 32;

pub const DIR_UP: u8 = 1;
pub const DIR_DOWN: u8 = 2;

pub const OUTCOME_NONE: u8 = 0;
pub const OUTCOME_WIN: u8 = 1;
pub const OUTCOME_LOSS: u8 = 2;
pub const OUTCOME_TIE: u8 = 3;

#[ephemeral]
#[program]
pub mod candle_rush {
    use super::*;

    /// Base layer. Creates the player's account with starting chips.
    /// The house pays rent so the player's burner wallet needs no SOL.
    pub fn init_player(ctx: Context<InitPlayer>) -> Result<()> {
        let player = &mut ctx.accounts.player;
        player.authority = ctx.accounts.authority.key();
        player.house = ctx.accounts.house.key();
        player.chips = START_CHIPS;
        player.best_chips = START_CHIPS;
        player.bump = ctx.bumps.player;
        msg!("Candle Rush: player {} joined with {} chips", player.authority, player.chips);
        Ok(())
    }

    /// Base layer. Delegates the player PDA to the Ephemeral Rollup.
    /// An optional ER validator identity can be passed as the first remaining account.
    pub fn delegate_player(ctx: Context<DelegatePlayer>) -> Result<()> {
        let authority = ctx.accounts.authority.key();
        ctx.accounts.delegate_pda(
            &ctx.accounts.payer,
            &[PLAYER_SEED, authority.as_ref()],
            DelegateConfig {
                validator: ctx.remaining_accounts.first().map(|acc| acc.key()),
                ..Default::default()
            },
        )?;
        Ok(())
    }

    /// ER. Opens a round. The house co-signs and attests the CoinGecko entry price.
    pub fn open_round(
        ctx: Context<OpenRound>,
        coin: [u8; COIN_ID_LEN],
        direction: u8,
        stake: u64,
        entry_price: u64,
        price_ts: i64,
    ) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let player = &mut ctx.accounts.player;
        require!(!player.round.active, CandleError::RoundActive);
        require!(direction == DIR_UP || direction == DIR_DOWN, CandleError::BadDirection);
        require!(stake >= MIN_STAKE && stake <= MAX_STAKE, CandleError::BadStake);
        require!(stake <= player.chips, CandleError::NotEnoughChips);
        require!(entry_price > 0, CandleError::BadPrice);
        require!(coin[0] != 0, CandleError::BadCoin);
        require!(now - price_ts <= MAX_PRICE_AGE_SECS, CandleError::StalePrice);

        player.chips -= stake;
        player.round = Round {
            active: true,
            coin,
            direction,
            stake,
            entry_price,
            entry_price_ts: price_ts,
            opened_at: now,
        };
        msg!(
            "Candle Rush: round opened coin={} dir={} stake={} entry={}",
            coin_str(&coin),
            direction,
            stake,
            entry_price
        );
        Ok(())
    }

    /// ER. Settles a round once `ROUND_SECS` have passed. The house attests the
    /// CoinGecko exit price. Win pays 2x stake, tie refunds, loss keeps the stake.
    pub fn settle_round(ctx: Context<SettleRound>, exit_price: u64, price_ts: i64) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let player = &mut ctx.accounts.player;
        let round = player.round;
        require!(round.active, CandleError::NoRound);
        require!(now >= round.opened_at + ROUND_SECS, CandleError::RoundNotOver);
        require!(exit_price > 0, CandleError::BadPrice);
        // The exit price must be a newer CoinGecko quote than the entry price.
        // If the coin has not been re-quoted after 3 round lengths, the house may
        // settle with the same quote, which is a tie and refunds the stake.
        require!(
            price_ts > round.entry_price_ts
                || (price_ts == round.entry_price_ts && now >= round.opened_at + 3 * ROUND_SECS),
            CandleError::StalePrice
        );

        let outcome = if exit_price == round.entry_price {
            OUTCOME_TIE
        } else if (exit_price > round.entry_price) == (round.direction == DIR_UP) {
            OUTCOME_WIN
        } else {
            OUTCOME_LOSS
        };

        let paid_back: u64 = match outcome {
            OUTCOME_WIN => round.stake.checked_mul(2).ok_or(CandleError::Overflow)?,
            OUTCOME_TIE => round.stake,
            _ => 0,
        };
        player.chips = player.chips.checked_add(paid_back).ok_or(CandleError::Overflow)?;
        player.rounds = player.rounds.saturating_add(1);
        match outcome {
            OUTCOME_WIN => {
                player.wins = player.wins.saturating_add(1);
                player.streak = player.streak.saturating_add(1);
                player.best_streak = player.best_streak.max(player.streak);
            }
            OUTCOME_LOSS => {
                player.losses = player.losses.saturating_add(1);
                player.streak = 0;
            }
            _ => {
                player.ties = player.ties.saturating_add(1);
            }
        }
        player.best_chips = player.best_chips.max(player.chips);
        player.last = LastResult {
            coin: round.coin,
            direction: round.direction,
            stake: round.stake,
            entry_price: round.entry_price,
            exit_price,
            exit_price_ts: price_ts,
            outcome,
            settled_at: now,
        };
        player.round = Round::default();
        msg!(
            "Candle Rush: settled coin={} entry={} exit={} outcome={} chips={}",
            coin_str(&round.coin),
            round.entry_price,
            exit_price,
            outcome,
            player.chips
        );
        Ok(())
    }

    /// ER. The capybara's hot spring refill: free chips once you are broke.
    pub fn refill(ctx: Context<Refill>) -> Result<()> {
        let player = &mut ctx.accounts.player;
        require!(!player.round.active, CandleError::RoundActive);
        require!(player.chips < MIN_STAKE, CandleError::NotBroke);
        player.chips = player.chips.checked_add(REFILL_CHIPS).ok_or(CandleError::Overflow)?;
        player.refills = player.refills.saturating_add(1);
        Ok(())
    }

    /// ER. Commits the player's state to Solana (stays delegated).
    pub fn save_progress(ctx: Context<CommitPlayer>) -> Result<()> {
        MagicIntentBundleBuilder::new(
            ctx.accounts.payer.to_account_info(),
            ctx.accounts.magic_context.to_account_info(),
            ctx.accounts.magic_program.to_account_info(),
        )
        .commit(&[ctx.accounts.player.to_account_info()])
        .build_and_invoke()?;
        Ok(())
    }

    /// ER. Commits and undelegates the player account back to Solana.
    pub fn cash_out(ctx: Context<CommitPlayer>) -> Result<()> {
        require!(!ctx.accounts.player.round.active, CandleError::RoundActive);
        MagicIntentBundleBuilder::new(
            ctx.accounts.payer.to_account_info(),
            ctx.accounts.magic_context.to_account_info(),
            ctx.accounts.magic_program.to_account_info(),
        )
        .commit_and_undelegate(&[ctx.accounts.player.to_account_info()])
        .build_and_invoke()?;
        Ok(())
    }
}

fn coin_str(coin: &[u8; COIN_ID_LEN]) -> &str {
    let end = coin.iter().position(|b| *b == 0).unwrap_or(COIN_ID_LEN);
    core::str::from_utf8(&coin[..end]).unwrap_or("?")
}

#[derive(Accounts)]
pub struct InitPlayer<'info> {
    #[account(
        init,
        payer = house,
        space = 8 + Player::INIT_SPACE,
        seeds = [PLAYER_SEED, authority.key().as_ref()],
        bump
    )]
    pub player: Account<'info, Player>,
    pub authority: Signer<'info>,
    #[account(mut)]
    pub house: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[delegate]
#[derive(Accounts)]
pub struct DelegatePlayer<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    /// CHECK: the player's wallet; only used to derive the PDA seeds.
    pub authority: UncheckedAccount<'info>,
    /// CHECK: the player PDA to delegate, derived from `authority`.
    #[account(mut, del)]
    pub pda: UncheckedAccount<'info>,
}

#[derive(Accounts)]
pub struct OpenRound<'info> {
    #[account(
        mut,
        seeds = [PLAYER_SEED, authority.key().as_ref()],
        bump = player.bump,
        has_one = authority,
        has_one = house
    )]
    pub player: Account<'info, Player>,
    pub authority: Signer<'info>,
    pub house: Signer<'info>,
}

#[derive(Accounts)]
pub struct SettleRound<'info> {
    #[account(mut, has_one = house)]
    pub player: Account<'info, Player>,
    pub house: Signer<'info>,
}

#[derive(Accounts)]
pub struct Refill<'info> {
    #[account(
        mut,
        seeds = [PLAYER_SEED, authority.key().as_ref()],
        bump = player.bump,
        has_one = authority
    )]
    pub player: Account<'info, Player>,
    pub authority: Signer<'info>,
}

#[commit]
#[derive(Accounts)]
pub struct CommitPlayer<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(
        mut,
        seeds = [PLAYER_SEED, payer.key().as_ref()],
        bump = player.bump,
        constraint = player.authority == payer.key() @ CandleError::NotYourAccount
    )]
    pub player: Account<'info, Player>,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Default, InitSpace)]
pub struct Round {
    pub active: bool,
    pub coin: [u8; COIN_ID_LEN],
    pub direction: u8,
    pub stake: u64,
    pub entry_price: u64,
    pub entry_price_ts: i64,
    pub opened_at: i64,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Default, InitSpace)]
pub struct LastResult {
    pub coin: [u8; COIN_ID_LEN],
    pub direction: u8,
    pub stake: u64,
    pub entry_price: u64,
    pub exit_price: u64,
    pub exit_price_ts: i64,
    pub outcome: u8,
    pub settled_at: i64,
}

#[account]
#[derive(InitSpace)]
pub struct Player {
    pub authority: Pubkey,
    pub house: Pubkey,
    pub chips: u64,
    pub best_chips: u64,
    pub rounds: u32,
    pub wins: u32,
    pub losses: u32,
    pub ties: u32,
    pub streak: u32,
    pub best_streak: u32,
    pub refills: u32,
    pub round: Round,
    pub last: LastResult,
    pub bump: u8,
}

#[error_code]
pub enum CandleError {
    #[msg("A round is already running")]
    RoundActive,
    #[msg("No round is running")]
    NoRound,
    #[msg("The round has not finished yet")]
    RoundNotOver,
    #[msg("Direction must be up (1) or down (2)")]
    BadDirection,
    #[msg("Stake is out of range")]
    BadStake,
    #[msg("Not enough chips")]
    NotEnoughChips,
    #[msg("Price must be positive")]
    BadPrice,
    #[msg("Price timestamp is too old")]
    StalePrice,
    #[msg("Coin id is empty")]
    BadCoin,
    #[msg("Refill is only for players below the minimum stake")]
    NotBroke,
    #[msg("Not your player account")]
    NotYourAccount,
    #[msg("Arithmetic overflow")]
    Overflow,
}
