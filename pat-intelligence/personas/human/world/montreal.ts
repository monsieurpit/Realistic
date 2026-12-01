/* The world, expanded (roadmap §1; PatOS 4.6.0 beta 7; docs/FELIX-WORLD.md §11). Verdun the way a person who lives there
   knows it (the services, shops, restaurants, parks, the hospital, the police and fire stations, the church, the
   community and cultural centres, the homes of the people around him), the rest of the green and orange lines, and the
   places downtown and in the Sud-Ouest his life reaches (Atwater Market, Alexis Nihon, the Forum, the Bell Centre,
   Griffintown, Carrefour Angrignon).

   Same honesty as world/verdun.ts (`basis`):
     real       a real place (name and kind real; coordinates approximate, up to a few hundred metres for the ones whose
                address I only know roughly; hours a plausible model, not a listing)
     real-type  a kind of place that exists there, this one invented (a pharmacy on Wellington)
     fictional  invented (independent businesses, the homes of invented people)
   `services`: what someone can do there (LIFE's activities and the people expansion read them). `staff`: the roles of the
   people who work there (social/population.ts gives them names and lives). Most places are somewhere he can go, where
   something happens (the neighbourhood calendar), or where someone works, lives or is a regular. The rest are the city
   around him (the police and fire stations, the banks, the borough hall, the post counter, the dentist, the laundromat,
   the mosque, the daycare, the skatepark, the Bell Centre): he passes them on his way, they can close or post signs,
   and the World Persona can use them. test/unit/felix-map.test.js lists those and fails if any other place is unused. */
import type { Hours, Seed } from './verdun.ts';

const H = (h: number, m = 0): number => h * 60 + m;
const days = (from: number, to: number, ranges: Array<[number, number]>): Hours => { const o: Record<string, Array<[number, number]>> = {}; for (let d = from; d <= to; d++) o[String(d)] = ranges; return o as Hours; };
const daily = (a: number, b: number): Hours => days(0, 6, [[a, b]]);
const week = (wk: [number, number], sat: [number, number] | null, sun: [number, number] | null): Hours => { const o: Record<string, Array<[number, number]>> = {}; for (let d = 1; d <= 5; d++) o[String(d)] = [wk]; if (sat) o['6'] = [sat]; if (sun) o['0'] = [sun]; return o as Hours; };
const P = (id: string, name: string, kind: string, basis: 'real' | 'real-type' | 'fictional', area: string, coord: [number, number], hours: Hours | 'always', services: string[], o: { street?: string; staff?: string[]; about?: string; season?: [string, string] } = {}): Seed =>
  ({ id: 'place:' + id, type: 'place', name, props: { basis, kind, area: 'area:' + area, coord, hours, services, ...(o.street ? { street: 'street:' + o.street } : {}), ...(o.staff ? { staff: o.staff } : {}), ...(o.about ? { about: o.about } : {}), ...(o.season ? { season: o.season } : {}) } });

export const AREAS_MORE: Seed[] = [
  { id: 'area:lasalle', type: 'area', name: 'LaSalle', props: { basis: 'real', about: 'the borough west of Verdun: Angrignon park and the Carrefour Angrignon mall' } },
  { id: 'area:griffintown', type: 'area', name: 'Griffintown', props: { basis: 'real', about: 'the old industrial district by the Lachine Canal, now condos, offices and small tech companies' } },
  { id: 'area:plateau', type: 'area', name: 'the Plateau and the Village (around Berri-UQAM)', props: { basis: 'real', about: 'the east of downtown: UQAM, the Quartier latin' } }
];
export const STREETS_MORE: Seed[] = [
  { id: 'street:bannantyne', type: 'street', name: 'rue Bannantyne', props: { basis: 'real', area: 'area:verdun', kind: 'residential' } },
  { id: 'street:atwater', type: 'street', name: 'avenue Atwater', props: { basis: 'real', area: 'area:downtown', kind: 'mixed' } },
  { id: 'street:sainte_catherine', type: 'street', name: 'rue Sainte-Catherine', props: { basis: 'real', area: 'area:downtown', kind: 'commercial' } },
  { id: 'street:notre_dame', type: 'street', name: 'rue Notre-Dame', props: { basis: 'real', area: 'area:sud_ouest', kind: 'commercial' } }
];

