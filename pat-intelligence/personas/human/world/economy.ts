/* Prices as world state (Félix plan 3.6, W04 "economy"): what things cost in his world, changing only through
   recorded world changes with a cause, never at the moment someone mentions a price. Deterministic: the same week gives
   the same change (dice), and each change has an idempotent key, so a restart or a replay adds nothing.

     gas          every week, a few cents up or down, with a reason (crude, the summer blend, a long weekend…), kept
                  between $1.30 and $2.10
     food items   once a season, maybe: a supplier raised prices (a few percent)
     STM fares    every July 1: the yearly fare increase (about 3%, to the nearest 5 cents)
   Félix doesn't drive, but gas prices are one of the everyday things he and his dad complain about; what reaches him
   about a price goes through perception (plan 4.x), not through this file. */
import { dice } from '../cognition/core/dice.ts';
import { local } from '../memory/chronology.ts';
import type { Change, Entity } from './store.ts';

/** ISO week, "2026-W48" */
export function isoWeek(date: string): string {
  const d = new Date(date + 'T12:00:00Z'); const day = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - day + 3);
  const y = d.getUTCFullYear(); const first = new Date(Date.UTC(y, 0, 4)); const w = 1 + Math.round(((d.getTime() - first.getTime()) / 864e5 - 3 + ((first.getUTCDay() + 6) % 7)) / 7);
  return y + '-W' + String(w).padStart(2, '0');
}
const r2 = (n: number): number => Math.round(n * 100) / 100;
const r05 = (n: number): number => Math.round(n * 20) / 20;

const GAS_UP = ['crude oil went up this week', 'the refineries in Montréal-Est slowed down for maintenance', 'the switch to the summer gas blend', 'a long weekend coming: stations raised prices', 'the Canadian dollar fell against the US dollar'];
const GAS_DOWN = ['crude oil came down this week', 'stations in Verdun started a price war', 'demand eased after the holidays', 'the Canadian dollar went up'];
const FOOD = ['food prices: the supplier raised prices', 'everything costs more: cheese, potatoes, oil', 'rent and supplies went up for the owner'];

/** the price changes due at this moment (none, usually) */
export function priceChanges(at: Date, get: (id: string) => Entity | null): Change[] {
  const L = local(at); const wk = isoWeek(L.date); const out: Change[] = []; const iso = at.toISOString();
  const gas = get('price:gas_regular');
  if (gas) {
    const x = dice('gas:' + wk); const pct = (x - 0.5) * 0.08; const cur = Number(gas.props.amount);
    const next = r2(Math.min(2.1, Math.max(1.3, cur * (1 + pct))));
    if (next !== cur) { const up = next > cur; const why = (up ? GAS_UP : GAS_DOWN)[Math.floor(dice('gas-why:' + wk) * (up ? GAS_UP : GAS_DOWN).length)]; out.push({ kind: 'update', entity: gas.id, at: iso, props: { amount: next }, cause: why + ' (' + cur.toFixed(2) + ' → ' + next.toFixed(2) + ' $/L)', source: 'world:economy', key: 'econ:gas:' + wk }); }
  }
  // food: once a season, maybe (the first week of each quarter)
  if (['01', '04', '07', '10'].includes(L.date.slice(5, 7)) && Number(L.date.slice(8)) <= 7) {
    for (const id of ['price:poutine_gaby', 'price:iced_capp', 'price:ketchup_chips', 'price:lunch_dawson']) {
      const e = get(id); if (!e) continue; const q = L.date.slice(0, 7);
      if (dice('food:' + id + ':' + q) < 0.35) { const cur = Number(e.props.amount); const next = r05(cur * (1.03 + dice('food-pct:' + id + ':' + q) * 0.03)); if (next > cur) out.push({ kind: 'update', entity: id, at: iso, props: { amount: next }, cause: FOOD[Math.floor(dice('food-why:' + id + ':' + q) * FOOD.length)] + ' (' + cur.toFixed(2) + ' → ' + next.toFixed(2) + ')', source: 'world:economy', key: 'econ:' + id + ':' + q }); }
    }
  }
  // STM: July 1 each year
  if (L.date.slice(5) >= '07-01' && L.date.slice(5) <= '07-07') {
    for (const id of ['price:stm_fare', 'price:stm_monthly_student']) {
      const e = get(id); if (!e) continue; const cur = Number(e.props.amount); const next = r05(cur * 1.03);
      if (next > cur) out.push({ kind: 'update', entity: id, at: iso, props: { amount: next }, cause: 'the yearly STM fare increase on July 1 (' + cur.toFixed(2) + ' → ' + next.toFixed(2) + ')', source: 'world:economy', key: 'econ:' + id + ':' + L.y });
    }
  }
  if (L.date.slice(8) === '02') { const e = get('price:ram_ddr5_32'); if (e) { const cur = Number(e.props.amount); const next = Math.round(cur * (0.985 + (dice('ram:' + L.date.slice(0, 7)) - 0.5) * 0.03)); if (next !== cur) out.push({ kind: 'update', entity: e.id, at: iso, props: { amount: next }, cause: (next < cur ? 'RAM keeps getting cheaper' : 'a memory shortage scare') + ' (' + cur + ' → ' + next + ' $)', source: 'world:economy', key: 'econ:ram:' + L.date.slice(0, 7) }); } } /* (beta 19: tech prices drift down month by month) */
  // (beta 18) wages and the cost of living move with the years: Québec raises its minimum wage every May 1 (Karim follows it); in January, some everyday prices go up with inflation (the Bank of Canada's 2% target, a little more or less)
  if (L.date.slice(5) >= '05-01' && L.date.slice(5) <= '05-07') { const e = get('price:shop_wage'); if (e) { const cur = Number(e.props.amount); const next = r05(cur * 1.03); if (next > cur) out.push({ kind: 'update', entity: e.id, at: iso, props: { amount: next }, cause: 'Québec\'s minimum wage went up on May 1, and Karim follows it (' + cur.toFixed(2) + ' → ' + next.toFixed(2) + ' $/h)', source: 'world:economy', key: 'econ:wage:' + L.y }); } }
  if (L.date.slice(5) >= '01-08' && L.date.slice(5) <= '01-14') for (const id of ['price:latte', 'price:pho_bowl', 'price:shawarma', 'price:chocolatine', 'price:movie', 'price:cold_meds']) { const e = get(id); if (!e || dice('cpi:' + id + ':' + L.y) > 0.6) continue; const cur = Number(e.props.amount); const next = r05(cur * (1.015 + dice('cpi-pct:' + id + ':' + L.y) * 0.025)); if (next > cur) out.push({ kind: 'update', entity: id, at: iso, props: { amount: next }, cause: 'the new year\'s price increase (inflation: ' + cur.toFixed(2) + ' → ' + next.toFixed(2) + ')', source: 'world:economy', key: 'econ:cpi:' + id + ':' + L.y }); }
  return out;
}
