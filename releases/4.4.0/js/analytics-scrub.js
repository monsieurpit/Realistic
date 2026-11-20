/* What Share Analytics may keep from an error text (4.1): the page (js/analytics.js) and the server (analytics-server.js) both
   use this file, so they always agree. An allowlist: a word is kept only if it is in WORDS (the browser's own error words and
   the words of PatOS's own error messages) or looks like a name in code (getContext, PatOS.fs.read, TypeError). Everything
   else becomes "…": a name, a file title or anything a person wrote can't get through, even in an unusual message.
   Before that, web addresses, emails, paths, quoted text, ids and long numbers are replaced by <url>, <email>... */
(function (root) {
  'use strict';
  const WORDS = new Set(['a','abort','aborted','aborterror','access','action','actions','activity','address','after','again','all','allow','allowed','already','an','and','another','answer','anymore','app','apps','are','argument','arguments','array','arraybuffer','ask','asked','assignment','at','audio','available','back','backup','backups','bad','be','because','been','before','being','bigint','blocked','blocking','boolean','browser','buffer','by','cache','call','callback','called','camera','can','can\'t','cannot','canvas','change','changed','characters','check','child','chunk','circular','city','clipboard','clone','cloned','close','closed','code','compile','compiling','completed','compression','confirm','connection','constant','constraint','constructor','contain','content','context','converting','copy','could','couldn','couldn\'t','cross','css','damaged','dashes','data','database','dataerror','declaration','decode','decoding','defined','denied','detached','device','devices','did','didn','didn\'t','do','document','docx','domexception','dots','draw','drawing','during','dynamically','element','empty','encodingerror','encryption','end','enough','error','errors','evalerror','event','exceeded','excel','execute','expected','exported','failed','feature','fetch','file','files','find','finished','first','folder','font','for','forbidden','found','frame','framebuffer','frames','free','fresh','from','function','gateway','geolocation','gesture','get','getting','gone','gpu','graphics','had','handler','has','have','here','history','http','https','id','image','images','import','imported','in','inactive','index','indexeddb','initialization','input','instance','intelligence','interact','interaction','internal','internet','interrupted','interval','into','invalid','invalidstateerror','is','isn','it','iterable','its','itself','json','kept','key','keys','knowledge','large','length','lexical','like','limit','link','linking','list','listener','load','loaded','loading','local','location','locked','long','looks','loop','lost','manager','many','maximum','may','mb','media','memory','message','method','microphone','mime','minute','missing','module','move','must','my','name','names','navigation','needed','needs','negative','network','networkerror','no','node','none','noserver','not','notallowederror','notfounderror','notifications','notsupportederror','null','number','object','of','off','offline','ok','older','on','one','online','only','open','opening','operation','or','origin','our','out','owner','page','parameter','parent','password','path','patos','pause','permission','permissions','person','photo','photos','pitcode','play','policy','port','position','powerpoint','pptx','program','promise','properties','property','push','python','quota','quotaexceedederror','railway','range','rangeerror','re','reached','read','reading','received','recognition','referenceerror','register','registration','rejected','rejection','reload','render','rendering','request','resizeobserver','resolved','response','restart','restore','return','returned','right','run','sandbox','save','saved','script','securityerror','server','service','session','set','setting','shader','size','small','snapshot','so','socket','something','source','space','speech','stack','start','started','state','status','still','stopped','storage','store','stream','string','structure','studio','style','subscription','such','symbol','sync','syntaxerror','synthesis','system','tab','tainted','text','texture','than','that','the','their','them','then','there','these','they','this','those','timed','timeout','timeouterror','timer','title','to','today','token','tomorrow','too','took','track','transaction','translation','tree','try','type','typeerror','unauthorized','unavailable','uncaught','undefined','undelivered','unexpected','unhandled','unknown','unknownerror','unregister','unsupported','up','update','urierror','us','use','used','user','valid','variable','version','video','wait','was','we','web','webgl','websocket','were','when','which','while','whole','widget','window','with','without','won','word','worker','write','writing','wrong','xlsx','you','your','zip']);
  const pre = (s) => String(s == null ? '' : s)
    .replace(/\b[a-z][a-z0-9+.-]*:\/\/\S+/gi, '<url>').replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '<email>')
    .replace(/["“”'‘’«»`][^"“”'‘’«»`]{0,200}["“”'‘’«»`]/g, '<text>').replace(/(^|[\s(:=])\/(?:[^\s/:)]+\/)*[^\s/:)]+/g, '$1<path>')
    .replace(/\b[0-9a-f]{8,}\b/gi, '<id>').replace(/\d{4,}/g, '<n>').replace(/[\u0000-\u001f]/g, ' ');
  // a name in code: camelCase starting lower-case (getContext), a dotted or underscored name (PatOS.fs.read, max_size), or an Error class
  const CODE = /^(?:[a-z]+[A-Z][A-Za-z]*|[a-z]+_[a-z_]+|[A-Z][a-z]+(?:Error|Exception))$/;
  // a dotted name only when it starts at a known root (PatOS.fs.read, window.x, e.target), so "diary.txt" is not taken for code
  const ROOTS = /^(?:PatOS|window|document|navigator|globalThis|self|this|e|el|ev|err|r|res|x|w|o|Math|JSON|Object|Array|Promise|Reflect|crypto|indexedDB|localStorage|sessionStorage|caches|performance|location|history|screen|Intl|Date|Number|String|Symbol|Map|Set|WebAssembly|THREE|pdfjsLib|firebase)\.[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*(?:\(\))?$/;
  function keep(tok) {
    if (/^<(url|email|text|path|id|n)>$/.test(tok) || /^\d{1,3}$/.test(tok) || /^[^\p{L}\d]+$/u.test(tok)) return true;
    if (tok.length > 40 || /\d/.test(tok.replace(/^[a-z]+\d?$/i, ''))) return false;
    return WORDS.has(tok.toLowerCase().replace(/[’]/g, "'")) || CODE.test(tok) || ROOTS.test(tok);
  }
  /* an error text, keeping only allowed words */
  function errorText(s) {
    const parts = pre(s).split(/(\s+|[,;:!?()[\]{}]+)/); const out = [];
    for (const p of parts) {
      if (!p) continue; if (/^\s+$/.test(p)) { out.push(' '); continue; }
      const m = /^(.*?)([.]*)$/.exec(p); const core = m[1], dots = m[2]; // ("undefined." keeps its full stop)
      if (!core) { out.push(p); continue; }
      out.push(keep(core) ? core + dots : '…' + dots);
    }
    return out.join('').replace(/…(?:\s*…)+/g, '…').replace(/\s+/g, ' ').trim().slice(0, 160);
  }
  /* a place in the code ("page /js/apps/notes.js:120", "launch notes", "intelligence know.weather") */
  const FILE = /^[a-z]{1,12} \/(?:js|vendor)\/[\w./-]{1,80}(?::\d{1,6})?$/;
  const NAMED = /^[a-z]{2,14}(?: [a-z][\w.-]{0,40})?$/;
  function placeText(w) {
    w = String(w == null ? '' : w).slice(0, 120);
    if (FILE.test(w) && !w.includes('..')) return w;
    if (NAMED.test(w) && WORDS.has(w.split(' ')[0]) || /^(?:launch|intelligence|page|sync|wm|boot|shell|widget|app)(?: |$)/.test(w) && NAMED.test(w)) return w;
    return errorText(w).slice(0, 80);
  }
  /* what a person said to Pat, or Pat's answer (only with "Share Pat Conversations"): kept as written, except emails, web
     addresses, phone-like and other long numbers, which are replaced. Cut at 300 characters. */
  function patText(s) {
    return String(s == null ? '' : s)
      .replace(/\b[a-z][a-z0-9+.-]*:\/\/\S+/gi, '<url>').replace(/\bwww\.\S+/gi, '<url>').replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '<email>')
      .replace(/\+?\d[\d\s().-]{6,}\d/g, '<n>').replace(/\d{5,}/g, '<n>').replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ').trim().slice(0, 300);
  }
  /* the data an answer was made from: a flat object of short values (numbers, short words) */
  function facts(f) {
    if (!f || typeof f !== 'object' || Array.isArray(f)) return null; const out = {}; let n = 0;
    for (const k of Object.keys(f)) {
      if (n >= 14 || !/^[a-z]{1,12}$/i.test(k) || /^(?:lat|lon|lng|latitude|longitude|coords|name|names|email|user|username|uid|address|phone|city|place)$/i.test(k) && k !== 'place') continue; /* (never a position or a name) */ const v = f[k];
      if (typeof v === 'number' && Number.isFinite(v)) out[k] = Math.round(v * 100) / 100;
      else if (typeof v === 'boolean' || v === null) out[k] = v;
      else if (typeof v === 'string') out[k] = patText(v).slice(0, 60);
      else continue; n++;
    }
    return n ? out : null;
  }
  const api = { WORDS, errorText, placeText, patText, facts };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PatOS.analyticsScrub = api;
})(typeof window !== "undefined" ? window : this);
