/* The PatCode nightly loop's requests (5.0): every kind of PitCode file.
     app     .pitx apps: built from the Blank template, checked in the real PatOS by clicking and typing (accept.steps,
             then words the screen must show: has, absent, match)
     pit     .pit programs and modules: checked by a hidden test file that uses what the module shares (accept.pitTest),
             or by running the program with some input and reading what it says (accept.run)
     pitoss  styles: a working app whose styles.pitoss has to change; checked by the styles it must contain
             (accept.styles), the colors it must not hard-code (accept.themeOnly) and the classes main.pitx must use (accept.ui)
     fix     a working app with one typical mistake put in (mutate()): Pat must find and fix it, then it must work again
   Every .pit task has ref, a correct answer: test/unit/patcode-tasks.test.js checks that each ref passes its own hidden
   test (so no task asks for the impossible) and that each starting app is clean before a mistake is put in. */

/* the starting apps (all checked by PitCode, and each passes its accept in the real PatOS) */
export const SEEDS: Record<string, { main: string; accept: any; css?: string }> = {
  counter: {
    main: 'pit state = store({count: 0})\n\nchange(by) => {\n  state.count = state.count + by\n  js.patos.storage.set("count", state.count)\n}\n\nApp() => <main>\n  <header>\n    <h1>Counter</h1>\n    <p class="muted">Tap to count</p>\n  </header>\n  <p class="big">{state.count}</p>\n  <div class="row">\n    <button class="grow" onClick={() => change(-1)}>-1</button>\n    <button class="grow primary" onClick={() => change(1)}>+1</button>\n  </div>\n</main>\n\ndraw(App)\n',
    accept: { steps: [{ click: '+1' }, { click: '+1' }, { click: '+1' }, { click: '-1' }], has: ['2'] }
  },
  todo: {
    main: 'pit state = store({items: [], text: ""})\n\nsave() => {\n  js.patos.storage.set("items", state.items)\n}\n\nadd() => {\n  when state.text.trim() != "" {\n    state.items = state.items + [{text: state.text.trim(), done: false}]\n    state.text = ""\n    save()\n  }\n}\n\ntoggle(i) => {\n  state.items = state.items.map((it, k) => k == i ? {text: it.text, done: not it.done} : it)\n  save()\n}\n\nremove(i) => {\n  state.items = state.items.keep((it, k) => k != i)\n  save()\n}\n\ntyped(e) => {\n  state.text = e.target.value\n}\n\nApp() => <main>\n  <header>\n    <h1>To-do</h1>\n    <p class="muted">{state.items.keep((it) => not it.done).size} left</p>\n  </header>\n  <div class="row">\n    <input class="grow" value={state.text} onInput={typed} placeholder="New item"/>\n    <button class="primary" onClick={() => add()}>Add</button>\n  </div>\n  {state.items.isEmpty ? <p class="empty">Nothing to do yet.</p> : <ul class="list">\n    {state.items.map((it, i) => <li>\n      <input type="checkbox" checked={it.done} onChange={() => toggle(i)}/>\n      <span class="grow">{it.text}</span>\n      <button onClick={() => remove(i)}>Delete</button>\n    </li>)}\n  </ul>}\n</main>\n\ndraw(App)\n',
    accept: { steps: [{ type: 'Buy milk' }, { click: 'Add' }, { type: 'Call the bank' }, { click: 'Add' }], has: ['Buy milk', 'Call the bank'], match: '2\\s*left' }
  },
  tabs: {
    main: 'pit state = store({tab: "today"})\n\nshow(t) => {\n  state.tab = t\n}\n\nApp() => <main>\n  <h1>Activity</h1>\n  <div class="seg">\n    <button class={state.tab == "today" ? "on" : ""} onClick={() => show("today")}>Today</button>\n    <button class={state.tab == "week" ? "on" : ""} onClick={() => show("week")}>Week</button>\n  </div>\n  {state.tab == "today" ? <p>Steps today: 4200</p> : <p>Steps this week: 31000</p>}\n</main>\n\ndraw(App)\n',
    accept: { steps: [{ click: 'Week' }], has: ['Steps this week'], absent: ['Steps today'] }
  },
  tip: {
    main: 'pit state = store({bill: "", pct: 15})\n\ntyped(e) => {\n  state.bill = e.target.value\n}\n\npick(p) => {\n  state.pct = p\n}\n\ntip() => {\n  pit b = num(state.bill)\n  when b == nil {\n    back 0\n  }\n  back math.round(b * state.pct) / 100\n}\n\nApp() => <main>\n  <h1>Tip</h1>\n  <input value={state.bill} onInput={typed} placeholder="Bill"/>\n  <div class="seg">\n    <button class={state.pct == 10 ? "on" : ""} onClick={() => pick(10)}>10%</button>\n    <button class={state.pct == 15 ? "on" : ""} onClick={() => pick(15)}>15%</button>\n    <button class={state.pct == 20 ? "on" : ""} onClick={() => pick(20)}>20%</button>\n  </div>\n  <p>Tip: {tip()}</p>\n  <p class="big">{(num(state.bill) or 0) + tip()}</p>\n</main>\n\ndraw(App)\n',
    accept: { steps: [{ type: '100' }, { click: '20%' }], has: ['Tip:', '120'] }
  }
};

