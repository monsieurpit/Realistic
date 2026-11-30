/* Birthdays and getting older (roadmap §9; PatOS 4.6.0 beta 10; docs/FELIX-LIFE-EVENTS.md §13). His age comes from his
   birth date (memory/chronology.ts › ageOn); this is the days themselves:

     his own      April 3 (his profile): the family supper becomes his birthday, friends text him, he turns a year older
     family       his mom's, his dad's, Chloé's: a birthday supper at home
     friends      Jay's, Kevin's, Amira's, Noémie's: does he remember? Prospective memory, not a calendar alert: likelier
                  with his phone (it reminds him) and his self-control that day; forgetting costs a little, and he knows
                  the next day

   Dates: his and Chloé's are from his profile. The others' profiles only give a year, so their month and day were
   authored here (4.6.0 beta 10), marked `authored: true`; change them in one place if they're wrong. */
import { dice } from '../cognition/core/dice.ts';

export interface Birthday { id: string; name: string; md: string; year: number; kind: 'self' | 'family' | 'friend'; authored: boolean }
export const BIRTHDAYS: Birthday[] = [
  { id: 'felix', name: 'Félix', md: '04-03', year: 2007, kind: 'self', authored: false },
  { id: 'chloe', name: 'Chloé', md: '08-14', year: 2010, kind: 'family', authored: false },
  { id: 'mom', name: 'his mom', md: '05-22', year: 1979, kind: 'family', authored: true },
  { id: 'dad', name: 'his dad', md: '10-09', year: 1977, kind: 'family', authored: true },
  { id: 'jay', name: 'Jay', md: '01-21', year: 2007, kind: 'friend', authored: true },
  { id: 'kevin', name: 'Kevin', md: '12-27', year: 2007, kind: 'friend', authored: true },
  { id: 'amira', name: 'Amira', md: '03-08', year: 2007, kind: 'friend', authored: true },
  { id: 'noemie', name: 'Noémie', md: '02-12', year: 2007, kind: 'friend', authored: true }
];

/** whose birthday it is on this date */
export function birthdaysOn(date: string): Birthday[] { return BIRTHDAYS.filter((b) => b.md === date.slice(5)); }
/** does he remember a friend's birthday today? (his phone reminds him if it's working; his self-control; a little luck) */
export function remembers(b: Birthday, date: string, o: { phone: boolean; control: number }): boolean { return dice('bday:' + b.id + ':' + date) < Math.min(0.95, 0.35 + (o.phone ? 0.3 : 0) + o.control * 0.3); }