const S = (id: string, name: string, area: string, coord: [number, number], lines: string[]): Seed => ({ id: 'station:' + id, type: 'station', name, props: { basis: 'real', area: 'area:' + area, coord, lines } });
export const STATIONS_MORE: Seed[] = [
  S('angrignon', 'Angrignon station', 'lasalle', [45.4462, -73.6036], ['line:green']),
  S('monk', 'Monk station', 'sud_ouest', [45.4511, -73.5932], ['line:green']),
  S('jolicoeur', 'Jolicoeur station', 'sud_ouest', [45.4568, -73.5818], ['line:green']),
  S('guy_concordia', 'Guy-Concordia station', 'downtown', [45.4954, -73.5796], ['line:green']),
  S('peel', 'Peel station', 'downtown', [45.5009, -73.5750], ['line:green']),
  S('mcgill', 'McGill station', 'downtown', [45.5041, -73.5714], ['line:green']),
  S('place_des_arts', 'Place-des-Arts station', 'downtown', [45.5081, -73.5684], ['line:green']),
  S('saint_laurent', 'Saint-Laurent station', 'downtown', [45.5108, -73.5648], ['line:green']),
  S('berri_uqam', 'Berri-UQAM station', 'plateau', [45.5153, -73.5610], ['line:green', 'line:orange']),
  S('georges_vanier', 'Georges-Vanier station', 'sud_ouest', [45.4889, -73.5766], ['line:orange']),
  S('lucien_l_allier', 'Lucien-L\'Allier station', 'downtown', [45.4950, -73.5711], ['line:orange']),
  S('bonaventure', 'Bonaventure station', 'downtown', [45.4979, -73.5671], ['line:orange']),
  S('square_victoria', 'Square-Victoria–OACI station', 'downtown', [45.5019, -73.5631], ['line:orange']),
  S('place_d_armes', 'Place-d\'Armes station', 'downtown', [45.5061, -73.5597], ['line:orange']),
  S('champ_de_mars', 'Champ-de-Mars station', 'downtown', [45.5103, -73.5563], ['line:orange']),
  S('sherbrooke', 'Sherbrooke station', 'plateau', [45.5191, -73.5682], ['line:orange']),
  S('mont_royal', 'Mont-Royal station', 'plateau', [45.5245, -73.5815], ['line:orange'])
];
/** (4.6.0 beta 8) the bus along Wellington, Verdun to Charlevoix: a kind of line that exists there; the route number isn't
 *  claimed (real-type). About every 10 minutes, 5:00 to 1:00 */
const BUS_HOURS: Hours = days(0, 6, [[H(5), H(25)]]);
export const BUS_STOPS: Seed[] = [
  { id: 'station:bus_library', type: 'station', name: 'the bus stop on Wellington by the library', props: { basis: 'real-type', kind: 'bus stop', area: 'area:verdun', coord: [45.4586, -73.5716], lines: ['line:bus_wellington'] } },
  { id: 'station:bus_his_corner', type: 'station', name: 'the bus stop at the corner of his street', props: { basis: 'real-type', kind: 'bus stop', area: 'area:verdun', coord: [45.4603, -73.5669], lines: ['line:bus_wellington'] } },
  { id: 'station:bus_eglise', type: 'station', name: 'the bus stop on Wellington at de l\'Église', props: { basis: 'real-type', kind: 'bus stop', area: 'area:verdun', coord: [45.4621, -73.5659], lines: ['line:bus_wellington'] } },
  { id: 'station:bus_iga', type: 'station', name: 'the bus stop on Wellington by the IGA', props: { basis: 'real-type', kind: 'bus stop', area: 'area:verdun', coord: [45.4653, -73.5624], lines: ['line:bus_wellington'] } },
  { id: 'station:bus_charlevoix', type: 'station', name: 'the bus stop at Charlevoix station', props: { basis: 'real-type', kind: 'bus stop', area: 'area:sud_ouest', coord: [45.4779, -73.5688], lines: ['line:bus_wellington'] } }
];
export const BUS_LINES: Seed[] = [
  { id: 'line:bus_wellington', type: 'line', name: 'the bus along Wellington', props: { basis: 'real-type', mode: 'bus', stations: BUS_STOPS.map((s) => s.id), rideMin: [2, 2, 2, 6], waitMin: 10, hours: BUS_HOURS, about: 'the bus up Wellington to Charlevoix; worth it when the sidewalks are slush' } }
];
/** the whole lines his life uses, in order, with the ride time between consecutive stations (about 2 minutes) */
export const LINE_PATCHES: Array<{ id: string; props: Record<string, unknown> }> = [
  { id: 'line:green', props: { stations: ['station:angrignon', 'station:monk', 'station:jolicoeur', 'station:verdun', 'station:de_l_eglise', 'station:lasalle', 'station:charlevoix', 'station:lionel_groulx', 'station:atwater', 'station:guy_concordia', 'station:peel', 'station:mcgill', 'station:place_des_arts', 'station:saint_laurent', 'station:berri_uqam'], rideMin: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2] } },
  { id: 'line:orange', props: { stations: ['station:lionel_groulx', 'station:georges_vanier', 'station:lucien_l_allier', 'station:bonaventure', 'station:square_victoria', 'station:place_d_armes', 'station:champ_de_mars', 'station:berri_uqam', 'station:sherbrooke', 'station:mont_royal', 'station:laurier'], rideMin: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2] } }
];