const app = (lang: string, goal: string, accept: any) => ({ kind: 'app', lang, goal, accept });
export const APP_TASKS = [
  app('en', 'Make a unit converter: type kilometers and it shows the miles.', { steps: [{ type: '10' }], has: ['6.2'] }),
  app('en', 'Make a countdown: type a number of seconds, press Start, it counts down and shows "Done!" at 0.', { steps: [{ type: '2' }, { click: 'Start', wait: 3000 }], has: ['Done!'] }),
  app('en', 'Make a password checker: type a password and it says Weak, Medium or Strong.', { steps: [{ type: 'Tr0ub4dor&3xyz!' }], has: ['Strong'], absent: ['Weak'] }),
  app('en', 'Make a notes app: a text box and a Save button; saved notes are listed newest first, each with a Delete button.', { steps: [{ type: 'First note' }, { click: 'Save' }, { type: 'Second note' }, { click: 'Save' }], match: 'Second note[\\s\\S]*First note' }),
  app('en', 'Make a word counter: a big text box, and it shows how many words and characters were typed.', { steps: [{ type: 'one two three' }], has: ['3', '13'] }),
  app('en', 'Make a temperature converter from Celsius to Fahrenheit: type the degrees and it shows the result.', { steps: [{ type: '100' }], has: ['212'] }),
  app('en', 'Make a rock-paper-scissors game against the computer, with Rock, Paper and Scissors buttons and the score.', { steps: [{ click: 'Rock' }], match: '(win|lose|tie|draw|won|lost)' }),
  app('en', 'Make a water tracker: a "+ Glass" button, how many glasses today, and a Reset button.', { steps: [{ click: 'Glass' }, { click: 'Glass' }, { click: 'Glass' }], has: ['3'] }),
  app('en', 'Make a shopping list: type an item, Add puts it in the list, and "Clear list" empties it.', { steps: [{ type: 'Apples' }, { click: 'Add' }, { click: 'Clear list' }], absent: ['Apples'] }),
  app('en', 'Make a random name picker: type names one by one with an Add button, then a Pick button shows one of them.', { steps: [{ type: 'Zoe' }, { click: 'Add' }, { click: 'Pick' }], has: ['Zoe'] }),
  app('en', 'Make a score keeper for two teams, Home and Away, each with a +1 button.', { steps: [{ click: '+1' }, { click: '+1' }], has: ['2'] }),
  app('en', 'Make a habit tracker: add habits, check them off for today, and show how many are done.', { steps: [{ type: 'Read 10 pages' }, { click: 'Add' }], has: ['Read 10 pages'] }),
  app('en', 'Make a flashcard app with three cards: it shows a question, "Show answer" reveals the answer, and Next goes to the next card.', { steps: [{ click: 'Show answer' }, { click: 'Next' }], match: '\\?' }),
  app('fr', 'Fais un compteur de verres d’eau : un bouton « Un verre », le total du jour et un bouton « Remettre à zéro ».', { steps: [{ click: 'Un verre' }, { click: 'Un verre' }], has: ['2'] }),
  app('fr', 'Fais une liste d’épicerie : un champ, un bouton Ajouter et un bouton « Vider la liste ».', { steps: [{ type: 'Pommes' }, { click: 'Ajouter' }, { type: 'Pain' }, { click: 'Ajouter' }], has: ['Pommes', 'Pain'] }),
  app('fr', 'Fais un convertisseur de dollars canadiens en euros (1 $ = 0,68 €) : on tape le montant et ça montre les euros.', { steps: [{ type: '100' }], has: ['68'] }),
  app('fr', 'Fais un lanceur de dé : un bouton qui montre un nombre au hasard de 1 à 6, en gros au milieu.', { steps: [{ click: 'button' }], match: '(^|\\n)\\D{0,20}?[1-6]\\D{0,3}(\\n|$)' })
];

