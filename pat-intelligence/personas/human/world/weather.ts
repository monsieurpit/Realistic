/* Québec weather as the world's own state (roadmap §2; PatOS 4.6.0 beta 9; docs/FELIX-WORLD.md §15). The real Montréal
   weather feeds LIFE when it's there (tools/everyday.ts); this is what keeps the ground under his feet coherent either
   way, and the whole weather when there's no live feed (simulations, an outage):

     a day      its high and low from Montréal's monthly normals (approximate, 1991–2020) plus an anomaly that persists
                from day to day (a cold snap lasts), and maybe precipitation: snow when it's cold, rain when it's mild, and
                freezing rain when it hovers around zero
     the hour   between the day's low (near dawn) and high (mid-afternoon)
     the ground snow depth (cm) that piles up with snowfall (about 1 cm per mm of water), packs down, and melts with
                degrees above zero; ice on the sidewalks after freezing rain or a thaw that freezes again, until it's
                salted or melts (a day or two)
     a storm    15 cm or more in a day
     forecast   tomorrow as he'd read it: the real tomorrow with the error forecasts have (±2 °C, the chance of snow)

   Deterministic (the world's dice, keyed by date). The numbers are a plausible model of Montréal weather, not a record
   of any real day. When a live reading exists, it replaces the simulated temperature and kind of weather, and the
   ground follows it the same way. */
import { dice } from '../cognition/core/dice.ts';
import { local } from '../memory/chronology.ts';

/** approximate Montréal normals: [mean daily high, mean daily low] °C by month, and the share of days with precipitation */
const NORMALS: Array<[number, number, number]> = [[-5.3, -14.0, 0.45], [-3.2, -12.1, 0.4], [2.9, -5.5, 0.42], [11.6, 1.3, 0.42], [19.4, 8.0, 0.42], [24.5, 13.5, 0.42], [26.6, 16.4, 0.4], [25.5, 15.0, 0.38], [20.8, 10.4, 0.38], [13.2, 3.9, 0.42], [5.9, -1.3, 0.45], [-1.9, -9.1, 0.48]];
export interface Day { date: string; hi: number; lo: number; precip: 'none' | 'snow' | 'rain' | 'freezing rain' | 'mixed'; mm: number; snowCm: number; storm: boolean }
export interface WeatherState { v: 1; /** (beta 12) a heat wave under way: until (date) and how much warmer than normal */ heatUntil?: string | null; heatBoost?: number; anomaly: number; lastDate: string | null; depth: number; ice: number; iceCause: string | null; today: Day | null; freezeDays: number; lastLive?: string | null }
export interface Now { /** (beta 12) a heat wave (Environment Canada's criteria for Montréal: highs ≥ 33 °C and lows ≥ 20 °C, or a humidex ≥ 40) */ heat?: boolean; humidex?: number; tempC: number; feelsC: number; code: number; now: string; depthCm: number; ice: boolean; storm: boolean; precip: Day['precip']; rinkFrozen: boolean }

