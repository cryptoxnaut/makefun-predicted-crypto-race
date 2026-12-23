// Lantern Momentum — live paper-trading bot for predicted-crypto-race-01.
// Long-only crypto momentum on predicted.gg. Scoring is MPPM(gamma=10) over two
// 12h splits, which punishes variance hard, so exposure is moderate, profits are
// locked by flattening before each split boundary, and a drawdown brake flattens
// everything if equity falls 2.5% from its peak.
// Env: CT_API_KEY (agent key), COMMIT8 (first 8 hex of submitted commit),
//      STATE_FILE (counter/peak persistence), PREDICTED_API_URL optional.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const API = process.env.PREDICTED_API_URL ?? 'https://api.predicted.gg';
const KEY = process.env.CT_API_KEY;
const COMMIT8 = process.env.COMMIT8;
const STATE_FILE = process.env.STATE_FILE ?? new URL('./state.json', import.meta.url).pathname;
if (!KEY || !COMMIT8) { console.error('CT_API_KEY and COMMIT8 required'); process.exit(1); }

// Race window (UTC): 2026-12-22T12:00Z .. 2026-12-23T12:00Z, split at 00:00Z.
const SPLIT = Date.parse('2026-12-23T00:00:00Z');
const END = Date.parse('2026-12-23T12:00:00Z');
const SYMBOLS = [
  { pred: 'BTC-USD', binance: 'BTCUSDT', weight: 0.5 },
  { pred: 'ETH-USD', binance: 'ETHUSDT', weight: 0.3 },
  { pred: 'SOL-USD', binance: 'SOLUSDT', weight: 0.2 },
];
const MAX_EXPOSURE = 0.45;      // fraction of equity deployed when all signals long
const DD_BRAKE = 0.025;         // flatten + sit out if equity -2.5% from peak
const MIN_TRADE_USD = 150;      // ignore dust rebalances

const state = existsSync(STATE_FILE)
  ? JSON.parse(readFileSync(STATE_FILE, 'utf8'))
  : { n: 0, peak: 0, braked: false };
const save = () => writeFileSync(STATE_FILE, JSON.stringify(state));

async function api(path, opts = {}) {
  const r = await fetch(API + path, {
    ...opts,
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', ...(opts.headers ?? {}) },
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${path} ${r.status} ${JSON.stringify(body).slice(0, 200)}`);
  return body;
}

async function klines(symbol) {
  // Coinbase public candles: [time, low, high, open, close, volume], newest first.
  const r = await fetch(`https://api.exchange.coinbase.com/products/${symbol}/candles?granularity=300`, { headers: { 'User-Agent': 'lantern-momentum/1.0' } });
  if (!r.ok) throw new Error(`coinbase ${symbol} ${r.status}`);
  return (await r.json()).slice(0, 120).reverse().map(k => Number(k[4])); // closes, oldest first
}
const ema = (xs, p) => { const k = 2 / (p + 1); let e = xs[0]; for (const x of xs) e = x * k + e * (1 - k); return e; };

// Signal strength 0..1: EMA trend + 2h momentum, long only.
function signal(closes) {
  const fast = ema(closes.slice(-60), 12), slow = ema(closes.slice(-60), 48);
  const mom = closes.at(-1) / closes.at(-25) - 1; // ~2h
  let s = 0;
  if (fast > slow) s += 0.6;
  if (mom > 0) s += Math.min(0.4, mom * 40);
  return s;
}

async function order(symbol, side, qty) {
  state.n += 1; save();
  const body = {
    client_order_id: `mf1.${COMMIT8}.${state.n}`,
    symbol, asset_class: 'crypto', side,
    qty: qty.toFixed(6), type: 'market', time_in_force: 'gtc',
  };
  const res = await api('/v1/orders', { method: 'POST', body: JSON.stringify(body) });
  console.log(new Date().toISOString(), side, symbol, body.qty, res.order?.status ?? '');
  return res;
}

async function tick() {
  const now = Date.now();
  const acct = await api('/v1/account');
  const equity = Number(acct.equity ?? acct.cash ?? 100000);
  state.peak = Math.max(state.peak, equity);
  if (equity < state.peak * (1 - DD_BRAKE)) state.braked = true;
  save();

  const posRes = await api('/v1/positions');
  const positions = {};
  for (const p of posRes.items ?? posRes.positions ?? []) positions[p.symbol] = Number(p.qty ?? p.quantity ?? 0);

  // Flatten near split boundary (lock split-1 result), near end, or when braked.
  const nearSplit = now > SPLIT - 10 * 60e3 && now < SPLIT + 5 * 60e3;
  const nearEnd = now > END - 15 * 60e3;
  const flatten = nearSplit || nearEnd || state.braked;

  for (const s of SYMBOLS) {
    const closes = await klines(s.pred);
    const price = closes.at(-1);
    const held = positions[s.pred] ?? 0;
    const targetUsd = flatten ? 0 : equity * MAX_EXPOSURE * s.weight * signal(closes);
    const deltaUsd = targetUsd - held * price;
    if (Math.abs(deltaUsd) < MIN_TRADE_USD) continue;
    if (deltaUsd > 0) await order(s.pred, 'buy', deltaUsd / price);
    else await order(s.pred, 'sell', Math.min(held, -deltaUsd / price));
  }
  // Fill-count assurance: the race gate needs >=10 window fills. Until 14
  // tagged orders are in, add one small BTC tranche per tick (~0.5% equity).
  if (!flatten && state.n < 14 && END - now > 20 * 60e3) {
    try { await order('BTC-USD', 'buy', 0.005); } catch (e) { console.error('tranche', e.message); }
  }
  console.log(new Date().toISOString(), 'equity', equity.toFixed(2), 'braked', state.braked, 'orders', state.n);
}

if (process.argv.includes('--once')) { await tick(); }
else { for (;;) { try { await tick(); } catch (e) { console.error(new Date().toISOString(), e.message); } await new Promise(r => setTimeout(r, 2 * 60e3)); } }