const pit = (lang: string, goal: string, accept: any, ref: Record<string, string>) => ({ kind: 'pit', lang, goal, accept, ref });
export const PIT_TASKS = [
  pit('en', 'Create stats.pit, a module that shares average(list) (the mean of a list of numbers, 0 for an empty list) and largest(list) (nil for an empty list). Write stats_test.pit with tests and run them with pit test.',
    { pitTest: 'use { average, largest } from "./stats.pit"\ntest("average", () => {\n  expect(average([2, 4, 6]), 4)\n  expect(average([]), 0)\n})\ntest("largest", () => {\n  expect(largest([3, 9, 2]), 9)\n  expect(largest([]), nil)\n})\n' },
    { 'stats.pit': 'share average(list) => {\n  when list.isEmpty {\n    back 0\n  }\n  back list.sum() / list.size\n}\n\nshare largest(list) => {\n  when list.isEmpty {\n    back nil\n  }\n  pit best = list[0]\n  loop x in list {\n    when x > best {\n      best = x\n    }\n  }\n  back best\n}\n' }),
  pit('en', 'Create temp.pit, a module that shares toFahrenheit(c) and toCelsius(f). Test it with pit test.',
    { pitTest: 'use { toFahrenheit, toCelsius } from "./temp.pit"\ntest("both ways", () => {\n  expect(toFahrenheit(0), 32)\n  expect(toFahrenheit(100), 212)\n  expect(toCelsius(212), 100)\n})\n' },
    { 'temp.pit': 'share toFahrenheit(c) => c * 9 / 5 + 32\nshare toCelsius(f) => (f - 32) * 5 / 9\n' }),
  pit('en', 'Create words.pit, a module that shares countWords(text): the number of words, where words are separated by spaces (several spaces count as one, and an empty text has 0 words).',
    { pitTest: 'use { countWords } from "./words.pit"\ntest("words", () => {\n  expect(countWords("  hello   world "), 2)\n  expect(countWords(""), 0)\n  expect(countWords("one"), 1)\n})\n' },
    { 'words.pit': 'share countWords(text) => text.split(" ").keep((w) => w != "").size\n' }),
  pit('en', 'Create fizz.pit, a program that says the numbers from 1 to 15, one per line, but Fizz for multiples of 3, Buzz for multiples of 5 and FizzBuzz for both. Run it with pit run.',
    { run: 'fizz.pit', match: '^1\\n2\\nFizz\\n4\\nBuzz\\nFizz\\n7\\n8\\nFizz\\nBuzz\\n11\\nFizz\\n13\\n14\\nFizzBuzz\\s*$' },
    { 'fizz.pit': 'loop i in 1..=15 {\n  when i % 15 == 0 {\n    say "FizzBuzz"\n  } orwhen i % 3 == 0 {\n    say "Fizz"\n  } orwhen i % 5 == 0 {\n    say "Buzz"\n  } other {\n    say i\n  }\n}\n' }),
  pit('en', 'Create grades.pit, a module that shares letter(score): "A" for 90 and up, "B" for 80 to 89, "C" for 70 to 79, "D" for 60 to 69 and "F" below 60.',
    { pitTest: 'use { letter } from "./grades.pit"\ntest("letters", () => {\n  expect(letter(95), "A")\n  expect(letter(90), "A")\n  expect(letter(85), "B")\n  expect(letter(70), "C")\n  expect(letter(61), "D")\n  expect(letter(12), "F")\n})\n' },
    { 'grades.pit': 'share letter(score) => {\n  when score >= 90 {\n    back "A"\n  } orwhen score >= 80 {\n    back "B"\n  } orwhen score >= 70 {\n    back "C"\n  } orwhen score >= 60 {\n    back "D"\n  }\n  back "F"\n}\n' }),
  pit('en', 'Create bank.pit, a module that shares a kind Account: Account("Ann") starts with balance 0, deposit(amount) adds to it, and withdraw(amount) takes it out but raises "Not enough money" when the balance is too low.',
    { pitTest: 'use { Account } from "./bank.pit"\ntest("deposit and withdraw", () => {\n  pit a = Account("Ann")\n  a.deposit(50)\n  a.withdraw(20)\n  expect(a.balance, 30)\n})\ntest("too much", () => {\n  pit a = Account("Ann")\n  attempt {\n    a.withdraw(5)\n    expect(true, false)\n  } rescue e {\n    expect(e.message, "Not enough money")\n  }\n})\n' },
    { 'bank.pit': 'share kind Account {\n  setup(owner) => {\n    me.owner = owner\n    me.balance = 0\n  }\n  deposit(amount) => {\n    me.balance = me.balance + amount\n  }\n  withdraw(amount) => {\n    when amount > me.balance {\n      raise "Not enough money"\n    }\n    me.balance = me.balance - amount\n  }\n}\n' }),
  pit('en', 'Create dates.pit, a module that shares isLeapYear(year) (every 4 years, except every 100 years, except every 400 years).',
    { pitTest: 'use { isLeapYear } from "./dates.pit"\ntest("leap years", () => {\n  expect(isLeapYear(2024), true)\n  expect(isLeapYear(2023), false)\n  expect(isLeapYear(1900), false)\n  expect(isLeapYear(2000), true)\n})\n' },
    { 'dates.pit': 'share isLeapYear(year) => (year % 4 == 0 and year % 100 != 0) or year % 400 == 0\n' }),
  pit('en', 'Create guess.pit, a program that asks for a number with ask() again and again and says "Too low", "Too high" or "Right!" compared to 42. It stops when the answer is right or when ask() gives nil.',
    { run: 'guess.pit', input: ['10', '50', '42'], match: 'Too low[\\s\\S]*Too high[\\s\\S]*Right!' },
    { 'guess.pit': 'loop true {\n  pit a = ask("Your guess? ")\n  when a == nil {\n    stop\n  }\n  pit n = num(a)\n  when n == 42 {\n    say "Right!"\n    stop\n  } orwhen n != nil and n < 42 {\n    say "Too low"\n  } other {\n    say "Too high"\n  }\n}\n' }),
  pit('en', 'Create primes.pit, a module that shares primesUpTo(n): the list of the prime numbers up to n (n included).',
    { pitTest: 'use { primesUpTo } from "./primes.pit"\ntest("primes", () => {\n  expect(primesUpTo(20), [2, 3, 5, 7, 11, 13, 17, 19])\n  expect(primesUpTo(1), [])\n})\n' },
    { 'primes.pit': 'isPrime(n) => {\n  when n < 2 {\n    back false\n  }\n  pit d = 2\n  loop d * d <= n {\n    when n % d == 0 {\n      back false\n    }\n    d = d + 1\n  }\n  back true\n}\n\nshare primesUpTo(n) => {\n  pit out = []\n  when n < 2 {\n    back out\n  }\n  loop i in 2..=n {\n    when isPrime(i) {\n      out.add(i)\n    }\n  }\n  back out\n}\n' }),
  pit('fr', 'Crée panier.pit, un module qui partage total(articles), où chaque article est {prix, quantite}, et avecTaxes(montant), qui ajoute 15 % de taxes.',
    { pitTest: 'use { total, avecTaxes } from "./panier.pit"\ntest("total", () => {\n  expect(total([{prix: 2, quantite: 3}, {prix: 1.5, quantite: 2}]), 9)\n  expect(total([]), 0)\n})\ntest("taxes", () => {\n  expect(avecTaxes(100), 115)\n})\n' },
    { 'panier.pit': 'share total(articles) => articles.map((a) => a.prix * a.quantite).sum()\nshare avecTaxes(montant) => montant * 115 / 100\n' }),
  pit('fr', 'Crée mots.pit, un module qui partage palindrome(texte) : vrai si le texte se lit pareil dans les deux sens, sans compter les espaces ni les majuscules.',
    { pitTest: 'use { palindrome } from "./mots.pit"\ntest("palindromes", () => {\n  expect(palindrome("Laval"), true)\n  expect(palindrome("Elu par cette crapule"), true)\n  expect(palindrome("bonjour"), false)\n})\n' },
    { 'mots.pit': 'share palindrome(texte) => {\n  pit t = texte.lower().split(" ").join("")\n  pit envers = t.split("").reverse().join("")\n  back t == envers\n}\n' })
];