const r1 = (n: number): number => Math.round(n * 10) / 10;
export function dayOf(date: string, anomaly: number): Day {
  const m = Number(date.slice(5, 7)) - 1; const [nh, nl, pp] = NORMALS[m];
  const hi = r1(nh + anomaly + (dice('wx-hi:' + date) - 0.5) * 3), lo = r1(nl + anomaly + (dice('wx-lo:' + date) - 0.5) * 3);
  let precip: Day['precip'] = 'none', mm = 0;
  if (dice('wx-p:' + date) < pp) {
    mm = r1(dice('wx-big:' + date) < 0.06 ? 8 + -Math.log(1 - dice('wx-mm:' + date) * 0.99) * 9 : -Math.log(1 - dice('wx-mm:' + date) * 0.98) * 4); // (most days a few mm; about 1 in 16 a real system, with a heavy tail: beta 21, Montréal gets a few 15+ cm storms a winter and a 25+ cm one most years)
    precip = hi <= 0.5 ? 'snow' : lo >= 1 ? 'rain' : dice('wx-fz:' + date) < 0.35 ? 'freezing rain' : 'mixed';
  }
  const snowCm = r1(precip === 'snow' ? mm * 1.1 : precip === 'mixed' ? mm * 0.4 : 0);
  return { date, hi, lo, precip, mm, snowCm, storm: snowCm >= 15 };
}
const CODE = (d: Day): number => (d.storm ? 75 : d.precip === 'snow' ? (d.snowCm >= 5 ? 73 : 71) : d.precip === 'freezing rain' ? 67 : d.precip === 'rain' ? (d.mm >= 8 ? 63 : 61) : d.precip === 'mixed' ? 68 : 2);
const WORDS = (d: Day): string => (d.storm ? 'a snowstorm' : d.precip === 'snow' ? (d.snowCm >= 5 ? 'snow' : 'light snow') : d.precip === 'freezing rain' ? 'freezing rain' : d.precip === 'rain' ? 'rain' : d.precip === 'mixed' ? 'snow and rain' : 'dry');