const SHOP: Hours = week([H(9), H(21)], [H(9), H(17)], [H(10), H(17)]);
const CAFE: Hours = daily(H(7), H(21));
export const PLACES_MORE: Seed[] = [
  // ---- public services
  P('police', 'the neighbourhood police station (PDQ)', 'police', 'real-type', 'verdun', [45.4641, -73.5662], 'always', ['police'], { street: 'eglise', staff: ['police officer', 'police officer'], about: 'the SPVM neighbourhood station for Verdun' }),
  P('fire_station', 'the Verdun fire station', 'fire', 'real-type', 'verdun', [45.4569, -73.5762], 'always', ['fire'], { staff: ['firefighter'], about: 'the trucks back in with the doors open on summer evenings' }),
  P('hospital', 'Hôpital de Verdun', 'hospital', 'real', 'verdun', [45.4636, -73.5583], 'always', ['emergency', 'medical'], { street: 'lasalle_blvd', staff: ['triage nurse', 'ER doctor'], about: 'the borough\'s hospital, by the river; the ER wait is legendary' }),
  P('clsc', 'the CLSC de Verdun', 'clinic', 'real', 'verdun', [45.4606, -73.5698], week([H(8), H(20)], [H(8), H(16)], [H(8), H(16)]), ['medical', 'walk-in'], { street: 'verdun_ave', staff: ['nurse', 'receptionist'], about: 'the public health clinic: vaccines, a nurse, sometimes a walk-in doctor' }),
  P('walkin', 'a walk-in clinic on Wellington', 'clinic', 'real-type', 'verdun', [45.4621, -73.5651], week([H(8), H(20)], [H(9), H(16)], [H(9), H(16)]), ['medical', 'walk-in'], { street: 'wellington', staff: ['family doctor', 'receptionist'], about: 'a GMF walk-in: you sign in at the door and wait' }),
  P('borough_hall', 'the Verdun borough hall', 'public', 'real', 'verdun', [45.4593, -73.5690], week([H(8, 30), H(16, 30)], null, null), ['public service'], { street: 'verdun_ave', about: 'permits, the parking-ban notices, the council meetings' }),
  P('post', 'a Canada Post counter (in the pharmacy)', 'public', 'real-type', 'verdun', [45.4618, -73.5658], SHOP, ['post'], { street: 'wellington' }),
  // ---- health and daily needs
  P('pharmacy', 'the Jean Coutu on Wellington', 'pharmacy', 'real-type', 'verdun', [45.4618, -73.5658], daily(H(9), H(22)), ['pharmacy', 'shopping'], { street: 'wellington', staff: ['pharmacist', 'cashier'] }),
  P('pharmaprix', 'the Pharmaprix on de l\'Église', 'pharmacy', 'real-type', 'verdun', [45.4628, -73.5679], daily(H(8), H(24)), ['pharmacy', 'shopping'], { street: 'eglise', staff: ['pharmacist', 'cashier'] }),
  P('dentist', 'a dental clinic on de l\'Église', 'clinic', 'real-type', 'verdun', [45.4634, -73.5674], week([H(8), H(18)], null, null), ['medical'], { street: 'eglise' }),
  P('vet', 'the vet on avenue de Verdun', 'clinic', 'real-type', 'verdun', [45.4589, -73.5706], week([H(8), H(19)], [H(9), H(14)], null), ['vet'], { street: 'verdun_ave', staff: ['veterinarian'], about: 'where Biscuit got the arthritis news in October' }),
  P('iga', 'the IGA on Wellington', 'grocery', 'real-type', 'verdun', [45.4652, -73.5627], daily(H(7), H(23)), ['groceries'], { street: 'wellington', staff: ['cashier', 'stock clerk'] }),
  P('maxi', 'the Maxi on avenue de Verdun', 'grocery', 'real-type', 'verdun', [45.4570, -73.5738], daily(H(8), H(22)), ['groceries'], { street: 'verdun_ave', staff: ['cashier'], about: 'the discount grocery store his mom swears by' }),
  P('fruiterie', 'Fruiterie Wellington', 'grocery', 'fictional', 'verdun', [45.4611, -73.5667], daily(H(8), H(21)), ['groceries'], { street: 'wellington', staff: ['owner'] }),
  P('dollarama', 'the Dollarama on Wellington', 'store', 'real-type', 'verdun', [45.4644, -73.5638], daily(H(8), H(22)), ['shopping', 'gifts'], { street: 'wellington', staff: ['cashier'] }),
  P('hardware', 'Quincaillerie Ferland', 'store', 'fictional', 'verdun', [45.4600, -73.5684], SHOP, ['shopping', 'repair'], { street: 'wellington', staff: ['owner'], about: 'the old hardware store his dad trusts more than the big ones' }),
  P('saq', 'the SAQ on Wellington', 'store', 'real-type', 'verdun', [45.4647, -73.5633], daily(H(10), H(21)), ['shopping', 'gifts'], { street: 'wellington', staff: ['clerk'] }),
  P('friperie', 'Friperie Le Retour', 'store', 'fictional', 'verdun', [45.4625, -73.5645], week([H(11), H(19)], [H(10), H(17)], [H(12), H(17)]), ['shopping', 'thrift', 'gifts'], { street: 'wellington', staff: ['owner'] }),
  P('games', 'Pixel Échange (used video games)', 'store', 'fictional', 'verdun', [45.4637, -73.5644], week([H(11), H(20)], [H(10), H(18)], [H(12), H(17)]), ['shopping', 'games', 'gifts'], { street: 'wellington', staff: ['owner', 'clerk'], about: 'used games, old consoles, a Smash tournament on the last Friday of the month' }),
  P('barber', 'Barbier Marco', 'store', 'fictional', 'verdun', [45.4608, -73.5674], week([H(9), H(19)], [H(9), H(16)], null), ['haircut'], { street: 'wellington', staff: ['barber'] }),
  P('laundromat', 'a laundromat on Bannantyne', 'store', 'real-type', 'verdun', [45.4588, -73.5718], daily(H(7), H(22)), ['laundry'], { street: 'bannantyne' }),
  P('desjardins', 'the Desjardins caisse', 'bank', 'real-type', 'verdun', [45.4626, -73.5661], week([H(10), H(17)], null, null), ['bank', 'atm'], { street: 'wellington', staff: ['teller'] }),
  P('td', 'a TD branch on de l\'Église', 'bank', 'real-type', 'verdun', [45.4631, -73.5677], week([H(9, 30), H(17)], [H(9), H(13)], null), ['bank', 'atm'], { street: 'eglise' }),
  // ---- food and drink
  P('cafe', 'Café Rapido', 'cafe', 'fictional', 'verdun', [45.4615, -73.5663], CAFE, ['coffee', 'food', 'study', 'wifi'], { street: 'wellington', staff: ['barista', 'barista'], about: 'the indie café with the long table and good wifi, full of laptops on weekends' }),
  P('cafe_bloc', 'Café Bloc (board games)', 'cafe', 'fictional', 'verdun', [45.4642, -73.5641], week([H(11), H(23)], [H(10), H(24)], [H(10), H(22)]), ['coffee', 'food', 'games'], { street: 'wellington', staff: ['barista'], about: 'a board-game café: $5 to play all night' }),
  P('bakery', 'Boulangerie du Coin', 'bakery', 'fictional', 'verdun', [45.4604, -73.5679], { '0': [[H(7), H(16)]], '2': [[H(7), H(18)]], '3': [[H(7), H(18)]], '4': [[H(7), H(18)]], '5': [[H(7), H(18)]], '6': [[H(7), H(17)]] }, ['food'], { street: 'wellington', staff: ['baker', 'cashier'], about: 'chocolatines out at 7, gone by 10 on Saturdays; closed Mondays' }),
  P('pho', 'Phở Saigon Verdun (Kevin\'s parents\' place)', 'restaurant', 'fictional', 'verdun', [45.4633, -73.5650], { '0': [[H(11), H(21)]], '2': [[H(11), H(21)]], '3': [[H(11), H(21)]], '4': [[H(11), H(21)]], '5': [[H(11), H(22)]], '6': [[H(11), H(22)]] }, ['food'], { street: 'wellington', staff: ['owner', 'owner', 'server'], about: 'Kevin\'s parents run it; Kevin works the weekend dinner rush' }),
  P('pizza', 'Pizzeria Nonna', 'restaurant', 'fictional', 'verdun', [45.4596, -73.5698], daily(H(11), H(23)), ['food'], { street: 'verdun_ave', staff: ['owner', 'delivery driver'] }),
  P('shawarma', 'Shawarma Beyrouth', 'restaurant', 'fictional', 'verdun', [45.4649, -73.5630], daily(H(11), H(27)), ['food'], { street: 'wellington', staff: ['cook'], about: 'open until 3 am on weekends, the best garlic sauce on Wellington' }),
  P('sushi', 'Sushi Mika', 'restaurant', 'fictional', 'verdun', [45.4639, -73.5641], days(1, 6, [[H(11, 30), H(21, 30)]]), ['food'], { street: 'wellington' }),
  P('brunch', 'Chez Lili (déjeuners)', 'restaurant', 'fictional', 'verdun', [45.4598, -73.5689], daily(H(7), H(15)), ['food'], { street: 'wellington', staff: ['server'] }),
  P('brasserie', 'Le Trèfle (brasserie)', 'bar', 'fictional', 'verdun', [45.4644, -73.5636], daily(H(15), H(27)), ['drinks', 'food'], { street: 'wellington', staff: ['bartender', 'bartender'], about: 'the neighbourhood pub: Habs games on every screen, trivia on Tuesdays' }),
  // ---- community, culture, faith
  P('community', 'the community centre (centre communautaire)', 'community', 'real-type', 'verdun', [45.4579, -73.5741], week([H(9), H(21)], [H(9), H(17)], [H(10), H(16)]), ['events', 'sport'], { street: 'bannantyne', staff: ['coordinator'], about: 'yoga, a homework club, the Christmas market in December, a food bank on Thursdays' }),
  P('culture', 'the borough\'s cultural centre', 'culture', 'real-type', 'verdun', [45.4627, -73.5640], days(2, 6, [[H(12), H(21)]]), ['culture', 'events'], { street: 'wellington', staff: ['programmer'], about: 'small shows, exhibitions, free concerts' }),
  P('church', 'Église Notre-Dame-des-Sept-Douleurs', 'worship', 'real', 'verdun', [45.4616, -73.5694], daily(H(8), H(18)), ['worship', 'events'], { street: 'verdun_ave', about: 'the big church; midnight mass on Christmas Eve, a choir concert in December' }),
  P('mosque', 'a small mosque on Verdun', 'worship', 'real-type', 'verdun', [45.4577, -73.5712], daily(H(5), H(23)), ['worship'], { street: 'verdun_ave' }),
  P('elementary', 'an elementary school near his street', 'school', 'real-type', 'verdun', [45.4590, -73.5662], week([H(7, 30), H(17, 30)], null, null), ['school'], { staff: ['crossing guard'], about: 'the crossing guard waves at everyone, every morning' }),
  P('cpe', 'a CPE (daycare)', 'school', 'real-type', 'verdun', [45.4603, -73.5649], week([H(7), H(18)], null, null), ['daycare']),
  // ---- sport and parks
  P('auditorium', 'the Auditorium de Verdun', 'sport', 'real', 'verdun', [45.4628, -73.5594], daily(H(8), H(22)), ['sport', 'skating', 'events'], { street: 'lasalle_blvd', staff: ['rink attendant'], about: 'the old arena by the river: public skating, minor hockey, shows' }),
  P('rink', 'the outdoor rink in the park', 'sport', 'real-type', 'verdun', [45.4575, -73.5652], daily(H(9), H(22)), ['skating', 'sport'], { street: 'lasalle_blvd', season: ['12-15', '03-10'], about: 'flooded by the borough when it\'s cold enough; pickup hockey at night' }),
  P('gym', 'a gym on Wellington', 'sport', 'real-type', 'verdun', [45.4655, -73.5622], daily(H(5), H(23)), ['gym', 'sport'], { street: 'wellington', staff: ['trainer'] }),
  P('skatepark', 'the skatepark', 'park', 'real-type', 'verdun', [45.4557, -73.5719], daily(H(8), H(22)), ['sport'], { street: 'lasalle_blvd', season: ['04-15', '11-01'] }),
  P('dogpark', 'the dog park by the river', 'park', 'real-type', 'verdun', [45.4566, -73.5671], daily(H(6), H(23)), ['dogs'], { street: 'lasalle_blvd', about: 'the same dog owners every evening; Biscuit mostly sits' }),
  P('wilson_park', 'a neighbourhood park with a playground', 'park', 'real-type', 'verdun', [45.4609, -73.5725], daily(H(6), H(23)), ['park']),
  // ---- homes
  P('thibodeau', 'Madame Thibodeau\'s (downstairs)', 'residence', 'fictional', 'verdun', [45.45985, -73.56620], 'always', ['home'], { street: 'his_street', about: 'the ground floor of the family duplex; her cat Pistache in the window' }),
  P('sixplex', 'a sixplex on his street', 'residence', 'fictional', 'verdun', [45.4601, -73.5659], 'always', ['home'], { street: 'his_street' }),
  P('river_tower', 'an apartment tower by the river', 'residence', 'real-type', 'verdun', [45.4651, -73.5598], 'always', ['home'], { street: 'lasalle_blvd' }),
  P('kevin_home', 'the Nguyens\' apartment', 'residence', 'fictional', 'verdun', [45.4644, -73.5657], 'always', ['home'], { about: 'above a shop on Wellington, three blocks from the restaurant' }),
  P('amira_home', 'Amira\'s family\'s apartment (Pointe-Saint-Charles)', 'residence', 'fictional', 'sud_ouest', [45.4785, -73.5638], 'always', ['home']),
  P('noemie_home', 'Noémie\'s apartment (the Plateau)', 'residence', 'fictional', 'plateau', [45.5221, -73.5776], 'always', ['home'], { about: 'a shared 5½ with two roommates and a rehearsal space in the basement of the building next door' }),
  // ---- the Sud-Ouest, downtown, LaSalle
  P('atwater_market', 'Atwater Market', 'grocery', 'real', 'sud_ouest', [45.4777, -73.5768], daily(H(7), H(19)), ['groceries', 'food', 'gifts'], { street: 'atwater', about: 'the market by the canal: the Christmas trees in December' }),
  P('canal', 'the Lachine Canal path at Atwater', 'park', 'real', 'sud_ouest', [45.4772, -73.5760], daily(H(5), H(24)), ['park', 'sport']),
  P('agency', 'a small web agency in Griffintown', 'workplace', 'fictional', 'griffintown', [45.4936, -73.5612], week([H(9), H(18)], null, null), ['work'], { staff: ['founder', 'developer'], about: 'where his internship interview went "okay, I think"' }),
  P('office', 'an office tower downtown, on René-Lévesque', 'workplace', 'fictional', 'downtown', [45.4990, -73.5700], week([H(8), H(18)], null, null), ['work'], { staff: ['developer', 'receptionist'], about: 'where the companies he applies to downtown have their offices (beta 11)' }),
  P('alexis_nihon', 'Alexis Nihon (shopping centre)', 'mall', 'real', 'downtown', [45.4889, -73.5848], week([H(9, 30), H(21)], [H(9, 30), H(17)], [H(10), H(17)]), ['shopping', 'gifts', 'food'], { street: 'sainte_catherine', staff: ['store clerk', 'food court cook'] }),
  P('forum', 'the Forum (Cineplex)', 'cinema', 'real', 'downtown', [45.4903, -73.5843], daily(H(11), H(24)), ['movies'], { street: 'sainte_catherine', staff: ['usher'], about: 'the old Forum, where the Canadiens used to play; a cinema now' }),
  P('bell_centre', 'the Bell Centre', 'venue', 'real', 'downtown', [45.4961, -73.5693], daily(H(17), H(23)), ['events', 'sport'], { about: 'the Canadiens\' arena; tickets his dad can almost never justify' }),
  /* (beta 21) the city's big outdoor venues, so its festivals can happen where they really do */
  P('old_port', 'the Old Port', 'park', 'real', 'downtown', [45.5076, -73.5513], 'always', ['events', 'walk'], { about: 'the waterfront in Old Montréal: Igloofest in the winter, the Grande roue, tourists all summer' }),
  P('parc_jean_drapeau', 'Parc Jean-Drapeau', 'park', 'real', 'downtown', [45.5143, -73.5326], daily(H(6), H(24)), ['events', 'festival', 'sport'], { about: 'the islands in the river: Osheaga, the Grand Prix on the Gilles-Villeneuve circuit, the Fête des neiges' }),
  P('poly', 'Polytechnique Montréal', 'school', 'real', 'plateau', [45.5046, -73.6132], days(1, 6, [[H(7), H(23)]]), ['school', 'study'], { about: 'Kevin\'s engineering school, on the mountain' }),
  P('angrignon_mall', 'Carrefour Angrignon', 'mall', 'real', 'lasalle', [45.4430, -73.6104], week([H(9, 30), H(21)], [H(9), H(17)], [H(10), H(17)]), ['shopping', 'gifts', 'food'], { staff: ['store clerk'] }),
  P('andre_laurendeau', 'Cégep André-Laurendeau', 'school', 'real', 'lasalle', [45.4291, -73.6228], week([H(7, 30), H(22)], null, null), ['school'], { about: 'the French cégep in LaSalle; Camille does nursing there' }),
  P('angrignon_park', 'Angrignon Park', 'park', 'real', 'lasalle', [45.4423, -73.6022], daily(H(6), H(23)), ['park', 'sport'])
];

