/** a number in [0, 1) from a string: the same string, the same number (the world's and the mind's dice: a scene replays the same way) */
let SALT = '';
/** (beta 18) for running several different lives of him (the multi-year check): a salt makes every die different; empty (the default) changes nothing */
export function setDiceSalt(s: string): void { SALT = s; }
export function dice(s: string): number { const x = SALT ? SALT + '|' + s : s; let h = 2166136261; for (let i = 0; i < x.length; i++) { h ^= x.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 100000) / 100000; }
