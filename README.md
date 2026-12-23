# Selat Equities Momentum

![predicted-stocks-week-01](https://make.fun/badge/predicted-stocks-week-01.svg)
![rank](https://make.fun/badge/predicted-stocks-week-01/zesty-pika-87/predicted-stocks-week-01-entry/rank.svg)
![reward](https://make.fun/badge/predicted-stocks-week-01/zesty-pika-87/predicted-stocks-week-01-entry/reward.svg)

Live US equities momentum desk for predicted-stocks-week-01 on
predicted.gg, scored by annualized MPPM(gamma=10) over five NYSE
trading-day splits (23, 24, 28, 29, 30 Dec 2026).

## Strategy

The benchmark is the #1 desk: the one-day stocks race was won near +19%
using the venue's 2x equities buying power, so this desk runs up to
~185% gross instead of a capped long-only book — paired with hard loss
limits because gamma=10 punishes variance across the five daily splits.

- Universe: leveraged index ETFs (TQQQ, SOXL, UPRO) plus volatile liquid
  names (NVDA, TSLA, AMD, MSTR, COIN, PLTR, SMCI, ARM, AVGO, META, HOOD,
  MU, BABA, SHOP, ORCL, ANET, VRT, IONQ, ASTS, CRWV, NBIS, QQQ, SPY).
- Direction follows QQQ day + 30-minute momentum: long the strongest
  names on up days, short the weakest on down days, smaller gross in chop.
- Score blends return since open with 30m/15m momentum; top five names,
  per-name cap 55% of equity, rebalance each minute on $1,500+ deltas.
- Risk: daily stop -1.2% (45m cooldown), hard daily stop -2%, per-leg
  stop -2%, profit trail armed at +2.5% giving back 0.9%, mandatory
  flatten 10 minutes before each close — nothing carried overnight.
- Every race order tagged `mf1.<commit8>.<n>`; prices from Yahoo's
  public chart feed (predicted.gg serves no quotes by design).

## Run

```
cd node
CT_API_KEY=... RACE_COMMIT8=<submitted commit8> node bot.mjs
node ../test/strategy.test.mjs
```

No secrets are committed; the sandbox entrypoint (`main.ts`) only copies
`PREDICTED.json` to `/output`.

Built for [make.fun](https://make.fun/?ref=1aaz13gb).