export const PRICES_MORE: Seed[] = [
  { id: 'price:cold_meds', type: 'price', name: 'cold medicine and a box of tissues', props: { basis: 'estimate', amount: 14, unit: 'item', currency: 'CAD', at: 'place:pharmacy' } },
  { id: 'price:pho_bowl', type: 'price', name: 'a large phở', props: { basis: 'estimate', amount: 17, unit: 'meal', currency: 'CAD', at: 'place:pho' } },
  { id: 'price:shawarma', type: 'price', name: 'a shawarma plate', props: { basis: 'estimate', amount: 15, unit: 'meal', currency: 'CAD', at: 'place:shawarma' } },
  { id: 'price:chocolatine', type: 'price', name: 'a chocolatine and a coffee', props: { basis: 'estimate', amount: 6.5, unit: 'item', currency: 'CAD', at: 'place:bakery' } },
  { id: 'price:latte', type: 'price', name: 'a latte at Café Rapido', props: { basis: 'fictional', amount: 5.25, unit: 'item', currency: 'CAD', at: 'place:cafe' } },
  { id: 'price:movie', type: 'price', name: 'a movie ticket at the Forum', props: { basis: 'estimate', amount: 15.5, unit: 'ticket', currency: 'CAD', at: 'place:forum' } },
  { id: 'price:haircut', type: 'price', name: 'a haircut at Barbier Marco', props: { basis: 'fictional', amount: 25, unit: 'cut', currency: 'CAD', at: 'place:barber' } },
  { id: 'price:pints', type: 'price', name: 'a night of pints at Le Trèfle', props: { basis: 'estimate', amount: 24, unit: 'night', currency: 'CAD', at: 'place:brasserie' } },
  { id: 'price:gift', type: 'price', name: 'a Christmas gift (what he can afford)', props: { basis: 'estimate', amount: 30, unit: 'gift', currency: 'CAD' } },
  { id: 'price:board_games', type: 'price', name: 'board games at Café Bloc', props: { basis: 'fictional', amount: 5, unit: 'night', currency: 'CAD', at: 'place:cafe_bloc' } }
];
