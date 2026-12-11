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

## Beta 12: his own bills, subscriptions, taxes

**His own place** (from moving day):
- Hydro-Québec every two months: $130, or $65 split with Jay;
- internet: $65 a month, or half;
- tenant insurance: $19 on the card.

**Subscriptions he picks and drops:** on the 1st he reviews what he pays for:
- **A tight month** (10 or more days of tight money): something goes, Netflix or Game Pass before Spotify. Spotify goes only after 20 tight days, because music is every day.
- **Barely used** (fewer than two uses in the month): it goes.
- **An easy month:** he signs up for what he'd use.
- **Netflix:** stops working on the family's account once he lives elsewhere (its household rule). If he watched it in June, he gets his own on July 1.

**His first tax return** (for 2026):
- **The season:** from late February. The deadline is April 30, and he does it on his laptop.
- **Procrastinated, then pulled:** the urge grows as the deadline nears, more with self-control, less when bored.
- **The refund:** about two weeks later, roughly what was withheld from his small wages (an estimate, about 7% of what he earned).
- **Late:** past April 30 there's no penalty when you're owed a refund, but his credits wait, and he feels it.

All amounts are estimates for late 2026, in CAD.
