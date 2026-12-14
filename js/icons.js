/* PatOS app icons: gradient squircles with hand-drawn SVG glyphs */
(function () {
  'use strict';
  const S = (inner, vb) => `<svg viewBox="${vb || '0 0 64 64'}" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;
  const day = () => new Date().getDate();
  const wk = () => new Date().toLocaleDateString(undefined, { weekday: 'short' }).toUpperCase();

  const ICONS = {
    finder: { bg: 'linear-gradient(160deg,#5ac8fa,#0a63d8)', svg: () => S(`
      <path d="M10 20a4 4 0 0 1 4-4h12l5 5h19a4 4 0 0 1 4 4v23a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4z" fill="#e8f4ff"/>
      <path d="M10 27h44v21a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4z" fill="#fff"/>
      <circle cx="25" cy="35" r="2.6" fill="#0a63d8"/><circle cx="39" cy="35" r="2.6" fill="#0a63d8"/>
      <path d="M23 42q9 7 18 0" stroke="#0a63d8" stroke-width="3" fill="none" stroke-linecap="round"/>`) },
    launchpad: { bg: 'linear-gradient(160deg,#e9e9ee,#9ea3ad)', svg: () => {
      const c = ['#ff453a', '#ff9f0a', '#ffd60a', '#32d74b', '#64d2ff', '#0a84ff', '#bf5af2', '#ff375f', '#30d158'];
      let g = ''; c.forEach((col, i) => { g += `<rect x="${12 + (i % 3) * 15}" y="${12 + Math.floor(i / 3) * 15}" width="11" height="11" rx="3.5" fill="${col}"/>`; });
      return S(g);
    } },
    browser: { bg: 'linear-gradient(150deg,#7d5cff,#ff4fa0 70%,#ffb347)', svg: () => S(`
      <circle cx="28" cy="28" r="14" fill="none" stroke="#fff" stroke-width="6"/>
      <path d="M38 38l12 12" stroke="#fff" stroke-width="7" stroke-linecap="round"/>
      <text x="28" y="34" font-size="16" font-family="system-ui,sans-serif" font-weight="900" fill="#fff" text-anchor="middle">P</text>`) },
    oldbrowser: { bg: 'linear-gradient(160deg,#ffffff,#d9e4f2)', svg: () => S(`
      <defs><linearGradient id="bw" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#34c3ff"/><stop offset="1" stop-color="#1f5bff"/></linearGradient></defs>
      <circle cx="32" cy="32" r="22" fill="url(#bw)"/>
      <g stroke="#fff" stroke-opacity=".55" stroke-width="1.6" fill="none"><ellipse cx="32" cy="32" rx="9" ry="22"/><path d="M10 32h44M13 21h38M13 43h38"/></g>
      <path d="M41 19 35 35 23 45 29 29z" fill="#ff3b30"/><path d="M41 19 35 35 29 29z" fill="#fff"/>`) },
    notes: { bg: 'linear-gradient(180deg,#5aa2ff 0 26%,#f5f9ff 26%)', svg: () => S(`
      <g stroke="#c9d8ee" stroke-width="2"><path d="M12 30h40M12 38h40M12 46h40M12 54h28"/></g>
      <path d="M8 14h48" stroke="#3d8bff" stroke-width="2" stroke-dasharray="2 3"/>`) },
    textedit: { bg: 'linear-gradient(160deg,#f7f7f7,#cfd4da)', svg: () => S(`
      <rect x="14" y="10" width="34" height="44" rx="3" fill="#fff" stroke="#c5c9cf"/>
      <g stroke="#9aa3ad" stroke-width="2.2" stroke-linecap="round"><path d="M20 20h22M20 27h22M20 34h16M20 41h20"/></g>
      <path d="M50 18 34 46l-4 8 7-6 16-27z" fill="#ffb340" stroke="#c77c00" stroke-width="1.2"/>`) },
    calculator: { bg: 'linear-gradient(160deg,#4a4a4f,#1c1c1e)', svg: () => {
      let g = '<rect x="13" y="11" width="38" height="10" rx="2.5" fill="#8e8e93" opacity=".6"/>';
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) g += `<circle cx="${18 + c * 11}" cy="${30 + r * 10}" r="4" fill="${c === 2 ? '#ff9f0a' : '#d4d4d2'}"/>`;
      return S(g);
    } },
    terminal: { bg: 'linear-gradient(160deg,#3a3a3c,#0b0b0d)', svg: () => S(`
      <path d="M15 22l10 9-10 9" stroke="#e5e5e7" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M30 42h17" stroke="#e5e5e7" stroke-width="4" stroke-linecap="round"/>`) },
    calendar: { bg: '#fff', svg: () => S(`
      <text x="32" y="21" font-size="11" font-family="system-ui,sans-serif" font-weight="700" fill="#ff3b30" text-anchor="middle">${wk()}</text>
      <text x="32" y="51" font-size="30" font-family="system-ui,sans-serif" font-weight="400" fill="#1c1c1e" text-anchor="middle">${day()}</text>`) },
    clock: { bg: 'linear-gradient(160deg,#2c2c2e,#000)', svg: () => {
      const d = new Date(); const h = (d.getHours() % 12 + d.getMinutes() / 60) * 30, m = d.getMinutes() * 6;
      let ticks = ''; for (let i = 0; i < 12; i++) ticks += `<line x1="32" y1="11" x2="32" y2="15" stroke="#1c1c1e" stroke-width="2" transform="rotate(${i * 30} 32 32)"/>`;
      return S(`<circle cx="32" cy="32" r="23" fill="#fff"/>${ticks}
        <line x1="32" y1="32" x2="32" y2="20" stroke="#1c1c1e" stroke-width="3" stroke-linecap="round" transform="rotate(${h} 32 32)"/>
        <line x1="32" y1="32" x2="32" y2="14" stroke="#1c1c1e" stroke-width="2" stroke-linecap="round" transform="rotate(${m} 32 32)"/>
        <circle cx="32" cy="32" r="2.2" fill="#ff9f0a"/>`);
    } },
    weather: { bg: 'linear-gradient(170deg,#4fb2ff,#1767d6)', svg: () => S(`
      <circle cx="26" cy="26" r="10" fill="#ffd60a"/>
      <path d="M22 48a9 9 0 0 1 1-18 12 12 0 0 1 22 3 8 8 0 0 1 1 15z" fill="#fff"/>`) },
    music: { bg: 'linear-gradient(160deg,#ff6482,#fa233b)', svg: () => S(`
      <path d="M26 16l20-5v28" stroke="#fff" stroke-width="4" fill="none" stroke-linejoin="round"/>
      <path d="M26 16v28" stroke="#fff" stroke-width="4"/>
      <ellipse cx="21" cy="45" rx="6.5" ry="5.2" fill="#fff"/><ellipse cx="41" cy="40" rx="6.5" ry="5.2" fill="#fff"/>`) },
    photos: { bg: '#fff', svg: () => {
      const c = ['#ff9f0a', '#ffd60a', '#32d74b', '#30b0c7', '#0a84ff', '#5e5ce6', '#bf5af2', '#ff375f'];
      let g = ''; c.forEach((col, i) => { g += `<ellipse cx="32" cy="20" rx="7" ry="12" fill="${col}" opacity=".85" transform="rotate(${i * 45} 32 32)"/>`; });
      return S(g);
    } },
    paint: { bg: 'linear-gradient(160deg,#fff4e0,#ffcf8a)', svg: () => S(`
      <path d="M32 10C18 10 9 20 9 31c0 10 8 15 14 13 4-1 4 4 8 6 12 4 24-6 24-19 0-12-10-21-23-21z" fill="#fff" stroke="#d7a45c" stroke-width="1.5"/>
      <circle cx="21" cy="25" r="4" fill="#ff3b30"/><circle cx="31" cy="19" r="4" fill="#ffcc00"/><circle cx="42" cy="22" r="4" fill="#34c759"/>
      <circle cx="46" cy="33" r="4" fill="#0a84ff"/><circle cx="40" cy="43" r="4" fill="#af52de"/>`) },
    photobooth: { bg: 'linear-gradient(160deg,#ff5f57,#b3001b)', svg: () => S(`
      <rect x="12" y="21" width="40" height="27" rx="5" fill="#2c2c2e"/><rect x="24" y="16" width="16" height="7" rx="2" fill="#2c2c2e"/>
      <circle cx="32" cy="34.5" r="9.5" fill="#48484a" stroke="#8e8e93" stroke-width="2"/><circle cx="32" cy="34.5" r="4.5" fill="#0a84ff"/>
      <circle cx="46" cy="26" r="2" fill="#ffd60a"/>`) },
    reminders: { bg: '#fff', svg: () => S(`
      <circle cx="17" cy="20" r="5" fill="#0a84ff"/><circle cx="17" cy="33" r="5" fill="#ff3b30"/><circle cx="17" cy="46" r="5" fill="#ff9f0a"/>
      <g stroke="#c7c7cc" stroke-width="2.5" stroke-linecap="round"><path d="M28 20h22M28 33h22M28 46h22"/></g>`) },
    settings: { bg: 'linear-gradient(160deg,#d1d1d6,#7c7c84)', svg: () => {
      let teeth = ''; for (let i = 0; i < 12; i++) teeth += `<rect x="29" y="7" width="6" height="10" rx="1.5" fill="#3a3a3c" transform="rotate(${i * 30} 32 32)"/>`;
      return S(`${teeth}<circle cx="32" cy="32" r="17" fill="#3a3a3c"/><circle cx="32" cy="32" r="12" fill="#aeaeb2"/><circle cx="32" cy="32" r="5" fill="#3a3a3c"/>`);
    } },
    activity: { bg: 'linear-gradient(160deg,#2c2c2e,#000)', svg: () => S(`
      <rect x="10" y="12" width="44" height="40" rx="4" fill="#111" stroke="#3a3a3c"/>
      <path d="M12 38h8l4-12 6 20 6-28 5 20h11" stroke="#32d74b" stroke-width="2.6" fill="none" stroke-linejoin="round"/>`) },
    galaxy: { bg: 'radial-gradient(circle at 50% 50%,#3b1d78,#090418 75%)', svg: () => S(`
      <g fill="none" stroke-linecap="round">
      <path d="M32 32c6-6 16-2 16 6s-10 14-20 10S14 30 22 20s26-8 30 4" stroke="#c38bff" stroke-width="3"/>
      <path d="M32 32c-6 6-16 2-16-6s10-14 20-10 14 18 6 28-26 8-30-4" stroke="#6ad7ff" stroke-width="2.4" opacity=".9"/></g>
      <circle cx="32" cy="32" r="4" fill="#fff"/>
      <circle cx="12" cy="14" r="1" fill="#fff"/><circle cx="52" cy="50" r="1.2" fill="#fff"/><circle cx="50" cy="12" r=".9" fill="#fff"/>`) },
    orbrunner: { bg: 'linear-gradient(180deg,#0b0130,#2a0a5e 60%,#ff2fa3)', svg: () => S(`
      <path d="M4 60 26 30h12l22 30z" fill="#140638" stroke="#ff4fd8" stroke-width="1.5"/>
      <path d="M32 30v30M20 45h24M14 53h36" stroke="#ff4fd8" stroke-width="1" opacity=".7"/>
      <circle cx="32" cy="22" r="9" fill="#5cf2ff"/><circle cx="29" cy="19" r="3" fill="#fff" opacity=".8"/>`) },
    studio: { bg: 'linear-gradient(160deg,#30d158,#007a5a)', svg: () => S(`
      <path d="M32 9 52 20v24L32 55 12 44V20z" fill="#e9fff1"/>
      <path d="M32 9 52 20 32 31 12 20z" fill="#fff"/><path d="M32 31v24L12 44V20z" fill="#b6f0cb"/>
      <path d="M32 31 52 20v24L32 55z" fill="#7fdba1"/>`) },
    tictactoe: { bg: 'linear-gradient(160deg,#5e5ce6,#2d2a9e)', svg: () => S(`
      <g stroke="#fff" stroke-opacity=".5" stroke-width="2.5"><path d="M25 12v40M39 12v40M12 25h40M12 39h40"/></g>
      <path d="M14 14l8 8M22 14l-8 8M42 42l8 8M50 42l-8 8" stroke="#ff9f0a" stroke-width="3" stroke-linecap="round"/>
      <circle cx="32" cy="32" r="4.5" stroke="#64d2ff" stroke-width="3" fill="none"/><circle cx="46" cy="18" r="4.5" stroke="#64d2ff" stroke-width="3" fill="none"/>`) },
    about: { bg: 'linear-gradient(160deg,#7d5cff,#ff4fa0)', svg: () => S(`<text x="32" y="45" font-size="36" font-family="system-ui,sans-serif" font-weight="800" fill="#fff" text-anchor="middle">P</text>`) },
    trash: { bg: 'transparent', svg: (full) => S(`
      <path d="M16 18h32l-3 38a3 3 0 0 1-3 3H22a3 3 0 0 1-3-3z" fill="rgba(235,240,248,.9)" stroke="#9aa5b4"/>
      <g stroke="#9aa5b4" stroke-width="1.2">${[22, 27, 32, 37, 42].map((x) => `<path d="M${x} 22l${(x - 32) * 0.08} 33"/>`).join('')}</g>
      ${full ? '<path d="M20 18c2-6 7-8 10-5 3-5 9-4 11 0 3-2 7 0 7 5z" fill="#fff" stroke="#b8c0cc"/>' : ''}
      <rect x="13" y="14" width="38" height="5" rx="2.5" fill="#dfe5ee" stroke="#9aa5b4"/>`) },
    youtube: { bg: 'linear-gradient(160deg,#ff3b30,#c4001d)', svg: () => S(`<rect x="10" y="17" width="44" height="30" rx="9" fill="#fff"/><path d="M28 24v16l13-8z" fill="#e00"/>`) },
    maps: { bg: 'linear-gradient(160deg,#9be15d,#00b09b)', svg: () => S(`
      <path d="M8 20 24 14l16 6 16-6v30l-16 6-16-6-16 6z" fill="#e8f7e1"/><path d="M24 14v30M40 20v30" stroke="#a5c99a" stroke-width="1.5"/>
      <path d="M8 34 56 22" stroke="#ffd60a" stroke-width="3"/>
      <path d="M40 10a8 8 0 0 0-8 8c0 6 8 14 8 14s8-8 8-14a8 8 0 0 0-8-8z" fill="#ff3b30"/><circle cx="40" cy="18" r="3" fill="#fff"/>`) },
    gmail: { bg: '#fff', svg: () => S(`<rect x="10" y="16" width="44" height="32" rx="4" fill="#f2f2f2"/><path d="M10 20l22 16 22-16" stroke="#ea4335" stroke-width="5" fill="none" stroke-linejoin="round"/><path d="M10 20v28M54 20v28" stroke="#4285f4" stroke-width="5"/>`) },
    docs: { bg: '#fff', svg: () => S(`<path d="M18 8h20l10 10v38H18z" fill="#4285f4"/><path d="M38 8v10h10z" fill="#a1c2fa"/><g stroke="#fff" stroke-width="2.6"><path d="M24 30h18M24 37h18M24 44h12"/></g>`) },
    sheets: { bg: '#fff', svg: () => S(`<path d="M18 8h20l10 10v38H18z" fill="#0f9d58"/><path d="M38 8v10h10z" fill="#87ceac"/><rect x="23" y="28" width="20" height="18" fill="none" stroke="#fff" stroke-width="2.4"/><path d="M23 37h20M33 28v18" stroke="#fff" stroke-width="2.4"/>`) },
    slides: { bg: '#fff', svg: () => S(`<path d="M18 8h20l10 10v38H18z" fill="#f4b400"/><path d="M38 8v10h10z" fill="#fadb7f"/><rect x="23" y="29" width="20" height="14" rx="1.5" fill="none" stroke="#fff" stroke-width="2.6"/>`) },
    drive: { bg: 'linear-gradient(160deg,#5ac8fa,#007aff)', svg: () => S(`<path d="M20 44a10 10 0 0 1-1-20 14 14 0 0 1 27-3 11 11 0 0 1 0 23z" fill="#fff"/><path d="M32 26v12M26 32l6-6 6 6" stroke="#007aff" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`) },
    classroom: { bg: '#fff', svg: () => S(`<rect x="8" y="14" width="48" height="34" rx="3" fill="#1e8e3e"/><rect x="12" y="18" width="40" height="26" fill="#34a853"/><circle cx="32" cy="27" r="4" fill="#fff"/><path d="M24 40c1-5 5-7 8-7s7 2 8 7z" fill="#fff"/><rect x="36" y="48" width="14" height="4" fill="#fbbc04"/>`) },
    meet: { bg: '#fff', svg: () => S(`<rect x="8" y="18" width="34" height="28" rx="4" fill="#00897b"/><path d="M42 28l14-9v26l-14-9z" fill="#00ac47"/><rect x="8" y="18" width="12" height="28" fill="#4285f4" opacity=".9"/>`) },
    gcal: { bg: '#fff', svg: () => S(`<rect x="12" y="12" width="40" height="40" rx="4" fill="#fff" stroke="#4285f4" stroke-width="4"/><rect x="12" y="12" width="40" height="10" fill="#4285f4"/><text x="32" y="46" font-size="20" font-family="system-ui,sans-serif" font-weight="700" fill="#4285f4" text-anchor="middle">31</text>`) },
    search: { bg: '#fff', svg: () => S(`<circle cx="28" cy="28" r="13" fill="none" stroke="#4285f4" stroke-width="6"/><path d="M38 38l12 12" stroke="#ea4335" stroke-width="7" stroke-linecap="round"/>`) },
    translate: { bg: 'linear-gradient(160deg,#4285f4,#1a5fd1)', svg: () => S(`<text x="22" y="36" font-size="22" font-family="system-ui,sans-serif" font-weight="700" fill="#fff" text-anchor="middle">A</text><text x="42" y="52" font-size="20" font-family="system-ui,sans-serif" fill="#fff" text-anchor="middle">文</text>`) },
    gphotos: { bg: '#fff', svg: () => S(`<path d="M32 32V12a10 10 0 0 1 0 20z" fill="#ea4335"/><path d="M32 32h20a10 10 0 0 1-20 0z" fill="#4285f4"/><path d="M32 32v20a10 10 0 0 1 0-20z" fill="#34a853"/><path d="M32 32H12a10 10 0 0 1 20 0z" fill="#fbbc04"/>`) },
    forms: { bg: '#fff', svg: () => S(`<path d="M18 8h20l10 10v38H18z" fill="#7248b9"/><g fill="#fff"><circle cx="25" cy="30" r="2"/><circle cx="25" cy="38" r="2"/><circle cx="25" cy="46" r="2"/></g><g stroke="#fff" stroke-width="2.4"><path d="M30 30h12M30 38h12M30 46h12"/></g>`) },
    keep: { bg: '#fff', svg: () => S(`<path d="M16 8h24l10 10v38H16z" fill="#fbbc04"/><circle cx="33" cy="30" r="7" fill="#fff"/><rect x="29" y="38" width="8" height="6" fill="#fff"/>`) },
    chat: { bg: '#fff', svg: () => S(`<path d="M10 14h44v28H26l-10 8v-8h-6z" fill="#00ac47"/><g fill="#fff"><circle cx="22" cy="28" r="3"/><circle cx="32" cy="28" r="3"/><circle cx="42" cy="28" r="3"/></g>`) },
    folder: { bg: 'transparent', svg: () => S(`
      <path d="M6 16a4 4 0 0 1 4-4h14l5 5h25a4 4 0 0 1 4 4v29a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4z" fill="#3d9bf5"/>
      <path d="M6 23a4 4 0 0 1 4-4h44a4 4 0 0 1 4 4v27a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4z" fill="#6cb8ff"/>`) },
    file: { bg: 'transparent', svg: (ext) => S(`
      <path d="M14 6h26l12 12v38a3 3 0 0 1-3 3H14a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3z" fill="#fff" stroke="#c8ccd2"/>
      <path d="M40 6v12h12" fill="#eef0f3" stroke="#c8ccd2"/>
      <g stroke="#c5cad1" stroke-width="2"><path d="M18 26h26M18 32h26M18 38h20"/></g>
      <text x="32" y="52" font-size="8" font-family="system-ui,sans-serif" font-weight="700" fill="#8e96a3" text-anchor="middle">${(ext || 'TXT').toUpperCase().slice(0, 4)}</text>`) },
    imagefile: { bg: 'transparent', svg: () => S(`
      <rect x="8" y="12" width="48" height="40" rx="4" fill="#fff" stroke="#c8ccd2"/>
      <rect x="12" y="16" width="40" height="32" fill="#9fd6ff"/><circle cx="22" cy="25" r="4" fill="#ffd60a"/>
      <path d="M12 48l14-16 10 10 6-6 10 12z" fill="#34c759"/>`) },
    audiofile: { bg: 'transparent', svg: () => S(`<path d="M14 6h26l12 12v38a3 3 0 0 1-3 3H14a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3z" fill="#fff" stroke="#c8ccd2"/><path d="M28 24l12-3v18" stroke="#fa233b" stroke-width="3" fill="none"/><path d="M28 24v18" stroke="#fa233b" stroke-width="3"/><circle cx="25" cy="43" r="4" fill="#fa233b"/><circle cx="37" cy="40" r="4" fill="#fa233b"/>`) },
    linkfile: { bg: 'transparent', svg: () => S(`<path d="M14 6h26l12 12v38a3 3 0 0 1-3 3H14a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3z" fill="#fff" stroke="#c8ccd2"/><circle cx="32" cy="35" r="12" fill="#0a84ff"/><path d="M20 35h24M32 23c-6 6-6 18 0 24M32 23c6 6 6 18 0 24" stroke="#fff" stroke-width="1.5" fill="none"/>`) },
    appstore: { bg: 'linear-gradient(160deg,#36b5ff,#1569ff)', svg: () => S(`<g stroke="#fff" stroke-width="4.5" stroke-linecap="round" fill="none"><path d="M26 15l16 28M38 15L22 43M14 43h36M44 49l3 5"/></g>`) },
    code: { bg: 'linear-gradient(160deg,#1e1e2e,#2d2b55)', svg: () => S(`<path d="M24 20l-12 12 12 12M40 20l12 12-12 12" stroke="#7aa2ff" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M35 14l-6 36" stroke="#ff7ad9" stroke-width="4.5" stroke-linecap="round"/>`) },
    messages: { bg: 'linear-gradient(160deg,#5df777,#0bbf3a)', svg: () => S(`<path d="M32 13c-12 0-21 7.5-21 17 0 5.5 3 10.3 7.8 13.4L17 51l9-4.3c1.9.4 3.9.7 6 .7 12 0 21-7.6 21-17S44 13 32 13z" fill="#fff"/>`) },
    piano: { bg: 'linear-gradient(160deg,#2c2c2e,#000)', svg: () => { let g = '<rect x="10" y="14" width="44" height="36" rx="3" fill="#fff"/>'; for (let i = 1; i < 7; i++) g += `<path d="M${10 + i * 6.3} 14v36" stroke="#bbb" stroke-width="1"/>`; [1, 2, 4, 5, 6].forEach((i) => { g += `<rect x="${10 + i * 6.3 - 2.2}" y="14" width="4.4" height="21" fill="#111"/>`; }); return S(g); } },
    flashcards: { bg: 'linear-gradient(160deg,#ffb340,#ff6a00)', svg: () => S(`<rect x="16" y="12" width="34" height="24" rx="4" fill="#fff" opacity=".55" transform="rotate(-8 33 24)"/><rect x="14" y="22" width="36" height="26" rx="4" fill="#fff"/><path d="M22 31h20M22 38h13" stroke="#ff8a00" stroke-width="3" stroke-linecap="round"/>`) },
    timeline: { bg: 'linear-gradient(160deg,#5e5ce6,#1c1a4a)', svg: () => S(`<path d="M20 12v40" stroke="#c9c8ff" stroke-width="2" stroke-linecap="round"/><circle cx="20" cy="18" r="3.5" fill="#fff"/><circle cx="20" cy="32" r="3.5" fill="#64d2ff"/><circle cx="20" cy="46" r="3.5" fill="#ff375f"/><rect x="27" y="13" width="26" height="10" rx="5" fill="#fff" opacity=".9"/><rect x="27" y="27" width="20" height="10" rx="5" fill="#64d2ff"/><rect x="27" y="41" width="24" height="10" rx="5" fill="#ff375f"/>`) },
    voicememos: { bg: 'linear-gradient(160deg,#2c2c2e,#000)', svg: () => { let g = ''; [8, 16, 26, 14, 30, 20, 10, 24, 12, 6].forEach((h2, i) => { g += `<rect x="${11 + i * 4.4}" y="${32 - h2 / 2}" width="2.6" height="${h2}" rx="1.3" fill="#ff453a"/>`; }); return S(g); } },
    stickies: { bg: 'linear-gradient(160deg,#fff27a,#ffd60a)', svg: () => S(`<path d="M14 12h36v28L38 52H14z" fill="#fffbe0"/><path d="M50 40H38v12z" fill="#e6c200"/><path d="M20 22h24M20 29h24M20 36h14" stroke="#c9a800" stroke-width="2.5" stroke-linecap="round"/>`) },
    typing: { bg: 'linear-gradient(160deg,#64d2ff,#0a84ff)', svg: () => { let g = '<rect x="8" y="20" width="48" height="26" rx="5" fill="#fff"/>'; for (let r = 0; r < 2; r++) for (let c = 0; c < 6; c++) g += `<rect x="${12 + c * 7}" y="${24 + r * 7}" width="5" height="5" rx="1" fill="#0a84ff" opacity=".7"/>`; return S(g + '<rect x="18" y="38" width="28" height="4" rx="1" fill="#0a84ff"/>'); } },
    dictionary: { bg: 'linear-gradient(160deg,#8e2de2,#4a00e0)', svg: () => S(`<path d="M16 12h28a4 4 0 0 1 4 4v36H20a4 4 0 0 1-4-4z" fill="#fff"/><path d="M16 48a4 4 0 0 1 4-4h28" stroke="#c9b6ff" stroke-width="2" fill="none"/><text x="32" y="36" font-size="18" font-family="Georgia,serif" font-weight="700" fill="#6a1fd0" text-anchor="middle">Aa</text>`) },
    contacts: { bg: 'linear-gradient(160deg,#c7c7cc,#8e8e93)', svg: () => S(`<rect x="12" y="10" width="40" height="44" rx="5" fill="#f2f2f7"/><circle cx="32" cy="27" r="8" fill="#8e8e93"/><path d="M18 48c2-9 8-12 14-12s12 3 14 12z" fill="#8e8e93"/><rect x="9" y="18" width="5" height="6" rx="1.5" fill="#636366"/><rect x="9" y="30" width="5" height="6" rx="1.5" fill="#636366"/>`) },
    freeform: { bg: '#fff', svg: () => S(`<path d="M12 44c8-20 16 6 24-10s12-14 16-8" stroke="#0a84ff" stroke-width="4" fill="none" stroke-linecap="round"/><rect x="34" y="34" width="18" height="16" rx="3" fill="#ffd60a"/><circle cx="20" cy="20" r="7" fill="#ff375f"/>`) },
    preview: { bg: 'linear-gradient(160deg,#f5f5f7,#d1d1d6)', svg: () => S(`<rect x="10" y="16" width="34" height="38" rx="3" fill="#fff" stroke="#c7c7cc"/><rect x="14" y="20" width="26" height="18" fill="#64d2ff"/><path d="M14 38l8-8 6 6 4-4 8 6z" fill="#34c759"/><circle cx="44" cy="22" r="10" fill="none" stroke="#3a3a3c" stroke-width="4"/><path d="M51 29l6 6" stroke="#3a3a3c" stroke-width="5" stroke-linecap="round"/>`) },
    chess: { bg: 'linear-gradient(160deg,#a67c52,#5d3a1a)', svg: () => S(`<g fill="#fff"><path d="M26 50h18l-2-6H28z"/><path d="M29 44c0-8-6-10-6-18 0-6 5-10 11-10 7 0 10 6 9 10l-5 2 2 4-4 2c1 4 3 6 3 10z"/></g><rect x="22" y="50" width="26" height="4" rx="2" fill="#fff"/>`) },
    slither: { bg: 'linear-gradient(160deg,#16213e,#0b1020)', svg: () => S(`<path d="M14 46c10 8 22 6 24-4s-14-8-8-18 18-8 20-6" stroke="#80ed99" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M14 46c10 8 22 6 24-4s-14-8-8-18 18-8 20-6" stroke="#e2ffe8" stroke-width="3" fill="none" stroke-linecap="round" stroke-dasharray="1 9"/><circle cx="50" cy="23" r="4.6" fill="#fff"/><circle cx="51.4" cy="22.4" r="2.1" fill="#111"/><circle cx="14" cy="14" r="2.2" fill="#ffd166"/><circle cx="50" cy="52" r="2.6" fill="#ff4d6d"/><circle cx="22" cy="24" r="2" fill="#4cc9f0"/>`) },
    screenshot: { bg: 'linear-gradient(160deg,#636366,#2c2c2e)', svg: () => S(`<path d="M14 24v-8h8M42 16h8v8M50 40v8h-8M22 48h-8v-8" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="32" cy="32" r="8" fill="#ff453a"/>`) },
    grapher: { bg: 'linear-gradient(160deg,#0b3d91,#1e88e5)', svg: () => S(`<path d="M10 54h46M14 58V8" stroke="#bfe0ff" stroke-width="2"/><path d="M14 50c8-2 10-30 18-30s10 26 18 18 6-14 6-14" stroke="#ffd60a" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M14 40c10 0 20-6 40-26" stroke="#ff6b9d" stroke-width="3" fill="none" stroke-linecap="round"/>`) },
    focus: { bg: 'linear-gradient(160deg,#5e5ce6,#bf5af2)', svg: () => S(`<circle cx="32" cy="34" r="19" fill="none" stroke="rgba(255,255,255,.3)" stroke-width="5"/><path d="M32 15a19 19 0 1 1-17 27" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/><path d="M32 24v10l6 4" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none"/>`) },
    journal: { bg: 'linear-gradient(160deg,#a06cd5,#6247aa)', svg: () => S(`<rect x="15" y="10" width="34" height="44" rx="4" fill="#fff"/><rect x="15" y="10" width="7" height="44" fill="#e0d4f7"/><path d="M27 22h16M27 29h16M27 36h10" stroke="#a06cd5" stroke-width="2.5" stroke-linecap="round"/><path d="M40 44l3-3 3 3-3 3z" fill="#ff6b9d"/>`) },
    sudoku: { bg: '#fff', svg: () => { let g = '<rect x="10" y="10" width="44" height="44" rx="4" fill="#f2f2f7" stroke="#3a3a3c" stroke-width="2"/>'; [24.7, 39.3].forEach((v) => { g += `<path d="M${v} 10v44M10 ${v}h44" stroke="#3a3a3c" stroke-width="2"/>`; }); [[17, 21, '5'], [32, 21, '3'], [47, 36, '7'], [17, 50, '9'], [32, 50, '1']].forEach(([x, y, n]) => { g += `<text x="${x}" y="${y}" font-size="10" font-weight="700" font-family="system-ui" fill="${n === '7' ? '#0a84ff' : '#1c1c1e'}" text-anchor="middle">${n}</text>`; }); return S(g); } },
    news: { bg: 'linear-gradient(160deg,#ff5f6d,#e0193f)', svg: () => S(`<rect x="12" y="14" width="40" height="36" rx="5" fill="#fff"/><rect x="17" y="20" width="16" height="12" rx="2" fill="#ff8a95"/><path d="M37 21h10M37 26h10M37 31h10M17 37h30M17 42h30" stroke="#e0193f" stroke-width="2.6" stroke-linecap="round"/>`) },
    books: { bg: 'linear-gradient(160deg,#ffb340,#ff7a00)', svg: () => S(`<path d="M32 18c-6-4-13-4-19-2v30c6-2 13-2 19 2 6-4 13-4 19-2V16c-6-2-13-2-19 2z" fill="#fff"/><path d="M32 18v30" stroke="#ff9500" stroke-width="2.5"/>`) },
    radio: { bg: 'linear-gradient(160deg,#ff2d55,#b40d6e)', svg: () => S(`<circle cx="32" cy="32" r="5" fill="#fff"/><path d="M23 23a13 13 0 0 0 0 18M41 23a13 13 0 0 1 0 18M17 17a21 21 0 0 0 0 30M47 17a21 21 0 0 1 0 30" stroke="#fff" stroke-width="3.2" fill="none" stroke-linecap="round"/>`) },
    videos: { bg: 'linear-gradient(160deg,#2c2c2e,#000)', svg: () => S(`<rect x="11" y="17" width="42" height="30" rx="6" fill="none" stroke="#fff" stroke-width="3"/><path d="M28 25v14l12-7z" fill="#fff"/>`) },
    solitaire: { bg: 'linear-gradient(160deg,#30b45a,#0b6b33)', svg: () => S(`<rect x="14" y="14" width="24" height="34" rx="4" fill="#fff" transform="rotate(-10 26 31)"/><rect x="26" y="16" width="24" height="34" rx="4" fill="#fff" stroke="#0b6b33" stroke-width="1.5" transform="rotate(8 38 33)"/><text x="33" y="39" font-size="16" fill="#e0193f" font-family="system-ui" transform="rotate(8 38 33)">♥</text>`) },
    passwords: { bg: 'linear-gradient(160deg,#5ac8fa,#007aff)', svg: () => S(`<circle cx="25" cy="38" r="11" fill="none" stroke="#fff" stroke-width="5"/><path d="M33 30 50 13M44 19l6 6M39 24l5 5" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none"/>`) },
  };

  /* generic letter-tile icon */
  function letterIcon(letter, bg) {
    return { bg: bg || 'linear-gradient(160deg,#8e8e93,#48484a)', svg: () => S(`<text x="32" y="43" font-size="28" font-family="system-ui,sans-serif" font-weight="700" fill="#fff" text-anchor="middle">${letter}</text>`) };
  }

  /* The glyph of every icon goes in a <g class="pi-g">, so css/glass.css can raise and light it where icons are shown large
     (Dock, Launchpad, home screen, desktop, app switcher) with the filter below: its shapes are embossed and lit from the
     upper left (a specular highlight on their edges), and it floats above its tile on a soft shadow. Inside an icon's own SVG,
     the filter works in the icon's 64-unit drawing, so it looks the same at every size. One copy, made once. */
  function glossFilter() {
    if (document.getElementById('pi-gloss') || !document.body) return;
    const box = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    box.setAttribute('width', '0'); box.setAttribute('height', '0'); box.setAttribute('aria-hidden', 'true'); box.style.position = 'absolute';
    box.innerHTML = '<filter id="pi-gloss" x="-15%" y="-15%" width="130%" height="140%" color-interpolation-filters="sRGB">' +
      '<feGaussianBlur in="SourceAlpha" stdDeviation="1.1" result="soft"/>' +
      '<feSpecularLighting in="soft" surfaceScale="2" specularConstant=".5" specularExponent="24" lighting-color="#fff" result="spec"><feDistantLight azimuth="225" elevation="52"/></feSpecularLighting>' +
      '<feComposite in="spec" in2="SourceAlpha" operator="in" result="specIn"/>' +
      '<feComposite in="SourceGraphic" in2="specIn" operator="arithmetic" k2="1" k3=".3" result="lit"/>' +
      '<feOffset in="SourceAlpha" dy="1.6" result="drop"/><feGaussianBlur in="drop" stdDeviation="1.5" result="dropSoft"/>' +
      '<feFlood flood-color="#000" flood-opacity=".3"/><feComposite in2="dropSoft" operator="in" result="shadow"/>' +
      '<feMerge><feMergeNode in="shadow"/><feMergeNode in="lit"/></feMerge></filter>';
    document.body.appendChild(box);
  }
  const wrapGlyph = (svg) => svg.replace(/(<svg\b[^>]*>)([\s\S]*)(<\/svg>\s*)$/, '$1<g class="pi-g">$2</g>$3');


  /* ================= PatOS Objects (4.2 beta 8) =================
     PatOS's own apps are drawn as small physical objects, one per app, each composed for what the app does (docs/ICONS.md).
     One design system holds them together:
       - one key light, from the upper left: faces are lighter toward it, every object has a visible thickness below it (its
         edge), a fine chamfer that catches the light on its upper-left rim, and a soft shadow that falls down and to the right
       - a few real materials: enamel (colored), ceramic white, paper, brushed metal, gold, tinted glass (its colors mix where
         pieces overlap, like stacked filters), domed paint/glass spheres; details are printed (ink) or engraved, never glowing
       - gradients stay within one hue (a lighter and a deeper shade of the same color); no white cores, blooms or gloss
       - every app picks its tile: white (the object keeps its own colors), its own color (a white object on it, the drawing's
         details in the color), or a fixed tile (Pat, Passwords, Voice Memos, Screenshot keep theirs in every mode)
       - dark icons: the white tiles turn graphite and colored apps put their object, in their color, on graphite with a
         faint bounce of that color on the tile under it (the way colored objects light a dark table)
     Each icon is a picture (an <img>): drawn once per mode and reused, so the Dock's magnification never redraws filters. */
  const hex = (c) => { c = c.replace('#', ''); return [0, 2, 4].map((i) => parseInt(c.substr(i, 2), 16)); };
  const mix = (c, w, t) => { const a = hex(c), b = hex(w); return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const avgOf = (c) => { const x = hex(c); return (x[0] + x[1] + x[2]) / 3; };
  const circ = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
  const ell = (cx, cy, rx, ry) => `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0z`;
  const rr = (x, y, w, h, r) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}z`;
  const poly = (pts) => 'M' + pts.map((q) => q[0].toFixed(2) + ' ' + q[1].toFixed(2)).join('L') + 'z';
  const star = (cx, cy, R, r) => { const pts = []; for (let i = 0; i < 10; i++) { const a = Math.PI / 5 * i - Math.PI / 2, m = i % 2 ? r : R; pts.push([cx + m * Math.cos(a), cy + m * Math.sin(a)]); } return poly(pts); };
  function gear(cx, cy, n, ro, ri, hole) {
    let d = ''; const st = Math.PI * 2 / n;
    for (let i = 0; i < n; i++) {
      const a = i * st, pts = [[a - st * .22, ro], [a + st * .22, ro], [a + st * .32, ri], [a + st * .68, ri]];
      pts.forEach(([t, r], j) => { d += (i === 0 && j === 0 ? 'M' : 'L') + (cx + r * Math.sin(t)).toFixed(2) + ' ' + (cy - r * Math.cos(t)).toFixed(2); });
    }
    return d + 'Z' + circ(cx, cy, hole);
  }
  // the near-black tile (dark icons): lit from above, no drawn edge
  const DARK_TILE = 'linear-gradient(165deg, #262629 0%, #141416 50%, #080809 100%)';
  const tileOf = (c) => `linear-gradient(165deg, ${mix(c, '#ffffff', .12)} 0%, ${c} 52%, ${mix(c, '#000000', .14)} 100%)`;
  const WHITE = '#fbfbfc';
  const SHADOW = { dark: .5, color: .3, light: .2 };

  /* the painter: env.surface is what the object sits on ('dark' graphite, a 'color' tile, or a 'light' white tile); env.hero
     is true when a colored app's object takes the app's color (dark icons). on = the object's color, ink = its details. */
  function painter(id, env) {
    const P = 'gi-' + id.replace(/[^a-z0-9]/gi, '') + '-', S = env.surface, so = SHADOW[S];
    let defs = '', sh = '', bo = '', k = 0, inG = 0;
    const lin = (stops, x2 = '.85', y2 = '1', x1 = '.15', y1 = '0') => { const i = P + (k++); defs += `<linearGradient id="${i}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a != null ? ` stop-opacity="${a}"` : ''}/>`).join('')}</linearGradient>`; return `url(#${i})`; };
    const sideOf = (c) => mix(c, '#000000', avgOf(c) > 200 ? .22 : .36);
    const shade = (d, fr, z, amt) => { sh += inG ? `<path d="${d}"${fr} fill="#000" opacity="${(so * amt).toFixed(2)}"/>` : `<path d="${d}"${fr} fill="#000" opacity="${(so * amt).toFixed(2)}" transform="translate(${(z * .45 + .5).toFixed(2)} ${(z + 1.2).toFixed(2)})"/>`; };
    // a solid object: its edge (thickness z), its face (lighter toward the light), a chamfer on the lit rim, its shadow
    function slab(d, col, o = {}) {
      const z = o.z != null ? o.z : 1.6, fr = o.evenodd ? ' fill-rule="evenodd"' : '';
      const face = o.face || lin([[0, mix(col, '#ffffff', avgOf(col) > 225 ? 0 : .14)], [.55, col], [1, mix(col, '#000000', avgOf(col) > 225 ? .07 : .12)]]);
      if (o.shadow !== 0) shade(d, fr, z, o.shadow || 1);
      let s = z ? `<path d="${d}"${fr} fill="${o.side || sideOf(col)}" transform="translate(0 ${z})"/>` : '';
      s += `<path d="${d}"${fr} fill="${face}"/>`;
      if (o.bevel !== 0) s += `<path d="${d}"${fr} fill="none" stroke="${lin([[0, '#fff', o.bevel || (avgOf(col) > 200 ? .9 : avgOf(col) < 80 ? (S === 'dark' ? .62 : .42) : .38)], [.42, '#fff', 0]], '.7', '1', '0')}" stroke-width=".7" stroke-linejoin="round"/>`;
      return s;
    }
    const metalFace = () => lin([[0, '#f1f3f6'], [.36, '#b3b9c2'], [.6, '#e2e5ea'], [1, '#858c96']], '1', '.65', '0');
    const goldFace = () => lin([[0, '#ffe9a8'], [.38, '#e0ad45'], [.62, '#f7d47c'], [1, '#a9761f']], '1', '.65', '0');
    const metal = (d, o = {}) => slab(d, '#aab0b9', Object.assign({ face: metalFace(), side: '#5d646e', bevel: .6 }, o));
    const gold = (d, o = {}) => slab(d, '#e0ad45', Object.assign({ face: goldFace(), side: '#8a5f17', bevel: .6 }, o));
    const paper = (d, o = {}) => slab(d, '#f5f4f0', Object.assign({ z: .9, side: '#cbc8bf', face: lin([[0, '#ffffff'], [.6, '#f6f5f1'], [1, '#e9e7e1']]) }, o));
    // tinted glass: no thickness, its colors mix where pieces overlap (multiplied on light tiles, added on dark ones)
    function tint(d, col, o = {}) {
      if (o.shadow !== 0) shade(d, '', .4, .45);
      const blend = S === 'dark' ? 'screen' : S === 'light' ? 'multiply' : 'normal';
      return `<path d="${d}" fill="${lin([[0, mix(col, '#ffffff', .2)], [1, mix(col, '#000000', .06)]])}" opacity="${o.a || (S === 'dark' ? .82 : .86)}" style="mix-blend-mode:${blend}"/>`;
    }
    // a domed sphere (paint, a ball, a lens): lit at its upper left, darker toward its far side
    function sphere(cx, cy, r, col, o = {}) {
      const i = P + (k++);
      defs += `<radialGradient id="${i}" cx=".36" cy=".32" r=".75"><stop offset="0" stop-color="${mix(col, '#ffffff', .32)}"/><stop offset=".55" stop-color="${col}"/><stop offset="1" stop-color="${mix(col, '#000000', .3)}"/></radialGradient>`;
      if (o.shadow !== 0) shade(circ(cx, cy, r), '', r * .25, .9);
      return `<path d="${circ(cx, cy, r)}" fill="url(#${i})"/>`;
    }
    // printed lines (no shadow); lift: 1 gives them a little shadow (clock hands, a road on a map)
    const ink = (d, col, w, o = {}) => { if (o.lift) sh += `<path d="${d}" fill="none" stroke="#000" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" opacity="${(so * .8).toFixed(2)}" transform="translate(.6 1.1)"/>`; return `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${o.op ? ` opacity="${o.op}"` : ''}/>`; };
    const fill = (d, col, o = {}) => `<path d="${d}" fill="${col}"${o.evenodd ? ' fill-rule="evenodd"' : ''}${o.op ? ` opacity="${o.op}"` : ''}/>`;
    // a raised cord (a snake, a pencil line, braces): an edge under it, a face shaded across the whole icon, a shadow
    function rope(d, col, w, o = {}) {
      const z = o.z != null ? o.z : 1.1, face = lin([[0, mix(col, '#ffffff', .16)], [1, mix(col, '#000000', .14)]], '64', '64', '0', '0');
      const gi = defs.lastIndexOf('<linearGradient'); defs = defs.slice(0, gi) + defs.slice(gi).replace('<linearGradient ', '<linearGradient gradientUnits="userSpaceOnUse" ');
      const cap = ' stroke-linecap="round" stroke-linejoin="round" fill="none"';
      sh += `<path d="${d}"${cap} stroke="#000" stroke-width="${w}" opacity="${(so * .9).toFixed(2)}" transform="translate(${(z * .45 + .5).toFixed(2)} ${(z + 1).toFixed(2)})"/>`;
      return `<path d="${d}"${cap} stroke="${sideOf(col)}" stroke-width="${w}" transform="translate(0 ${z})"/><path d="${d}"${cap} stroke="${face}" stroke-width="${w}"/>`;
    }
    const groove = (d, w = 1.2, col = '#000') => `<path d="${d}" fill="none" stroke="#fff" stroke-width="${w}" stroke-linecap="round" opacity=".45" transform="translate(0 .6)"/><path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" opacity=".28"/>`;
    const text = (x, y, size, col, str, o = {}) => `<text x="${x}" y="${y}" font-size="${size}" font-family="${o.serif ? 'Georgia,\'Times New Roman\',serif' : 'system-ui,-apple-system,\'Segoe UI\',sans-serif'}" font-weight="${o.w || 700}" fill="${col}" text-anchor="middle"${o.ls ? ` letter-spacing="${o.ls}"` : ''}>${String(str).replace(/[<&"]/g, '')}</text>`;
    // a colored object on graphite lights the tile under it a little (dark icons only)
    const bounce = (col, cx, cy, rx, ry) => { if (S === 'dark') bo += `<path d="${ell(cx, cy, rx, ry)}" fill="${col}" opacity=".3"/>`; return ''; };
    // a turned group: its shadows turn with it but still fall down and to the right
    function g(t, fn) { const s0 = sh; sh = ''; inG++; const b = fn(); inG--; const inner = sh; sh = s0 + (inner ? `<g transform="translate(1.2 2.6) ${t}">${inner}</g>` : ''); return `<g transform="${t}">${b}</g>`; }
    const done = (body) => `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg"><defs>${defs}<filter id="${P}s" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.25"/></filter>${bo ? `<filter id="${P}b" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="5"/></filter>` : ''}</defs>${bo ? `<g filter="url(#${P}b)">${bo}</g>` : ''}<g filter="url(#${P}s)">${sh}</g>${body}</svg>`;
    const C = env.C || '#8e8e93';
    return { slab, metal, gold, paper, tint, sphere, ink, fill, rope, groove, text, bounce, g, done, lin, dark: S === 'dark', surface: S, C, hero: !!env.hero,
      on: env.hero ? C : WHITE, ink2: env.hero ? '#ffffff' : mix(C, '#000000', .06) };
  }
  /* an app icon: t is its tile ('w' white, a color, or { both: color } for a tile kept in every mode); fn(p, arg) draws it */
  const app = (t, fn, o = {}) => ({ bg: 'tile', t, tile: o.tile, svg: fn });
  const file = (fn) => ({ bg: 'transparent', t: 'file', svg: fn });
  const PAGE = 'M16 6h23l12 12v37a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4z', FOLD = 'M39 6v8a4 4 0 0 0 4 4h8z';
  const PAGE2 = 'M18 9h20l10 10v32a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4V13a4 4 0 0 1 4-4z', FOLD2 = 'M38 9v7a3 3 0 0 0 3 3h7z';
  // an office page (PatOS's own, not a lookalike of anyone's): white paper with the app's colored tab clipped to its top edge;
  // the content is printed in the app's color
  const officePage = (p, col) => p.paper(PAGE2, { z: 1.2 }) + p.slab(FOLD2, '#dedbd3', { z: 0, shadow: 0, bevel: 0 }) + p.slab(rr(19, 6.5, 10, 13, 2.2), col, { z: 1, shadow: .6 }) + p.bounce(col, 32, 46, 14, 7);
  const filePage = (p) => p.paper(PAGE, { z: 1 }) + p.slab(FOLD, '#dedbd3', { z: 0, shadow: 0, bevel: 0 });
  const PAL = { blue: '#2f7cf6', sky: '#3fa9f5', green: '#2fbf5b', mint: '#2ec4a6', teal: '#1fb5b0', yellow: '#f7c43b', orange: '#f5922a', red: '#ee4a3f', pink: '#ef4a72', purple: '#9b5cf0', indigo: '#5b5bdc', brown: '#a87b55' };
  const BUBBLE = 'M32 12C19.8 12 10 19.8 10 29.5c0 5.6 3.3 10.6 8.4 13.8-.4 3-2 5.7-4.4 7.7 4.4.4 8.6-1 11.6-3.7 2 .5 4.2.7 6.4.7 12.2 0 22-7.8 22-17.5S44.2 12 32 12z';
  const CLOUD = 'M21 49a10 10 0 0 1-1.2-19.9A13 13 0 0 1 44.6 26 11.5 11.5 0 0 1 44.5 49z';

  const GLASS = {
    // Finder: a friendly folder, its back panel behind a raised front with a face
    finder: app(PAL.blue, (p) => p.done(
      p.slab('M12 21a5 5 0 0 1 5-5h9.5l4.5 4.5H47a5 5 0 0 1 5 5V45a5 5 0 0 1-5 5H17a5 5 0 0 1-5-5z', p.hero ? mix(p.C, '#000000', .25) : '#cfdcf3', { z: 0, bevel: 0 }) +
      p.slab(rr(12, 25, 40, 26, 5), p.on, { z: 1.8 }) + p.bounce(p.C, 32, 46, 18, 7) +
      p.ink('M26.5 33v3.6M37.5 33v3.6', p.ink2, 2.6) + p.ink('M25 42q7 4.6 14 0', p.ink2, 2.3))),
    // Launchpad: nine enamel keys in a tidy grid, one color each
    launchpad: app('w', (p) => { let s = ''; ['#ee4a3f', '#f5922a', '#f7c43b', '#2fbf5b', '#2ec4a6', '#3fa9f5', '#2f7cf6', '#7a5cf0', '#e8457c'].forEach((c, i) => { s += p.slab(rr(12.5 + (i % 3) * 13.5, 12 + Math.floor(i / 3) * 13.5, 11.5, 11.5, 3.4), c, { z: 1.3 }); }); return p.done(s); }),
    // the browser: a magnifier, a ceramic ring around a tinted lens, on a brushed-metal handle
    browser: app(PAL.purple, (p) => p.done(
      p.metal('M37.4 40.6l3.4-3.4 11.8 11.8a2.4 2.4 0 0 1-3.4 3.4z', { z: 1.2 }) +
      p.tint(circ(28, 28, 10.5), p.hero ? mix(p.C, '#ffffff', .25) : '#e9dcff', { a: p.dark ? .6 : .55 }) +
      p.slab(circ(28, 28, 15) + circ(28, 28, 10.5), p.on, { evenodd: 1, z: 1.8 }) + p.bounce(p.C, 30, 40, 14, 6) +
      p.ink('M22 25.5a7 7 0 0 1 4.6-4.6', '#ffffff', 1.6, { op: .7 }))),
    messages: app(PAL.green, (p) => p.done(p.slab(BUBBLE, p.on, { z: 1.8 }) + p.bounce(p.C, 32, 44, 18, 7) +
      [23, 32, 41].map((x) => p.fill(circ(x, 30, 2.5), p.ink2)).join(''))),
    // Notes: a pad of paper under a blue binding, ruled in pale blue
    notes: app('w', (p) => p.done(p.paper(rr(14, 11, 36, 43, 5), { z: 1.2 }) +
      p.slab('M19 11h26a5 5 0 0 1 5 5v5H14v-5a5 5 0 0 1 5-5z', PAL.blue, { z: 0, shadow: 0 }) + p.groove('M14 21h36', .8) +
      [29, 35, 41, 47].map((y) => p.ink(`M19 ${y}h26`, '#bcd0ee', 1.2)).join(''))),
    // TextEdit: a sheet set at an angle with a real pencil across it (cedar tip, graphite, metal ferrule, eraser)
    textedit: app('w', (p) => {
      const R = (x, y) => { const a = -52 * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [40 + x * c - y * s, 28 + x * s + y * c]; };
      const pc = (pts) => poly(pts.map(([x, y]) => R(x, y)));
      return p.done(p.g('rotate(-6 30 33)', () => p.paper(rr(13, 11, 30, 42, 3.5), { z: 1 }) + [20, 26, 32, 38, 44].map((y, i) => p.ink(`M18 ${y}h${i === 4 ? 12 : 20}`, '#c3c8d0', 1.3)).join('')) +
        p.slab(pc([[-11, -3.2], [10, -3.2], [10, 3.2], [-11, 3.2]]), PAL.orange, { z: 1.2 }) + p.ink(poly([R(-11, 0), R(10, 0)]).replace('z', ''), mix(PAL.orange, '#000000', .2), .7, { op: .6 }) +
        p.slab(pc([[-11, -3.2], [-17.5, 0], [-11, 3.2]]), '#e8c79c', { z: 1.2, shadow: .6 }) + p.fill(pc([[-15.2, -1.1], [-17.5, 0], [-15.2, 1.1]]), '#3a3a3c') +
        p.metal(pc([[10, -3.2], [12.8, -3.2], [12.8, 3.2], [10, 3.2]]), { z: 1.2, shadow: 0 }) + p.slab(pc([[12.8, -3.2], [16.2, -3.2], [17, -2.4], [17, 2.4], [16.2, 3.2], [12.8, 3.2]]), '#f08a9b', { z: 1.2, shadow: 0 }));
    }),
    // Calculator: a graphite device, a display and enamel keys (the last column orange)
    calculator: app('w', (p) => { let s = p.slab(rr(15, 9, 34, 46, 6.5), '#3a3d44', { z: 1.8 }) + p.slab(rr(19, 13, 26, 9.5, 2.2), '#1f2422', { z: 0, shadow: 0, bevel: 0 }) + p.text(42.5, 20.6, 7, '#e9ece6', '128', { w: 500 }).replace('text-anchor="middle"', 'text-anchor="end"');
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) s += p.slab(rr(19 + c * 6.8, 26.5 + r * 6.9, 5.4, 5.4, 1.6), c === 3 ? PAL.orange : r === 0 ? '#a7abb3' : '#60656f', { z: .8, shadow: .35 });
      return p.done(s); }),
    // Terminal: a dark window with a green prompt
    terminal: app('w', (p) => p.done(p.slab(rr(10, 14, 44, 36, 6.5), '#23272b', { z: 1.8 }) + [16, 20, 24].map((x) => p.fill(circ(x, 19, 1.3), '#5c636b')).join('') + p.groove('M10 23h44', .7) +
      p.ink('M18 31l6 5-6 5', '#43d17a', 2.8) + p.ink('M28 42h12', '#43d17a', 2.8))),
    // Calendar: a paper page under a red header, today's weekday and date
    calendar: app('w', (p) => { const day = new Date().getDate(), wkd = new Date().toLocaleDateString(undefined, { weekday: 'short' }).toUpperCase().replace('.', '');
      return p.done(p.paper(rr(11, 10, 42, 44, 7.5), { z: 1.4 }) + p.slab('M18.5 10h27a7.5 7.5 0 0 1 7.5 7.5v6H11v-6a7.5 7.5 0 0 1 7.5-7.5z', PAL.red, { z: 0, shadow: 0 }) +
        p.text(32, 19.8, 7.2, '#ffffff', wkd, { w: 700, ls: .6 }) + p.text(32, 47, 23, '#1d1d1f', day, { w: 600 })); }),
    // Clock: a brushed-metal bezel, a ceramic face, printed ticks and hands showing the time
    clock: app('w', (p) => { const d = new Date(), h = (d.getHours() % 12 + d.getMinutes() / 60) * 30, m = d.getMinutes() * 6;
      let t = ''; for (let i = 0; i < 12; i++) t += `<path d="M32 15.5v${i % 3 ? 2.2 : 3.6}" stroke="#2c2c2e" stroke-opacity="${i % 3 ? .5 : .9}" stroke-width="${i % 3 ? 1 : 1.8}" stroke-linecap="round" transform="rotate(${i * 30} 32 32)"/>`;
      return p.done(p.metal(circ(32, 32, 22), { z: 1.8 }) + p.slab(circ(32, 32, 18.6), '#fbfbfa', { z: 0, shadow: 0, bevel: 0, face: p.lin([[0, '#f2f2f0'], [1, '#ffffff']]) }) + t +
        p.g(`rotate(${h} 32 32)`, () => p.ink('M32 33V22.5', '#1d1d1f', 2.8, { lift: 1 })) + p.g(`rotate(${m} 32 32)`, () => p.ink('M32 33V17', '#1d1d1f', 1.9, { lift: 1 })) + p.sphere(32, 32, 2, PAL.orange, { shadow: 0 })); }),
    // Weather: a domed sun behind a raised cloud
    weather: app('#3d8eff', (p) => p.done(p.sphere(24, 25, 10, '#f7c43b') + p.bounce('#f7c43b', 24, 28, 12, 9) + p.slab(CLOUD, '#f6f8fb', { z: 1.6 }))),
    music: app(PAL.pink, (p) => p.done(p.slab('M26 15l22-5.2v30a6.6 5.6 0 1 1-3.4-4.8V19l-15.2 3.6v22.5a6.6 5.6 0 1 1-3.4-4.8z', p.on, { z: 1.8 }) + p.bounce(p.C, 32, 48, 16, 6))),
    // Photos: an aperture of eight tinted-glass petals, turned like a pinwheel; their colors mix where they overlap
    photos: app('w', (p) => { let s = ''; ['#f5922a', '#f7c43b', '#8acb4a', '#2fbf8b', '#3fa9f5', '#5b6fe6', '#a35ce0', '#ef4a72'].forEach((c, i) => { s += p.g(`rotate(${i * 45} 32 32)`, () => p.tint(ell(35.2, 20.6, 6.4, 10.8), c)); }); return p.done(s); }),
    // Paint: a cream palette (thumb hole and all) with four domes of paint
    paint: app('w', (p) => p.done(p.slab('M32 11C19 11 10 20 10 31c0 10.5 8.5 19 19 19 4 0 5.2-3.2 3.2-6-2.2-3 0-6.4 4-6.4H42c6.6 0 12-4.4 12-11.2C54 17.4 44.6 11 32 11z' + circ(41, 39, 3.6), '#eccfa6', { evenodd: 1, z: 1.8 }) +
      p.sphere(20.5, 28, 3.8, PAL.red) + p.sphere(26.5, 19.5, 3.8, PAL.yellow) + p.sphere(37, 18, 3.8, PAL.green) + p.sphere(45.5, 25, 3.8, PAL.blue))),
    // Photo Booth: a camera body with a metal-ringed lens of deep glass and a flash
    photobooth: app(PAL.red, (p) => p.done(p.slab(rr(22, 15, 20, 8, 2.5), p.hero ? mix(p.C, '#000000', .12) : '#e9ebef', { z: 1, shadow: .5 }) + p.slab(rr(10, 20, 44, 30, 7), p.on, { z: 1.8 }) + p.bounce(p.C, 32, 46, 18, 7) +
      p.metal(circ(32, 35, 11), { z: 1 }) + p.slab(circ(32, 35, 8), '#1c2130', { z: 0, shadow: 0, bevel: 0 }) + p.sphere(32, 35, 4.6, '#2f6fd6', { shadow: 0 }) + p.ink('M28.6 31.8a4.6 4.6 0 0 1 3-1.6', '#fff', 1.1, { op: .7 }) +
      p.slab(rr(43, 24, 6, 3.6, 1.2), PAL.yellow, { z: 0, shadow: 0 }))),
    // Reminders: three enamel rings (the first checked) and their printed lines
    reminders: app('w', (p) => p.done([[20, PAL.blue], [32, PAL.red], [44, PAL.orange]].map(([y, c], i) => (i === 0 ? p.slab(circ(18, y, 4.6), c, { z: 1 }) + p.ink(`M15.8 ${y}l1.6 1.7 3-3.4`, '#fff', 1.4) : p.slab(circ(18, y, 4.6) + circ(18, y, 2.8), c, { evenodd: 1, z: 1 })) + p.ink(`M27 ${y}h21`, '#c4c7ce', 2.2)).join(''))),
    // Settings: a machined gear with a darker hub
    settings: app('w', (p) => p.done(p.metal(gear(32, 32, 10, 21.5, 16.8, 6.6), { evenodd: 1, z: 2 }) + p.slab(circ(32, 32, 10.5) + circ(32, 32, 6.6), '#737a85', { evenodd: 1, z: 0, shadow: 0, bevel: .3 }))),
    // Activity: a dark monitor with a grid and a green pulse
    activity: app('w', (p) => p.done(p.slab(rr(10, 14, 44, 36, 6.5), '#1e2622', { z: 1.8 }) + [24, 32, 40].map((y) => p.ink(`M14 ${y}h36`, '#2f3d36', .7)).join('') + [21, 32, 43].map((x) => p.ink(`M${x} 18v28`, '#2f3d36', .7)).join('') +
      p.ink('M14 33h8l4-10 6 19 5-13 3 4h10', '#43d17a', 2.4))),
    // Orb Runner: a ball rolling down a pink lane
    orbrunner: app('#4b38c9', (p) => p.done(p.slab('M25.5 34h13l14 20H11.5z', '#ef5d9c', { z: 1.2 }) + p.ink('M32 36v16M29 37.5l-4.6 15M35 37.5l4.6 15', '#b8336f', 1, { op: .6 }) +
      p.bounce('#38c8f0', 32, 30, 12, 6) + p.sphere(32, 24, 9, '#38bff0'))),
    // Studio: an isometric cube, three faces in three values of one light
    studio: app('#2f6bff', (p) => { const top = p.hero ? mix(p.C, '#ffffff', .4) : '#ffffff', left = p.hero ? p.C : '#dfe5f1', right = p.hero ? mix(p.C, '#000000', .32) : '#b8c3d7';
      p.slab('M32 11l18 10v22L32 53 14 43V21z', '#000', { z: 0, bevel: 0, face: 'none' });
      return p.done(p.slab('M14 21l18 10v22L14 43z', left, { z: 0, shadow: 0, bevel: 0 }) + p.slab('M50 21L32 31v22l18-10z', right, { z: 0, shadow: 0, bevel: 0 }) + p.slab('M32 11l18 10-18 10-18-10z', top, { z: 0, shadow: 0, bevel: .7 }) + p.bounce(p.C, 32, 50, 16, 5)); }),
    // Tic-tac-toe: an engraved board, red cords for X, blue rings for O
    tictactoe: app('w', (p) => p.done(p.groove('M25.5 12v40M38.5 12v40M12 25.5h40M12 38.5h40', 1.8, '#3a3d44') +
      p.rope('M15.5 15.5l7 7M22.5 15.5l-7 7M41.5 41.5l7 7M48.5 41.5l-7 7', PAL.red, 3) +
      p.slab(circ(45, 19, 4.4) + circ(45, 19, 2.4), PAL.blue, { evenodd: 1, z: 1.1 }) + p.slab(circ(19, 45, 4.4) + circ(19, 45, 2.4), PAL.blue, { evenodd: 1, z: 1.1 }))),
    about: app(PAL.blue, (p) => p.done(p.slab(circ(32, 32, 20), p.on, { z: 1.8 }) + p.bounce(p.C, 32, 46, 16, 6) + p.ink('M32 29.5v12', p.ink2, 4.2) + p.fill(circ(32, 22.5, 2.7), p.ink2))),
    // Trash: a brushed-metal bin with ribs, a lid and a handle
    trash: app('w', (p) => p.done(p.metal('M18 22h28l-2.6 27a5 5 0 0 1-5 4.5H25.6a5 5 0 0 1-5-4.5z', { z: 1.4 }) + p.groove('M26.5 28l1 19M32 28v19M37.5 28l-1 19', 1.3) +
      p.metal(rr(27, 12, 10, 4.6, 2.2), { z: .8, shadow: .4 }) + p.metal(rr(14, 15.5, 36, 5.5, 2.75), { z: 1.2 }))),
    // Maps: a folded map in three panels, a road, a red pin
    maps: app('w', (p) => { p.slab('M10 18l14-5 16 5 14-5v34l-14 5-16-5-14 5z', '#000', { z: 1, bevel: 0, face: 'none' });
      return p.done(p.slab('M10 18l14-5v34l-14 5z', '#56b874', { z: 0, shadow: 0, bevel: .3 }) + p.slab('M24 13l16 5v34l-16-5z', '#7ccf92', { z: 0, shadow: 0, bevel: .3 }) + p.slab('M40 18l14-5v34l-14 5z', '#56b874', { z: 0, shadow: 0, bevel: .3 }) +
        p.ink('M10 39c10-6 22 4 44-6', '#f7c43b', 2.6) + p.slab('M32 12a8.5 8.5 0 0 0-8.5 8.5c0 6.3 8.5 14.5 8.5 14.5s8.5-8.2 8.5-14.5A8.5 8.5 0 0 0 32 12z', PAL.red, { z: 1.4 }) + p.fill(circ(32, 20.5, 3), '#ffffff')); }),
    // Translate: two speech bubbles, an A and a French É
    translate: app(PAL.blue, (p) => { const b2 = p.hero ? WHITE : '#1d3d8a', t2 = p.hero ? p.C : '#ffffff';
      return p.done(p.slab('M12 13h22a5 5 0 0 1 5 5v12a5 5 0 0 1-5 5H22l-7 5v-5h-3a5 5 0 0 1-5-5V18a5 5 0 0 1 5-5z', p.on, { z: 1.6 }) + p.text(22.5, 29.5, 13, p.ink2, 'A') +
        p.slab('M30 29h22a5 5 0 0 1 5 5v11a5 5 0 0 1-5 5h-3v5l-7-5H30a5 5 0 0 1-5-5V34a5 5 0 0 1 5-5z', b2, { z: 1.6 }) + p.text(41, 45.5, 13, t2, 'É') + p.bounce(p.C, 32, 50, 18, 6)); }),
    // the App Store: a shopping bag with a printed star
    appstore: app(PAL.blue, (p) => p.done(p.rope('M24 23v-3a8 8 0 0 1 16 0v3', p.hero ? mix(p.C, '#ffffff', .35) : '#dbe4f3', 2.4, { z: .6 }) + p.slab('M14 23h36l-3 25a5 5 0 0 1-5 4.4H22a5 5 0 0 1-5-4.4z', p.on, { z: 1.8 }) + p.bounce(p.C, 32, 48, 16, 6) + p.fill(star(32, 37, 6.4, 2.8), p.ink2))),
    // Code: raised angle brackets and a slash
    code: app('#3f45b8', (p) => p.done(p.rope('M24 22l-9.5 10 9.5 10M40 22l9.5 10-9.5 10', p.hero ? mix(p.C, '#ffffff', .45) : WHITE, 3.8) + p.rope('M35.5 18l-7 28', '#62d0ff', 3.4) + p.bounce('#62d0ff', 32, 40, 10, 6))),
    // Piano: black lacquer, ivory keys and ebony sharps
    piano: app('w', (p) => { let s = p.slab(rr(9, 16, 46, 32, 5), '#1f1f22', { z: 1.8 }); for (let i = 0; i < 6; i++) s += p.slab(rr(12.2 + i * 6.65, 19, 6.05, 26, 1.4), '#f6f5f1', { z: .7, shadow: 0, bevel: .4 });
      [1, 2, 4, 5].forEach((i) => { s += p.slab(rr(12.2 + i * 6.65 - 2.2, 19, 3.8, 15, 1), '#141416', { z: .8, shadow: .7, bevel: .25 }); }); return p.done(s); }),
    // Flashcards: two cards fanned out, a star on the front one
    flashcards: app(PAL.purple, (p) => { const back = p.hero ? p.C : '#e3d6fb', front = p.hero ? PAL.orange : WHITE, mark = p.hero ? '#ffffff' : PAL.orange;
      return p.done(p.g('rotate(-10 32 32)', () => p.slab(rr(11, 16, 34, 24, 4), back, { z: 1.2 })) + p.g('rotate(6 32 32)', () => p.slab(rr(18, 24, 34, 24, 4), front, { z: 1.4 }) + p.fill(star(35, 36, 6, 2.6), mark)) + p.bounce(p.C, 32, 48, 18, 6)); }),
    // Timeline: a metal rail with three enamel events
    timeline: app('w', (p) => p.done(p.metal(rr(17.5, 9, 3, 46, 1.5), { z: .8 }) +
      [[12, 28, '#7a5cf0'], [26.5, 21, '#3fa9f5'], [41, 25, '#e8457c']].map(([y, w, c]) => p.slab(rr(26, y, w, 11, 5.5), c, { z: 1.3 }) + p.sphere(19, y + 5.5, 3.2, c)).join(''))),
    // Voice Memos: a waveform of red enamel bars on a dark tile (in every mode)
    voicememos: app({ both: '#232327' }, (p) => { let s = ''; [6, 12, 20, 28, 18, 24, 12, 8, 16, 6].forEach((hh, i) => { s += p.slab(rr(13 + i * 4 - 1.3, 32 - hh / 2, 2.6, hh, 1.3), PAL.pink, { z: .8, bevel: .3 }); }); return p.done(s + p.bounce(PAL.pink, 32, 40, 18, 6)); }),
    // Stickies: a yellow note over a pink one, its corner curled
    stickies: app('w', (p) => p.done(p.g('rotate(8 32 32)', () => p.slab(rr(19, 13, 32, 32, 2), '#f5a3c2', { z: .7 })) +
      p.slab('M12 14h34v24L36 48H12z', '#f7d24a', { z: .9 }) + p.slab('M36 48V38h10z', '#e2b026', { z: 0, shadow: 0, bevel: 0 }) + [22, 28, 34].map((y, i) => p.ink(`M17 ${y}h${i === 2 ? 14 : 24}`, '#c4951a', 1.2, { op: .55 })).join(''))),
    // Dictionary: a bound book (page edges showing), a serif Aa and a ribbon
    dictionary: app('#a7322c', (p) => { const cover = p.hero ? p.C : '#f4ede0', letter = p.hero ? '#e9c46a' : p.C;
      return p.done(p.paper(rr(17, 13, 32, 40, 3), { z: .8 }) + p.slab(rr(13, 10, 32, 40, 4), cover, { z: 1.4 }) + p.text(29, 37, 17, letter, 'Aa', { serif: 1, w: 700 }) +
        p.gold('M37 10h5v15l-2.5-2-2.5 2z', { z: 0, shadow: .4 }) + p.bounce(p.C, 30, 48, 16, 6)); }),
    contacts: app(PAL.brown, (p) => p.done(p.slab(circ(32, 24, 8.6), p.on, { z: 1.4 }) + p.slab('M15 51c1.5-9.5 8-14.5 17-14.5s15.5 5 17 14.5z', p.on, { z: 1.6 }) + p.bounce(p.C, 32, 50, 16, 5))),
    // Freeform: a yellow square, a blue disc, a pink stroke, sitting on the board
    freeform: app('w', (p) => p.done(p.slab(rr(11, 12, 20, 20, 4), PAL.yellow, { z: 1.4 }) + p.slab(circ(43, 22, 9), PAL.sky, { z: 1.4 }) + p.rope('M13 46c6-8 12 4 18-3s10-6 20 1', PAL.pink, 3.4))),
    // Preview: two printed photographs, one tilted behind the other
    preview: app('w', (p) => p.done(p.g('rotate(-8 32 32)', () => p.paper(rr(11, 14, 30, 36, 3), { z: .9 }) + p.fill(rr(14, 17, 24, 24, 1.5), '#a9c9ea')) +
      p.paper(rr(22, 17, 30, 35, 3), { z: 1.1 }) + p.fill(rr(25, 20, 24, 24, 1.5), '#86c0f2') + p.fill('M25 44l8-10 6 6 4-4 6 8z', '#3aa75a') + p.fill(circ(43, 26, 2.8), '#f7c43b'))),
    // Chess: an ivory pawn on its base (walnut tile)
    chess: app('#8a5a35', (p) => p.done(p.slab('M32 11a6.5 6.5 0 0 0-3.8 11.8C25.6 25 24.6 28.4 24.6 31h14.8c0-2.6-1-6-3.6-8.2A6.5 6.5 0 0 0 32 11zM23 47c0-6 3.6-11.4 5.8-14.6h6.4C37.4 35.6 41 41 41 47z', '#f4eee2', { z: 1.6 }) +
      p.slab(rr(18, 47, 28, 6, 2.5), '#e7dfcf', { z: 1.4 }))),
    // Slither: a lime snake coiling over its tile
    slither: app('#1f7a3d', (p) => p.done(p.rope('M14 47c8 0 8-10 16-10s8 10 16 0c4-5 2-14-6-16-6-1.5-10 3-14 1', '#8fdc5e', 5.2, { z: 1.4 }) + p.sphere(26, 22, 4.4, '#8fdc5e') + p.fill(circ(25, 21, 1.1), '#1d1d1f'))),
    // Circuit: a dark ribbon of track looping over a racing-red tile, its kerb in white, and Léo's yellow car on it
    circuit: app('#c8322b', (p) => p.done(p.rope('M16 44c-5-6-3-17 5-21l10-5c6-3 14-2 17 4 3 5 0 9-5 10-5 1-7 5-4 9 2 4 7 3 9 7 1 4-3 7-8 7H23c-3 0-5-1-7-3z', '#2a2c31', 6.4, { z: 1.4 }) +
      p.ink('M16 44c-5-6-3-17 5-21l10-5c6-3 14-2 17 4 3 5 0 9-5 10-5 1-7 5-4 9 2 4 7 3 9 7 1 4-3 7-8 7H23c-3 0-5-1-7-3z', '#f2f2f2', 1, { op: .75 }) +
      p.slab(rr(24, 51, 3, 6, .6), '#f2f2f2', { z: .6, shadow: 0 }) + p.sphere(43, 22, 3.8, '#ffd60a'))),
    // Screenshot: white viewfinder corners and a metal-ringed red button (graphite tile in every mode)
    screenshot: app({ both: '#3a3d44' }, (p) => p.done(p.rope('M15 24v-9h9M40 15h9v9M49 40v9h-9M24 49h-9v-9', WHITE, 3.2, { z: .8 }) + p.metal(circ(32, 32, 10)) + p.sphere(32, 32, 7, PAL.red, { shadow: 0 }))),
    // Grapher: graph paper, axes and two raised curves
    grapher: app('#1c3f8f', (p) => { let s = ''; for (let v = 12; v <= 52; v += 8) s += p.ink(`M${v} 10v44M10 ${v}h44`, '#ffffff', .6, { op: .14 });
      return p.done(s + p.ink('M10 36h44M28 10v44', '#ffffff', 1, { op: .45 }) + p.rope('M10 44c6 0 8-24 14-24s8 28 14 28 8-16 14-16', '#f7c43b', 2.8) + p.rope('M10 24c10 4 30 4 44 20', '#ff7aa8', 2.4)); }),
    // Focus: a crescent moon and two small stars
    focus: app(PAL.indigo, (p) => p.done(p.slab('M38 11a21 21 0 1 0 15 30A17 17 0 0 1 38 11z', p.on, { z: 1.8 }) + p.bounce(p.C, 30, 46, 16, 6) + p.fill(star(47, 18, 2.6, 1.1), p.on) + p.fill(star(51, 27, 1.8, .8), p.on))),
    // Journal: a notebook with a colored spine, ruled lines and a gold ribbon
    journal: app('#f06f5f', (p) => { const book = p.on, spine = p.hero ? mix(p.C, '#000000', .2) : p.C;
      return p.done(p.slab(rr(15, 9, 34, 46, 5), book, { z: 1.6 }) + p.slab('M20 9h4v46h-4a5 5 0 0 1-5-5V14a5 5 0 0 1 5-5z', spine, { z: 0, shadow: 0, bevel: .3 }) +
        [24, 30, 36].map((y, i) => p.ink(`M29 ${y}h${i === 2 ? 9 : 14}`, p.hero ? '#ffffff' : mix(p.C, '#ffffff', .35), 1.4, { op: p.hero ? .6 : 1 })).join('') + p.gold('M40 9h5v15l-2.5-2-2.5 2z', { z: 0, shadow: .4 }) + p.bounce(p.C, 32, 50, 16, 5)); }),
    // Sudoku: a paper board, a printed grid and a few numbers
    sudoku: app('w', (p) => p.done(p.paper(rr(11, 11, 42, 42, 5), { z: 1.2 }) + p.ink('M25 13v38M39 13v38M13 25h38M13 39h38', '#3a3d44', 1.4) +
      [[18, 22, '5', '#1d1d1f'], [32, 22, '3', PAL.blue], [46, 36, '7', '#1d1d1f'], [18, 50, '9', PAL.blue], [32, 36, '1', '#1d1d1f']].map(([x, y, n, c]) => p.text(x, y, 9, c, n, { w: 600 })).join(''))),
    // News: a folded newspaper, a headline picture and columns
    news: app(PAL.red, (p) => p.done(p.paper(rr(12, 13, 40, 38, 4), { z: 1.2 }) + p.fill(rr(17, 19, 14, 11, 1.5), PAL.red) + p.ink('M35 20h12M35 25h12M35 30h9M17 36h30M17 41h30M17 46h20', '#9aa0aa', 1.6))),
    // Books: an open book, two raised pages on a spine
    books: app(PAL.orange, (p) => p.done(p.slab('M32 18c-6-4-13-4-20-2v32c7-2 14-2 20 2z', p.on, { z: 1.4 }) + p.slab('M32 18c6-4 13-4 20-2v32c-7-2-14-2-20 2z', p.hero ? mix(p.C, '#000000', .08) : '#f1f1f3', { z: 1.4 }) + p.bounce(p.C, 32, 50, 18, 5) +
      p.ink('M32 18v32', p.hero ? mix(p.C, '#000000', .3) : '#cfd2d8', .8))),
    // Radio: a broadcast, a domed center and two pairs of raised arcs
    radio: app(PAL.pink, (p) => p.done(p.rope('M24 24a11 11 0 0 0 0 16M40 24a11 11 0 0 1 0 16M18 18a20 20 0 0 0 0 28M46 18a20 20 0 0 1 0 28', p.on, 3.2) + p.sphere(32, 32, 5.2, p.hero ? p.C : '#f4f4f6') + p.bounce(p.C, 32, 38, 14, 6))),
    // Videos: a dark screen with a white play button
    videos: app('w', (p) => p.done(p.slab(rr(9, 15, 46, 32, 6.5), '#22252c', { z: 1.8 }) + p.slab('M27.5 23.5v17a1.2 1.2 0 0 0 1.8 1l13.8-8.5a1.2 1.2 0 0 0 0-2L29.3 22.5a1.2 1.2 0 0 0-1.8 1z', WHITE, { z: .8 }))),
    // Solitaire: two playing cards on felt, a spade and a heart
    solitaire: app('#1f8a4c', (p) => p.done(p.g('rotate(-12 32 34)', () => p.paper(rr(12, 14, 24, 34, 3.5), { z: .9 }) + p.fill('M21 26c-2.6 3-6.2 5-6.2 8 0 2.4 3 3.4 5 1.6l-1 4.4h4.4l-1-4.4c2 1.8 5 .8 5-1.6 0-3-3.6-5-6.2-8z', '#1d1d1f')) +
      p.g('rotate(8 32 34)', () => p.paper(rr(27, 15, 24, 34, 3.5), { z: 1 }) + p.fill('M39 27.5c-2.4-3.4-7-1.6-6.2 1.8.5 2.4 3.6 4.4 6.2 7.2 2.6-2.8 5.7-4.8 6.2-7.2.8-3.4-3.8-5.2-6.2-1.8z', PAL.red)))),
    // Passwords: a gold key (its tile stays yellow in every mode)
    passwords: app({ both: '#f2b81f' }, (p) => p.done(p.gold(circ(24, 38, 11) + circ(24, 38, 5), { evenodd: 1, z: 1.8, face: p.lin([[0, '#fff6d8'], [.5, '#f6e2a6'], [1, '#d4b05a']]) }) + p.gold('M31.5 31.5l15-15 3.6 3.6-2.6 2.6 3 3-3 3-3-3-2.4 2.4-3 3z', { z: 1.6, face: p.lin([[0, '#fff6d8'], [.5, '#f6e2a6'], [1, '#d4b05a']]) }))),
    // Pat: a ceramic speech bubble with Pat's spark (Pat's violet tile in every mode)
    pat: app({ both: '#9a55f2' }, (p) => p.done(p.slab(BUBBLE, WHITE, { z: 1.8 }) + p.fill('M32 19.5l2.6 6.4 6.4 2.6-6.4 2.6L32 37.5l-2.6-6.4-6.4-2.6 6.4-2.6z', p.lin([[0, '#8a5cff'], [1, '#e04fa0']], '1', '1', '0', '0')))
      , { tile: 'linear-gradient(160deg, #8f62ff 0%, #a552ec 55%, #c94aa8 100%)' }),
    // PatDrop: a water drop with an arrow
    patdrop: app(PAL.teal, (p) => p.done(p.slab('M32 10c8 10 16 18 16 27a16 16 0 0 1-32 0c0-9 8-17 16-27z', p.on, { z: 1.8 }) + p.bounce(p.C, 32, 50, 14, 5) + p.ink('M32 28v14M26 37l6 6 6-6', p.ink2, 2.6))),
    // Shortcuts: two tinted-glass tiles turned on their corners, overlapping
    shortcuts: app('w', (p) => p.done(p.g('rotate(45 32 38)', () => p.tint(rr(21, 27, 22, 22, 6), '#5b5bdc')) + p.g('rotate(45 32 26)', () => p.tint(rr(21, 15, 22, 22, 6), '#ff5a8a')))),
    // Games: a controller, a printed cross and two domed buttons
    games: app(PAL.purple, (p) => p.done(p.slab('M20 20h24c7 0 11 6 12 14l1 6c.6 4.6-4.6 7.2-7.8 4L44 38H20l-5.2 6c-3.2 3.2-8.4.6-7.8-4l1-6C9 26 13 20 20 20z', p.on, { z: 1.8 }) + p.bounce(p.C, 32, 46, 18, 6) +
      p.ink('M20 26.5v9M15.5 31h9', p.ink2, 2.6) + p.sphere(42, 28, 2.6, PAL.green) + p.sphere(47.5, 33, 2.6, PAL.red))),
    // Scanner: a page with a cyan scan line passing over it (the one light that is the subject)
    scanner: app('w', (p) => p.done(p.paper(rr(15, 9, 34, 46, 4), { z: 1.2 }) + [18, 24, 30, 42, 48].map((y, i) => p.ink(`M20 ${y}h${i === 4 ? 14 : 24}`, '#c3c8d0', 1.3)).join('') +
      p.bounce('#22c8e8', 32, 36, 22, 4) + p.ink('M10 35h44', '#22c8e8', 2.4) + p.ink('M10 35h44', '#bff4ff', .8))),
    // PitCode Studio: raised braces around a gold bead
    pitstudio: app('#0e6a7e', (p) => p.done(p.rope('M25 15c-4 0-5.5 2-5.5 5.5v5c0 2.5-1.2 4.5-4.5 6.5 3.3 2 4.5 4 4.5 6.5v5c0 3.5 1.5 5.5 5.5 5.5M39 15c4 0 5.5 2 5.5 5.5v5c0 2.5 1.2 4.5 4.5 6.5-3.3 2-4.5 4-4.5 6.5v5c0 3.5-1.5 5.5-5.5 5.5', p.hero ? '#5fe3c8' : WHITE, 3) +
      p.sphere(32, 32, 4.6, '#f2bd4b') + p.bounce('#5fe3c8', 32, 40, 14, 6))),
    // PatOS's own office apps: a page each in its color (they are not Google's: their own pages, not lookalike logos)
    docs: app('w', (p) => p.done(officePage(p, '#3b7cff') + p.ink('M20 27h22M20 33h22M20 39h22M20 45h14', '#3b7cff', 1.9))),
    sheets: app('w', (p) => p.done(officePage(p, '#1fa463') + p.fill(rr(20, 26, 22, 6, 1), '#1fa463', { op: .22 }) + p.ink('M20 26h22v20H20zM20 32h22M20 39h22M28.5 26v20', '#1fa463', 1.5))),
    slides: app('w', (p) => p.done(officePage(p, '#f2a516') + p.slab(rr(19, 26, 24, 16, 2), '#f2a516', { z: .8, shadow: .5 }) + p.ink('M23 46h16', '#f2a516', 1.6, { op: .6 }))),
    forms: app('w', (p) => p.done(officePage(p, '#8a5cf6') + [28, 35, 42].map((y, i) => p.slab(circ(22, y, 2.3), '#8a5cf6', { z: .5, shadow: .4 }) + (i === 0 ? p.fill(circ(22, y, 1), '#ffffff') : '') + p.ink(`M27.5 ${y}h14`, '#8a5cf6', 1.8)).join(''))),
    drive: app(PAL.sky, (p) => p.done(p.slab(CLOUD, p.on, { z: 1.8 }) + p.bounce(p.C, 32, 48, 16, 5) + p.ink('M32 43V31M26.5 36.5L32 31l5.5 5.5', p.ink2, 2.6))),
    // files and folders: objects with no tile, like real files
    folder: file((p) => p.done(p.slab('M8 18a5 5 0 0 1 5-5h12l5 5h21a5 5 0 0 1 5 5v4H8z', '#2f74d0', { z: 0, bevel: .3 }) +
      p.slab('M8 25a5 5 0 0 1 5-5h38a5 5 0 0 1 5 5v21a6 6 0 0 1-6 6H14a6 6 0 0 1-6-6z', '#4b9bf0', { z: 1.6 }))),
    file: file((p, ext) => { const e = String(ext || 'txt').slice(0, 4).toUpperCase();
      return p.done(filePage(p) + p.slab(rr(15, 37, 34, 12, 4), '#5b6577', { z: .8, shadow: .5 }) + p.text(32, 45.6, e.length > 3 ? 7 : 8, '#ffffff', e, { w: 800, ls: .4 })); }),
    imagefile: file((p) => p.done(filePage(p) + p.fill(rr(16, 26, 31, 25, 2), '#9fcaf0') + p.fill('M16 51l10-13 7 8 5-5 9 10z', '#3aa75a') + p.fill(circ(40, 32, 3.4), '#f7c43b'))),
    audiofile: file((p) => p.done(filePage(p) + p.slab('M27 25l14-3.4v19a4.4 3.7 0 1 1-2.6-3.3V26l-9 2.2v14.6a4.4 3.7 0 1 1-2.6-3.3z', PAL.pink, { z: 1 }))),
    linkfile: file((p) => p.done(filePage(p) + p.sphere(32, 38, 11.5, PAL.blue) + p.ink('M20.5 38h23M32 26.5c-5.5 6-5.5 17 0 23M32 26.5c5.5 6 5.5 17 0 23', '#d6eaff', 1.1, { op: .8 }))),
  };
  PatOS.glassIcons = GLASS;

  const giCache = new Map();
  function giURL(svg) {
    let u = giCache.get(svg);
    if (!u) { u = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); if (giCache.size > 400) giCache.clear(); giCache.set(svg, u); }
    return u;
  }
  PatOS.iconDefs = ICONS;
  PatOS.iconHTML = function (id, arg) {
    const gi = GLASS[id];
    if (gi) {
      /* the mode (Settings › Appearance › App icons): light icons put each app on its own tile (white, or its color); dark
         icons put them on graphite, colored apps' objects taking their color. Tiles kept in every mode stay as they are. */
      const root = document.documentElement, dark = root.classList.contains('icons-dark') || !root.classList.contains('icons-color');
      let bg = 'transparent', colored = false, env;
      if (gi.t === 'file') env = { surface: 'light' };
      else if (gi.t === 'w') { bg = dark ? DARK_TILE : '#ffffff'; env = { surface: dark ? 'dark' : 'light' }; }
      else if (typeof gi.t === 'object') { bg = gi.tile || tileOf(gi.t.both); colored = true; env = { surface: 'color', C: gi.t.both }; }
      else if (dark) { bg = DARK_TILE; env = { surface: 'dark', C: gi.t, hero: true }; }
      else { bg = gi.tile || tileOf(gi.t); colored = true; env = { surface: 'color', C: gi.t }; }
      const svg = gi.svg(painter(id, env), arg), tiled = gi.t !== 'file';
      return `<div class="icon-tile gi${tiled ? '' : ' flat'}${colored ? ' colored' : ''}" style="background:${bg}"><img class="gi-img" src="${giURL(svg)}" alt="" draggable="false"></div>`;
    }
    const def = ICONS[id] || letterIcon((id || '?')[0].toUpperCase());
    const flat = def.bg === 'transparent';
    glossFilter();
    return `<div class="icon-tile${flat ? ' flat' : ''}" style="background:${def.bg}">${wrapGlyph(def.svg(arg))}</div>`;
  };
  PatOS.icon = function (id, arg) {
    const wrap = document.createElement('div');
    wrap.className = 'icon';
    wrap.innerHTML = PatOS.iconHTML(id, arg);
    return wrap;
  };
  PatOS.fileIconHTML = function (name, n) {
    const kind = PatOS.fileKind(name, n);
    if (kind === 'folder') return PatOS.iconHTML('folder');
    if (kind === 'image') {
      if (n && n.content && n.content.startsWith('data:image')) return `<div class="icon-tile flat thumb"><img src="${n.content}" alt=""></div>`;
      return PatOS.iconHTML('imagefile');
    }
    if (kind === 'audio') return PatOS.iconHTML('audiofile');
    if (kind === 'video') return PatOS.iconHTML('videos');
    const docIc = { pdoc: 'docs', docx: 'docs', psheet: 'sheets', xlsx: 'sheets', csv: 'sheets', pslides: 'slides', pptx: 'slides', pform: 'forms', pdf: 'preview' }[PatOS.fs.ext(name)];
    if (docIc) return PatOS.iconHTML(docIc);
    if (kind === 'link') return PatOS.iconHTML('linkfile');
    return PatOS.iconHTML('file', PatOS.fs.ext(name) || 'txt');
  };
})();

