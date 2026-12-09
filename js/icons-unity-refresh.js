/* PatOS 5.1 Unity — beta 8 icon family.
   Original, playful vector illustrations: bold silhouettes, layered colour and soft depth.
   The artwork is intentionally illustrative rather than photorealistic. App IDs and behaviour are unchanged. */
(function () {
  if (!PatOS.unityIcons) return;
  const I = PatOS.unityIcons;
  const darkMode = () => {
    const root = document.documentElement;
    return root.classList.contains('icons-dark') || !root.classList.contains('icons-color');
  };
  const make = (top, bottom, art, lightTile) => function () {
    const dark = !!lightTile && darkMode();
    const a = dark ? '#3b3e47' : top;
    const b = dark ? '#1d1f25' : bottom;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">' +
      '<defs>' +
      '<linearGradient id="tile" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + a + '"/><stop offset="1" stop-color="' + b + '"/></linearGradient>' +
      '<linearGradient id="shine" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".48" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".04"/></linearGradient>' +
      '<filter id="tileShadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="14" stdDeviation="16" flood-color="#000" flood-opacity=".25"/></filter>' +
      '<filter id="objectShadow" x="-25%" y="-25%" width="150%" height="160%"><feDropShadow dx="0" dy="18" stdDeviation="15" flood-color="#101522" flood-opacity=".24"/></filter>' +
      '<clipPath id="tileClip"><rect x="100" y="100" width="824" height="824" rx="185"/></clipPath>' +
      '</defs>' +
      '<g filter="url(#tileShadow)"><rect x="100" y="100" width="824" height="824" rx="185" fill="url(#tile)"/></g>' +
      '<g clip-path="url(#tileClip)"><g filter="url(#objectShadow)">' + art + '</g>' +
      '<rect x="100" y="100" width="824" height="824" rx="185" fill="url(#shine)"/></g>' +
      '<rect x="101.5" y="101.5" width="821" height="821" rx="183.5" fill="none" stroke="#fff" stroke-opacity="' + (dark ? '.13' : '.24') + '" stroke-width="3"/>' +
      '</svg>';
  };

  // Piles — a bright folder with a little floating spark.
  I.finder = make('#75c8ff', '#2677dc',
    '<path d="M230 360a54 54 0 0 1 54-54h170l76 76h210a54 54 0 0 1 54 54v230a62 62 0 0 1-62 62H292a62 62 0 0 1-62-62z" fill="#1762bf" opacity=".55"/>' +
    '<path d="M230 418a54 54 0 0 1 54-54h456a54 54 0 0 1 54 54v270a62 62 0 0 1-62 62H292a62 62 0 0 1-62-62z" fill="#f8fbff"/>' +
    '<path d="M230 418a54 54 0 0 1 54-54h456a54 54 0 0 1 54 54v68H230z" fill="#d9efff"/>' +
    '<path d="M630 230l25 58 58 25-58 25-25 58-25-58-58-25 58-25z" fill="#fff5a8"/>' +
    '<circle cx="725" cy="340" r="18" fill="#fff" opacity=".85"/>', false);

  // Settings — a friendly, rounded gear rather than machined metal.
  I.settings = make('#9a8cff', '#5546c8',
    '<g fill="#f5f2ff">' +
    '<rect x="475" y="238" width="74" height="170" rx="34"/><rect x="475" y="616" width="74" height="170" rx="34"/>' +
    '<rect x="238" y="475" width="170" height="74" rx="34"/><rect x="616" y="475" width="170" height="74" rx="34"/>' +
    '<rect x="310" y="310" width="74" height="170" rx="34" transform="rotate(-45 347 395)"/>' +
    '<rect x="640" y="544" width="74" height="170" rx="34" transform="rotate(-45 677 629)"/>' +
    '<rect x="310" y="544" width="74" height="170" rx="34" transform="rotate(45 347 629)"/>' +
    '<rect x="640" y="310" width="74" height="170" rx="34" transform="rotate(45 677 395)"/>' +
    '</g><circle cx="512" cy="512" r="188" fill="#f5f2ff"/><circle cx="512" cy="512" r="104" fill="#7163df"/>' +
    '<circle cx="478" cy="472" r="30" fill="#fff" opacity=".28"/>', false);

  // Messages — two soft overlapping bubbles and three clear dots.
  I.messages = make('#72c9ff', '#347be8',
    '<path d="M490 270c174 0 300 104 300 232 0 74-44 139-114 180 4 45 25 83 56 111-67 2-125-21-163-59-25 5-51 8-79 8-174 0-300-104-300-232s126-240 300-240z" fill="#72e6a3"/>' +
    '<path d="M414 390c-155 0-270 91-270 204 0 66 39 124 103 160-4 39-22 73-50 98 60 2 112-18 146-52 22 4 45 6 71 6 155 0 270-91 270-204s-115-212-270-212z" fill="#fff"/>' +
    '<g fill="#4388e8"><circle cx="326" cy="594" r="23"/><circle cx="414" cy="594" r="23"/><circle cx="502" cy="594" r="23"/></g>', false);

  // Notes — a cheerful notebook with a bold blue binding and drawn marks.
  I.notes = make('#fff4d6', '#e9d9ad',
    '<rect x="270" y="226" width="484" height="590" rx="48" fill="#fffdf8"/>' +
    '<path d="M270 274a48 48 0 0 1 48-48h388a48 48 0 0 1 48 48v104H270z" fill="#397be8"/>' +
    '<rect x="310" y="410" width="404" height="12" rx="6" fill="#cbd8ed"/>' +
    '<rect x="310" y="494" width="344" height="12" rx="6" fill="#cbd8ed"/>' +
    '<rect x="310" y="578" width="384" height="12" rx="6" fill="#cbd8ed"/>' +
    '<rect x="310" y="662" width="260" height="12" rx="6" fill="#cbd8ed"/>' +
    '<path d="M332 452l22 22 46-54" fill="none" stroke="#53bd86" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M650 190l22 50 50 22-50 22-22 50-22-50-50-22 50-22z" fill="#ffd66b"/>', true);

  // Calendar — date stays live and follows PatOS's language.
  I.calendar = function () {
    const d = new Date();
    let weekday = '';
    try { weekday = d.toLocaleDateString(PatOS.locale || undefined, { weekday: 'short' }).replace('.', '').toUpperCase(); }
    catch (e) { weekday = ['SUN','MON','TUE','WED','THU','FRI','SAT'][d.getDay()]; }
    const art = '<rect x="260" y="220" width="504" height="590" rx="58" fill="#fff"/>' +
      '<path d="M260 278a58 58 0 0 1 58-58h388a58 58 0 0 1 58 58v126H260z" fill="#ff626f"/>' +
      '<rect x="352" y="182" width="38" height="116" rx="19" fill="#fff" opacity=".92"/>' +
      '<rect x="634" y="182" width="38" height="116" rx="19" fill="#fff" opacity=".92"/>' +
      '<text x="512" y="354" text-anchor="middle" font-family="system-ui,sans-serif" font-size="62" font-weight="800" letter-spacing="4" fill="#fff">' + weekday + '</text>' +
      '<text x="512" y="690" text-anchor="middle" font-family="system-ui,sans-serif" font-size="270" font-weight="750" fill="#30394b">' + d.getDate() + '</text>' +
      '<circle cx="512" cy="754" r="13" fill="#ff626f"/>';
    return make('#fff', '#e9edf4', art, true)();
  };

  // Photos — a framed, graphic landscape with a warm sun and layered hills.
  I.photos = make('#fffaf1', '#e8eaf2',
    '<rect x="226" y="238" width="572" height="548" rx="48" fill="#fff"/>' +
    '<rect x="270" y="282" width="484" height="460" rx="22" fill="#ffd58b"/>' +
    '<circle cx="625" cy="420" r="78" fill="#fff1b0"/>' +
    '<path d="M270 600l138-164 118 130 112-172 116 146v202H270z" fill="#8e83df"/>' +
    '<path d="M270 650l156-116 116 98 112-92 100 80v122H270z" fill="#4f75c8"/>' +
    '<path d="M270 690l160-72 110 62 110-48 104 56v54H270z" fill="#46b9a4"/>' +
    '<path d="M270 720h484v22H270z" fill="#fff" opacity=".34"/>', true);

  // Music — one expressive note with a second notehead, not a metallic instrument.
  I.music = make('#ff8297', '#cf2860',
    '<path d="M500 274l246-58v352c0 102-84 176-182 176-78 0-132-42-132-104 0-70 65-122 150-122 26 0 48 5 68 15V370l-150 36v288c0 102-82 176-180 176-78 0-132-42-132-104 0-70 65-122 150-122 26 0 48 5 68 15V274z" fill="#fff1f4"/>' +
    '<path d="M500 274l246-58v56l-246 58z" fill="#fff" opacity=".55"/>' +
    '<circle cx="310" cy="766" r="16" fill="#fff" opacity=".35"/>', false);

  // Patoogle — a playful browser window with a colourful orbit/spark motif.
  I.browser = make('#a993ff', '#5143c8',
    '<rect x="222" y="250" width="580" height="524" rx="54" fill="#fff"/>' +
    '<path d="M222 304a54 54 0 0 1 54-54h472a54 54 0 0 1 54 54v92H222z" fill="#ecebff"/>' +
    '<circle cx="292" cy="322" r="18" fill="#ff6b72"/><circle cx="350" cy="322" r="18" fill="#ffc44f"/><circle cx="408" cy="322" r="18" fill="#5bd58a"/>' +
    '<circle cx="510" cy="570" r="132" fill="#e4e0ff"/><circle cx="510" cy="570" r="88" fill="#8c7af0"/>' +
    '<path d="M578 638l112 112" stroke="#fff" stroke-width="48" stroke-linecap="round"/>' +
    '<path d="M480 510l30-70 30 70 70 30-70 30-30 70-30-70-70-30z" fill="#fff"/>' +
    '<path d="M650 438l15-34 15 34 34 15-34 15-15 34-15-34-34-15z" fill="#ffca63"/>', false);

  // Gmail / mail-like apps — a bright envelope built from broad, simple ribbons.
  I.gmail = make('#fff2e7', '#f0d5ca',
    '<rect x="232" y="310" width="560" height="414" rx="62" fill="#fff"/>' +
    '<path d="M232 372q0-62 62-62h18l200 166 200-166h18q62 0 62 62v290q0 62-62 62H294q-62 0-62-62z" fill="#f8fbff"/>' +
    '<path d="M232 372q0-62 62-62l218 178v88L294 398q-62-44-62-26z" fill="#e85b57"/>' +
    '<path d="M792 372q0-62-62-62L512 488v88l218-178q62-44 62-26z" fill="#4285e9"/>' +
    '<path d="M232 372v290q0 62 62 62h20V430z" fill="#43b978"/>' +
    '<path d="M792 372v290q0 62-62 62h-20V430z" fill="#f3bd45"/>' +
    '<path d="M232 372l280 216 280-216" fill="none" stroke="#fff" stroke-width="18" stroke-linecap="round" stroke-linejoin="round" opacity=".5"/>', true);

  // App Store — a simple open creative box with a starburst.
  I.appstore = make('#d8efff', '#a8ccf4',
    '<path d="M300 366h424v332a58 58 0 0 1-58 58H358a58 58 0 0 1-58-58z" fill="#4d94ef"/>' +
    '<path d="M300 366h424v82H300z" fill="#76b4ff"/>' +
    '<path d="M418 366v-42a94 94 0 0 1 188 0v42" fill="none" stroke="#e9f5ff" stroke-width="34" stroke-linecap="round"/>' +
    '<path d="M512 470l38 78 86 12-62 60 15 85-77-40-77 40 15-85-62-60 86-12z" fill="#fff"/>' +
    '<circle cx="690" cy="284" r="24" fill="#fff" opacity=".85"/>', true);

  // Launchpad — nine colourful rounded tiles, deliberately simple and lively.
  I.launchpad = make('#45495a', '#20222a',
    '<g filter="none">' +
    '<rect x="248" y="244" width="142" height="142" rx="38" fill="#ff625e"/><rect x="441" y="244" width="142" height="142" rx="38" fill="#ffbd4a"/><rect x="634" y="244" width="142" height="142" rx="38" fill="#62d58c"/>' +
    '<rect x="248" y="441" width="142" height="142" rx="38" fill="#56b9ef"/><rect x="441" y="441" width="142" height="142" rx="38" fill="#a78af4"/><rect x="634" y="441" width="142" height="142" rx="38" fill="#ff8fbd"/>' +
    '<rect x="248" y="638" width="142" height="142" rx="38" fill="#50d0c0"/><rect x="441" y="638" width="142" height="142" rx="38" fill="#ff8a52"/><rect x="634" y="638" width="142" height="142" rx="38" fill="#75a9ff"/>' +
    '</g>' +
    '<g fill="#fff" opacity=".55"><rect x="274" y="270" width="90" height="16" rx="8"/><rect x="467" y="270" width="90" height="16" rx="8"/><rect x="660" y="270" width="90" height="16" rx="8"/>' +
    '<rect x="274" y="467" width="90" height="16" rx="8"/><rect x="467" y="467" width="90" height="16" rx="8"/><rect x="660" y="467" width="90" height="16" rx="8"/>' +
    '<rect x="274" y="664" width="90" height="16" rx="8"/><rect x="467" y="664" width="90" height="16" rx="8"/><rect x="660" y="664" width="90" height="16" rx="8"/></g>', false);

  // PitStudio — colourful code blocks in a friendly editor window.
  I.pitstudio = make('#47d8bd', '#147e78',
    '<rect x="210" y="240" width="604" height="544" rx="52" fill="#202632"/>' +
    '<path d="M210 292a52 52 0 0 1 52-52h500a52 52 0 0 1 52 52v68H210z" fill="#343d4e"/>' +
    '<circle cx="276" cy="300" r="16" fill="#ff6a69"/><circle cx="326" cy="300" r="16" fill="#ffc34f"/><circle cx="376" cy="300" r="16" fill="#62d58c"/>' +
    '<path d="M390 438l-92 74 92 74M634 438l92 74-92 74" fill="none" stroke="#75e6d1" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M556 412l-92 198" stroke="#ffcb65" stroke-width="30" stroke-linecap="round"/>' +
    '<rect x="300" y="672" width="230" height="20" rx="10" fill="#8b83ed"/><rect x="552" y="672" width="140" height="20" rx="10" fill="#ff8db8"/>', false);

  // Terminal — a friendly prompt on a deep violet screen.
  I.terminal = make('#4b5577', '#171d39',
    '<rect x="210" y="244" width="604" height="536" rx="54" fill="#171d2c"/>' +
    '<path d="M210 298a54 54 0 0 1 54-54h496a54 54 0 0 1 54 54v62H210z" fill="#303b59"/>' +
    '<circle cx="278" cy="304" r="16" fill="#ff6b70"/><circle cx="328" cy="304" r="16" fill="#ffc35b"/><circle cx="378" cy="304" r="16" fill="#65d895"/>' +
    '<path d="M322 460l110 88-110 88" fill="none" stroke="#74e4b2" stroke-width="42" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<rect x="476" y="616" width="184" height="38" rx="12" fill="#74e4b2"/>' +
    '<circle cx="702" cy="456" r="26" fill="#8e85ff"/><circle cx="702" cy="456" r="10" fill="#fff"/>', false);

  // Orb Runner — a bright rolling orb on a curved, graphic track.
  I.orbrunner = make('#8b73ff', '#38258f',
    '<path d="M230 710c126-160 236-160 330-44 88 108 146 116 234-40" fill="none" stroke="#ff80b7" stroke-width="96" stroke-linecap="round"/>' +
    '<path d="M230 710c126-160 236-160 330-44 88 108 146 116 234-40" fill="none" stroke="#ffd6ec" stroke-width="12" stroke-linecap="round" stroke-dasharray="28 38"/>' +
    '<circle cx="430" cy="468" r="132" fill="#53d7f2"/><circle cx="430" cy="468" r="132" fill="url(#orbShade)"/>' +
    '<defs><radialGradient id="orbShade" cx=".32" cy=".25" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".8"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#142a9c" stop-opacity=".28"/></radialGradient></defs>' +
    '<path d="M374 414q42-52 94-16" fill="none" stroke="#fff" stroke-width="22" stroke-linecap="round" opacity=".8"/>' +
    '<path d="M690 300l22 48 48 22-48 22-22 48-22-48-48-22 48-22z" fill="#ffe47a"/>', false);

  // Calculator — colourful keys and a large, friendly result.
  I.calculator = make('#d8c9ff', '#8c7bd9',
    '<rect x="274" y="202" width="476" height="620" rx="64" fill="#34394a"/>' +
    '<rect x="326" y="260" width="372" height="130" rx="30" fill="#e9f8ed"/>' +
    '<text x="656" y="354" text-anchor="end" font-family="system-ui,sans-serif" font-size="92" font-weight="700" fill="#426b58">42</text>' +
    '<g><rect x="326" y="438" width="78" height="78" rx="24" fill="#a9b3c7"/><rect x="422" y="438" width="78" height="78" rx="24" fill="#a9b3c7"/><rect x="518" y="438" width="78" height="78" rx="24" fill="#a9b3c7"/><rect x="614" y="438" width="84" height="78" rx="24" fill="#ffb45c"/>' +
    '<rect x="326" y="536" width="78" height="78" rx="24" fill="#fff"/><rect x="422" y="536" width="78" height="78" rx="24" fill="#fff"/><rect x="518" y="536" width="78" height="78" rx="24" fill="#fff"/><rect x="614" y="536" width="84" height="78" rx="24" fill="#ffb45c"/>' +
    '<rect x="326" y="634" width="78" height="78" rx="24" fill="#fff"/><rect x="422" y="634" width="78" height="78" rx="24" fill="#fff"/><rect x="518" y="634" width="78" height="78" rx="24" fill="#fff"/><rect x="614" y="634" width="84" height="78" rx="24" fill="#ffb45c"/></g>' +
    '<g fill="#69758a"><circle cx="365" cy="477" r="10"/><path d="M452 477h18M461 468v18M548 477h18" stroke="#69758a" stroke-width="10" stroke-linecap="round"/></g>' +
    '<g fill="#fff"><path d="M656 466v22M645 477h22" stroke="#fff" stroke-width="10" stroke-linecap="round"/><path d="M645 565h22M656 554v22" stroke="#fff" stroke-width="10" stroke-linecap="round"/><path d="M645 663h22" stroke="#fff" stroke-width="10" stroke-linecap="round"/></g>', false);
})();