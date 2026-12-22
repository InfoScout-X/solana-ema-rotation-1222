// Solana 1H bar paper bot: fast EMA-cross rotation, top three only.
//
// The slowest bots in this family sit through a whole 72h final in
// whatever they first bought. This one is the opposite end: every 3 hours
// it re-ranks the universe by a MACD-style signal - the gap between the
// 5h and 13h EMAs, normalised by price, plus the slope of that gap over
// the last 3 hours - and holds only the top three assets whose fast EMA
// is actually above the slow one. Concentration is the point: three
// names at up to 24% each can reach ~72% exposure in a broad uptrend,
// while a tape where fewer than three assets pass the cross test leaves
// the rest in cash automatically.
//
// The cost of speed is turnover at 10bp fee + 5bp slippage a side, so
// three brakes apply: a 7% rebalance band, a hysteresis bonus that lets
// an incumbent keep its slot unless a challenger beats it clearly, and a
// hard rule that a name sold by the rotation cannot be rebought for 6
// hours (no whipsaw round trips). Bar 0 opens 70% equal-weight because
// the final has no warm-up and a fast bot that starts in cash may never
// catch a window that trends from the first bar; the first rotation at
// bar 6 prunes it. A holding down 6% from cost is cut immediately,
// whatever the EMAs say. Buys with over 150bp estimated pool impact are
// skipped. Deterministic, past closes only, paper money only.

import { runBars, type BarsState, type OrderInput } from './vendor/makefun-bars.ts';

const FAST = 5;
const SLOW = 13;
const ROTATE_EVERY = 3; // 6h rotation + 55% open graded worse in dev (-898 vs -815)
const FIRST_ROTATION = 6;
const MAX_HOLDINGS = 3;
const BAND = 0.07;
const COOLDOWN_BARS = 6;
const SLIPPAGE_BPS = 300;

const history = new Map<string, number[]>();
const cooledUntil = new Map<string, number>();
let target = new Map<string, number>();
let lastRotation = -10;

function emaSeries(values: number[], span: number): number[] {
  const k = 2 / (span + 1);
  const out: number[] = [];
  let current = values[0];
  for (const v of values) {
    current = out.length === 0 ? v : v * k + current * (1 - k);
    out.push(current);
  }
  return out;
}

function signal(values: number[]): number {
  if (values.length < SLOW) return -Infinity;
  const fast = emaSeries(values, FAST);
  const slow = emaSeries(values, SLOW);
  const n = values.length;
  const gap = (fast[n - 1] - slow[n - 1]) / values[n - 1];
  const gap3 = (fast[n - 4] - slow[n - 4]) / values[n - 4];
  return gap + 0.5 * (gap - gap3);
}

function plan(state: BarsState, seq: number): Map<string, number> {
  const symbols = state.hello.symbols.map((s) => s.symbol);
  const ranked = symbols
    .map((s) => {
      let score = signal(history.get(s) ?? []);
      if (state.positions.has(s)) score += 0.0015; // hysteresis for incumbents
      return { s, score };
    })
    .filter((x) => x.score > 0 && (cooledUntil.get(x.s) ?? -1) <= seq)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_HOLDINGS);
  const cap = state.hello.caps.max_weight_bps / 10000 - 0.01;
  const weights = new Map<string, number>();
  for (const x of ranked) weights.set(x.s, cap);
  return weights;
}

function execute(state: BarsState, seq: number): OrderInput[] {
  const equity = Number(state.equity);
  const orders: OrderInput[] = [];
  const buys: Array<{ symbol: string; amount: bigint }> = [];
  for (const { symbol } of state.hello.symbols) {
    const pos = state.positions.get(symbol);
    const held = pos ? Number(state.value(symbol, pos.qty)) : 0;
    const diff = (target.get(symbol) ?? 0) * equity - held;
    if (Math.abs(diff) < BAND * equity) continue;
    if (diff < 0 && pos && pos.qty > 0n) {
      const qty = -diff >= held * 0.98 ? pos.qty : (pos.qty * BigInt(Math.floor(-diff))) / BigInt(Math.max(1, Math.floor(held)));
      if (qty > 0n) {
        orders.push({ side: 'sell', symbol, qty, max_slippage_bps: SLIPPAGE_BPS });
        if ((target.get(symbol) ?? 0) === 0) cooledUntil.set(symbol, seq + COOLDOWN_BARS);
      }
    } else if (diff > 0) {
      buys.push({ symbol, amount: BigInt(Math.floor(diff)) });
    }
  }
  let cashLeft = state.cash;
  for (const buy of buys) {
    const amount = buy.amount < cashLeft ? buy.amount : cashLeft;
    if (amount < BigInt(state.hello.fees.min_notional_quote_units)) continue;
    const impact = state.impactBps(buy.symbol, amount);
    if (impact !== null && impact > 150n) continue;
    orders.push({ side: 'buy', symbol: buy.symbol, notional_quote_units: amount, max_slippage_bps: SLIPPAGE_BPS });
    cashLeft -= amount;
  }
  return orders.slice(0, state.hello.caps.max_orders_per_bar);
}

await runBars({
  onBatch(state, batch) {
    for (const bar of batch.bars) {
      const scale = state.symbols.get(bar.symbol)?.price_scale ?? 0;
      const list = history.get(bar.symbol) ?? [];
      list.push(Number(BigInt(bar.c)) / 10 ** scale);
      history.set(bar.symbol, list);
    }
    if (state.warmingUp) return [];
    const seq = state.seq - state.warmupBars;
    if (seq === 0) {
      const symbols = state.hello.symbols.map((s) => s.symbol).filter((s) => state.close(s) !== null);
      target = new Map(symbols.map((s) => [s, 0.7 / symbols.length]));
      lastRotation = seq;
      return execute(state, seq);
    }
    const cuts: OrderInput[] = [];
    for (const [symbol, pos] of state.positions) {
      if (pos.cost > 0n && Number(state.value(symbol, pos.qty)) < 0.94 * Number(pos.cost)) {
        cuts.push({ side: 'sell', symbol, qty: pos.qty, max_slippage_bps: SLIPPAGE_BPS });
        target.delete(symbol);
        cooledUntil.set(symbol, seq + COOLDOWN_BARS);
      }
    }
    if (cuts.length > 0 && seq < FIRST_ROTATION) return cuts;
    if (seq >= FIRST_ROTATION && (seq - FIRST_ROTATION) % ROTATE_EVERY === 0) {
      target = plan(state, seq);
      lastRotation = seq;
      return execute(state, seq);
    }
    if (cuts.length > 0) return cuts;
    if (seq === lastRotation + 1) return execute(state, seq);
    return [];
  },
});