export class WeatherModel {
  s: WeatherState;
  constructor(s: WeatherState | null) { this.s = s && s.v === 1 ? s : { v: 1, anomaly: 0, lastDate: null, depth: 0, ice: 0, iceCause: null, today: null, freezeDays: 0 }; }
  /** the days pass (each day once, in order): the anomaly persists, snow piles up and melts, ice forms and goes */
  advance(at: Date, live?: { tempC: number; code: number } | null): Day {
    void 0;
    const date = local(at).date;
    if (this.s.lastDate !== date) {
      const steps = this.s.lastDate ? Math.min(10, Math.max(1, Math.round((Date.parse(date) - Date.parse(this.s.lastDate)) / 864e5))) : 1;
      for (let k = steps - 1; k >= 0; k--) {
        const d = local(new Date(Date.parse(date + 'T12:00:00Z') - k * 864e5)).date;
        this.s.anomaly = r1(this.s.anomaly * 0.72 + (dice('wx-a:' + d) - 0.5) * 6.5); // (persistence: a cold snap lasts a few days)
        const mo = Number(d.slice(5, 7)); // (beta 12: heat waves, mid-June to August, one or two a summer, lasting two to four days)
        if (this.s.heatUntil && d > this.s.heatUntil) { this.s.heatUntil = null; this.s.heatBoost = 0; }
        if (!this.s.heatUntil && (mo === 7 || mo === 8 || (mo === 6 && Number(d.slice(8, 10)) >= 15)) && dice('wx-hw:' + d) < 0.02) { const n = 2 + Math.floor(dice('wx-hwn:' + d) * 3); this.s.heatUntil = new Date(Date.parse(d + 'T12:00:00Z') + (n - 1) * 864e5).toISOString().slice(0, 10); this.s.heatBoost = r1(6 + dice('wx-hwb:' + d) * 2.5); }
        const day = dayOf(d, this.s.anomaly + (this.s.heatUntil ? this.s.heatBoost || 0 : 0));
        if (live) { this.s.freezeDays = live.tempC < -2 ? this.s.freezeDays + 1 : 0; this.s.today = day; continue; } // (a live feed: the ground follows the real weather below, not the simulated day)
        const melt = Math.max(0, day.hi) * 0.35 + (day.precip === 'rain' ? day.mm * 0.3 : 0);
        this.s.depth = r1(Math.max(0, this.s.depth * 0.97 + day.snowCm - melt)); // (it packs down, it melts)
        if (day.precip === 'freezing rain') { this.s.ice = 2; this.s.iceCause = 'freezing rain'; }
        else if (this.s.depth > 0 && day.hi > 1 && day.lo < -2) { this.s.ice = Math.max(this.s.ice, 1); this.s.iceCause = 'a thaw that froze again'; }
        else this.s.ice = Math.max(0, this.s.ice - 1); // (salted, or melted)
        this.s.freezeDays = day.hi < -2 ? this.s.freezeDays + 1 : 0;
        this.s.today = day;
      }
      this.s.lastDate = date;
    }
    const day = this.s.today!;
    if (live) { // (a real reading: it is what the sky is doing now; the ground follows it, by the hours since the last one)
      const h = this.s.lastLive ? Math.min(12, Math.max(0, (at.getTime() - Date.parse(this.s.lastLive)) / 3600e3)) : 1; this.s.lastLive = at.toISOString();
      const snowing = (live.code >= 71 && live.code <= 77) || live.code === 85 || live.code === 86;
      if (snowing && live.tempC <= 1) this.s.depth = r1(Math.max(this.s.depth, 1) + (live.code >= 75 ? 2 : live.code >= 73 ? 1 : 0.3) * Math.max(0.25, h));
      else if (live.tempC > 2) this.s.depth = r1(Math.max(0, this.s.depth - (live.tempC - 2) * 0.25 * h));
      if (live.code === 66 || live.code === 67) { this.s.ice = 2; this.s.iceCause = 'freezing rain'; }
    }
    return day;
  }
  /** the hour: between the low near dawn and the high mid-afternoon */
  now(at: Date, live?: { tempC: number; feelsC: number; code: number; now: string } | null): Now {
    const day = this.advance(at, live); const L = local(at); const h = L.h + L.min / 60;
    const w = Math.cos(((h - 15) / 24) * 2 * Math.PI) * 0.5 + 0.5; // (1 at 3 pm, 0 at 3 am)
    const t = live ? live.tempC : r1(day.lo + (day.hi - day.lo) * w);
    const wind = day.storm ? 30 : 12 + dice('wx-w:' + day.date) * 15; const feels = live ? live.feelsC : t <= 10 ? r1(13.12 + 0.6215 * t - 11.37 * Math.pow(wind, 0.16) + 0.3965 * t * Math.pow(wind, 0.16)) : t; // (Environment Canada's wind chill)
    const td = this.s.heatUntil ? 21 : 13; const humidex = t >= 20 ? r1(t + 0.5555 * (6.11 * Math.exp(5417.753 * (1 / 273.16 - 1 / (273.15 + td))) - 10)) : t; // (Environment Canada's humidex, from a dew point typical of the day)
    return { heat: !!this.s.heatUntil && (day.hi >= 33 || humidex >= 40 || day.lo >= 20), humidex, tempC: t, feelsC: feels, code: live ? live.code : CODE(day), now: live ? live.now : WORDS(day) + ', ' + Math.round(t) + '°C', depthCm: this.s.depth, ice: this.s.ice > 0, storm: day.storm, precip: day.precip, rinkFrozen: this.s.freezeDays >= 3 };
  }
  /** tomorrow as a forecast reads (the real tomorrow, with a forecast's error) */
  forecast(at: Date): { text: string; hi: number; lo: number; snowCm: number; storm: boolean } {
    const tom = local(new Date(at.getTime() + 864e5)).date; const d = dayOf(tom, this.s.anomaly * 0.72);
    const err = (k: string): number => (dice('wx-f:' + tom + k) - 0.5) * 4; const snow = Math.max(0, Math.round(d.snowCm + (dice('wx-fs:' + tom) - 0.5) * d.snowCm * 0.6));
    return { text: 'Tomorrow: ' + (d.storm ? 'a snowstorm, ' + snow + ' cm' : d.precip === 'none' ? 'dry' : WORDS(d) + (snow ? ', about ' + snow + ' cm' : '')) + ', high ' + Math.round(d.hi + err('h')) + '°C', hi: Math.round(d.hi + err('h')), lo: Math.round(d.lo + err('l')), snowCm: snow, storm: d.storm };
  }
}
