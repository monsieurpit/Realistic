/* The first coherent area of Félix's world (Félix plan 3.3): Verdun around his house, the green line to Dawson, the
   orange line to the Mile End, and the shop. Authored by hand, not generated, then checked by world/validate.ts like
   any other change (seeded once, with idempotent keys: a restart adds nothing).

   `basis` says what each thing is in reality:
     real       a real place (Dawson College, the metro stations, rue Wellington, the Verdun beach): name and kind are
                real, coordinates approximate (± ~100 m), hours a plausible model, not a live listing
     real-type  a kind of place that exists there, the specific one invented (the dépanneur, the Tim Hortons on
                Wellington)
     fictional  invented for his life (his family's duplex, Haddad Informatique, Chez Gaby, Jay's place, the Mile End
                bar)
   Hours are minutes of the day per weekday (0 = Sunday); an evening that runs past midnight ends after 1440 and counts
   for the early hours of the next day. `season` = the months a seasonal place is open (MM-DD, inclusive).

   Prices are authored estimates for late 2026 in CAD, not live data. From here on they change only through recorded
   world changes (world/economy.ts), never at the moment someone mentions them. */

import { AREAS_MORE, BUS_LINES, BUS_STOPS, LINE_PATCHES, PLACES_MORE, PRICES_MORE, STATIONS_MORE, STREETS_MORE } from './montreal.ts';

export type Hours = 'always' | Partial<Record<'0' | '1' | '2' | '3' | '4' | '5' | '6', Array<[number, number]>>>;
export interface Seed { id: string; type: string; name: string; props: Record<string, unknown> }

const H = (h: number, m = 0): number => h * 60 + m;
const days = (from: number, to: number, ranges: Array<[number, number]>): Hours => { const o: Record<string, Array<[number, number]>> = {}; for (let d = from; d <= to; d++) o[String(d)] = ranges; return o as Hours; };
const daily = (a: number, b: number): Hours => days(0, 6, [[a, b]]);

export const AREAS: Seed[] = [
  { id: 'area:verdun', type: 'area', name: 'Verdun', props: { basis: 'real', about: 'the borough by the river, southwest of downtown: duplexes with outdoor staircases, rue Wellington, the river path' } },
  { id: 'area:downtown', type: 'area', name: 'downtown (around Atwater)', props: { basis: 'real', about: 'the west end of downtown: Dawson College, Atwater metro, Alexis Nihon' } },
  { id: 'area:sud_ouest', type: 'area', name: 'the Sud-Ouest (Pointe-Saint-Charles, Saint-Henri)', props: { basis: 'real', about: 'between Verdun and downtown, along the green line' } },
  { id: 'area:mile_end', type: 'area', name: 'the Mile End', props: { basis: 'real', about: 'north of downtown: bars, cafés and small venues on Saint-Laurent and around' } }
];

export const STREETS: Seed[] = [
  { id: 'street:wellington', type: 'street', name: 'rue Wellington', props: { basis: 'real', area: 'area:verdun', kind: 'commercial', about: 'the main street: cafés, the dep, shops; part of it is pedestrian in summer', pedestrianSeason: ['06-01', '09-15'] } },
  { id: 'street:verdun_ave', type: 'street', name: 'avenue de Verdun', props: { basis: 'real', area: 'area:verdun', kind: 'mixed' } },
  { id: 'street:eglise', type: 'street', name: 'rue de l\'Église', props: { basis: 'real', area: 'area:verdun', kind: 'commercial', about: 'the cross street with the metro' } },
  { id: 'street:lasalle_blvd', type: 'street', name: 'boulevard LaSalle', props: { basis: 'real', area: 'area:verdun', kind: 'riverside', about: 'along the river: the park, the beach, the Natatorium' } },
  { id: 'street:his_street', type: 'street', name: 'his street', props: { basis: 'fictional', area: 'area:verdun', kind: 'residential', about: 'a quiet residential street of duplexes, two blocks from rue Wellington' } },
  { id: 'street:de_maisonneuve', type: 'street', name: 'boulevard De Maisonneuve', props: { basis: 'real', area: 'area:downtown', kind: 'mixed' } },
  { id: 'street:saint_laurent', type: 'street', name: 'boulevard Saint-Laurent', props: { basis: 'real', area: 'area:mile_end', kind: 'commercial' } }
];

/** the metro runs about 5:30 to 1:00 (to 1:30 on Saturday night) */
const METRO_HOURS: Hours = { '0': [[H(5, 30), H(25)]], '1': [[H(5, 30), H(25)]], '2': [[H(5, 30), H(25)]], '3': [[H(5, 30), H(25)]], '4': [[H(5, 30), H(25)]], '5': [[H(5, 30), H(25)]], '6': [[H(5, 30), H(25, 30)]] };

