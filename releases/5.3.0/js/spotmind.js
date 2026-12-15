/* (5.3) Spotlight's understanding and memory. No AI model: rules and counting, in the spirit of the first language models
   (Shannon's word chains, 1948; Markov chains; ELIZA's patterns, 1966).
   - Language detection: telltale words and letters say whether a question is in French or English, and the answer comes
     back in that language.
   - Understanding: a question is matched by its cue words in any order, whatever the wording ("weather Quebec City",
     "temperature in Quebec", "will it rain tomorrow in Montréal", "fait-il froid à Québec"). What is left is the place.
   - Answers: the weather (Open-Meteo, free, no key: only the place you typed is sent), the time somewhere.
   - Memory: a Markov chain over what you ask. Spotlight counts which question follows which, and which ones you ask
     together within a few minutes (in order or not). Once a habit repeats, asking the first answers the others too, for
     the same place ("weather Quebec" also gives the temperature and the wind). Old habits fade. Stays on this device.
   Loaded the first time Spotlight is used (PatOS.lazyExports in js/shell.js). */
(function () {
  'use strict';
  const fold = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’'`\-]/g, ' ').replace(/[?!.,;:«»"“”()]/g, ' ').replace(/\s+/g, ' ').trim();

  /* ---------- 1. which language: French or English ---------- */
  const FR_W = new Set('le la les un une des du de au aux et est sont pas que qui quoi quel quelle quels quelles comment pourquoi ou dans pour avec sur sous il elle ils on nous vous je tu me te se mon ma mes ton ta tes son sa ses ce cette ces fait faire va vais aller demain hier aujourd hui maintenant combien heure heures temps meteo pluie pleut pleuvoir neige neiger vent froid chaud chaleur soleil lever coucher semaine jours jour mois ville ouvre ouvrir trouve montre moi dis donne besoin parapluie degres temperature humidite previsions ressenti'.split(' '));
  const EN_W = new Set('the a an and is are was were not what which who how why where when in on at for with from to of it its i you my your me do does did will would can could should be going this that these those today tomorrow yesterday now weather rain raining snow snowing wind windy cold hot warm sun sunrise sunset time city open find show tell give need umbrella degrees temperature humidity forecast feels like outside week days day month'.split(' '));
  function detect(text) {
    const raw = String(text || ''); const w = fold(raw).split(' ').filter(Boolean); let fr = 0, en = 0;
    w.forEach((x) => { if (FR_W.has(x)) fr++; if (EN_W.has(x)) en++; });
    if (/[éèêàçùûôîœ]/i.test(raw)) fr += 1.5;
    if (/\b(?:qu|l|d|j|c|n|s)['’]/i.test(raw)) fr += 1; // (l'heure, d'hier, qu'il)
    if (/\b\w+['’](?:s|t|re|ll|ve|m|d)\b/i.test(raw)) en += 1; // (what's, isn't, it'll)
    if (fr === en) return { lang: PatOS.lang === 'fr' ? 'fr' : 'en', sure: false };
    return { lang: fr > en ? 'fr' : 'en', sure: Math.abs(fr - en) >= 1 };
  }

  /* ---------- 2. understanding: cue words, in any order ---------- */
  // what people wrap a question in: "can you tell me", "c'est quoi", "show me"... (removed before matching files and apps)
  const WRAP = /^(?:(?:hey|ok|okay|so|alors|bon|eh|salut)\s+)?(?:(?:can|could|would) you\s+|please\s+|pls\s+|peux tu\s+|pourrais tu\s+|est ce que tu peux\s+|stp\s+|svp\s+)?(?:(?:tell|show|give|find|get) me\s+|(?:dis|montre|donne|trouve) moi\s+|i want(?: to)?\s+|i need(?: to)?\s+|je veux\s+|j ai besoin de\s+|look for\s+|search(?: for)?\s+|cherche\s+|find\s+|trouve\s+|show\s+|montre\s+)?(?:the\s+|les?\s+|la\s+|my\s+|mes?\s+)?/;
  function normalize(raw) { let t = fold(raw); for (let i = 0; i < 2; i++) t = t.replace(WRAP, ''); return t.replace(/\s+(?:please|pls|svp|stp|s il te plait|s il vous plait|thanks|merci)$/, '').trim(); }
  const STOP = new Set('the a an is it its it s are be will would going to do does did i need what whats what s how how s which in at for of on from to now right currently today like outside there here please me tell show give get going gonna will is there any my le la les un une de du des a au aux en dans pour sur est ce que qu il y aura va t fait faire fait il quel quelle quels quelles combien comment c est maintenant dehors aujourd hui ici moi me dis donne montre ville city of more about when where whats will be going gonna quand ou est ce que'.split(' '));
  const INTENTS = [ // [id, cue phrases (folded), what it needs]
    ['time', ['what time', 'time in', 'time is it', 'local time', 'quelle heure', 'l heure', 'heure a', 'heure au', 'heure en', 'heure est il'], 'place'],
    ['wx.sun', ['sunrise', 'sunset', 'sun rise', 'sun set', 'sun go down', 'sun come up', 'lever du soleil', 'coucher du soleil', 'leve le soleil', 'couche le soleil', 'soleil se leve', 'soleil se couche'], ''],
    ['wx.forecast', ['forecast', 'this week', 'next days', 'previsions', 'prevision', 'cette semaine', 'prochains jours'], ''],
    ['wx.rain', ['rain', 'raining', 'rainy', 'umbrella', 'snow', 'snowing', 'storm', 'precipitation', 'pleut', 'pleuvoir', 'pluie', 'parapluie', 'neige', 'neiger', 'orage', 'precipitations'], ''],
    ['wx.wind', ['wind', 'windy', 'gust', 'vent', 'venteux', 'rafales'], ''],
    ['wx.hum', ['humidity', 'humid', 'humidite', 'humide', 'muggy'], ''],
    ['wx.temp', ['temperature', 'temp', 'degrees', 'degree', 'celsius', 'cold', 'hot', 'warm', 'chilly', 'freezing', 'how cold', 'how hot', 'feels like', 'degres', 'degre', 'froid', 'chaud', 'ressenti', 'gele'], ''],
    ['wx.now', ['weather', 'meteo', 'quel temps', 'conditions', 'outside like', 'sky', 'ciel', 'temps qu il fait', 'temps fait il', 'sunny', 'cloudy', 'ensoleille', 'nuageux'], '']
  ];
  const DAY = { tomorrow: 1, demain: 1, 'day after tomorrow': 2, 'apres demain': 2, today: 0, tonight: 0, 'ce soir': 0, aujourd: 0 };
  function understand(raw) {
    const t = ' ' + normalize(raw) + ' '; if (t.length < 5) return null;
    if (/\b(?:app|application|appli|settings|reglages|widget)\b/.test(t)) return null; // ("weather app" opens the app: an ordinary search)
    let best = null, rest = t;
    for (const [id, cues, needs] of INTENTS) {
      let hits = 0, left = t;
      for (const c of cues) { const re = new RegExp(' ' + c.replace(/ /g, '\\s') + '(?=\\s)', 'g'); if (re.test(left)) { hits += c.split(' ').length; left = left.replace(re, ' '); } }
      if (hits && (!best || hits > best.hits)) { best = { id, hits, needs }; rest = left; }
    }
    if (!best) return null;
    if (t.trim().split(' ').length === 1 && !/^(?:weather|meteo|temperature|forecast|previsions|sunrise|sunset|humidity|humidite)$/.test(t.trim())) return null; // ("temp", "rain" alone: an ordinary search)
    // the day
    let day = 0; for (const k in DAY) { const re = new RegExp(' ' + k + '(?=\\s)'); if (re.test(rest)) { day = Math.max(day, DAY[k]); rest = rest.replace(re, ' '); } }
    if (best.id === 'wx.now' && day > 0) best.id = 'wx.tomorrow';
    // what is left is the place ("quebec city", "montreal")
    const tk = rest.split(' ').filter(Boolean); const keep = (w) => !STOP.has(w) && !/^\d+$/.test(w);
    const i0 = tk.findIndex(keep), i1 = tk.length - 1 - [...tk].reverse().findIndex(keep); // (stop words inside a name stay: "Saint-Jean-sur-Richelieu")
    let place = (i0 < 0 ? [] : tk.slice(i0, i1 + 1)).join(' ').replace(/^(?:ville de|city of)\s+/, '').replace(/\s+(?:city|ville)$/, '').trim();
    if (place.length < 2 || place.length > 40) place = '';
    if (best.needs === 'place' && !place) return null;
    if (best.id === 'time' && !/\b(?:in|a|au|en|at|time in|heure)\b/.test(t)) return null;
    const lang = detect(raw).lang;
    return { id: best.id, place, day, lang, key: best.id + (day ? '@' + day : '') };
  }
  const words = (raw) => normalize(raw).split(' ').filter((w) => w.length >= 3 && !STOP.has(w));

  /* ---------- 3. answers ---------- */
  const WX = { 0: ['Clear', 'Dégagé'], 1: ['Mostly clear', 'Plutôt dégagé'], 2: ['Partly cloudy', 'Partiellement nuageux'], 3: ['Cloudy', 'Nuageux'], 45: ['Foggy', 'Brumeux'], 48: ['Foggy', 'Brumeux'], 51: ['Drizzle', 'Bruine'], 53: ['Drizzle', 'Bruine'], 55: ['Drizzle', 'Bruine'], 56: ['Freezing drizzle', 'Bruine verglaçante'], 57: ['Freezing drizzle', 'Bruine verglaçante'], 61: ['Light rain', 'Pluie faible'], 63: ['Rain', 'Pluie'], 65: ['Heavy rain', 'Forte pluie'], 66: ['Freezing rain', 'Pluie verglaçante'], 67: ['Freezing rain', 'Pluie verglaçante'], 71: ['Light snow', 'Neige faible'], 73: ['Snow', 'Neige'], 75: ['Heavy snow', 'Forte neige'], 77: ['Snow grains', 'Grains de neige'], 80: ['Showers', 'Averses'], 81: ['Showers', 'Averses'], 82: ['Heavy showers', 'Fortes averses'], 85: ['Snow showers', 'Averses de neige'], 86: ['Snow showers', 'Averses de neige'], 95: ['Thunderstorms', 'Orages'], 96: ['Thunderstorms', 'Orages'], 99: ['Thunderstorms', 'Orages'] };
  const WET = (c) => (c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95, SNOWY = (c) => (c >= 71 && c <= 77) || c === 85 || c === 86;
  const geo = new Map(), wx = new Map(); // (place → {name, lat, lon, tz}; place → {at, data})
  const geoSaved = () => PatOS.store.get('spGeo', {}) || {};
  async function getJSON(u) { const r = await fetch(u); if (!r.ok) throw new Error('http ' + r.status); return r.json(); }
  async function locate(place, lang) {
    if (!place) {
      const s = PatOS.store.get('weatherPlace', null); if (s && s.lat != null) return { name: s.name || (lang === 'fr' ? 'ta position' : 'your location'), lat: s.lat, lon: s.lon, tz: null, here: true };
      const at = await PatOS.places.locate(); return { name: lang === 'fr' ? 'ta position' : 'your location', lat: at.lat, lon: at.lon, tz: null, here: true };
    }
    if (geo.has(place)) return geo.get(place); const sv = geoSaved(); if (sv[place]) { geo.set(place, sv[place]); return sv[place]; }
    const tries = [place, place.split(' ')[0]].filter((x, i, a) => x && a.indexOf(x) === i);
    for (const q of tries) {
      const j = await getJSON('https://geocoding-api.open-meteo.com/v1/search?count=1&language=' + lang + '&name=' + encodeURIComponent(q));
      const p = j.results && j.results[0];
      if (p) { const v = { name: p.name, lat: p.latitude, lon: p.longitude, tz: p.timezone || null, country: p.country_code || '' }; geo.set(place, v); const all = geoSaved(); all[place] = v; const ks = Object.keys(all); if (ks.length > 40) delete all[ks[0]]; PatOS.store.set('spGeo', all); return v; }
    }
    const e = new Error('nowhere'); e.nowhere = true; throw e;
  }
  async function weather(loc) {
    const k = loc.lat.toFixed(2) + ',' + loc.lon.toFixed(2); const c = wx.get(k); if (c && Date.now() - c.at < 10 * 60e3) return c.data;
    const d = await getJSON('https://api.open-meteo.com/v1/forecast?latitude=' + loc.lat + '&longitude=' + loc.lon + '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_gusts_10m,relative_humidity_2m&daily=temperature_2m_max,temperature_2m_min,weather_code,precipitation_probability_max,sunrise,sunset&timezone=auto&forecast_days=4');
    wx.set(k, { at: Date.now(), data: d }); return d;
  }
  const deg = (v) => Math.round(v) + '°';
  const hm = (iso, lang) => { const m = /T(\d\d):(\d\d)/.exec(iso || ''); if (!m) return ''; const h = +m[1]; return lang === 'fr' ? h + ' h ' + m[2] : ((h % 12) || 12) + ':' + m[2] + (h < 12 ? ' AM' : ' PM'); };
  // one answer: {label, sub, big, lines, copy}
  function phrase(id, day, loc, d, lang) {
    const F = lang === 'fr', L = (en, fr) => (F ? fr : en); const c = d.current, dl = d.daily; const at = loc.name;
    const cond = (code) => (WX[code] || ['', ''])[F ? 1 : 0];
    const i = Math.min(day || 0, 3); const dayName = i === 0 ? L('Today', 'Aujourd’hui') : i === 1 ? L('Tomorrow', 'Demain') : L('In 2 days', 'Après-demain');
    switch (id) {
      case 'wx.now': return { label: cond(c.weather_code) + ', ' + deg(c.temperature_2m) + ' · ' + at, sub: L('Weather', 'Météo'), big: deg(c.temperature_2m), lines: [cond(c.weather_code) + ' · ' + at, L('Feels like ', 'Ressenti ') + deg(c.apparent_temperature) + ' · ' + L('Today ', 'Aujourd’hui ') + deg(dl.temperature_2m_min[0]) + L(' to ', ' à ') + deg(dl.temperature_2m_max[0])], copy: cond(c.weather_code) + ', ' + deg(c.temperature_2m) };
      case 'wx.tomorrow': return { label: dayName + ' : '.slice(F ? 0 : 1) + cond(dl.weather_code[i]) + ', ' + deg(dl.temperature_2m_min[i]) + L(' to ', ' à ') + deg(dl.temperature_2m_max[i]) + ' · ' + at, sub: L('Weather', 'Météo'), big: deg(dl.temperature_2m_max[i]), lines: [dayName + ' · ' + at, cond(dl.weather_code[i]) + ' · ' + deg(dl.temperature_2m_min[i]) + L(' to ', ' à ') + deg(dl.temperature_2m_max[i])], copy: cond(dl.weather_code[i]) };
      case 'wx.temp': return i ? { label: dayName + ' : '.slice(F ? 0 : 1) + deg(dl.temperature_2m_min[i]) + L(' to ', ' à ') + deg(dl.temperature_2m_max[i]) + ' · ' + at, sub: L('Temperature', 'Température'), big: deg(dl.temperature_2m_max[i]), lines: [dayName + ' · ' + at], copy: deg(dl.temperature_2m_max[i]) }
        : { label: deg(c.temperature_2m) + ' ' + L('in', 'à') + ' ' + at + L(', feels like ', ', ressenti ') + deg(c.apparent_temperature), sub: L('Temperature', 'Température'), big: deg(c.temperature_2m), lines: [at, L('Feels like ', 'Ressenti ') + deg(c.apparent_temperature)], copy: deg(c.temperature_2m) };
      case 'wx.rain': { const p = dl.precipitation_probability_max ? dl.precipitation_probability_max[i] : null; const snow = SNOWY(i ? dl.weather_code[i] : c.weather_code) || (SNOWY(dl.weather_code[i]));
        const now = !i && (WET(c.weather_code) || SNOWY(c.weather_code)) ? (SNOWY(c.weather_code) ? L('Snowing now', 'Il neige en ce moment') : L('Raining now', 'Il pleut en ce moment')) : '';
        const pr = p == null ? cond(dl.weather_code[i]) : p + (F ? ' %' : '%') + ' ' + (snow ? L('chance of snow', 'de risque de neige') : L('chance of rain', 'de risque de pluie')) + ' ' + dayName.toLowerCase();
        return { label: (now ? now + ' · ' : '') + pr + ' · ' + at, sub: snow ? L('Snow', 'Neige') : L('Rain', 'Pluie'), big: p == null ? '–' : p + '%', lines: [pr, at], copy: pr }; }
      case 'wx.wind': return { label: L('Wind ', 'Vent ') + Math.round(c.wind_speed_10m) + ' km/h' + (c.wind_gusts_10m ? L(', gusts ', ', rafales ') + Math.round(c.wind_gusts_10m) + ' km/h' : '') + ' · ' + at, sub: L('Wind', 'Vent'), big: Math.round(c.wind_speed_10m) + ' km/h', lines: [at], copy: Math.round(c.wind_speed_10m) + ' km/h' };
      case 'wx.hum': return { label: L('Humidity ', 'Humidité ') + c.relative_humidity_2m + (F ? ' %' : '%') + ' · ' + at, sub: L('Humidity', 'Humidité'), big: c.relative_humidity_2m + '%', lines: [at], copy: c.relative_humidity_2m + '%' };
      case 'wx.sun': { const s = L('Sunrise ', 'Lever ') + hm(dl.sunrise[i], lang) + ' · ' + L('Sunset ', 'Coucher ') + hm(dl.sunset[i], lang); return { label: s + ' · ' + at, sub: L('Sun', 'Soleil'), big: hm(dl.sunset[i], lang), lines: [dayName + ' · ' + at, s], copy: s }; }
      case 'wx.forecast': { const ds = [1, 2, 3].map((k) => new Date(dl.time[k] + 'T12:00').toLocaleDateString(F ? 'fr-CA' : 'en-CA', { weekday: 'short' }) + ' ' + deg(dl.temperature_2m_max[k]) + ' ' + cond(dl.weather_code[k]).toLowerCase());
        return { label: ds.join(' · ') + ' · ' + at, sub: L('Forecast', 'Prévisions'), big: deg(dl.temperature_2m_max[1]), lines: [at].concat(ds), copy: ds.join(', ') }; }
      case 'time': { const tz = loc.tz || d.timezone; const now = new Date(); const tm = now.toLocaleTimeString(F ? 'fr-CA' : 'en-CA', { timeZone: tz, hour: 'numeric', minute: '2-digit' }); const dd = now.toLocaleDateString(F ? 'fr-CA' : 'en-CA', { timeZone: tz, weekday: 'long', day: 'numeric', month: 'long' });
        return { label: tm + ' ' + L('in', 'à') + ' ' + at + ' · ' + dd, sub: L('World Clock', 'Horloge mondiale'), big: tm, lines: [at, dd], copy: tm }; }
    }
    return null;
  }
  /* answers come from families, one per kind of question; a new kind is one more entry (PatOS.spotMind.addAnswer) */
  const FAMILY = {
    wx: { group: 'Weather', icon: 'weather', open: () => PatOS.launch('weather'), get: async (id, day, place, lang) => { const loc = await locate(place, lang); return phrase(id, day, loc, await weather(loc), lang); } },
    time: { group: 'World Clock', icon: 'clock', get: async (id, day, place, lang) => { const loc = await locate(place, lang); return phrase(id, day, loc, loc.tz ? { timezone: loc.tz } : await weather(loc), lang); } }
  };
  const famOf = (id) => FAMILY[id.split('.')[0]] || null;
  const done = new Map(); // (answer key → {ans} or {err})
  const akey = (id, day, place, lang) => id + '|' + (day || 0) + '|' + place + '|' + lang;
  async function fetchAnswer(id, day, place, lang) {
    const k = akey(id, day, place, lang);
    try {
      if (PatOS.isOffline && PatOS.isOffline()) throw Object.assign(new Error('offline'), { offline: true });
      done.set(k, { at: Date.now(), ans: await famOf(id).get(id, day, place, lang) });
    } catch (e) { done.set(k, { at: Date.now(), err: e.nowhere ? 'nowhere' : e.offline || !navigator.onLine ? 'offline' : 'failed' }); }
  }
  const fresh = (k) => { const v = done.get(k); return v && Date.now() - v.at < (v.err ? 30e3 : 10 * 60e3) ? v : null; };
  // what is missing is fetched once the typing pauses (no request for every letter), then onReady redraws
  let wanted = new Map(), timer = null;
  function request(id, day, place, lang, onReady) {
    wanted.set(akey(id, day, place, lang), [id, day, place, lang]); clearTimeout(timer);
    timer = setTimeout(() => { const list = [...wanted.values()]; wanted = new Map(); Promise.all(list.map((a) => fetchAnswer(...a))).then(() => onReady && onReady()); }, 450);
  }
  const parseTok = (tok) => { const m = /^(.+?)(?:@(\d))?$/.exec(tok); return { id: m[1], day: +(m[2] || 0) }; };
  /* one row for a question ("wx.temp@1" = tomorrow's temperature), for Spotlight's list */
  function answerRow(tok, place, lang, onReady, copyOut, main) {
    const { id, day } = parseTok(tok); const fam = famOf(id); if (!fam) return null;
    const F = lang === 'fr', T = PatOS.t; const v = fresh(akey(id, day, place, lang));
    const base = { group: fam.group, key: 'nl:' + tok, nlPlace: place, icon: fam.icon, answer: true, score: 1000 };
    if (!v) { request(id, day, place, lang, onReady); return main ? Object.assign(base, { label: F ? 'Je regarde…' : 'Looking…', sub: place ? place.replace(/\b\w/g, (c) => c.toUpperCase()) : '', pending: true, run: () => {} }) : null; }
    if (v.err) return main && v.err !== 'nowhere' ? Object.assign(base, { answer: false, label: v.err === 'offline' ? T('That needs the internet.') : T('The service didn’t answer.'), run: () => fam.open && fam.open() }) : null;
    const a = v.ans; if (!a) return null;
    return Object.assign(base, { label: a.label, sub: a.sub, copy: a.copy,
      preview: () => h('div', { class: 'sp-pv-nl' }, h('div', { class: 'sp-pv-big' }, a.big), ...a.lines.map((l) => h('p', {}, l)), id !== 'time' ? h('small', {}, 'Open-Meteo') : null),
      run: () => (fam.open ? fam.open() : copyOut(a.copy, a.label)) });
  }
  const rows = (nl, onReady, copyOut) => [answerRow(nl.key, nl.place, nl.lang, onReady, copyOut, true)].filter(Boolean);

  /* ---------- 4. memory: a Markov chain over everything you do in Spotlight ---------- */
  /* Not tied to one kind of question. Every result you use (an app, a file, a setting, an action, a shortcut, a note, a
     site, a command) or read (an answer) is an event, kept at two levels:
       - the item:  "file:/Documents/devoir.pdf", "app:calculator", "nl:wx.temp", "setk:theme"
       - its kind:  "~kind:pdf", "~settings", "~nl:wx" (classOf, below; PatOS.spotMind.classify adds rules)
     So "after a PDF you open Calculator" is learned from different PDFs, and a new Spotlight capability is learned with
     no code of its own: its result key is enough.
     Counted, per moment (results used less than 6 minutes apart): which event follows which (the chain), and which
     happen in the same moment in any order (together). Each new moment fades old counts (×0.97).
     A suggestion needs repeated evidence: the first event seen about twice or more (MIN_TIMES), the link about twice or
     more (MIN_LINK), and in at least 45% of the times (MIN_SHARE). Each says why, can be turned off, and
     PatOS.spotMind.forget() clears everything. Only on this device (never synced). */
  const SESSION = 6 * 60e3, FADE = 0.97, MIN_TIMES = 1.8, MIN_LINK = 1.6, MIN_SHARE = 0.45, MAX_TOKENS = 300, MAX_INFO = 200;
  const CLASSIFY = [
    [/^file:(.+)$/, (m) => { const n = PatOS.fs && PatOS.fs.get(m[1]); return 'kind:' + ((n && PatOS.fileKind && PatOS.fileKind(m[1], n)) || 'file'); }],
    [/^nl:([a-z]+)/, (m) => 'nl:' + m[1]],
    [/^(?:set|setk):/, () => 'settings'], [/^note:/, () => 'notes'], [/^ct:/, () => 'contacts'], [/^rem:/, () => 'reminders'], [/^ev:/, () => 'events'],
    [/^msg:/, () => 'messages'], [/^pw:/, () => 'passwords'], [/^clip:/, () => 'clipboard'], [/^web:https?:\/\/(?:www\.)?([^/:]+)/, (m) => 'site:' + m[1]],
    [/^(?:calc|cv)$/, () => 'math'], [/^intel:([a-z]+)/, (m) => 'cmd:' + m[1]]
  ];
  function classOf(key) { for (const [re, f] of CLASSIFY) { const m = re.exec(key); if (m) return f(m); } return key; }
  const blank = () => ({ v: 2, n: {}, next: {}, co: {}, last: {}, info: {}, block: {}, sess: null });
  const mem = () => { const m = PatOS.store.get('spMind', null); return m && m.v === 2 ? m : blank(); };
  const bump = (o, a, b, by) => { if (a === b) return; (o[a] = o[a] || {})[b] = (o[a][b] || 0) + by; };
  function fade(m) {
    for (const k in m.n) { m.n[k] *= FADE; if (m.n[k] < 0.2) delete m.n[k]; }
    ['next', 'co'].forEach((w) => { for (const a in m[w]) { for (const b in m[w][a]) { m[w][a][b] *= FADE; if (m[w][a][b] < 0.2) delete m[w][a][b]; } if (!Object.keys(m[w][a]).length) delete m[w][a]; } });
  }
  /* an event: key = the result's key; info = what is needed to show it again ({label, raw: what was typed, place}) */
  function seen(key, info, wt) {
    if (!key || /^(?:rq:|web$|tm$|def$)/.test(key)) return;
    const m = mem(); const now = Date.now(); const by = wt || 1;
    if (!m.sess || now - m.sess.t > SESSION) { fade(m); m.sess = { t: now, items: [] }; }
    m.sess.t = now;
    const c = classOf(key); const ct = c !== key ? '~' + c : key; // (an app is its own kind)
    if (info) { m.info[key] = Object.assign({}, m.info[key], info, { t: now }); const ks = Object.keys(m.info); if (ks.length > MAX_INFO) ks.sort((a, b) => m.info[a].t - m.info[b].t).slice(0, ks.length - MAX_INFO).forEach((k) => delete m.info[k]); }
    if (ct !== key) m.last[ct] = key;
    if (!m.sess.items.some((x) => x[0] === key)) { // (once per moment)
      const prev = m.sess.items[m.sess.items.length - 1];
      m.n[key] = (m.n[key] || 0) + by; if (ct !== key) m.n[ct] = (m.n[ct] || 0) + by;
      if (prev) { bump(m.next, prev[0], key, by); if (prev[1] !== prev[0] || ct !== key) bump(m.next, prev[1], ct, by); }
      m.sess.items.forEach(([k0, c0]) => { bump(m.co, k0, key, by); bump(m.co, key, k0, by); if (c0 !== k0 || ct !== key) { bump(m.co, c0, ct, by); bump(m.co, ct, c0, by); } });
      m.sess.items.push([key, ct]); if (m.sess.items.length > 30) m.sess.items.shift();
    }
    const ks = Object.keys(m.n); if (ks.length > MAX_TOKENS) ks.sort((a, b) => m.n[a] - m.n[b]).slice(0, ks.length - MAX_TOKENS).forEach((k) => { delete m.n[k]; delete m.next[k]; delete m.co[k]; });
    PatOS.store.set('spMind', m);
  }
  const blocked = (m, key, target) => (m.block[key] || []).includes(target) || (m.block['~' + classOf(key)] || []).includes(target);
  /* what usually comes with this result, in the order you usually do it. Each: {key, info, after (times right after),
     with (times in the same moment), of (times the first was seen), level: 'item' | 'kind'} */
  function suggest(key, max) {
    const m = mem(); const c = classOf(key); const out = new Map();
    const consider = (from, level) => {
      const n = m.n[from] || 0; if (n < MIN_TIMES) return;
      new Set([...Object.keys(m.next[from] || {}), ...Object.keys(m.co[from] || {})]).forEach((b) => {
        const nx = (m.next[from] || {})[b] || 0, co = (m.co[from] || {})[b] || 0, w = nx + 0.6 * co;
        if (w < MIN_LINK || w / n < MIN_SHARE) return;
        const target = b[0] === '~' ? m.last[b] : b; // (a kind stands for its last item: "your last PDF")
        if (!target || target === key || blocked(m, key, target)) return;
        const share = Math.min(1, w / n) + (level === 'item' ? 0.05 : 0); const o = out.get(target);
        if (!o || o.share < share) out.set(target, { key: target, info: m.info[target] || {}, share, after: Math.round(nx), with: Math.round(co), of: Math.round(n), level });
      });
    };
    consider(key, 'item'); if (c !== key) consider('~' + c, 'kind');
    return [...out.values()].sort((a, b) => (b.after - a.after) || (b.share - a.share)).slice(0, max || 3);
  }
  // the last thing used in this moment (Spotlight opened again a minute later: what usually comes next)
  function current() { const m = mem(); return m.sess && Date.now() - m.sess.t < SESSION && m.sess.items.length ? m.sess.items[m.sess.items.length - 1][0] : null; }
  // why a suggestion shows: said in plain words
  function why(s, fromLabel) {
    const T = PatOS.t; const like = s.level === 'kind' ? ' ' + T('(and similar)') : '';
    return (s.after ? T('Often right after') : T('Often in the same moment as')) + ' “' + fromLabel + '”' + like + ' · ' + (s.after || s.with) + '×';
  }
  function block(from, target) { const m = mem(); const l = m.block[from] = m.block[from] || []; if (!l.includes(target)) l.push(target); PatOS.store.set('spMind', m); }
  const h = (...a) => PatOS.h(...a);
  /* an answer you read for a moment counts as asked; answers that came with it as half-asked (read without typing
     them: the habit holds while you keep asking the first question, and fades if you stop) */
  let seenTimer = null;
  function reading(top, alongside) {
    clearTimeout(seenTimer); if (!top || !top.answer || top.pending) return;
    seenTimer = setTimeout(() => {
      const sp = document.getElementById('spotlight'); if (!sp || sp.classList.contains('hidden')) return;
      seen(top.learnKey || top.key, { label: top.label, raw: top.raw, place: top.nlPlace });
      (alongside || []).forEach((r) => { if (r.answer && !r.pending) seen(r.learnKey || r.key, { label: r.label, raw: r.raw, place: r.nlPlace }, 0.5); });
    }, 1500);
  }
  function cancel() { clearTimeout(seenTimer); clearTimeout(timer); wanted = new Map(); }
  function forget() { PatOS.store.set('spMind', blank()); }

  PatOS.spotMind = { detect, normalize, understand, words, rows, answerRow, seen, suggest, current, why, block, reading, cancel, forget, classOf,
    classify: (re, fn) => CLASSIFY.unshift([re, fn]), addAnswer: (prefix, fam) => { FAMILY[prefix] = fam; }, addIntent: (id, cues, needs) => INTENTS.unshift([id, cues, needs || '']), _mem: mem };
})();