/* styles: each starts from a working app (its main.pitx) and a styles.pitoss to change */
const PLAIN_CSS = 'style body {\n  margin: 0\n  font-family: system-ui, sans-serif\n}\n';
const css = (lang: string, goal: string, seed: string, start: string, accept: any) => ({ kind: 'pitoss', lang, goal, seed, startCss: start, accept });
export const PITOSS_TASKS = [
  css('en', 'Give every button in styles.pitoss a hover state and a disabled state, and keep the rest as it is.', 'counter', PLAIN_CSS + '\nstyle button {\n  height: 36\n  padding: 0 16\n  corners: 8\n}\n', { styles: ['when hover', 'when disabled'] }),
  css('en', 'The styles use hard-coded colors (#ffffff and #222222). Make styles.pitoss follow PatOS\'s theme instead, so the app is right in Light and Dark.', 'counter', 'style body {\n  margin: 0\n  background: #ffffff\n  text-color: #222222\n  font-family: system-ui, sans-serif\n}\n', { styles: ['var\\(--patos-bg\\)', 'var\\(--patos-text\\)'], themeOnly: true }),
  css('en', 'Add a .card style in styles.pitoss (padding, corners 12, a soft background) and put the tip calculator\'s controls in a card in main.pitx.', 'tip', PLAIN_CSS, { styles: ['\\.card'], ui: ['class="card"'] }),
  css('en', 'The to-do rows need a thin line between them, but not after the last row. Do it in styles.pitoss.', 'todo', PLAIN_CSS + '\nstyle .list {\n  list-style: none\n  padding: 0\n}\n', { styles: ['&:last-child', 'border'] }),
  css('en', 'Make the app use the PatOS look: put the PatOS look stylesheet in styles.pitoss, then use its classes (a header with the title, one primary button).', 'counter', PLAIN_CSS, { styles: ['style button\\.primary', 'var\\(--patos-accent\\)'], ui: ['primary'] }),
  css('en', 'Center the big number and use tabular numbers so it doesn\'t jump when it changes.', 'counter', PLAIN_CSS, { styles: ['text-align: center', 'tabular-nums'] }),
  css('en', 'Make the page a centered column at most 560 wide with some padding, so it reads well in a big window.', 'tabs', PLAIN_CSS, { styles: ['max-width: 560', 'margin: (0 )?auto'] }),
  css('fr', 'Ajoute un style pour le bouton principal (.primary) : la couleur d’accent de PatOS, le texte blanc, des coins de 8.', 'counter', PLAIN_CSS, { styles: ['\\.primary', 'var\\(--patos-accent\\)', 'text-color: white', 'corners: 8'] }),
  css('fr', 'Fais un vrai contrôle segmenté pour les onglets (.seg et button.on) dans styles.pitoss.', 'tabs', PLAIN_CSS, { styles: ['\\.seg', '\\.on'] })
];