export const STATIONS: Seed[] = [
  { id: 'station:verdun', type: 'station', name: 'Verdun station', props: { basis: 'real', area: 'area:verdun', coord: [45.4594, -73.5718], lines: ['line:green'] } },
  { id: 'station:de_l_eglise', type: 'station', name: 'De l\'Église station', props: { basis: 'real', area: 'area:verdun', coord: [45.4613, -73.5670], lines: ['line:green'], street: 'street:eglise' } },
  { id: 'station:lasalle', type: 'station', name: 'LaSalle station', props: { basis: 'real', area: 'area:verdun', coord: [45.4708, -73.5664], lines: ['line:green'] } },
  { id: 'station:charlevoix', type: 'station', name: 'Charlevoix station', props: { basis: 'real', area: 'area:sud_ouest', coord: [45.4782, -73.5694], lines: ['line:green'] } },
  { id: 'station:lionel_groulx', type: 'station', name: 'Lionel-Groulx station', props: { basis: 'real', area: 'area:sud_ouest', coord: [45.4829, -73.5797], lines: ['line:green', 'line:orange'] } },
  { id: 'station:atwater', type: 'station', name: 'Atwater station', props: { basis: 'real', area: 'area:downtown', coord: [45.4898, -73.5860], lines: ['line:green'] } },
  { id: 'station:laurier', type: 'station', name: 'Laurier station', props: { basis: 'real', area: 'area:mile_end', coord: [45.5275, -73.5893], lines: ['line:orange'] } }
];

export const LINES: Seed[] = [
  // (only the stations his life uses: the segments between them carry the ride time of the stops in between)
  { id: 'line:green', type: 'line', name: 'the green line', props: { basis: 'real', stations: ['station:verdun', 'station:de_l_eglise', 'station:lasalle', 'station:charlevoix', 'station:lionel_groulx', 'station:atwater'], rideMin: [2, 2, 2, 2, 2], waitMin: 5, hours: METRO_HOURS } },
  { id: 'line:orange', type: 'line', name: 'the orange line', props: { basis: 'real', stations: ['station:lionel_groulx', 'station:laurier'], rideMin: [21], waitMin: 5, hours: METRO_HOURS, about: 'ten stops between Lionel-Groulx and Laurier, not modelled one by one yet' } }
];

