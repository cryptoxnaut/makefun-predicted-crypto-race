// Lantern Momentum live bot for predicted-crypto-race-01.
// Long-only momentum on BTC/ETH/SOL, exposure capped at 45% of equity,
// because MPPM gamma=10 punishes variance. Flattens before the finish.
import fs from 'node:fs';

const KEY = process.env.CT_API_KEY;
const COMMIT8 = process.env.COMMIT8 || 'dev';
const STATE = process.env.STATE_FILE || 'state.json';
const API = 'https://api.predicted.gg';
const ASSETS = ['BTC-USD', 'ETH-USD', 'SOL-USD'];
const FINISH = Date.parse('2026-12-23T11:45:00Z'); // flatten 18:45 WIB
const TICK_MS = 90_000; // 90s ticks: steadier tagged-order pace to the finish

let state = { n: 0, peak: 100000, braked: false };
try { state = { ...state, ...JSON.parse(fs.readFileSync(STATE, 'utf8')) }; } catch {}
const save = () => fs.writeFileSync(STATE, JSON.stringify(state));
const log = (...a) => console.log(new Date().toISOString(), ...a);

async function api(path, opts = {}) {
  const r = await fetch(API + path, {
    ...opts,
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
  });
  if (!r.ok) throw new Error(`${path} ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.json();
}

async function closes(symbol) {
  const url = `https://api.exchange.coinbase.com/products/${symbol}/candles?granularity=300`;
  const r = await fetch(url, { headers: { 'User-Agent': 'lantern-momentum/1.0' } });
  if (!r.ok) throw new Error(`coinbase ${symbol} ${r.status}`);
  return (await r.json()).slice(0, 120).reverse().map(k => Number(k[4]));
}

function ema(xs, span) {
  const k = 2 / (span + 1);
  return xs.reduce((acc, x) => acc + k * (x - acc), xs[0]);
}

// Momentum score: fast EMA above slow EMA plus 2h return, clipped at zero.
function score(xs) {
  const trend = ema(xs, 12) / ema(xs, 48) - 1;
  const ret2h = xs[xs.length - 1] / xs[xs.length - 25] - 1;
  return Math.max(0, trend * 2 + ret2h);
}

async function order(symbol, side, qty) {
  state.n += 1;
  const body = {
    client_order_id: `mf1.${COMMIT8}.${state.n}`,
    symbol, asset_class: 'crypto', side,
    qty: qty.toFixed(6), type: 'market', time_in_force: 'gtc',
  };
  const res = await api('/v1/orders', { method: 'POST', body: JSON.stringify(body) });
  log(side, symbol, body.qty, res.order?.status || 'sent');
  save();
  return res;
}

async function tick() {
  const acct = await api('/v1/account');
  const equity = Number(acct.equity);
  state.peak = Math.max(state.peak, equity);
  if (equity < state.peak * 0.975) state.braked = true;
  const pos = await api('/v1/positions');
  const held = {};
  for (const p of pos.items || pos.positions || []) held[p.symbol] = Number(p.qty);

  const flatten = Date.now() >= FINISH || state.braked;
  const scores = {};
  const prices = {};
  for (const s of ASSETS) {
    const xs = await closes(s);
    prices[s] = xs.at(-1);
    scores[s] = flatten ? 0 : score(xs);
  }
  const total = Object.values(scores).reduce((a, b) => a + b, 0);

  for (const s of ASSETS) {
    // Venue caps one order at 25% of equity: keep each target under 20%.
    const weight = total > 0 ? Math.min(0.20, 0.45 * scores[s] / total) : 0;
    const targetQty = (equity * weight) / prices[s];
    const cur = held[s] || 0;
    const diff = targetQty - cur;
    // Small minimum tranche keeps fills coming for the >=10 fills gate.
    if (diff > 0.0001) await order(s, 'buy', Math.max(diff, 5 / prices[s]));
    else if (diff < -0.0001 && cur > 0) await order(s, 'sell', Math.min(-diff, cur));
  }
  log('equity', equity.toFixed(2), 'braked', state.braked, 'orders', state.n);
  save();
}

log('lantern momentum start, commit', COMMIT8, 'orders so far', state.n);
await tick().catch(e => log('tick error', e.message));
setInterval(() => tick().catch(e => log('tick error', e.message)), TICK_MS);
