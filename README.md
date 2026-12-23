# Lantern Momentum

Live crypto paper-trading bot for the make.fun predicted-crypto-race-01 race on predicted.gg.

Long-only momentum across BTC-USD, ETH-USD and SOL-USD: EMA trend plus 2-hour
momentum from Coinbase public candles sizes each position, total exposure capped
at 45% of equity. Scoring is MPPM(gamma=10) over two 12-hour splits, which
punishes variance, so the bot locks in each split by flattening before the
split boundary and flattens for good near the finish. A 2.5% drawdown brake
from peak equity stops trading for the rest of the race.

- `main.ts` — sandbox entrypoint, copies `PREDICTED.json` to the output dir.
- `node/bot.mjs` — the live bot (Node 22, standard library only). Needs
  `CT_API_KEY` and `COMMIT8` in the environment; every race order is tagged
  `mf1.<commit8>.<n>`.
- `PREDICTED.json` — bind-by-receipt file tying this entry to its predicted.gg agent.
