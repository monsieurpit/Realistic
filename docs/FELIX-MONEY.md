# Félix's money (roadmap §20, PatOS 4.6.0 beta 11)

`pat-intelligence/personas/human/life/finances.ts`, wired into `life/engine.ts`.

Before beta 11, money was one balance. Wages went in at every 15-minute tick, and up to beta 10 activities were charged at every tick too. Now he has money the way a 19-year-old in Montréal actually does.

## What he has

| | |
|---|---|
| **Chequing** | His debit account (LIFE's `money`). He pays at a counter with it. |
| **Cash** | About $25 in his wallet to start. Used at the dep and Chez Gaby; he takes $40 from the Desjardins ATM when it runs low. |
| **Savings** | Money put aside on payday toward his goal: 25% of the pay, once the card is clear and he keeps $150 in chequing. |
| **Credit card** | A student card with a $500 limit. When chequing can't cover something, the card does. A balance carried past the 15th pays about 21% a year (1/12 of that each month). |
| **Pay** | Shift and internship wages build up, then land every second Friday (`PAY_EPOCH` 2026-11-27). Payday pays the card down first. |
| **Bills** | His phone ($45, on the 1st, by debit), Spotify ($11.99, on the 8th, on the card) and his OPUS pass (monthly, bought at the machine). From July 1, if he has signed a lease: rent and any loan payments (`life/career.ts › dues`). |
| **The goal** | A 27-inch 1440p monitor, about $350. This was authored for beta 11 as a plausible thing for him to save for. Once he has saved enough, he orders it online. It comes 4 days later: on a weekend his dad takes it in; on a weekday a slip sends him to the post counter (`pickup_parcel`). |

**How he pays:** cash for small things where cash is normal, then debit while the account covers it, then the card, then the account and card together, and otherwise the payment is declined. Every payment goes into his money history with how he paid.

## How it changes what he does

- **Activities cost more to him** when money feels tight (`pressure`), which is computed from:
  - little left in chequing;
  - payday still far off;
  - a balance on the card.
- **He can't choose** what he can't pay for in any way (`canAfford`).
- **Tight money becomes a worry:** a percept in his workspace and a small rise in anxiety, under the welfare limits.
- **A trip is turned down** if paying for it would leave him with less than $50.
- **A lease isn't signed** without about $1,500 saved.

## Checked (`test/unit/felix-adulthood.test.js`)

- The order of payment, from cash to declined.
- Bills come out once a month, on their day.
- Interest is charged on the 15th, only on a balance.
- Payday falls every second Friday and pays the card down first.
- Pressure is higher with little in the account.

All amounts are estimates for late 2026, in CAD.