/* ---------- interface symbols: simple line icons used instead of emoji ---------- */
(function () {
  'use strict';
  const P = {
    desktop: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    doc: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    upload: '<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>',
    image: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-9 8"/>',
    music: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
    home: '<path d="M4 11l8-7 8 7v9H5z"/><path d="M10 20v-6h4v6"/>',
    apps: '<rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><rect x="14" y="14" width="6" height="6" rx="1.5"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
    palette: '<path d="M12 3a9 9 0 0 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5 1-1.5 2-1.5h2a4 4 0 0 0 4-4c0-4.4-4-8-9-8z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10" cy="7" r="1.2"/><circle cx="15" cy="7" r="1.2"/>',
    dock: '<rect x="3" y="4" width="18" height="16" rx="2"/><rect x="6" y="15" width="12" height="3" rx="1.5"/>',
    display: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M9 20h6"/>',
    speaker: '<path d="M4 10v4h4l5 4V6L8 10z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',
    mute: '<path d="M4 10v4h4l5 4V6L8 10z"/><path d="M17 9l5 6M22 9l-5 6"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    wifi: '<path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19" r="1" fill="currentColor"/>',
    keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
    storage: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    sheet: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 9h16M4 15h16M10 3v18"/>',
    slides: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M12 16v4M8 20h8"/>',
    form: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    contrast: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18a9 9 0 0 0 0-18z" fill="currentColor"/>',
    fullscreen: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    sparkle: '<path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>',
    note: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/>',
    branch: '<circle cx="6" cy="5" r="2.2"/><circle cx="6" cy="19" r="2.2"/><circle cx="18" cy="8" r="2.2"/><path d="M6 7.2v9.6M18 10.2c0 4-4.5 4.4-10.2 6.6"/>', history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/>',
    save: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v5h7V3M8 21v-7h8v7"/>',
    print: '<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
    link: '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',
    chart: '<path d="M4 20V4M4 20h16"/><rect x="7" y="12" width="3" height="6"/><rect x="12" y="8" width="3" height="10"/><rect x="17" y="5" width="3" height="13"/>',
    broom: '<path d="M14 4l6 6M12 6l6 6-7 7H6l-1-5z"/>',
    bucket: '<path d="M5 10l7-7 7 7-7 7z"/><path d="M19 14s2 2.5 2 4a2 2 0 0 1-4 0c0-1.5 2-4 2-4z"/>',
    marker: '<path d="M15 4l5 5-9 9H6v-5z"/><path d="M4 20h7"/>',
    brush: '<path d="M18 3l3 3-9 9-3-3z"/><path d="M9 12c-3 0-5 2-5 5 0 2-1 3-2 3 5 1 9-1 9-5"/>',
    pencil: '<path d="M16 3l5 5L8 21H3v-5z"/><path d="M13 6l5 5"/>',
    eraser: '<path d="M8 20l-5-5 10-10 7 7-8 8z"/><path d="M8 20h12M10 9l6 6"/>',
    spray: '<rect x="7" y="9" width="8" height="12" rx="2"/><path d="M9 9V6h4v3M17 5h.01M19 7h.01M19 3h.01M21 5h.01"/>',
    drop: '<path d="M12 3s7 7 7 12a7 7 0 0 1-14 0c0-5 7-12 7-12z"/>',
    rainbow: '<path d="M3 18a9 9 0 0 1 18 0M7 18a5 5 0 0 1 10 0"/>',
    hand: '<path d="M8 13V5a1.5 1.5 0 0 1 3 0v6M11 11V3.5a1.5 1.5 0 0 1 3 0V11M14 11V5a1.5 1.5 0 0 1 3 0v8c0 4-2 8-7 8-3 0-5-2-6-4l-2-4a1.5 1.5 0 0 1 2.6-1.5L8 14"/>',
    sticky: '<path d="M4 4h16v10l-6 6H4z"/><path d="M14 20v-6h6"/>',
    play: '<path d="M7 4l13 8-13 8z" fill="currentColor"/>',
    pause: '<rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor"/><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor"/>',
    prev: '<path d="M6 5v14"/><path d="M20 5L9 12l11 7z" fill="currentColor"/>',
    next: '<path d="M18 5v14"/><path d="M4 5l11 7-11 7z" fill="currentColor"/>',
    pin: '<path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
    gem: '<path d="M6 3h12l4 6-10 12L2 9z"/><path d="M2 9h20M12 21L8 9l4-6 4 6z"/>',
    bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
    cake: '<path d="M4 21h16v-8H4zM4 16c2 1 4 1 5.3 0s4.4-1 5.4 0 3.3 1 5.3 0M12 13V9M12 6a1 1 0 0 1 0-2c0 1 1 1 0 2z"/>',
    alarm: '<circle cx="12" cy="13" r="7"/><path d="M12 9v4l2 2M5 3L2 6M19 3l3 3"/>',
    window: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/>',
    wall: '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M3 9h18M3 14h18M9 4v5M15 9v5M9 14v6"/>',
    thermo: '<path d="M14 14V5a2 2 0 0 0-4 0v9a4 4 0 1 0 4 0z"/>',
    wind: '<path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8"/>',
    sunrise: '<path d="M4 18h16M7 18a5 5 0 0 1 10 0M12 4v5M9 7l3-3 3 3M3 13l2 1M21 13l-2 1"/>',
    sunset: '<path d="M4 18h16M7 18a5 5 0 0 1 10 0M12 9V4M9 6l3 3 3-3M3 13l2 1M21 13l-2 1"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    thumb: '<path d="M7 11v9H4v-9zM7 11l4-8c2 0 3 1 3 3v3h5a2 2 0 0 1 2 2l-2 7a2 2 0 0 1-2 2H7"/>',
    flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
    warn: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>',
    check: '<path d="M4 12l5 5L20 6"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    reply: '<path d="M10 8 5 12.5l5 4.5"/><path d="M5.5 12.5H14a5 5 0 0 1 5 5V19"/>',
    bubble: '<path d="M6 5h12a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-6.5L7 20v-3.5H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/>',
    smile: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14a4.5 4.5 0 0 0 7 0"/><circle cx="9.3" cy="10" r=".6" fill="currentColor"/><circle cx="14.7" cy="10" r=".6" fill="currentColor"/>',
    more: '<circle cx="6" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="18" cy="12" r="1.2" fill="currentColor"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    send: '<path d="M12 19V6M6.5 11.5 12 6l5.5 5.5"/>',
    location: '<path d="M19.5 4.5 4.5 10.8l6.6 2.1 2.1 6.6z"/>',
    minus: '<path d="M6 12h12"/>',
    copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2.2"/><path d="M15.5 8.5V6.7a2.2 2.2 0 0 0-2.2-2.2H6.7a2.2 2.2 0 0 0-2.2 2.2v6.6a2.2 2.2 0 0 0 2.2 2.2h1.8"/>',
    swap: '<path d="M4.5 8.5h14m-3.5-3.5 3.5 3.5-3.5 3.5M19.5 15.5h-14m3.5-3.5-3.5 3.5 3.5 3.5"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.6v.2"/>',
    code: '<path d="M8.5 7 3.5 12l5 5M15.5 7l5 5-5 5"/>', book: '<path d="M12 6.5c-1.8-1.3-4.3-2-7.5-2v13c3.2 0 5.7.7 7.5 2 1.8-1.3 4.3-2 7.5-2v-13c-3.2 0-5.7.7-7.5 2zM12 6.5v13"/>',
    game: '<path d="M7 9h10a4 4 0 0 1 4 4v1.5a2.5 2.5 0 0 1-4.3 1.7L15 14.5H9l-1.7 1.7A2.5 2.5 0 0 1 3 14.5V13a4 4 0 0 1 4-4z"/><path d="M8 11.3v2.4M6.8 12.5h2.4"/><circle cx="15.5" cy="12" r=".6" fill="currentColor"/><circle cx="17" cy="13.4" r=".6" fill="currentColor"/>',
    bellOff: '<path d="M6 16h11.5M9.5 19a2.5 2.5 0 0 0 5 0M7 16V11a5 5 0 0 1 8.4-3.7M17 10.5V16M4 4l16 16"/>',
    trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 14v3M8.5 20h7M10 17h4"/>',
    flash: '<path d="M13.5 2.5 5.5 13h6l-1 8.5 8-10.5h-6z"/>',
    timer: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 2M9.5 2.5h5M19 6l1.5-1.5"/>',
    grid: '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17"/>',
    mirror: '<path d="M12 3v18" stroke-dasharray="2 2.2"/><path d="M9.5 6.5 4 17.5h5.5zM14.5 6.5l5.5 11h-5.5z"/>',
    flip: '<path d="M4.5 9.5A8 8 0 0 1 18 6l1.5 1.5M19.5 3.5v4h-4M19.5 14.5A8 8 0 0 1 6 18l-1.5-1.5M4.5 20.5v-4h4"/>',
    wand: '<path d="m4 20 10.5-10.5M13 5.5l1-2.5 1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1zM18.5 12.5l.6-1.5.6 1.5 1.5.6-1.5.6-.6 1.5-.6-1.5-1.5-.6z"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2.5"/>',
    scan: '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M4 12h16"/>',
    crop: '<path d="M6 2.5V16a2 2 0 0 0 2 2h13.5M2.5 6H16a2 2 0 0 1 2 2v13.5"/>',
    rotate: '<path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.7M4 4v4.7h4.7"/>',
    up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    chevL: '<path d="M15 5l-7 7 7 7"/>', chevR: '<path d="M9 5l7 7-7 7"/>',
    down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    person: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0z"/>',
    people: '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0z"/><path d="M15.5 5.2a3.5 3.5 0 0 1 0 6.6M17.5 13.8a6.5 6.5 0 0 1 4 6.2h-3"/>',
    mic: '<rect x="9" y="3" width="6" height="11.5" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
    // (5.3) calls and Together
    video: '<rect x="2.5" y="6" width="13" height="12" rx="3"/><path d="M15.5 10.5 21 7.5v9l-5.5-3"/>',
    'video-off': '<path d="M15.5 13.2V9a3 3 0 0 0-3-3H8.2M4.2 6.4A3 3 0 0 0 2.5 9v6a3 3 0 0 0 3 3h7a3 3 0 0 0 2.3-1.1M15.5 10.5 21 7.5v9l-3-1.6M3 3l18 18"/>',
    'mic-off': '<path d="M15 10V6a3 3 0 0 0-5.6-1.5M9 9v2.5a3 3 0 0 0 5 2.2M5.5 11a6.5 6.5 0 0 0 10.9 4.8M18.5 11a6.4 6.4 0 0 1-.5 2.5M12 17.5V21M3 3l18 18"/>',
    phone: '<path d="M6.6 3.5h2.6l1.5 4.2-2 1.3a11 11 0 0 0 6.3 6.3l1.3-2 4.2 1.5v2.6a2 2 0 0 1-2.2 2A17 17 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2z"/>',
    'phone-down': '<path d="M3.2 13.6 2.5 11.7C6.9 7.8 17.1 7.8 21.5 11.7l-.7 1.9a1.6 1.6 0 0 1-2 .9l-2.7-1a1.6 1.6 0 0 1-1-1.4l-.1-1.6a12 12 0 0 0-6 0l-.1 1.6a1.6 1.6 0 0 1-1 1.4l-2.7 1a1.6 1.6 0 0 1-2-.9z"/>',
    together: '<circle cx="8" cy="8.5" r="3"/><circle cx="16.5" cy="8.5" r="3"/><path d="M2.8 19a5.3 5.3 0 0 1 10.4 0M11.5 15.3a5.3 5.3 0 0 1 9.7 3.7"/>',
    access: '<circle cx="12" cy="4.6" r="1.9"/><path d="M5 8.5l7 1.5 7-1.5M12 10v4.5l-3 6.5M12 14.5l3 6.5"/>',
    rocket: '<path d="M12 2.5c3.5 2.5 5 6.5 4.2 11.5l-2.2 2.5h-4L7.8 14C7 9 8.5 5 12 2.5z"/><circle cx="12" cy="9" r="1.8"/><path d="M7.8 14 5 16.5l1 3.5 3.5-2M16.2 14l2.8 2.5-1 3.5-3.5-2"/>',
    bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    shield: '<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.3 7.5 9.5 4.3-1.2 7.5-4.9 7.5-9.5V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
    laptop: '<rect x="4.5" y="5" width="15" height="10.5" rx="1.5"/><path d="M2.5 19.5h19"/>',
    power: '<path d="M12 3.5v8"/><path d="M7 6.5a7.5 7.5 0 1 0 10 0"/>', restart: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3L19.5 9"/><path d="M19.5 4v5h-5"/>', arrowR: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    bed: '<path d="M3 18.5V6.5M3 15h18v3.5M21 15v-3a3 3 0 0 0-3-3h-7v6"/><circle cx="7" cy="11.5" r="1.8"/>',
    briefcase: '<rect x="3.5" y="7.5" width="17" height="11.5" rx="2"/><path d="M9 7.5V6a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 6v1.5M3.5 12.5h17"/>',
    list: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="8" cy="9.5" r="1"/><circle cx="8" cy="14.5" r="1"/><path d="M11 9.5h6M11 14.5h6"/>',
    cloud: '<path d="M7 18a5 5 0 0 1-.7-9.9A6 6 0 0 1 18 8a4.5 4.5 0 0 1-.5 10z"/>',
    sunny: '<circle cx="12" cy="12" r="4.5" fill="#ffd60a" stroke="#ffb300"/><path stroke="#ffb300" d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>',
    partly: '<circle cx="9" cy="9" r="3.5" fill="#ffd60a" stroke="#ffb300"/><path d="M9 20a4 4 0 0 1-.5-8 5 5 0 0 1 9.6.7A3.7 3.7 0 0 1 18 20z" fill="#fff" stroke="#d1d5db"/>',
    cloudy: '<path d="M7 19a5 5 0 0 1-.7-9.9A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 10z" fill="#e5e7eb" stroke="#9ca3af"/>',
    fog: '<path d="M4 9h16M3 13h18M5 17h14" stroke="#cbd5e1"/>',
    rain: '<path d="M7 14a4.5 4.5 0 0 1-.6-8.9A5.5 5.5 0 0 1 17 6a4 4 0 0 1-.5 8z" fill="#e5e7eb" stroke="#9ca3af"/><path d="M8 17l-1 3M12 17l-1 3M16 17l-1 3" stroke="#60a5fa"/>',
    snow: '<path d="M7 13a4.5 4.5 0 0 1-.6-8.9A5.5 5.5 0 0 1 17 5a4 4 0 0 1-.5 8z" fill="#e5e7eb" stroke="#9ca3af"/><path d="M8 17h.01M12 19h.01M16 17h.01M10 21h.01M14 21h.01" stroke="#fff" stroke-width="3"/>',
    storm: '<path d="M7 13a4.5 4.5 0 0 1-.6-8.9A5.5 5.5 0 0 1 17 5a4 4 0 0 1-.5 8z" fill="#9ca3af" stroke="#6b7280"/><path d="M13 13l-3 4h3l-2 4" stroke="#ffd60a"/>'
  };
  PatOS.symPaths = P;
  PatOS.sym = (name, cls) => `<svg class="sym${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;
  // emoji that the interface used to use as icons, and the drawn symbol that replaces each one
  const MAP = {
    '🖥': 'desktop', '📄': 'doc', '⬇': 'download', '⬆': 'upload', '🖼': 'image', '🎵': 'music', '🏠': 'home', '🚀': 'apps', '🗑': 'trash', '⚙': 'gear', '🎨': 'palette', '🧭': 'dock',
    '🔊': 'speaker', '🔇': 'mute', '🔒': 'lock', '📶': 'wifi', '⌨': 'keyboard', '💾': 'save', '🗂': 'folder', '📊': 'chart', '📽': 'slides', '📋': 'form', '🌙': 'moon', '☀': 'sun', '◐': 'contrast',
    '⛶': 'fullscreen', '✦': 'sparkle', '♪': 'note', '🕘': 'history', '📸': 'camera', '📷': 'camera', '🔍': 'search', '🖨': 'print', '🔗': 'link', '🧹': 'broom', '🪣': 'bucket', '🖍': 'marker',
    '🖌': 'brush', '✏': 'pencil', '🧽': 'eraser', '💨': 'spray', '💧': 'drop', '🌈': 'rainbow', '✋': 'hand', '🗒': 'sticky', '⏮': 'prev', '⏭': 'next', '⏸': 'pause', '▶': 'play', '📍': 'pin',
    '💎': 'gem', '⚡': 'bolt', '🎂': 'cake', '⏰': 'alarm', '🪟': 'window', '🧱': 'wall', '🌡': 'thermo', '🌅': 'sunrise', '🌇': 'sunset', '📅': 'calendar', '🕒': 'clock', '👍': 'thumb',
    '⚠': 'warn', '☁': 'cloudy', '⛅': 'partly', '🌤': 'partly', '🌫': 'fog', '🌦': 'rain', '🌧': 'rain', '🌨': 'snow', '❄': 'snow', '⛈': 'storm', '📂': 'folder', '☀️': 'sunny'
  };
  const WEATHER = { '☀': 'sunny', '🌤': 'partly', '⛅': 'partly', '☁': 'cloudy', '🌫': 'fog', '🌦': 'rain', '🌧': 'rain', '🌨': 'snow', '❄': 'snow', '⛈': 'storm' };
  /* used by PatOS.h: turns an emoji icon (alone, or at the start of a label) into a drawn symbol */
  PatOS.symFor = function (str) {
    if (!str || str.length > 60) return null;
    const s = str.replace(/️/g, '');
    const m = /^(\S{1,2}?)(?:\s+(.*))?$/u.exec(s); if (!m) return null;
    const icon = m[1], rest = m[2];
    const name = MAP[icon]; if (!name) return null;
    const wrap = document.createElement('span'); wrap.className = 'symw';
    wrap.innerHTML = PatOS.sym(WEATHER[icon] && !rest ? WEATHER[icon] : name, WEATHER[icon] && !rest ? 'wx' : '');
    if (rest === undefined) return wrap;
    const frag = document.createDocumentFragment(); frag.appendChild(wrap); frag.appendChild(document.createTextNode(' ' + rest)); return frag;
  };
})();
