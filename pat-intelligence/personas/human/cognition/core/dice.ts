/** a number in [0, 1) from a string: the same string, the same number (the world's and the mind's dice: a scene replays the same way) */
export function dice(s: string): number { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 100000) / 100000; }
