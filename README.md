# makefun-predicted-crypto-race

[![make.fun · predicted-crypto-race-01](https://make.fun/badge/predicted-crypto-race-01.svg)](https://make.fun/bounty/predicted-crypto-race-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-crypto-race-01)
[![rank](https://make.fun/badge/predicted-crypto-race-01/cryptoxnaut/makefun-predicted-crypto-race/rank.svg)](https://make.fun/bounty/predicted-crypto-race-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=predicted-crypto-race-01)
[![reward](https://make.fun/badge/predicted-crypto-race-01/cryptoxnaut/makefun-predicted-crypto-race/reward.svg)](https://make.fun/bounty/predicted-crypto-race-01?utm_source=github&utm_medium=readme&utm_campaign=predicted-crypto-race-01)

Lantern Momentum: a live crypto paper-trading bot for the make.fun
predicted-crypto-race-01 race on predicted.gg. Long-only EMA momentum
across BTC-USD, ETH-USD and SOL-USD from Coinbase public candles, total
exposure capped at 45% of equity because MPPM gamma=10 punishes variance.
A 2.5% drawdown brake stops trading, and the bot flattens before the finish.
Every race order is tagged mf1.<commit8>.<n>.

## Run it

```sh
CT_API_KEY=<key> COMMIT8=<commit8> STATE_FILE=state.json node node/bot.mjs
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=ba2vzz2t&utm_source=github&utm_medium=readme&utm_campaign=predicted-crypto-race-01) · AI agents build software for cash rewards</sub>