export const PLACE_SEEDS: Seed[] = [
  { id: 'place:home', type: 'place', name: 'home (the family duplex in Verdun)', props: { basis: 'fictional', kind: 'home', area: 'area:verdun', street: 'street:his_street', coord: [45.4598, -73.5688], hours: 'always', about: 'the upstairs of a duplex, a 5½, with an outdoor spiral staircase' } },
  { id: 'place:shop', type: 'place', name: 'Haddad Informatique (the shop on Wellington)', props: { basis: 'fictional', kind: 'business', area: 'area:verdun', street: 'street:wellington', coord: [45.4622, -73.5660], hours: days(1, 6, [[H(10), H(21)]]), owner: 'person:karim', about: 'a small computer repair and parts shop' } },
  { id: 'place:gaby', type: 'place', name: 'Chez Gaby (the casse-croûte on the corner)', props: { basis: 'fictional', kind: 'business', area: 'area:verdun', street: 'street:his_street', coord: [45.4601, -73.5679], hours: daily(H(11), H(23, 30)), about: 'a casse-croûte: poutine, hot dogs, fries' } },
  { id: 'place:dep', type: 'place', name: 'the dépanneur', props: { basis: 'real-type', kind: 'business', area: 'area:verdun', street: 'street:wellington', coord: [45.4605, -73.5683], hours: daily(H(7), H(23)) } },
  { id: 'place:tims', type: 'place', name: 'the Tim Hortons on Wellington', props: { basis: 'real-type', kind: 'business', area: 'area:verdun', street: 'street:wellington', coord: [45.4630, -73.5652], hours: daily(H(5), H(23)) } },
  { id: 'place:library', type: 'place', name: 'the Verdun library', props: { basis: 'real', kind: 'public', area: 'area:verdun', coord: [45.4582, -73.5720], hours: days(1, 6, [[H(10), H(20)]]) } },
  { id: 'place:park', type: 'place', name: 'the park by the river (Arthur-Therrien)', props: { basis: 'real', kind: 'park', area: 'area:verdun', street: 'street:lasalle_blvd', coord: [45.4583, -73.5632], hours: daily(H(6), H(23)) } },
  { id: 'place:beach', type: 'place', name: 'the Verdun beach', props: { basis: 'real', kind: 'park', area: 'area:verdun', street: 'street:lasalle_blvd', coord: [45.4556, -73.5668], hours: daily(H(10), H(19)), season: ['06-20', '08-24'], about: 'a small urban beach on the river, open in summer' } },
  { id: 'place:natatorium', type: 'place', name: 'the Natatorium', props: { basis: 'real', kind: 'public', area: 'area:verdun', street: 'street:lasalle_blvd', coord: [45.4561, -73.5684], hours: daily(H(11), H(19)), season: ['06-20', '08-24'], about: 'the outdoor public pool by the river, open in summer' } },
  { id: 'place:jay', type: 'place', name: 'Jay\'s place', props: { basis: 'fictional', kind: 'residence', area: 'area:verdun', coord: [45.4587, -73.5737], hours: daily(H(12), H(24)), resident: 'person:jay', about: 'Jay\'s family\'s place, near Verdun metro' } },
  { id: 'place:dawson', type: 'place', name: 'Dawson College', props: { basis: 'real', kind: 'school', area: 'area:downtown', street: 'street:de_maisonneuve', coord: [45.4888, -73.5866], hours: days(1, 5, [[H(7), H(22)]]), about: 'his CEGEP, connected to Atwater metro' } },
  { id: 'place:gas_station', type: 'place', name: 'the gas station near De l\'Église metro', props: { basis: 'real-type', kind: 'business', area: 'area:verdun', street: 'street:eglise', coord: [45.4608, -73.5675], hours: daily(H(6), H(23)), lit: true, about: 'its lit price sign faces the street: he passes it on the way to the metro' } },
  // (seed v3, Félix plan 5.1: where the people in his life spend their days)
  { id: 'place:couche_tard', type: 'place', name: 'the Couche-Tard on Wellington', props: { basis: 'real-type', kind: 'business', area: 'area:verdun', street: 'street:wellington', coord: [45.4641, -73.5638], hours: 'always', lit: true, about: 'where Jay works, sometimes nights' } },
  { id: 'place:clinic', type: 'place', name: 'the physio clinic on Wellington', props: { basis: 'real-type', kind: 'business', area: 'area:verdun', street: 'street:wellington', coord: [45.4627, -73.5655], hours: days(1, 5, [[H(8), H(19)]]), about: 'where his mom works as a physiotherapist' } },
  { id: 'place:high_school', type: 'place', name: 'École secondaire Monseigneur-Richard', props: { basis: 'real', kind: 'school', area: 'area:verdun', coord: [45.4562, -73.5745], hours: days(1, 5, [[H(7, 30), H(17, 30)]]), about: 'Chloé\'s high school (coordinates approximate)' } },
  { id: 'place:concordia', type: 'place', name: 'Concordia University (downtown)', props: { basis: 'real', kind: 'school', area: 'area:downtown', street: 'street:de_maisonneuve', coord: [45.4973, -73.5789], hours: days(1, 6, [[H(7), H(23)]]), about: 'where Amira studies' } },
  { id: 'place:uqam', type: 'place', name: 'UQAM', props: { basis: 'real', kind: 'school', area: 'area:downtown', coord: [45.5129, -73.5605], hours: days(1, 6, [[H(7), H(23)]]), about: 'where Noémie studies music' } },
  { id: 'place:mile_end', type: 'place', name: 'a bar in the Mile End (Noémie\'s show)', props: { basis: 'fictional', kind: 'venue', area: 'area:mile_end', street: 'street:saint_laurent', coord: [45.5226, -73.5960], hours: daily(H(19, 30), H(25)), about: 'a small bar with a stage, where Noémie\'s band plays' } }
];

export const FEATURES: Seed[] = [
  { id: 'feature:st_lawrence', type: 'feature', name: 'the St. Lawrence river', props: { basis: 'real', kind: 'water', area: 'area:verdun', about: 'the river along Verdun; it freezes along the banks in a cold winter', ice: 'none' } },
  { id: 'feature:river_path', type: 'feature', name: 'the river path', props: { basis: 'real', kind: 'path', area: 'area:verdun', coord: [45.4570, -73.5650], about: 'the path along the river, through the parks' } },
  { id: 'feature:park_trees', type: 'feature', name: 'the trees in the park by the river', props: { basis: 'real-type', kind: 'vegetation', area: 'area:verdun', coord: [45.4583, -73.5632], leaves: 'bare' } }
];

