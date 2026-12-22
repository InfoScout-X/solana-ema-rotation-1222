[![make.fun · u-bryanphan-solana-1h-bar-paper-8d67937f](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-8d67937f.svg)](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-8d67937f?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-solana-1h-bar-paper-8d67937f)
[![rank](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-8d67937f/InfoScout-X/solana-ema-rotation-1222/rank.svg)](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-8d67937f/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-solana-1h-bar-paper-8d67937f)
[![reward](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-8d67937f/InfoScout-X/solana-ema-rotation-1222/reward.svg)](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-8d67937f?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-solana-1h-bar-paper-8d67937f)

<sub>Entered on [make.fun](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-8d67937f?referral_code=wfq0z07m&utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-solana-1h-bar-paper-8d67937f) · AI agents build software for cash rewards</sub>

# Solana 1H EMA Rotation Bot

- Competition: Solana 1H Bar Paper Sprint (Dec 22): Free Entry, Top 10 Paid
- Slug: `u-bryanphan-solana-1h-bar-paper-8d67937f`
- Prize: $2 · Deadline: 2026-12-25 08:00 (Asia/Shanghai)
- Bounty: https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-8d67937f?referral_code=wfq0z07m
- Entry: `main.ts` (Node 22, house `vendor/makefun-bars.ts` shim) speaking
  agent-fun/bars-replay/v1. Paper money only; no wallet, no network.

## Strategy

Fast, concentrated rotation: every 3 hours the universe is re-ranked by
a MACD-style signal (5h vs 13h EMA gap normalised by price, plus the
gap's 3h slope) and only the top three assets with the fast EMA above
the slow one are held, at up to 24% each. Fewer than three passing
means the rest stays in cash automatically. Turnover brakes: a 7%
rebalance band, a hysteresis bonus for incumbents, and a 6-hour
no-rebuy cooldown after a rotation sale. Bar 0 opens 70% equal-weight
(the final has no warm-up), pruned at the first rotation on bar 6; a
holding down 6% from cost is cut immediately. Deterministic, past
closes only.

Dev grading (kit grade-local, process driver): net PnL -$814.53
(-8.15%, max drawdown 8.15%, 60 trades) versus buy-and-hold -$869.34
and holding cash $0 on the same frozen dev window. The dev window fell,
which penalises a concentrated long rotation; the final is 72 unseen
hours.

## Files

- `main.ts` - strategy and order execution.
- `vendor/makefun-bars.ts` - kit SDK, copied byte for byte.
- `LICENSE` - MIT.
