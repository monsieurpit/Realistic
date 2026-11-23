// PC engine (2026-10-18, roadmap step 13): compatibility facts checked in code, not guessed by a 4B model. When a
// message pairs a CPU family with a RAM type or a socket, the specialist gets the verified answer. Ambiguous car slang
// ("tranny" = transmission) is the router engine's job (routerEngine.ts).

interface CpuFamily {
  re: RegExp;
  name: string;
  socket: string;
  ram: Array<'DDR4' | 'DDR5'>;
}

// Verified platform facts (vendor specs).
const FAMILIES: CpuFamily[] = [
  { re: /\bryzen\s*[3579]\s*[79]\d{3}x?3?d?\b|\bryzen\s*[3579]\s*(?:7|9)\d{3}\b|\b(?:7|9)[56789]00x3?d?\b|\b9[0-9]{3}x3d\b/i, name: 'Ryzen 7000 / 9000 (Zen 4 / Zen 5)', socket: 'AM5', ram: ['DDR5'] },
  { re: /\bryzen\s*[3579]\s*5\d{3}x?3?d?\b|\b5[5-9]00x3?d?\b/i, name: 'Ryzen 5000 (Zen 3)', socket: 'AM4', ram: ['DDR4'] },
  { re: /\b(?:i[3579][-\s]?1[234]\d{3}k?f?s?)\b|\b1[234](?:1|4|6|7|9)00k?f?\b/i, name: 'Intel 12th-14th gen', socket: 'LGA1700', ram: ['DDR4', 'DDR5'] },
  { re: /\bcore\s+ultra\s*[579]\s*2\d{2}k?f?\b|\b2[2-9]5k\b/i, name: 'Intel Core Ultra 200S (Arrow Lake)', socket: 'LGA1851', ram: ['DDR5'] },
];

export function compatNote(text: string): string {
  const t = text || '';
  const fam = FAMILIES.find((f) => f.re.test(t));
  if (!fam) return '';
  const lines: string[] = [];
  const ram = (t.match(/\bddr\s?([45])\b/i) || [])[1];
  if (ram) {
    const want = `DDR${ram}` as 'DDR4' | 'DDR5';
    lines.push(fam.ram.includes(want) ? `${fam.name} supports ${want} ✅${fam.ram.length > 1 ? ' (the motherboard decides which one — a board takes DDR4 OR DDR5, never both)' : ''}.` : `${fam.name} does NOT support ${want} ❌ — it needs ${fam.ram.join(' or ')}.`);
  }
  const sock = (t.match(/\b(am4|am5|lga\s?1700|lga\s?1851|lga\s?1200)\b/i) || [])[1];
  if (sock) {
    const s = sock.toUpperCase().replace(/\s/g, '');
    lines.push(s === fam.socket ? `${fam.name} uses ${fam.socket} ✅.` : `${fam.name} uses ${fam.socket}, NOT ${s} ❌ — it won't fit that board.`);
  }
  return lines.length ? `COMPATIBILITY (verified platform facts — use them exactly): ${lines.join(' ')}` : '';
}