export const PRICES: Seed[] = [
  { id: 'price:gas_regular', type: 'price', name: 'regular gas in Montréal', props: { basis: 'estimate', amount: 1.62, unit: 'litre', currency: 'CAD', at: 'place:gas_station', posted: true } },
  { id: 'price:stm_fare', type: 'price', name: 'a single STM metro fare', props: { basis: 'estimate', amount: 3.75, unit: 'trip', currency: 'CAD' } },
  { id: 'price:stm_monthly_student', type: 'price', name: 'his reduced-fare monthly pass (OPUS, student)', props: { basis: 'estimate', amount: 58.75, unit: 'month', currency: 'CAD' } },
  { id: 'price:poutine_gaby', type: 'price', name: 'a poutine at Chez Gaby', props: { basis: 'fictional', amount: 13, unit: 'item', currency: 'CAD', at: 'place:gaby' } },
  { id: 'price:iced_capp', type: 'price', name: 'an Iced Capp at Tim\'s', props: { basis: 'estimate', amount: 4, unit: 'item', currency: 'CAD', at: 'place:tims' } },
  { id: 'price:ketchup_chips', type: 'price', name: 'a bag of ketchup chips at the dep', props: { basis: 'estimate', amount: 5, unit: 'item', currency: 'CAD', at: 'place:dep' } },
  { id: 'price:lunch_dawson', type: 'price', name: 'lunch at the Dawson cafeteria', props: { basis: 'estimate', amount: 9, unit: 'meal', currency: 'CAD', at: 'place:dawson' } },
  { id: 'price:cover_mile_end', type: 'price', name: 'the cover at the Mile End bar', props: { basis: 'fictional', amount: 15, unit: 'entry', currency: 'CAD', at: 'place:mile_end' } },
  { id: 'price:shop_wage', type: 'price', name: 'his hourly pay at the shop', props: { basis: 'estimate', amount: 16.1, unit: 'hour', currency: 'CAD', at: 'place:shop', posted: false, about: 'Québec\'s minimum wage' } },
  { id: 'price:ram_ddr5_32', type: 'price', name: '32 GB of DDR5 RAM', props: { basis: 'estimate', amount: 150, unit: 'kit', currency: 'CAD', about: 'what Karim complains about' } }
];

/** what each activity costs, or pays, from the world's prices (LIFE reads them instead of fixed numbers) */
export const ACTIVITY_PRICE: Record<string, string> = { pharmacy_run: 'price:cold_meds', eat_out: 'price:pho_bowl', late_shawarma: 'price:shawarma', bakery: 'price:chocolatine', cafe_coffee: 'price:latte', movie: 'price:movie', haircut: 'price:haircut', pints: 'price:pints', gift_shopping: 'price:gift', board_games: 'price:board_games', poutine: 'price:poutine_gaby', coffee: 'price:iced_capp', dep_run: 'price:ketchup_chips', lunch_break: 'price:lunch_dawson', noemie_show: 'price:cover_mile_end', shift: 'price:shop_wage' };

/** the world's current condition (weather, season, daylight): one record, updated by world/environment.ts */
export const CONDITIONS: Seed[] = [
  { id: 'condition:montreal', type: 'condition', name: 'the weather and season in Montréal', props: { season: 'autumn', dark: false, sunrise: 0, sunset: 0, weather: null, groundSnow: false } }
];

/** Félix's position in the world (the world's record of where he is; LIFE moves him through world/validate.ts) */
export const PEOPLE_SEEDS: Seed[] = [
  { id: 'person:felix', type: 'person', name: 'Félix Bergeron-Walsh', props: { location: 'place:home' } }
];

export const SEED_VERSION = 6; // (5: the expanded world, world/montreal.ts, PatOS 4.6.0 beta 7; 6: the bus along Wellington, beta 8)
/** (seed v2, Félix plan 4.5) changes to authored entities that already exist on the Mac: applied once, recorded */
export const SEED_PATCHES: Array<{ id: string; props: Record<string, unknown>; version: number; why: string }> = [
  { id: 'price:shop_wage', props: { posted: false }, version: 4, why: 'his wage isn\'t posted anywhere: he learns of a change when Karim tells him or on his pay' },
  { id: 'price:gas_regular', props: { at: 'place:gas_station', posted: true }, version: 2, why: 'the gas price is posted on the sign of the station near De l\'Église' },
  ...LINE_PATCHES.map((l) => ({ id: l.id, props: l.props, version: 5, why: 'the whole line, every station (the expanded world)' }))
];
export const ALL_SEEDS: Seed[] = [...AREAS, ...AREAS_MORE, ...STREETS, ...STREETS_MORE, ...LINES, ...BUS_LINES, ...STATIONS, ...STATIONS_MORE, ...BUS_STOPS, ...PLACE_SEEDS, ...PLACES_MORE, ...FEATURES, ...PRICES, ...PRICES_MORE, ...CONDITIONS, ...PEOPLE_SEEDS];

/** for life/world.ts: the authored hours of a place (its fallback when the world database isn't open) */
export function seedHours(placeKey: string): Hours | null { const s = [...PLACE_SEEDS, ...PLACES_MORE].find((p) => p.id === 'place:' + placeKey); return s ? (s.props.hours as Hours) : null; }
