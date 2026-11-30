/* How warm or cold he is (roadmap §24; PatOS 4.6.0 beta 11; docs/FELIX-BODY.md §10). Thermal sensation on the ASHRAE
   seven-point scale (−3 cold … 0 neutral … +3 hot), from the temperature around him, what he's wearing (insulation, in
   clo) and what he's doing (metabolic rate, in met), in the spirit of Fanger's PMV but simplified to a line around a
   neutral temperature that drops with clothing and activity. And what people do about it (adaptive comfort: de Dear &
   Brager 1998): a layer on or off, the thermostat, a hot drink, going inside.

     where        outdoors: the wind chill; at home: the thermostat (about 20.5 °C by day, 18.5 at night: his dad's
                  rule); Dawson and the metro in winter: warm (about 23–24 °C, too warm in a winter coat); shops, cafés
     wearing      outdoors in winter: coat, tuque, mitts (~2 clo; a forgotten tuque or mitts costs some); indoors: a hoodie
                  (~0.8 clo), or still in his coat on the metro (~1.8 clo) until he unzips
     doing        sitting ~1.2 met, walking ~2, shovelling ~3.5
   The numbers are this model's approximations of those standards, not a fitted PMV. Deterministic. */
export interface Thermal { sensation: number; comfort: number; air: number; clo: number; met: number; where: string; response: string | null }
const clamp = (n: number, a: number, b: number): number => (n < a ? a : n > b ? b : n);
const r2 = (n: number): number => Math.round(n * 100) / 100;
const MET: Record<string, number> = { shovel: 3.5, workout: 4, skate: 4, park_walk: 2, walk_biscuit: 1.8, dog_park: 1.6, sleep: 0.8, nap: 0.8 };

export function thermal(o: { outdoors: boolean; travelling: boolean; metro: boolean; place: string; activity: string; hour: number; outsideC: number | null; feelsC: number | null; tuque: boolean; mitts: boolean; winter: boolean }): Thermal {
  let air: number; let clo: number; let where: string;
  if (o.outdoors || (o.travelling && !o.metro)) { air = o.feelsC ?? o.outsideC ?? 5; clo = o.winter ? 2.0 - (o.tuque ? 0 : 0.25) - (o.mitts ? 0 : 0.15) : (o.outsideC ?? 10) < 15 ? 1.0 : 0.5; where = 'outside'; }
  else if (o.travelling && o.metro) { air = o.winter ? 24 : 26; clo = o.winter ? 1.8 : 0.5; where = 'on the metro'; }
  else if (o.place === 'home') { air = (o.hour >= 23 || o.hour < 6) ? 18.5 : 20.5; clo = o.activity === 'sleep' || o.activity === 'nap' ? 2.5 : 0.8; where = 'at home'; } // (asleep: under the covers)
  else if (o.place === 'dawson') { air = o.winter ? 23.5 : 24; clo = 0.8; where = 'at Dawson'; }
  else { air = 21.5; clo = o.winter ? 0.9 : 0.6; where = 'inside'; }
  const met = MET[o.activity] ?? (o.travelling ? 2 : 1.2);
  const out = where === 'outside' && clo >= 1; // (outdoors in a coat or winter gear, a degree matters less: a parka holds heat in; the scale is wider)
  const neutral = 25 - (out ? 8 : 5) * (clo - 0.5) - 4 * (met - 1.2); // (warmer clothes or more effort: comfortable at a lower temperature)
  const sensation = r2(clamp((air - neutral) / (out ? 8 : 4), -3, 3));
  let response: string | null = null;
  if (where === 'on the metro' && sensation >= 1) response = 'unzipped his coat on the metro, too warm';
  else if (where === 'at home' && sensation <= -1 && o.activity !== 'sleep') response = 'put on a hoodie and turned the thermostat up a notch';
  else if (where === 'outside' && sensation <= -2.5) response = 'pulled his hood up and walked faster';
  else if (sensation >= 1.5) response = 'opened a window';
  return { sensation, comfort: r2(clamp(1 - Math.abs(sensation) / 3, 0, 1)), air: r2(air), clo: r2(clo), met, where, response };
}