/* ---------- fix: a working app with one typical mistake put in ---------- */
type Mutation = { id: string; goal: { en: string; fr: string }; apply: (src: string) => string | null; runtime?: boolean };
const ERR = { en: 'My app shows an error and doesn\'t work anymore. Fix it without changing what it does.', fr: 'Mon app affiche une erreur et ne marche plus. Corrige-la sans changer ce qu’elle fait.' };
export const MUTATIONS: Mutation[] = [
  { id: 'brace', goal: ERR, apply: (s) => { const L = s.split('\n'); for (let i = 0; i < L.length; i++) if (/^\s+when .*\{\s*$/.test(L[i])) { const ind = L[i].match(/^\s*/)![0]; for (let j = i + 1; j < L.length; j++) if (L[j] === ind + '}') { L.splice(j, 1); return L.join('\n'); } } return null; } },
  { id: 'if', goal: ERR, apply: (s) => /\bwhen /.test(s) ? s.replace(/\bwhen /, 'if ') : null },
  { id: 'markup-assign', goal: ERR, apply: (s) => { const m = /onClick=\{\(\) => (\w+)\(([^()]*)\)\}/.exec(s); if (!m) return null; return s.replace(m[0], 'onClick={() => state.last = ' + (m[2] || '1') + '; ' + m[1] + '(' + m[2] + ')}'); } },
  { id: 'misspelled-call', goal: ERR, apply: (s) => { const m = /\n(\w{4,})\(([^()]*)\) => \{/.exec(s); if (!m) return null; const call = new RegExp('\\b' + m[1] + '\\(', 'g'); let n = 0; const out = s.replace(call, (x) => (++n === 2 ? m[1].slice(0, -1) + '(' : x)); return n >= 2 ? out : null; } },
  { id: 'closing-tag', goal: ERR, apply: (s) => /<\/p>/.test(s) ? s.replace(/<\/p>/, '') : null },
  { id: 'null', goal: ERR, apply: (s) => /\bnil\b/.test(s) ? s.replace(/\bnil\b/, 'null') : /state\.(\w+) = state\.\1 \+ (\w+)/.test(s) ? s.replace(/state\.(\w+) = state\.\1 \+ (\w+)/, 'state.$1 = state.$1 + undefined_$2') : null },
  { id: 'no-draw', goal: { en: 'My app only shows a blank page. Fix it without changing what it does.', fr: 'Mon app montre juste une page vide. Corrige-la sans changer ce qu’elle fait.' }, apply: (s) => /\ndraw\(App\)\s*$/.test(s) ? s.replace(/\ndraw\(App\)\s*$/, '\n') : null, runtime: true }
];
export function fixTasks(look: string) {
  const out: any[] = []; let k = 0;
  for (const [name, seed] of Object.entries(SEEDS)) for (const m of MUTATIONS) {
    const bad = m.apply(seed.main); if (!bad || bad === seed.main) continue; const lang = k++ % 4 === 3 ? 'fr' : 'en';
    out.push({ kind: 'fix', id: 'fix-' + name + '-' + m.id, lang, goal: m.goal[lang], seed: name, mutation: m.id, runtime: !!m.runtime, files: { 'main.pitx': bad, 'styles.pitoss': look }, accept: seed.accept });
  }
  return out;
}

/* every request, with an id, in a fixed order that mixes the kinds (the nightly loop goes through them in turn) */
export function allTasks(look: string, blankCss = look) {
  const named = (list: any[], pre: string) => list.map((t, i) => Object.assign({ id: pre + '-' + (i + 1) }, t));
  const apps = named(APP_TASKS, 'app'), pits = named(PIT_TASKS, 'pit').map((t) => Object.assign({}, t, { files: undefined })),
    styles = named(PITOSS_TASKS, 'pitoss').map((t) => Object.assign({}, t, { files: { 'main.pitx': SEEDS[t.seed].main, 'styles.pitoss': t.startCss } })), fixes = fixTasks(look);
  void blankCss; const lists = [apps, pits, fixes, styles]; const out: any[] = [];
  for (let i = 0; out.length < apps.length + pits.length + fixes.length + styles.length; i++) for (const l of lists) if (i < l.length) out.push(l[i]);
  return out;
}
